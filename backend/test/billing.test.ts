import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq, gt } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { creditAccounts, creditOperations, eventSeries, events, orgAccess, users } from '../src/db/schema';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { SchedulerService } from '../src/modules/scheduler/scheduler.service';
import { addDays, localDate } from '../src/shared/time';
import { createTestApp, createTestWorker, dbOf, login, resetDb, type Client } from './helpers';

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

function at(hours: number) {
  const d = new Date(Date.now() + hours * 3600_000);
  d.setUTCMinutes(0, 0, 0);
  return { date: localDate(d, 'Europe/Minsk'), time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) };
}

async function setup() {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Биллинг ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  const admin = await login(app, 'Админ');
  await dbOf(app).update(users).set({ isAdmin: true }).where(eq(users.id, admin.userId));
  return { owner, org, admin };
}

const newEvent = (owner: Client, orgId: string, over: Record<string, unknown> = {}) =>
  owner.post(`/orgs/${orgId}/events`, { title: 'Основа', ...at(48), durationMin: 120, capacity: 10, priceKop: 0, ...over });

const balance = async (owner: Client, orgId: string) => (await owner.get(`/orgs/${orgId}/billing`)).body.balance as number;
const tick = () => worker.get(OutboxProcessor).tick();
const feed = async (c: Client) => (await c.get('/me/notifications')).body.items as { template: string; title: string }[];

/** Инвариант: баланс = сумма операций. */
async function assertInvariant(orgId: string) {
  const [acc] = await dbOf(app).select().from(creditAccounts).where(eq(creditAccounts.orgId, orgId));
  const ops = await dbOf(app).select().from(creditOperations).where(eq(creditOperations.orgId, orgId));
  expect(acc.balance).toBe(ops.reduce((s, o) => s + o.delta, 0));
}

describe('credits за публикацию', () => {
  it('нет credits и бесплатного периода → 402; черновик бесплатен; публикация черновика — 402', async () => {
    const { owner, org } = await setup();
    const r = await newEvent(owner, org.id);
    expect(r.status).toBe(402);
    expect(r.body).toMatchObject({ code: 'credits_required', details: { required: 1, balance: 0 } });
    expect(await dbOf(app).$count(events, eq(events.orgId, org.id))).toBe(0);
    const draft = await newEvent(owner, org.id, { publish: false });
    expect(draft.status).toBe(201);
    expect((await owner.post(`/events/${draft.body.event.id}/publish`)).body.code).toBe('credits_required');
  });

  it('списание по 1 за событие, серия платит сразу за все и атомарно; «мало credits»; история', async () => {
    const { owner, org, admin } = await setup();
    await admin.post(`/admin/orgs/${org.id}/credits`, { credits: 5, comment: 'Старт' });
    const e1 = (await newEvent(owner, org.id)).body.event;
    await newEvent(owner, org.id, { title: 'Вторая' });
    expect(await balance(owner, org.id)).toBe(3);

    // Серия на 8 недель — не хватает → 402, ничего не создано и не списано
    const series = await newEvent(owner, org.id, { title: 'Серия', repeat: { weekdays: [1, 3] } });
    expect(series.status).toBe(402);
    expect(series.body.details.required).toBeGreaterThan(3);
    expect(await dbOf(app).$count(events, eq(events.orgId, org.id))).toBe(2);
    expect(await balance(owner, org.id)).toBe(3);

    const b = (await owner.get(`/orgs/${org.id}/billing`)).body;
    expect(b.history.map((h: { kind: string; delta: number }) => `${h.kind}${h.delta}`)).toEqual(['spend-1', 'spend-1', 'grant5']);
    expect(b.history[1].event).toMatchObject({ id: e1.id, title: 'Основа' });
    expect(b.monthSpend).toBe(2);
    expect(b.spend.at(-1).credits).toBe(2);
    expect(b.packages.map((p: { credits: number }) => p.credits)).toEqual([10, 30, 100]);
    await tick();
    expect((await feed(owner))[0].title).toBe('Осталось 3 credits');
    await assertInvariant(org.id);
  });

  it('возврат при отмене: никто не записывался — +1; были записи — нет; повторной отмены нет', async () => {
    const { owner, org, admin } = await setup();
    await admin.post(`/admin/orgs/${org.id}/credits`, { credits: 10 });
    const empty = (await newEvent(owner, org.id)).body.event;
    const booked = (await newEvent(owner, org.id, { title: 'С записями' })).body.event;
    const p = await login(app);
    await p.post(`/clubs/${org.slug}/join`);
    const bk = (await p.post(`/events/${booked.id}/bookings`, { seats: 1 })).body;
    await p.del(`/bookings/${bk.id}`);
    expect(await balance(owner, org.id)).toBe(8);

    await owner.post(`/events/${empty.id}/cancel`, {});
    expect(await balance(owner, org.id)).toBe(9);
    await owner.post(`/events/${booked.id}/cancel`, {});
    expect(await balance(owner, org.id)).toBe(9);
    // Будущие пустые события остановленной серии тоже возвращаются
    const s = (await newEvent(owner, org.id, { title: 'Серия', repeat: { weekdays: [6] } })).body;
    const spent = s.created;
    expect(await balance(owner, org.id)).toBe(9 - spent);
    await owner.post(`/series/${s.seriesId}/stop`);
    expect(await balance(owner, org.id)).toBe(9);
    await assertInvariant(org.id);
  });
});

describe('бесплатный период', () => {
  it('запрос владельцем → админ одобряет → публикация без credits; окончание → бонус', async () => {
    const { owner, org, admin } = await setup();
    const organizer = await login(app, 'Орг');
    await organizer.post(`/clubs/${org.slug}/join`);
    await owner.patch(`/orgs/${org.id}/members/${organizer.userId}/role`, { role: 'organizer' });
    expect((await organizer.post(`/orgs/${org.id}/trial/request`)).status).toBe(403);
    const req = await owner.post(`/orgs/${org.id}/trial/request`);
    expect(req.body).toMatchObject({ kind: 'requested', canRequestTrial: false });
    expect((await owner.post(`/orgs/${org.id}/trial/request`)).body.code).toBe('trial_requested');

    await tick();
    expect((await feed(admin))[0].title).toMatch(/запрашивает бесплатный период/);
    // Не админ — в админку нельзя
    expect((await owner.get('/admin/orgs')).status).toBe(403);
    const list = (await admin.get('/admin/orgs')).body.items;
    expect(list[0]).toMatchObject({ id: org.id, access: { kind: 'requested' }, owner: { name: 'Иван' } });

    const ok = await admin.post(`/admin/orgs/${org.id}/trial`, { days: 30 });
    expect(ok.body).toMatchObject({ kind: 'trial', unlimited: true, daysLeft: 30 });
    expect((await newEvent(owner, org.id)).status).toBe(201);
    expect(await balance(owner, org.id)).toBe(0);
    expect(await dbOf(app).$count(creditOperations, eq(creditOperations.orgId, org.id))).toBe(0);

    // Срок вышел → обычная модель + 5 credits
    await dbOf(app).update(orgAccess).set({ trialUntil: new Date(Date.now() - 1000) }).where(eq(orgAccess.orgId, org.id));
    expect((await worker.get(SchedulerService).tick()).trialsEnded).toBe(1);
    const b = (await owner.get(`/orgs/${org.id}/billing`)).body;
    expect(b).toMatchObject({ balance: 5, access: { kind: 'credits', unlimited: false, canRequestTrial: false } });
    await tick();
    expect((await feed(owner)).map(n => n.title)).toEqual(expect.arrayContaining(['Бесплатный период закончился · +5 credits']));
    await assertInvariant(org.id);

    const audit = (await admin.get(`/admin/audit?orgId=${org.id}&action=admin.`)).body.items;
    expect(audit.map((a: { action: string }) => a.action)).toEqual(['admin.trial_approve']);
  });

  it('отказ: запрос снова доступен', async () => {
    const { owner, org, admin } = await setup();
    await owner.post(`/orgs/${org.id}/trial/request`);
    const no = await admin.post(`/admin/orgs/${org.id}/trial/decline`);
    expect(no.body).toMatchObject({ kind: 'none', canRequestTrial: true });
    await tick();
    expect((await feed(owner))[0].title).toBe('Бесплатный период не одобрен');
  });
});

describe('пакеты credits', () => {
  it('счёт → админ подтверждает → credits на балансе; повтор — 409; отмена счёта группой', async () => {
    const { owner, org, admin } = await setup();
    const packages = (await owner.get(`/orgs/${org.id}/billing`)).body.packages;
    const p30 = packages.find((p: { credits: number }) => p.credits === 30);
    expect(p30).toMatchObject({ priceKop: 8200, perCreditKop: 273, featured: true, badge: 'Популярный' });
    const r = await owner.post(`/orgs/${org.id}/credits/purchase`, { packageId: p30.id });
    expect(r.body.purchase).toMatchObject({ status: 'pending', credits: 30, priceKop: 8200 });
    expect(r.body.purchase.invoiceNumber).toMatch(/^VT-[0-9A-Z]+$/);
    expect((await owner.get(`/orgs/${org.id}/billing`)).body.pendingPurchases).toHaveLength(1);

    const pending = (await admin.get('/admin/credit-purchases')).body.items;
    expect(pending[0]).toMatchObject({ id: r.body.purchase.id, org: { slug: org.slug } });
    expect((await admin.post(`/admin/credit-purchases/${r.body.purchase.id}/confirm`)).body.status).toBe('paid');
    expect((await admin.post(`/admin/credit-purchases/${r.body.purchase.id}/confirm`)).body.code).toBe('not_pending');
    expect(await balance(owner, org.id)).toBe(30);
    await tick();
    expect((await feed(owner))[0].title).toBe('Начислено 30 credits');
    expect((await feed(admin))[0].title).toMatch(/^Счёт VT-/);

    const p10 = packages.find((p: { credits: number }) => p.credits === 10);
    const second = (await owner.post(`/orgs/${org.id}/credits/purchase`, { packageId: p10.id })).body.purchase;
    expect((await owner.post(`/orgs/${org.id}/credits/purchases/${second.id}/cancel`)).body.status).toBe('cancelled');
    expect((await admin.post(`/admin/credit-purchases/${second.id}/confirm`)).body.code).toBe('not_pending');
    await assertInvariant(org.id);
  });
});

describe('планировщик серий без credits', () => {
  it('дописывание серии: оплачивает сколько хватает, остальное — черновики и предупреждение', async () => {
    const { owner, org, admin } = await setup();
    await admin.post(`/admin/orgs/${org.id}/credits`, { credits: 20 });
    const s = (await newEvent(owner, org.id, { title: 'Серия', repeat: { weekdays: [2] } })).body;
    // «Откатываем» горизонт серии на 3 недели назад и удаляем дальние события — планировщик их допишет
    const [series] = await dbOf(app).select().from(eventSeries).where(eq(eventSeries.id, s.seriesId));
    const cut = addDays(series.materializedUntil, -21);
    await dbOf(app).update(eventSeries).set({ materializedUntil: cut }).where(eq(eventSeries.id, s.seriesId));
    const far = await dbOf(app)
      .delete(events)
      .where(and(eq(events.seriesId, s.seriesId), gt(events.startsAt, new Date(`${cut}T23:59:59Z`))))
      .returning({ id: events.id });
    expect(far.length).toBeGreaterThanOrEqual(2);
    await dbOf(app).update(creditAccounts).set({ balance: 1 }).where(eq(creditAccounts.orgId, org.id));

    const r = await worker.get(SchedulerService).tick();
    expect(r.materialized).toBe(far.length);
    const recreated = await dbOf(app).select().from(events).where(and(eq(events.seriesId, s.seriesId), gt(events.startsAt, new Date(`${cut}T23:59:59Z`))));
    expect(recreated.filter(e => e.status === 'open')).toHaveLength(1);
    expect(recreated.filter(e => e.status === 'draft')).toHaveLength(far.length - 1);
    await tick();
    expect((await feed(owner)).map(n => n.title)).toContain(`${far.length - 1} событий серии созданы черновиками — не хватило credits`);
  });
});

describe('блокировки', () => {
  it('пользователь: сессии гаснут, /me — blocked, остальное — 403; разблокировка', async () => {
    const { org, admin } = await setup();
    const p = await login(app, 'Нарушитель', 'bad');
    await p.post(`/clubs/${org.slug}/join`);
    await admin.post(`/admin/users/${p.userId}/block`, { reason: 'Спам' });
    expect((await p.get('/me')).status).toBe(401);
    // Новая сессия (вход снова)
    const [u] = await dbOf(app).select().from(users).where(eq(users.id, p.userId));
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/telegram/webapp',
      payload: { initData: (await import('./helpers')).initData({ id: u.tgId, first_name: 'Нарушитель' }) },
    });
    const token = res.json().token;
    const me = await app.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: `Bearer ${token}` } });
    expect(me.json().access).toBe('blocked');
    const other = await app.inject({ method: 'GET', url: '/api/v1/me/bookings', headers: { authorization: `Bearer ${token}` } });
    expect(other.statusCode).toBe(403);
    expect(other.json().code).toBe('blocked');
    await admin.post(`/admin/users/${p.userId}/unblock`);
    expect((await app.inject({ method: 'GET', url: '/api/v1/me/bookings', headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(200);
    expect((await admin.get(`/admin/users?q=${encodeURIComponent('Нарушитель')}`)).body.items[0]).toMatchObject({ id: p.userId, blockedAt: null });
  });

  it('организация: скрыта из каталога, кабинет — 403 blocked, /me — blocked с причиной', async () => {
    const { owner, org, admin } = await setup();
    await admin.post(`/admin/orgs/${org.id}/block`, { reason: 'Фейковая группа' });
    expect((await app.inject({ method: 'GET', url: `/api/v1/clubs/${org.slug}` })).statusCode).toBe(404);
    expect((await owner.get(`/orgs/${org.id}/settings`)).body.code).toBe('blocked');
    expect((await owner.get('/me')).body).toMatchObject({ access: 'blocked', blocked: { org: org.name, reason: 'Фейковая группа' } });
    // Админ видит и может разблокировать
    expect((await admin.get(`/admin/orgs?blocked=true`)).body.items[0].blocked.reason).toBe('Фейковая группа');
    await admin.post(`/admin/orgs/${org.id}/unblock`);
    expect((await owner.get(`/orgs/${org.id}/settings`)).status).toBe(200);
  });
});
