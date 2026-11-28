import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bookings, events, notificationDeliveries, notifications, subscriptions } from '../src/db/schema';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { SchedulerService } from '../src/modules/scheduler/scheduler.service';
import { localDate } from '../src/shared/time';
import { createTestApp, createTestWorker, dbOf, login, resetDb, unlimited, type Client } from './helpers';

/* Напоминания игрокам (решение 27.11.2026): «осталась одна тренировка в абонементе» — через 2 ч после списания
   предпоследней, если следующего абонемента нет; «тренировка не оплачена» — через сутки после начала, один раз.
   Группа включает и выключает их в «Настройки → Уведомления» (по умолчанию включены): выключенное — только лента. */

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

const H = 3600_000;

function at(hours: number) {
  const d = new Date(Date.now() + hours * H);
  d.setUTCMinutes(0, 0, 0);
  return { date: localDate(d, 'Europe/Minsk'), time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) };
}

async function group() {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Напоминания ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  await unlimited(app, org.id);
  const p = await login(app, 'Игрок');
  await p.post(`/clubs/${org.slug}/join`);
  return { owner, org, p };
}

const event = async (owner: Client, orgId: string, over: Record<string, unknown> = {}) =>
  (await owner.post(`/orgs/${orgId}/events`, { title: 'Основа', ...at(48), durationMin: 120, capacity: 14, priceKop: 1500, maxSeatsPerPlayer: 3, ...over })).body.event;

const plan = async (owner: Client, orgId: string) =>
  (await owner.post(`/orgs/${orgId}/plans`, { kind: 'sessions', sessions: 4, priceKop: 6000, validDays: 30, status: 'sale' })).body;

const issue = async (owner: Client, orgId: string, userId: string, planId: string) =>
  (await owner.post(`/orgs/${orgId}/subscriptions`, { userId, planId, method: 'cash' })).body.subscriptionId as string;

const sch = () => worker.get(SchedulerService);
const tick = () => worker.get(OutboxProcessor).tick();
const mine = async (userId: string, template: string) =>
  (await dbOf(app).select().from(notifications).where(eq(notifications.userId, userId))).filter(n => n.template === template);
/** Заголовок в ленте игрока (рендер шаблона — на чтении ленты). */
const titleIn = async (c: Client, template: string) =>
  ((await c.get('/me/notifications')).body.items as { template: string; title: string }[]).find(n => n.template === template)?.title;
const toBot = async (notificationId: string) => (await dbOf(app).select().from(notificationDeliveries).where(eq(notificationDeliveries.notificationId, notificationId))).length > 0;

describe('«осталась одна тренировка в абонементе»', () => {
  it('через 2 ч после списания предпоследней — один раз, в ленту и в бот', async () => {
    const { owner, org, p } = await group();
    const subId = await issue(owner, org.id, p.userId, (await plan(owner, org.id)).id);
    const ev = await event(owner, org.id);
    await p.post(`/events/${ev.id}/bookings`, { seats: 3 });

    const [sub] = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.id, subId));
    expect(sub.sessionsLeft).toBe(1);
    expect(sub.sessionsRemindAt!.getTime() - Date.now()).toBeGreaterThan(1.9 * H);

    // Сразу — ничего
    expect(await sch().lastSessionReminders(new Date())).toBe(0);
    await tick();
    expect(await mine(p.userId, 'subscription.expiring')).toHaveLength(0);

    // Через 2 ч — напоминание, повторно — нет
    const later = new Date(Date.now() + 2 * H + 60_000);
    expect(await sch().lastSessionReminders(later)).toBe(1);
    expect(await sch().lastSessionReminders(later)).toBe(0);
    await tick();
    const [n] = await mine(p.userId, 'subscription.expiring');
    expect(await titleIn(p, 'subscription.expiring')).toContain('осталась 1');
    expect(await toBot(n.id)).toBe(true);
  });

  it('есть следующий абонемент в очереди — не напоминаем', async () => {
    const { owner, org, p } = await group();
    const pl = await plan(owner, org.id);
    await issue(owner, org.id, p.userId, pl.id);
    await issue(owner, org.id, p.userId, pl.id); // в очереди
    const ev = await event(owner, org.id);
    await p.post(`/events/${ev.id}/bookings`, { seats: 3 });
    expect(await sch().lastSessionReminders(new Date(Date.now() + 3 * H))).toBe(0);
    await tick();
    expect(await mine(p.userId, 'subscription.expiring')).toHaveLength(0);
  });

  it('сессия вернулась до срока (отмена записи) — напоминание снимается', async () => {
    const { owner, org, p } = await group();
    const subId = await issue(owner, org.id, p.userId, (await plan(owner, org.id)).id);
    const ev = await event(owner, org.id);
    const b = (await p.post(`/events/${ev.id}/bookings`, { seats: 3 })).body;
    await p.del(`/bookings/${b.id}`);
    const [sub] = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.id, subId));
    expect(sub).toMatchObject({ sessionsLeft: 4, sessionsRemindAt: null });
    expect(await sch().lastSessionReminders(new Date(Date.now() + 3 * H))).toBe(0);
  });

  it('группа выключила (notify.subLastSession) — только лента, без бота', async () => {
    const { owner, org, p } = await group();
    const s = await owner.patch(`/orgs/${org.id}/settings`, { notify: { subLastSession: false } });
    expect(s.body.notify).toMatchObject({ subLastSession: false, debtReminder: true });
    await issue(owner, org.id, p.userId, (await plan(owner, org.id)).id);
    const ev = await event(owner, org.id);
    await p.post(`/events/${ev.id}/bookings`, { seats: 3 });
    expect(await sch().lastSessionReminders(new Date(Date.now() + 3 * H))).toBe(1);
    await tick();
    const [n] = await mine(p.userId, 'subscription.expiring');
    expect(n).toBeDefined();
    expect(await toBot(n.id)).toBe(false);
  });
});

describe('«тренировка не оплачена»', () => {
  /** Запись на тренировку, которая началась `hoursAgo` часов назад, без оплаты. */
  async function debt(hoursAgo: number) {
    const g = await group();
    const ev = await event(g.owner, g.org.id);
    const b = (await g.p.post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const startsAt = new Date(Date.now() - hoursAgo * H);
    await dbOf(app).update(events).set({ startsAt }).where(eq(events.id, ev.id));
    return { ...g, ev, b };
  }

  it('через сутки после начала — один раз, в ленту и в бот', async () => {
    const { p, b } = await debt(25);
    expect(await sch().debtReminders()).toBe(1);
    expect(await sch().debtReminders()).toBe(0);
    await tick();
    const [n] = await mine(p.userId, 'booking.debt');
    expect(await titleIn(p, 'booking.debt')).toBe('Не оплачена тренировка «Основа»');
    expect(n.action).toMatchObject({ kind: 'open.club' });
    expect(await toBot(n.id)).toBe(true);
    const [row] = await dbOf(app).select().from(bookings).where(eq(bookings.id, b.id));
    expect(row.debtRemindedAt).not.toBeNull();
  });

  it('меньше суток, игрок отметил оплату или давний долг — не напоминаем', async () => {
    expect((await debt(20), await sch().debtReminders())).toBe(0);

    const marked = await debt(25);
    await marked.p.post(`/bookings/${marked.b.id}/payments`, { method: 'transfer' });
    expect(await sch().debtReminders()).toBe(0);

    await debt(9 * 24);
    expect(await sch().debtReminders()).toBe(0);
  });

  it('группа выключила (notify.debtReminder) — только лента, без бота', async () => {
    const { owner, org, p } = await debt(25);
    await owner.patch(`/orgs/${org.id}/settings`, { notify: { debtReminder: false } });
    expect(await sch().debtReminders()).toBe(1);
    await tick();
    const [n] = await mine(p.userId, 'booking.debt');
    expect(await toBot(n.id)).toBe(false);
  });
});
