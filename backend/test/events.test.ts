import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { events, notifications } from '../src/db/schema';
import { BookingsService } from '../src/modules/bookings/bookings.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { SchedulerService } from '../src/modules/scheduler/scheduler.service';
import { localDate, MIN } from '../src/shared/time';
import { createTestApp, createTestWorker, dbOf, login, resetDb, unlimited, type Client } from './helpers';

let app: NestFastifyApplication;
let worker: INestApplicationContext;
beforeAll(async () => {
  app = await createTestApp();
  worker = await createTestWorker();
});
afterAll(async () => {
  await worker.close();
  await app.close();
});
beforeEach(() => resetDb(dbOf(app)));

const TZ = 'Europe/Minsk';
/** Местные дата и время через `hours` часов (минуты округлены до 5). */
function at(hours: number) {
  const d = new Date(Date.now() + hours * 3600_000);
  d.setUTCMinutes(Math.ceil(d.getUTCMinutes() / 5) * 5, 0, 0);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return { date: localDate(d, TZ), time };
}

async function group(players = 0) {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Группа ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  await unlimited(app, org.id);
  const ps: Client[] = [];
  for (let i = 0; i < players; i++) {
    const p = await login(app, `Игрок${i + 1}`);
    await p.post(`/clubs/${org.slug}/join`);
    ps.push(p);
  }
  return { owner, org, ps };
}

async function event(owner: Client, orgId: string, over: Record<string, unknown> = {}) {
  const r = await owner.post(`/orgs/${orgId}/events`, { title: 'Основа', ...at(48), durationMin: 120, capacity: 14, priceKop: 1500, ...over });
  if (r.status !== 201) throw new Error(`create event: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.event;
}

const tick = () => worker.get(OutboxProcessor).tick();
const feed = async (c: Client) => (await c.get('/me/notifications')).body.items as { template: string; title: string; action: Record<string, unknown> | null }[];

describe('события', () => {
  it('создание: время в поясе организации, правила из настроек, черновик скрыт от игроков до публикации', async () => {
    const { owner, org, ps } = await group(1);
    const draft = await event(owner, org.id, { publish: false, date: '2030-06-05', time: '20:00' });
    expect(draft).toMatchObject({ status: 'draft', startsAt: '2030-06-05T17:00:00.000Z', maxSeatsPerPlayer: 2, cancelCutoffMin: 240, bookingClosesAt: '2030-06-05T15:00:00.000Z' });
    expect((await ps[0].get(`/events/${draft.id}`)).status).toBe(404);
    expect((await ps[0].get(`/orgs/${org.id}/events`)).body.items).toHaveLength(0);

    const pub = await owner.post(`/events/${draft.id}/publish`);
    expect(pub.body).toMatchObject({ status: 'open', booking: 'open' });
    const list = (await ps[0].get(`/orgs/${org.id}/events`)).body;
    expect(list.items[0]).toMatchObject({ id: draft.id, seatsFree: 14, myBooking: null });
    expect(list.counts).toMatchObject({ upcoming: 1, open: 1 });
  });

  it('проверки: начало в прошлом и чужой зал — 422; игрок не создаёт; не участник — 403 not_member', async () => {
    const { owner, org, ps } = await group(1);
    expect((await owner.post(`/orgs/${org.id}/events`, { title: 'X', ...at(-2), durationMin: 60, capacity: 10, priceKop: 0 })).status).toBe(422);
    expect((await owner.post(`/orgs/${org.id}/events`, { title: 'X', ...at(48), durationMin: 60, capacity: 10, priceKop: 0, venueId: '00000000-0000-7000-8000-000000000000' })).status).toBe(422);
    expect((await ps[0].post(`/orgs/${org.id}/events`, { title: 'X', ...at(48), durationMin: 60, capacity: 10, priceKop: 0 })).status).toBe(403);
    const ev = await event(owner, org.id);
    const stranger = await login(app);
    const r = await stranger.post(`/events/${ev.id}/bookings`, { seats: 1 });
    expect(r.status).toBe(403);
    expect(r.body.code).toBe('not_member');
  });

  it('серия: события на 8 недель по дням недели; остановка отменяет будущие без записей', async () => {
    const { owner, org, ps } = await group(1);
    const r = await owner.post(`/orgs/${org.id}/events`, { title: 'Среда', ...at(48), durationMin: 120, capacity: 12, priceKop: 1200, repeat: { weekdays: [3, 5] } });
    expect(r.status).toBe(201);
    expect(r.body.created).toBeGreaterThanOrEqual(15);
    expect(r.body.created).toBeLessThanOrEqual(18);
    const all = (await owner.get(`/orgs/${org.id}/events?limit=200`)).body.items as { id: string; startsAt: string; seriesId: string }[];
    // Первое — в выбранный день, остальные — по средам и пятницам
    const weekdays = new Set(all.slice(1).map(e => new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date(e.startsAt))));
    expect([...weekdays].sort()).toEqual(['Fri', 'Wed']);
    expect(all.every(e => e.seriesId === r.body.seriesId)).toBe(true);
    // Повторное дописывание ничего не создаёт
    expect(await worker.get(SchedulerService).tick()).toMatchObject({ materialized: 0 });

    const booked = all[all.length - 1];
    await ps[0].post(`/events/${booked.id}/bookings`, { seats: 1 });
    const stop = await owner.post(`/series/${r.body.seriesId}/stop`);
    expect(stop.body.cancelled).toBe(all.length - 1);
    const left = (await owner.get(`/orgs/${org.id}/events?limit=200`)).body.items;
    expect(left.map((e: { id: string }) => e.id)).toEqual([booked.id]);
  });
});

describe('запись', () => {
  it('запись «+N», повтор, лимит мест, отмена и счётчики', async () => {
    const { owner, org, ps } = await group(2);
    const ev = await event(owner, org.id, { capacity: 4 });
    const b = await ps[0].post(`/events/${ev.id}/bookings`, { seats: 2 });
    expect(b.status).toBe(201);
    expect(b.body).toMatchObject({ seats: 2, status: 'active', payStatus: 'pending' });
    expect((await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body.code).toBe('already_booked');
    expect((await ps[1].post(`/events/${ev.id}/bookings`, { seats: 3 })).status).toBe(422);
    const view = (await ps[0].get(`/events/${ev.id}`)).body;
    expect(view).toMatchObject({ seatsTaken: 2, seatsFree: 2, seatsPending: 2, myBooking: { seats: 2 } });

    expect((await ps[1].del(`/bookings/${b.body.id}`)).status).toBe(404); // чужая запись
    expect((await ps[0].del(`/bookings/${b.body.id}`)).body.status).toBe('cancelled');
    expect((await ps[0].get(`/events/${ev.id}`)).body.seatsTaken).toBe(0);

    await tick();
    const of = await feed(owner);
    expect(of.map(n => n.template).filter(t => t.startsWith('booking.'))).toEqual(['booking.cancelled', 'booking.created']);
  });

  it('бесплатное событие — сразу «оплачено»; мест нет — 409 full с предложением листа ожидания', async () => {
    const { owner, org, ps } = await group(3);
    const ev = await event(owner, org.id, { capacity: 2, priceKop: 0 });
    expect((await ps[0].post(`/events/${ev.id}/bookings`, { seats: 2 })).body.payStatus).toBe('paid');
    const full = await ps[1].post(`/events/${ev.id}/bookings`, { seats: 1 });
    expect(full.status).toBe(409);
    expect(full.body).toMatchObject({ code: 'full', details: { available: 0, waitlist: true } });
  });

  it('срок отмены: игроку — 409 cutoff_passed, организатору — можно; запись закрыта — 409 booking_closed', async () => {
    const { owner, org, ps } = await group(2);
    const ev = await event(owner, org.id, { ...at(3), cancelCutoffMin: 240, closeBeforeMin: 60 });
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const late = await ps[0].del(`/bookings/${b.id}`);
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('cutoff_passed');
    expect((await owner.del(`/bookings/${b.id}`)).status).toBe(200);
    await tick();
    expect((await feed(ps[0]))[0].template).toBe('booking.cancelled_by_organizer');

    const soon = await event(owner, org.id, { ...at(1), closeBeforeMin: 120 });
    expect((await ps[1].post(`/events/${soon.id}/bookings`, { seats: 1 })).body.code).toBe('booking_closed');
    await owner.post(`/events/${ev.id}/close`);
    expect((await ps[1].post(`/events/${ev.id}/bookings`, { seats: 1 })).body.code).toBe('booking_closed');
  });

  it('гонка за последние места: 30 параллельных записей → ровно capacity', async () => {
    const { owner, org, ps } = await group(30);
    const ev = await event(owner, org.id, { capacity: 10 });
    const results = await Promise.all(ps.map(p => p.post(`/events/${ev.id}/bookings`, { seats: 1 })));
    const ok = results.filter(r => r.status === 201).length;
    expect(ok).toBe(10);
    expect(results.filter(r => r.status === 409).every(r => r.body.code === 'full')).toBe(true);
    const [row] = await dbOf(app).select().from(events).where(eq(events.id, ev.id));
    expect(row.seatsTaken).toBe(10);
    const roster = (await owner.get(`/events/${ev.id}/roster`)).body;
    expect(roster.bookings.filter((b: { status: string }) => b.status === 'active')).toHaveLength(10);
  });

  it('Idempotency-Key: двойной тап не создаёт вторую запись и не даёт 409', async () => {
    const { owner, org, ps } = await group(1);
    const ev = await event(owner, org.id);
    const h = { 'idempotency-key': 'tap-1' };
    const a = await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 }, h);
    const b = await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 }, h);
    expect(b.status).toBe(201);
    expect(b.body.id).toBe(a.body.id);
  });

  it('Idempotency-Key: два одновременных запроса — одна запись, оба 201 с одним id', async () => {
    const { owner, org, ps } = await group(1);
    const ev = await event(owner, org.id);
    const h = { 'idempotency-key': 'tap-2' };
    const [a, b] = await Promise.all([1, 2].map(() => ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 }, h)));
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(b.body.id).toBe(a.body.id);
    expect([a, b].filter(r => r.headers['idempotent-replayed'] === 'true')).toHaveLength(1);
    const roster = (await owner.get(`/events/${ev.id}/roster`)).body;
    expect(roster.bookings.filter((x: { status: string }) => x.status === 'active')).toHaveLength(1);
    const [row] = await dbOf(app).select().from(events).where(eq(events.id, ev.id));
    expect(row.seatsTaken).toBe(1);
  });

  it('Idempotency-Key: ошибка снимает резерв, другой путь с тем же ключом — 409 idempotency_mismatch', async () => {
    const { owner, org, ps } = await group(1);
    const ev = await event(owner, org.id, { capacity: 2 });
    const h = { 'idempotency-key': 'tap-3' };
    const fail = await ps[0].post(`/events/${ev.id}/bookings`, { seats: 3 }, h);
    expect(fail.status).toBeGreaterThanOrEqual(400);
    const ok = await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 }, h);
    expect(ok.status).toBe(201);
    const other = await ps[0].post(`/events/${ev.id}/waitlist`, { seats: 1 }, h);
    expect(other.status).toBe(409);
    expect(other.body.code).toBe('idempotency_mismatch');
  });
});

describe('лист ожидания', () => {
  it('освободилось место → предложение первому, кому хватает; принять; окно 30 мин истекает → следующему', async () => {
    const { owner, org, ps } = await group(4);
    const [a, b, c, d] = ps;
    const ev = await event(owner, org.id, { capacity: 3, maxSeatsPerPlayer: 2 });
    await a.post(`/events/${ev.id}/bookings`, { seats: 2 });
    const bBooking = (await b.post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    expect((await c.post(`/events/${ev.id}/waitlist`, { seats: 2 })).body).toMatchObject({ status: 'waiting', ahead: 0 });
    const dEntry = (await d.post(`/events/${ev.id}/waitlist`, { seats: 1 })).body;
    expect(dEntry.ahead).toBe(1);
    expect((await d.post(`/events/${ev.id}/waitlist`, { seats: 1 })).body.code).toBe('already_waiting');

    // B отменяет 1 место: C нужно 2 — предложение уходит D
    await b.del(`/bookings/${bBooking.id}`);
    let view = (await d.get(`/events/${ev.id}`)).body;
    expect(view).toMatchObject({ seatsTaken: 2, seatsHeld: 1, seatsFree: 0, myWaitlist: { status: 'offered' } });
    // Удержанное место не достаётся новому игроку
    expect((await b.post(`/events/${ev.id}/bookings`, { seats: 1 })).body.code).toBe('full');
    await tick();
    const offer = (await feed(d))[0];
    expect(offer).toMatchObject({ template: 'waitlist.offered', action: { kind: 'waitlist.offer', entryId: dEntry.id } });

    // Чужой не примет; D принимает
    expect((await c.post(`/waitlist/${dEntry.id}/accept`)).status).toBe(404);
    const accepted = await d.post(`/waitlist/${dEntry.id}/accept`);
    expect(accepted.body).toMatchObject({ source: 'waitlist', seats: 1 });
    view = (await d.get(`/events/${ev.id}`)).body;
    expect(view).toMatchObject({ seatsTaken: 3, seatsHeld: 0, waitlist: 1, myBooking: { seats: 1 } });

    // A отменяет 2 места → предложение C; C не отвечает 31 минуту → истекло, места свободны (очередь пуста)
    const aBooking = (await a.get(`/events/${ev.id}`)).body.myBooking;
    await a.del(`/bookings/${aBooking.id}`);
    expect((await c.get(`/events/${ev.id}`)).body.myWaitlist.status).toBe('offered');
    const n = await worker.get(BookingsService).expireOffers(new Date(Date.now() + 31 * MIN));
    expect(n).toBe(1);
    view = (await c.get(`/events/${ev.id}`)).body;
    expect(view).toMatchObject({ seatsHeld: 0, seatsFree: 2, myWaitlist: null });
    await tick();
    expect((await feed(c)).map(x => x.template)).toEqual(['waitlist.expired', 'waitlist.offered']);
  });

  it('«Пас» передаёт место следующему; места есть — в очередь нельзя', async () => {
    const { owner, org, ps } = await group(3);
    const [a, b, c] = ps;
    const ev = await event(owner, org.id, { capacity: 2, maxSeatsPerPlayer: 2 });
    expect((await a.post(`/events/${ev.id}/waitlist`, { seats: 1 })).body.code).toBe('seats_available');
    const ab = (await a.post(`/events/${ev.id}/bookings`, { seats: 2 })).body;
    const be = (await b.post(`/events/${ev.id}/waitlist`, { seats: 1 })).body;
    await c.post(`/events/${ev.id}/waitlist`, { seats: 1 });
    await a.patch(`/bookings/${ab.id}`, { seats: 1 });
    expect((await b.get(`/events/${ev.id}`)).body.myWaitlist.status).toBe('offered');
    expect((await b.del(`/waitlist/${be.id}`)).status).toBe(204);
    expect((await c.get(`/events/${ev.id}`)).body.myWaitlist.status).toBe('offered');
  });

  it('рост вместимости сразу предлагает места очереди; уменьшить ниже занятого — 409', async () => {
    const { owner, org, ps } = await group(3);
    const ev = await event(owner, org.id, { capacity: 3, maxSeatsPerPlayer: 2 });
    await ps[0].post(`/events/${ev.id}/bookings`, { seats: 2 });
    await ps[1].post(`/events/${ev.id}/bookings`, { seats: 1 });
    await ps[2].post(`/events/${ev.id}/waitlist`, { seats: 1 });
    expect((await owner.patch(`/events/${ev.id}`, { capacity: 2 })).body.code).toBe('capacity_below_taken');
    const up = await owner.patch(`/events/${ev.id}`, { capacity: 4 });
    expect(up.body).toMatchObject({ capacity: 4, seatsHeld: 1, seatsFree: 0 });
  });
});

describe('напоминания, отмена события, посещения', () => {
  it('за 24 ч и за 2 ч — один раз; кнопки «Подтверждаю / Не смогу»', async () => {
    const { owner, org, ps } = await group(1);
    const ev = await event(owner, org.id, { ...at(23) });
    const empty = await event(owner, org.id, { ...at(23), title: 'Пустая' });
    await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 });
    const sch = worker.get(SchedulerService);
    expect(await sch.reminders('24h')).toBe(1);
    expect(await sch.reminders('24h')).toBe(0);
    expect(await sch.reminders('2h')).toBe(0);
    expect(await sch.reminders('2h', new Date(Date.now() + 21.5 * 3600_000))).toBe(1);
    await tick();
    const items = await feed(ps[0]);
    expect(items.map(i => i.template)).toEqual(['event.reminder', 'event.reminder']);
    expect(items[1].title).toMatch(/^Завтра: «Основа»/);
    expect(items[0].title).toMatch(/^Через 2 часа/);
    expect(items[0].action).toMatchObject({ kind: 'booking.reminder' });
    void empty;

    const confirmed = await ps[0].post(`/bookings/${items[0].action!.bookingId}/confirm`);
    expect(confirmed.body.confirmed).toBe(true);
  });

  it('настройки напоминаний: выключенное «за 2 ч» не уходит в бот, «за 24 ч» уходит; лента — всегда', async () => {
    const { owner, org, ps } = await group(1);
    expect((await ps[0].get('/me/notification-settings')).body.reminders).toEqual({ '24h': true, '2h': true });
    const upd = await ps[0].patch('/me/notification-settings', { reminders: { '2h': false } });
    expect(upd.body).toMatchObject({ reminders: { '24h': true, '2h': false } });

    const ev = await event(owner, org.id, { ...at(23) });
    await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 });
    const sch = worker.get(SchedulerService);
    await sch.reminders('24h');
    await sch.reminders('2h', new Date(Date.now() + 21.5 * 3600_000));
    await tick();
    const rows = await dbOf(app).select().from(notifications).where(and(eq(notifications.userId, ps[0].userId), eq(notifications.template, 'event.reminder')));
    expect(rows).toHaveLength(2);
    const result = Object.fromEntries(await Promise.all(rows.map(async n => [(n.params as { kind: string }).kind, await worker.get(NotificationsService).deliver(n.id)])));
    expect(result).toEqual({ '24h': 'sent', '2h': 'skipped' });
  });

  it('отмена события: записи и очередь сняты, всем — уведомление; повтор — 409', async () => {
    const { owner, org, ps } = await group(3);
    const ev = await event(owner, org.id, { capacity: 2, maxSeatsPerPlayer: 2 });
    await ps[0].post(`/events/${ev.id}/bookings`, { seats: 2 });
    await ps[1].post(`/events/${ev.id}/waitlist`, { seats: 1 });
    const r = await owner.post(`/events/${ev.id}/cancel`, { reason: 'Зал закрыт' });
    expect(r.body).toMatchObject({ status: 'cancelled', seatsTaken: 0, seatsHeld: 0, cancelReason: 'Зал закрыт' });
    expect((await owner.post(`/events/${ev.id}/cancel`, {})).status).toBe(409);
    await tick();
    for (const p of [ps[0], ps[1]]) expect((await feed(p))[0].title).toBe('«Основа» отменено');
    expect((await owner.get(`/orgs/${org.id}/events?filter=cancelled`)).body.items).toHaveLength(1);
  });

  it('отмена события отменяет и записи, отмеченные «пришёл» до начала', async () => {
    const { owner, org, ps } = await group(1);
    const ev = await event(owner, org.id, { ...at(3), closeBeforeMin: 0 });
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    await owner.post(`/bookings/${b.id}/attendance`, { attended: true });
    await owner.post(`/events/${ev.id}/cancel`, { reason: 'Зал закрыт' });
    expect((await owner.get(`/events/${ev.id}/roster`)).body.bookings[0]).toMatchObject({ bookingId: b.id, status: 'cancelled' });
  });

  it('посещения — и до начала (пришёл в зал), и после; прошедшие события завершаются планировщиком', async () => {
    const { owner, org, ps } = await group(1);
    const ev = await event(owner, org.id, { ...at(3), closeBeforeMin: 0 });
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    expect((await owner.post(`/bookings/${b.id}/attendance`, { attended: true })).body).toMatchObject({ status: 'attended' });
    expect((await ps[0].post(`/bookings/${b.id}/attendance`, { attended: true })).status).toBe(403);
    // Отмеченная до начала запись — действующая: игрок её видит и не может записаться второй раз
    expect((await ps[0].get(`/events/${ev.id}`)).body.myBooking).toMatchObject({ id: b.id });
    expect((await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body.code).toBe('already_booked');
    expect((await ps[0].get('/me/bookings')).body.bookings.map((x: { id: string }) => x.id)).toContain(b.id);
    expect(await worker.get(BookingsService).attendance(b.id, owner.userId, false)).toMatchObject({ status: 'no_show' });
    const later = new Date(Date.now() + 6 * 3600_000);
    expect(await worker.get(SchedulerService).tick(later)).toMatchObject({ finished: 1 });
    expect((await owner.get(`/events/${ev.id}`)).body.status).toBe('finished');
  });
});

describe('игрок и каталог', () => {
  it('мои записи и очередь по всем группам; страница группы — ближайшие события', async () => {
    const { owner, org, ps } = await group(2);
    const ev = await event(owner, org.id, { capacity: 2, maxSeatsPerPlayer: 2 });
    await ps[0].post(`/events/${ev.id}/bookings`, { seats: 2 });
    await ps[1].post(`/events/${ev.id}/waitlist`, { seats: 1 });
    const mine = (await ps[0].get('/me/bookings')).body;
    expect(mine.bookings[0]).toMatchObject({ seats: 2, event: { id: ev.id, title: 'Основа' }, org: { slug: org.slug } });
    const theirs = (await ps[1].get('/me/bookings')).body;
    expect(theirs.waitlist[0]).toMatchObject({ status: 'waiting', ahead: 0, event: { id: ev.id } });

    const page = await app.inject({ method: 'GET', url: `/api/v1/clubs/${org.slug}` });
    expect(page.json().events[0]).toMatchObject({ id: ev.id, capacity: 2, taken: 2, waitlist: 1, closed: false, priceKop: 1500 });
    const n = await dbOf(app).$count(notifications);
    expect(n).toBe(0); // outbox ещё не публиковали
  });
});
