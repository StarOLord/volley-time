import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { events, ledgerEntries, notificationDeliveries, notifications, payments, subscriptionMovements, subscriptions } from '../src/db/schema';
import { PaymentsService } from '../src/modules/money/payments.service';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { SchedulerService } from '../src/modules/scheduler/scheduler.service';
import { localDate } from '../src/shared/time';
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

function at(hours: number) {
  const d = new Date(Date.now() + hours * 3600_000);
  d.setUTCMinutes(0, 0, 0);
  return { date: localDate(d, 'Europe/Minsk'), time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) };
}

async function group(players = 1) {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Касса ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  await unlimited(app, org.id);
  const ps: Client[] = [];
  for (let i = 0; i < players; i++) {
    const p = await login(app, `Игрок${i + 1}`);
    await p.post(`/clubs/${org.slug}/join`);
    ps.push(p);
  }
  return { owner, org, ps };
}

const event = async (owner: Client, orgId: string, over: Record<string, unknown> = {}) =>
  (await owner.post(`/orgs/${orgId}/events`, { title: 'Основа', ...at(48), durationMin: 120, capacity: 14, priceKop: 1500, maxSeatsPerPlayer: 3, ...over })).body.event;

const plan = async (owner: Client, orgId: string, over: Record<string, unknown> = {}) =>
  (await owner.post(`/orgs/${orgId}/plans`, { kind: 'sessions', sessions: 4, priceKop: 6000, validDays: 30, status: 'sale', ...over })).body;

const tick = () => worker.get(OutboxProcessor).tick();
const feed = async (c: Client) => (await c.get('/me/notifications')).body.items as { template: string; title: string; action: Record<string, unknown> | null }[];

describe('оплата записи наличными и переводом', () => {
  it('«оплатил» переводом → ждёт подтверждения → организатор подтверждает → касса и статус записи', async () => {
    const { owner, org, ps } = await group();
    const ev = await event(owner, org.id);
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    expect(b).toMatchObject({ payStatus: 'pending', amountKop: 1500 });
    expect((await ps[0].get(`/events/${ev.id}`)).body.myBooking).toMatchObject({ dueKop: 1500, paymentPending: false });

    const p = await ps[0].post(`/bookings/${b.id}/payments`, { method: 'transfer' });
    expect(p.body).toMatchObject({ status: 'pending', amountKop: 1500, method: 'transfer', created: true });
    const again = await ps[0].post(`/bookings/${b.id}/payments`, { method: 'transfer' });
    expect(again.body).toMatchObject({ id: p.body.id, created: false });
    expect((await ps[0].get(`/events/${ev.id}`)).body.myBooking.paymentPending).toBe(true);

    const list = (await owner.get(`/orgs/${org.id}/payments`)).body.items;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ user: { name: 'Игрок1' }, event: { id: ev.id, seats: 1 } });
    expect((await ps[0].post(`/payments/${p.body.id}/confirm`)).status).toBe(403);

    const c = await owner.post(`/payments/${p.body.id}/confirm`);
    expect(c.body.status).toBe('succeeded');
    expect((await owner.post(`/payments/${p.body.id}/confirm`)).body.code).toBe('not_pending');
    expect((await ps[0].get(`/events/${ev.id}`)).body.myBooking).toMatchObject({ payStatus: 'paid', dueKop: 0, paymentPending: false });
    expect((await owner.get(`/events/${ev.id}`)).body).toMatchObject({ seatsPaid: 1, seatsPending: 0 });

    const ledger = (await owner.get(`/orgs/${org.id}/ledger`)).body;
    expect(ledger.items[0]).toMatchObject({ kind: 'income', category: 'training_fee', amountKop: 1500, method: 'transfer', paymentId: p.body.id, event: { id: ev.id } });
    expect(ledger.totals).toEqual({ incomeKop: 1500, expenseKop: 0, netKop: 1500 });
    expect(ledger.balanceKop).toBe(1500);

    await tick();
    const of = await feed(owner);
    const pending = of.find(n => n.template === 'payment.pending')!;
    expect(pending.title).toMatch(/^Игрок1 отметил\(а\) оплату 15,00 Br · Основа, /);
    expect(pending.action).toMatchObject({ kind: 'payment.pending', paymentId: p.body.id });
    expect((await feed(ps[0]))[0]).toMatchObject({ template: 'payment.confirmed' });
    // Подтверждение оплаты тренировки — только в ленте, в бот игроку не уходит
    const [confirmed] = await dbOf(app).select().from(notifications).where(eq(notifications.template, 'payment.confirmed'));
    expect(await dbOf(app).select().from(notificationDeliveries).where(eq(notificationDeliveries.notificationId, confirmed.id))).toHaveLength(0);
  });

  it('отклонение с причиной; организатор принимает наличные сам; способ выключен — 409; оплачено — nothing_due', async () => {
    const { owner, org, ps } = await group(2);
    const ev = await event(owner, org.id);
    const b1 = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 2 })).body;
    const p = (await ps[0].post(`/bookings/${b1.id}/payments`, { method: 'cash' })).body;
    expect(p.amountKop).toBe(3000);
    const r = await owner.post(`/payments/${p.id}/reject`, { reason: 'Денег не получил' });
    expect(r.body).toMatchObject({ status: 'failed', rejectReason: 'Денег не получил' });
    expect((await ps[0].get(`/events/${ev.id}`)).body.myBooking).toMatchObject({ payStatus: 'pending', dueKop: 3000 });
    await tick();
    expect((await feed(ps[0]))[0].title).toMatch(/не подтверждена/);

    expect((await ps[0].post(`/bookings/${b1.id}/payments`, { method: 'cash', received: true })).status).toBe(403);
    const got = await owner.post(`/bookings/${b1.id}/payments`, { method: 'cash', received: true });
    expect(got.body).toMatchObject({ status: 'succeeded', amountKop: 3000 });
    expect((await ps[0].post(`/bookings/${b1.id}/payments`, { method: 'cash' })).body.code).toBe('nothing_due');

    await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: false, transfer: true, erip: false, card: false } });
    const b2 = (await ps[1].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    expect((await ps[1].post(`/bookings/${b2.id}/payments`, { method: 'cash' })).body.code).toBe('method_disabled');
    // Чужая запись — 404
    expect((await ps[0].post(`/bookings/${b2.id}/payments`, { method: 'transfer' })).status).toBe(404);
  });

  it('свой ЕРИП организации: реквизиты из ссылки, игрок отмечает «оплатил», организатор подтверждает; отмена события — предоплата', async () => {
    const { owner, org, ps } = await group();
    const link =
      'https://pay.raschet.by/?param=31517-2-131#00020101021132460010by.raschet01074440631101131517-2-13112021233440014by.epos.artpay03053151704012050110603131530393354031695802BY5914LLC%20Level%20Djim6005Gomel630466B5';
    const on = { cash: true, transfer: true, erip: true, card: false };
    expect((await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: on })).body.code).toBe('erip_required');
    const bad = await owner.patch(`/orgs/${org.id}/settings`, { erip: { link: 'https://example.com/pay', account: '', path: '' } });
    expect(bad.status).toBe(422);
    expect(bad.body.details[0].path).toBe('erip.link');
    const s = await owner.patch(`/orgs/${org.id}/settings`, { erip: { link, account: '', path: 'Сервис E-POS\nE-POS оплата товаров и услуг' }, paymentMethods: on });
    expect(s.body.erip).toMatchObject({ account: '31517-2-131', link: expect.stringContaining('pay.raschet.by') });
    // Игроку реквизиты — на странице группы
    expect((await ps[0].get(`/clubs/${org.slug}`)).body.rules.erip).toMatchObject({ account: '31517-2-131', path: expect.stringContaining('E-POS') });

    const ev = await event(owner, org.id);
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    // ЕРИП — только с чеком: без него 409, чужой чек — 422
    expect((await ps[0].post(`/bookings/${b.id}/payments`, { method: 'erip' })).body.code).toBe('receipt_required');
    const upload = (c: Client, bytes = 'чек-ерип') =>
      app.inject({ method: 'POST', url: '/api/v1/me/receipts?type=image/jpeg', headers: { authorization: `Bearer ${c.token}`, 'content-type': 'application/octet-stream' }, payload: Buffer.from(bytes) });
    const theirs = (await upload(owner)).json().receiptKey as string;
    expect((await ps[0].post(`/bookings/${b.id}/payments`, { method: 'erip', receiptKey: theirs })).status).toBe(422);
    const up = await upload(ps[0]);
    expect(up.statusCode).toBe(201);
    const p = (await ps[0].post(`/bookings/${b.id}/payments`, { method: 'erip', receiptKey: up.json().receiptKey })).body;
    expect(p).toMatchObject({ method: 'erip', status: 'pending', online: false, hasReceipt: true });
    // Чек открывает организатор; игроку — нет
    const own = await app.inject({ method: 'GET', url: `/api/v1/payments/${p.id}/receipt`, headers: { authorization: `Bearer ${owner.token}` } });
    expect(own.statusCode).toBe(200);
    expect(own.headers['content-type']).toBe('image/jpeg');
    expect(own.body).toBe('чек-ерип');
    expect((await ps[0].get(`/payments/${p.id}/receipt`)).status).toBe(403);
    expect((await owner.get(`/orgs/${org.id}/payments`)).body.items[0]).toMatchObject({ id: p.id, hasReceipt: true });
    expect((await owner.post(`/payments/${p.id}/confirm`)).body.status).toBe('succeeded');
    // Отмена события: свой ЕРИП организации не возвращается — остаётся предоплатой игрока
    await owner.post(`/events/${ev.id}/cancel`, { reason: 'Зал закрыт' });
    expect((await owner.get(`/orgs/${org.id}/payments?status=refund_due`)).body.items).toEqual([]);
    expect((await owner.get(`/orgs/${org.id}/members`)).body.items.find((m: { userId: string }) => m.userId === ps[0].userId).creditKop).toBe(1500);

    // Убрали реквизиты при включённом ЕРИП — нельзя
    expect((await owner.patch(`/orgs/${org.id}/settings`, { erip: { link: null, account: '', path: '' } })).body.code).toBe('erip_required');
  });

  it('чек, присланный боту: экран оплаты видит его, бот предлагает запись с долгом; ушёл в платёж — отмечен, запись больше не предлагается', async () => {
    const { owner, org, ps } = await group();
    const link =
      'https://pay.raschet.by/?param=31517-2-131#00020101021132460010by.raschet01074440631101131517-2-13112021233440014by.epos.artpay03053151704012050110603131530393354031695802BY5914LLC%20Level%20Djim6005Gomel630466B5';
    await owner.patch(`/orgs/${org.id}/settings`, { erip: { link, account: '', path: '' }, paymentMethods: { cash: true, transfer: true, erip: true, card: false } });
    const ev = await event(owner, org.id);
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const svc = app.get(PaymentsService);

    expect((await ps[0].get('/me/receipts/bot')).body).toEqual({ receipt: null });
    // Бот сохранил чек (фото из «Поделиться» в банке)
    const { receiptKey } = await svc.saveBotReceipt(ps[0].userId, Buffer.from('чек-из-бота'), 'image/jpeg');
    expect((await ps[0].get('/me/receipts/bot')).body.receipt).toMatchObject({ receiptKey, type: 'image/jpeg' });
    // Чужой чек из бота не виден
    expect((await owner.get('/me/receipts/bot')).body.receipt).toBeNull();
    const due = await svc.eripDue(ps[0].userId);
    expect(due).toEqual([expect.objectContaining({ bookingId: b.id, dueKop: ev.priceKop })]);
    expect(due[0].label).toContain(ev.title);

    // Кнопка бота / «Отправить чек» в Mini App — тот же платёж с чеком
    const p = (await ps[0].post(`/bookings/${b.id}/payments`, { method: 'erip', receiptKey })).body;
    expect(p).toMatchObject({ status: 'pending', hasReceipt: true });
    expect((await ps[0].get('/me/receipts/bot')).body.receipt).toMatchObject({ usedAt: expect.any(String), bookingId: b.id });
    // Оплата ждёт подтверждения — в боте запись больше не предлагается
    expect(await svc.eripDue(ps[0].userId)).toEqual([]);
  });

  it('предоплата: оплатил и отменил — организатор видит её у игрока; следующая запись — «Подтвердить» без денег; потраченную не вернуть', async () => {
    const { owner, org, ps } = await group();
    const p = ps[0];
    const credit = async () => (await owner.get(`/orgs/${org.id}/members`)).body.items.find((m: { userId: string }) => m.userId === p.userId).creditKop;
    const ev1 = await event(owner, org.id);
    const b1 = (await p.post(`/events/${ev1.id}/bookings`, { seats: 1 })).body;
    const pay1 = (await p.post(`/bookings/${b1.id}/payments`, { method: 'transfer' })).body;
    await owner.post(`/payments/${pay1.id}/confirm`);
    expect(await credit()).toBe(0);
    await p.del(`/bookings/${b1.id}`);
    expect(await credit()).toBe(1500);

    const ev2 = await event(owner, org.id, { title: 'Игровая' });
    const b2 = (await p.post(`/events/${ev2.id}/bookings`, { seats: 1 })).body;
    expect((await p.get(`/events/${ev2.id}`)).body).toMatchObject({ myBooking: { dueKop: 1500 }, myCreditKop: 1500 });
    const r = (await p.post(`/bookings/${b2.id}/payments/credit`)).body;
    expect(r).toMatchObject({ method: 'balance', status: 'succeeded', amountKop: 1500, dueKop: 0 });
    expect((await p.get(`/events/${ev2.id}`)).body).toMatchObject({ myBooking: { dueKop: 0, payStatus: 'paid' }, myCreditKop: 0 });
    expect(await credit()).toBe(0);
    expect((await p.post(`/bookings/${b2.id}/payments/credit`)).body.code).toBe('nothing_due');
    // Касса: один приход — с исходного платежа
    const ledger = (await owner.get(`/orgs/${org.id}/ledger`)).body.items.filter((e: { kind: string }) => e.kind === 'income');
    expect(ledger).toHaveLength(1);
    expect((await owner.post(`/payments/${pay1.id}/refund`, {})).body.code).toBe('credit_used');
    expect((await owner.post(`/payments/${r.id}/refund`, {})).body.code).toBe('credit_payment');

    // Отменил и вторую — предоплата вернулась; теперь исходный платёж можно вернуть деньгами
    await p.del(`/bookings/${b2.id}`);
    expect(await credit()).toBe(1500);
    expect((await owner.post(`/payments/${pay1.id}/refund`, {})).body.status).toBe('refunded');
    expect(await credit()).toBe(0);
    const ev3 = await event(owner, org.id, { title: 'Третья' });
    const b3 = (await p.post(`/events/${ev3.id}/bookings`, { seats: 1 })).body;
    expect((await p.post(`/bookings/${b3.id}/payments/credit`)).body.code).toBe('no_credit');
  });

  it('предоплата: событие отменил организатор — оплата деньгами ждёт возврата, списание предоплатой возвращается в предоплату', async () => {
    const { owner, org, ps } = await group();
    const p = ps[0];
    const ev1 = await event(owner, org.id);
    const b1 = (await p.post(`/events/${ev1.id}/bookings`, { seats: 1 })).body;
    await owner.post(`/bookings/${b1.id}/payments`, { method: 'cash', received: true });
    await p.del(`/bookings/${b1.id}`);
    const ev2 = await event(owner, org.id, { title: 'Игровая' });
    const b2 = (await p.post(`/events/${ev2.id}/bookings`, { seats: 1 })).body;
    await p.post(`/bookings/${b2.id}/payments/credit`);
    await owner.post(`/events/${ev2.id}/cancel`, { reason: 'Зал закрыт' });
    expect((await owner.get(`/orgs/${org.id}/payments?status=refund_due`)).body.items).toEqual([]);
    const m = (await owner.get(`/orgs/${org.id}/members`)).body.items.find((x: { userId: string }) => x.userId === p.userId);
    expect(m.creditKop).toBe(1500);
  });

  it('параллельное подтверждение одного платежа — один приход в кассе', async () => {
    const { owner, org, ps } = await group();
    const ev = await event(owner, org.id);
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const p = (await ps[0].post(`/bookings/${b.id}/payments`, { method: 'cash' })).body;
    const res = await Promise.all(Array.from({ length: 5 }, () => owner.post(`/payments/${p.id}/confirm`)));
    expect(res.filter(r => r.status === 200)).toHaveLength(1);
    const income = await dbOf(app).select().from(ledgerEntries).where(eq(ledgerEntries.paymentId, p.id));
    expect(income).toHaveLength(1);
  });

  it('возврат: платёж refunded, сторно в кассе, запись «refunded»; повтор — 409', async () => {
    const { owner, org, ps } = await group();
    const ev = await event(owner, org.id);
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const p = (await owner.post(`/bookings/${b.id}/payments`, { method: 'cash', received: true })).body;
    const r = await owner.post(`/payments/${p.id}/refund`, { comment: 'Не смог прийти' });
    expect(r.body.status).toBe('refunded');
    expect((await owner.post(`/payments/${p.id}/refund`, {})).body.code).toBe('not_succeeded');
    const ledger = (await owner.get(`/orgs/${org.id}/ledger`)).body;
    expect(ledger.items.map((e: { amountKop: number }) => e.amountKop).sort()).toEqual([-1500, 1500]);
    expect(ledger.items.find((e: { amountKop: number }) => e.amountKop === 1500).reversed).toBe(true);
    expect(ledger.balanceKop).toBe(0);
    expect((await ps[0].get(`/events/${ev.id}`)).body.myBooking.payStatus).toBe('refunded');
    await tick();
    expect((await feed(ps[0]))[0].template).toBe('payment.refunded');
  });
});

describe('абонементы', () => {
  it('план: название из параметров; безлимит без срока — 422; игрок видит только «в продаже»', async () => {
    const { owner, org, ps } = await group();
    expect(await plan(owner, org.id, { sessions: 8, priceKop: 11000 })).toMatchObject({ name: '8 сессий', perSessionKop: 1375 });
    expect((await owner.post(`/orgs/${org.id}/plans`, { kind: 'unlimited', priceKop: 18000, status: 'sale' })).status).toBe(422);
    const u = await plan(owner, org.id, { kind: 'unlimited', sessions: null, priceKop: 18000, validDays: 30, status: 'draft' });
    expect(u.name).toBe('Безлимит / месяц');
    expect((await owner.patch(`/orgs/${org.id}/plans/${u.id}`, { validDays: 45 })).body.name).toBe('Безлимит / 45 дней');
    expect((await ps[0].get(`/orgs/${org.id}/plans`)).body.items.map((p: { name: string }) => p.name)).toEqual(['8 сессий']);
    expect((await ps[0].post(`/orgs/${org.id}/plans`, { kind: 'sessions', sessions: 4, priceKop: 1 })).status).toBe(403);
  });

  it('покупка → подтверждение → активен; запись списывает сессии, отмена возвращает; осталась 1 — предупреждение', async () => {
    const { owner, org, ps } = await group();
    const pl = await plan(owner, org.id);
    const buy = await ps[0].post(`/orgs/${org.id}/plans/${pl.id}/purchase`, { method: 'transfer' });
    expect(buy.status).toBe(201);
    expect((await ps[0].post(`/orgs/${org.id}/plans/${pl.id}/purchase`, { method: 'transfer' })).body.code).toBe('purchase_pending');

    // Пока оплата не подтверждена — запись не с абонемента
    const ev1 = await event(owner, org.id);
    const pre = (await ps[0].post(`/events/${ev1.id}/bookings`, { seats: 1 })).body;
    expect(pre.payStatus).toBe('pending');
    await ps[0].del(`/bookings/${pre.id}`);

    await owner.post(`/payments/${buy.body.payment.id}/confirm`);
    let mine = (await ps[0].get('/me/subscriptions')).body.items[0];
    expect(mine).toMatchObject({ status: 'active', state: 'active', sessionsLeft: 4, sessionsTotal: 4, name: '4 сессии' });
    expect(new Date(mine.expiresAt).getTime() - Date.now()).toBeGreaterThan(29 * 86_400_000);

    const b1 = (await ps[0].post(`/events/${ev1.id}/bookings`, { seats: 1 })).body;
    expect(b1).toMatchObject({ payStatus: 'subscription', subscriptionId: mine.id });
    expect((await ps[0].get(`/events/${ev1.id}`)).body.myBooking.dueKop).toBe(0);
    const ev2 = await event(owner, org.id, { title: 'Микст' });
    await ps[0].post(`/events/${ev2.id}/bookings`, { seats: 2 });
    mine = (await ps[0].get('/me/subscriptions')).body.items[0];
    expect(mine).toMatchObject({ sessionsLeft: 1, state: 'expiring' });

    // +2 места на абонементной записи — не хватает сессий
    expect((await ps[0].patch(`/bookings/${b1.id}`, { seats: 3 })).body.code).toBe('subscription_insufficient');
    // Отмена — сессия вернулась
    await ps[0].del(`/bookings/${b1.id}`);
    mine = (await ps[0].get('/me/subscriptions')).body.items[0];
    expect(mine.sessionsLeft).toBe(2);
    expect(mine.movements.map((m: { reason: string; delta: number }) => `${m.reason}${m.delta}`)).toEqual(['return1', 'debit-2', 'debit-1', 'purchase4']);

    // Отмена события возвращает сессии всем
    await owner.post(`/events/${ev2.id}/cancel`, {});
    expect((await ps[0].get('/me/subscriptions')).body.items[0].sessionsLeft).toBe(4);

    await tick();
    const titles = (await feed(ps[0])).map(n => n.template);
    // «Осталась одна» — не сразу, а через 2 ч после списания; сессии вернулись — напоминания нет (reminders.test.ts)
    expect(titles).not.toContain('subscription.expiring');
    expect(titles).toContain('payment.confirmed');

    const subs = (await owner.get(`/orgs/${org.id}/subscriptions`)).body;
    expect(subs.kpi).toMatchObject({ active: 1, players: 1, soldThisMonth: 1, revenueThisMonthKop: 6000 });
    expect((await owner.get(`/orgs/${org.id}/plans`)).body.items[0].sold).toBe(1);
  });

  it('безлимит покрывает только запись на одно место; абонементы выключены — не списываются и не продаются', async () => {
    const { owner, org, ps } = await group();
    const u = await plan(owner, org.id, { kind: 'unlimited', sessions: null, validDays: 30, priceKop: 18000 });
    await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: u.id, method: 'cash' });
    const ev = await event(owner, org.id);
    expect((await ps[0].post(`/events/${ev.id}/bookings`, { seats: 2 })).body.payStatus).toBe('pending');
    const ev2 = await event(owner, org.id, { title: 'Ещё' });
    expect((await ps[0].post(`/events/${ev2.id}/bookings`, { seats: 1 })).body.payStatus).toBe('subscription');

    await owner.patch(`/orgs/${org.id}/settings`, { subscriptionsEnabled: false });
    const ev3 = await event(owner, org.id, { title: 'Третья' });
    expect((await ps[0].post(`/events/${ev3.id}/bookings`, { seats: 1 })).body.payStatus).toBe('pending');
    expect((await ps[0].post(`/orgs/${org.id}/plans/${u.id}/purchase`, { method: 'cash' })).body.code).toBe('subscriptions_disabled');
    // Купленные — не трогаются
    expect((await ps[0].get('/me/subscriptions')).body.items[0].status).toBe('active');
  });

  it('записи игрока для окна игрока в кабинете: только его и только этой группы; игроку — нет доступа', async () => {
    const { owner, org, ps } = await group(2);
    const ev = await event(owner, org.id, { title: 'Вечерняя' });
    await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 });
    await ps[1].post(`/events/${ev.id}/bookings`, { seats: 2 });
    const r = await owner.get(`/orgs/${org.id}/members/${ps[0].userId}/bookings`);
    expect(r.status).toBe(200);
    expect(r.body.items).toHaveLength(1);
    expect(r.body.items[0]).toMatchObject({ title: 'Вечерняя', seats: 1, status: 'active', payStatus: 'pending', eventCancelled: false });
    expect((await ps[1].get(`/orgs/${org.id}/members/${ps[0].userId}/bookings`)).status).toBe(403);
  });

  it('начисление без оплаты: абонемент действует сразу, платежа и прихода в кассу нет', async () => {
    const { owner, org, ps } = await group();
    const pl = await plan(owner, org.id);
    const r = await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id });
    expect(r.status).toBe(201);
    expect(r.body.payment).toBeNull();
    expect((await ps[0].get('/me/subscriptions')).body.items[0]).toMatchObject({ id: r.body.subscriptionId, status: 'active' });
    const [p] = await dbOf(app).select().from(payments).where(eq(payments.subscriptionId, r.body.subscriptionId));
    expect(p).toBeUndefined();
  });

  it('истечение по сроку: планировщик → expired, сгоревшие сессии движением, уведомление', async () => {
    const { owner, org, ps } = await group();
    const pl = await plan(owner, org.id);
    const issued = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'cash' })).body;
    await dbOf(app).update(subscriptions).set({ expiresAt: new Date(Date.now() + 2 * 86_400_000) }).where(eq(subscriptions.id, issued.subscriptionId));
    const sch = worker.get(SchedulerService);
    expect((await sch.tick()).subsExpiring).toBe(1);
    expect((await sch.tick()).subsExpiring).toBe(0);
    // Предупреждение публикуется, пока абонемент ещё активен (устаревшее — пропускается)
    await tick();
    expect((await sch.tick(new Date(Date.now() + 3 * 86_400_000))).subsExpired).toBe(1);
    const [sub] = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.id, issued.subscriptionId));
    expect(sub).toMatchObject({ status: 'expired', sessionsLeft: 0 });
    const moves = await dbOf(app).select().from(subscriptionMovements).where(eq(subscriptionMovements.subscriptionId, sub.id));
    expect(moves.find(m => m.reason === 'expire')?.delta).toBe(-4);
    await tick();
    expect((await feed(ps[0])).map(n => n.template)).toEqual(['subscription.expired', 'subscription.expiring', 'payment.confirmed']);
  });

  it('второй абонемент при действующем — в очереди; начинает действовать, когда закончились сессии первого (решение 26.11.2026)', async () => {
    const { owner, org, ps } = await group();
    const pl = await plan(owner, org.id);
    const first = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'cash' })).body.subscriptionId;
    const buy = (await ps[0].post(`/orgs/${org.id}/plans/${pl.id}/purchase`, { method: 'transfer' })).body;
    await owner.post(`/payments/${buy.payment.id}/confirm`);
    const second = buy.subscriptionId;
    type Sub = { id: string; state: string; sessionsLeft: number; startsAt: string | null; expiresAt: string | null };
    const byId = async () => Object.fromEntries(((await ps[0].get('/me/subscriptions')).body.items as Sub[]).map(s => [s.id, s]));
    let subs = await byId();
    expect(subs[first]).toMatchObject({ state: 'active', sessionsLeft: 4 });
    expect(subs[second]).toMatchObject({ state: 'queued', sessionsLeft: 4, startsAt: null, expiresAt: null });

    // Списания — с первого; последняя сессия первого — второй начинает действовать
    const e1 = await event(owner, org.id);
    const e2 = await event(owner, org.id, { title: 'Микст' });
    expect((await ps[0].post(`/events/${e1.id}/bookings`, { seats: 3 })).body.subscriptionId).toBe(first);
    expect((await byId())[second].state).toBe('queued');
    const b2 = (await ps[0].post(`/events/${e2.id}/bookings`, { seats: 1 })).body;
    expect(b2.subscriptionId).toBe(first);
    subs = await byId();
    expect(subs[first].sessionsLeft).toBe(0);
    expect(subs[second]).toMatchObject({ state: 'active', sessionsLeft: 4 });
    expect(new Date(subs[second].expiresAt!).getTime() - Date.now()).toBeGreaterThan(29 * 86_400_000);

    // Следующая запись — со второго; отмена записи на первом возвращает сессию первому
    const e3 = await event(owner, org.id, { title: 'Третья' });
    expect((await ps[0].post(`/events/${e3.id}/bookings`, { seats: 1 })).body.subscriptionId).toBe(second);
    await ps[0].del(`/bookings/${b2.id}`);
    subs = await byId();
    expect([subs[first].sessionsLeft, subs[second].sessionsLeft]).toEqual([1, 3]);

    await tick();
    const notes = await feed(ps[0]);
    expect(notes.map(n => n.template)).toContain('subscription.activated');
    expect(notes.filter(n => n.template === 'payment.confirmed').map(n => n.title)).toHaveLength(2);
  });

  it('очередь: первый истёк по сроку — второй начинает действовать; запись на игру после срока первого — со второго', async () => {
    const { owner, org, ps } = await group();
    const pl = await plan(owner, org.id);
    const first = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'cash' })).body.subscriptionId;
    const second = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'cash' })).body.subscriptionId;
    // Первый заканчивается через 2 дня; игра через 3 дня — уже после него
    await dbOf(app).update(subscriptions).set({ expiresAt: new Date(Date.now() + 2 * 86_400_000) }).where(eq(subscriptions.id, first));
    const late = await event(owner, org.id, at(72));
    const b = (await ps[0].post(`/events/${late.id}/bookings`, { seats: 1 })).body;
    expect(b).toMatchObject({ payStatus: 'subscription', subscriptionId: second });
    let [s2] = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.id, second));
    expect(s2).toMatchObject({ status: 'queued', sessionsLeft: 3, startsAt: null });

    const when = new Date(Date.now() + 2.5 * 86_400_000);
    expect((await worker.get(SchedulerService).tick(when)).subsExpired).toBe(1);
    [s2] = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.id, second));
    expect(s2).toMatchObject({ status: 'active', sessionsLeft: 3, startsAt: when });
    expect(s2.expiresAt!.getTime()).toBe(when.getTime() + 30 * 86_400_000);

    // Организатор видит оба
    expect((await owner.get(`/orgs/${org.id}/subscriptions?state=all`)).body.items).toHaveLength(2);
  });

  it('возврат действующего — начинает действовать следующий; возврат очередного — просто аннулируется', async () => {
    const { owner, org, ps } = await group();
    const pl = await plan(owner, org.id);
    const a = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'transfer' })).body;
    const b = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'transfer' })).body;
    const c = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'transfer' })).body;
    await owner.post(`/payments/${c.payment.id}/refund`, {});
    await owner.post(`/payments/${a.payment.id}/refund`, {});
    const rows = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.userId, ps[0].userId));
    const st = Object.fromEntries(rows.map(r => [r.id, r.status]));
    expect([st[a.subscriptionId], st[b.subscriptionId], st[c.subscriptionId]]).toEqual(['cancelled', 'active', 'cancelled']);
  });

  it('возврат абонемента аннулирует его', async () => {
    const { owner, org, ps } = await group();
    const pl = await plan(owner, org.id);
    const issued = (await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'transfer' })).body;
    await owner.post(`/payments/${issued.payment.id}/refund`, {});
    const [sub] = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.id, issued.subscriptionId));
    expect(sub).toMatchObject({ status: 'cancelled', sessionsLeft: 0 });
    expect((await ps[0].get('/me/subscriptions')).body.items).toHaveLength(0);
  });
});

describe('касса', () => {
  it('ручные записи, проверка категории, сторно; приход от оплаты — только возвратом', async () => {
    const { owner, org, ps } = await group();
    const rent = await owner.post(`/orgs/${org.id}/ledger`, { kind: 'expense', category: 'rent', amountKop: 4200, method: 'transfer', comment: 'Школа №24' });
    expect(rent.status).toBe(201);
    expect((await owner.post(`/orgs/${org.id}/ledger`, { kind: 'income', category: 'rent', amountKop: 100 })).status).toBe(422);
    expect((await ps[0].post(`/orgs/${org.id}/ledger`, { kind: 'expense', category: 'rent', amountKop: 100 })).status).toBe(403);
    const rev = await owner.post(`/ledger/${rent.body.id}/reverse`, { comment: 'Ошибся залом' });
    expect(rev.body.amountKop).toBe(-4200);
    expect((await owner.post(`/ledger/${rent.body.id}/reverse`, {})).body.code).toBe('already_reversed');
    expect((await owner.post(`/ledger/${rev.body.id}/reverse`, {})).body.code).toBe('is_reversal');

    const ev = await event(owner, org.id);
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const p = (await owner.post(`/bookings/${b.id}/payments`, { method: 'cash', received: true })).body;
    const income = (await owner.get(`/orgs/${org.id}/ledger?view=in`)).body.items[0];
    expect(income.paymentId).toBe(p.id);
    expect((await owner.post(`/ledger/${income.id}/reverse`, {})).body).toMatchObject({ code: 'use_refund', details: { paymentId: p.id } });

    const cats = (await owner.get(`/orgs/${org.id}/ledger?view=categories`)).body.groups;
    expect(cats.map((g: { key: string }) => g.key).sort()).toEqual(['rent', 'training_fee']);
    const players = (await owner.get(`/orgs/${org.id}/ledger?view=players`)).body.groups;
    expect(players).toEqual([expect.objectContaining({ label: 'Игрок1', incomeKop: 1500 })]);
  });

  it('сводка: баланс, неделя, долги по начавшимся событиям, ждущие платежи', async () => {
    const { owner, org, ps } = await group(2);
    const ev = await event(owner, org.id);
    const b1 = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    await ps[1].post(`/events/${ev.id}/bookings`, { seats: 2 });
    await ps[0].post(`/bookings/${b1.id}/payments`, { method: 'transfer' });
    await owner.post(`/orgs/${org.id}/ledger`, { kind: 'expense', category: 'balls', amountKop: 2800, method: 'cash' });
    // Событие «уже началось»
    await dbOf(app).update(events).set({ startsAt: new Date(Date.now() - 3600_000) }).where(eq(events.id, ev.id));
    const s = (await owner.get(`/orgs/${org.id}/ledger/summary`)).body;
    expect(s).toMatchObject({ balanceKop: -2800, debtsKop: 4500, debtors: 2, pendingPayments: 1, currency: 'BYN' });
    expect(s.weeks).toHaveLength(4);
    expect(s.week).toMatchObject({ incomeKop: 0, expenseKop: 2800, netKop: -2800 });
  });
});

describe('отмена события, неявка и долг (решения продукта 15.10.2026)', () => {
  it('отмена события организатором: наличные и перевод не возвращаются — остаются предоплатой игроков (решение 26.11.2026)', async () => {
    const { owner, org, ps } = await group(2);
    const ev = await event(owner, org.id);
    const b1 = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const b2 = (await ps[1].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    await owner.post(`/bookings/${b1.id}/payments`, { method: 'transfer', received: true });
    // Второй отметил «оплатил», организатор подтвердил уже после отмены — тоже в предоплату
    const late = (await ps[1].post(`/bookings/${b2.id}/payments`, { method: 'cash' })).body;
    const credit = async () =>
      Object.fromEntries((await owner.get(`/orgs/${org.id}/members`)).body.items.map((m: { userId: string; creditKop: number }) => [m.userId, m.creditKop]));

    await owner.post(`/events/${ev.id}/cancel`, { reason: 'Зал закрыт' });
    expect((await owner.get(`/orgs/${org.id}/payments?status=refund_due`)).body.items).toEqual([]);
    expect(await credit()).toMatchObject({ [ps[0].userId]: 1500, [ps[1].userId]: 0 });
    await owner.post(`/payments/${late.id}/confirm`);
    expect((await owner.get(`/orgs/${org.id}/payments?status=refund_due`)).body.items).toEqual([]);
    expect(await credit()).toMatchObject({ [ps[0].userId]: 1500, [ps[1].userId]: 1500 });
    // Деньги остались в кассе: сторно нет
    const ledger = await dbOf(app).select().from(ledgerEntries).where(eq(ledgerEntries.orgId, org.id));
    expect(ledger.filter(e => e.reversesId)).toEqual([]);

    // Следующая тренировка — «Подтвердить» без денег
    const ev2 = await event(owner, org.id, { title: 'Перенос' });
    const nb = (await ps[0].post(`/events/${ev2.id}/bookings`, { seats: 1 })).body;
    expect((await ps[0].post(`/bookings/${nb.id}/payments/credit`)).body).toMatchObject({ method: 'balance', dueKop: 0 });
  });

  it('неявка = игра сыграна: сессия абонемента не возвращается, неоплаченная игра — долг', async () => {
    const { owner, org, ps } = await group(1);
    const pl = await plan(owner, org.id);
    await owner.post(`/orgs/${org.id}/subscriptions`, { userId: ps[0].userId, planId: pl.id, method: 'cash' });
    const ev = await event(owner, org.id);
    const b = (await ps[0].post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    expect(b.payStatus).toBe('subscription');
    await dbOf(app).update(events).set({ startsAt: new Date(Date.now() - 3 * 3600_000) }).where(eq(events.id, ev.id));
    expect((await owner.post(`/bookings/${b.id}/attendance`, { attended: false })).body.status).toBe('no_show');
    const [sub] = await dbOf(app).select().from(subscriptions).where(eq(subscriptions.userId, ps[0].userId));
    expect(sub.sessionsLeft).toBe(3);
  });

  it('неоплаченная прошедшая игра закрывает запись в группе, пока игрок не отметит оплату', async () => {
    const { owner, org, ps } = await group(1);
    const past = await event(owner, org.id, { title: 'Прошлая' });
    const b = (await ps[0].post(`/events/${past.id}/bookings`, { seats: 1 })).body;
    await dbOf(app).update(events).set({ startsAt: new Date(Date.now() - 3 * 3600_000) }).where(eq(events.id, past.id));
    await owner.post(`/bookings/${b.id}/attendance`, { attended: false }); // неявка — всё равно долг

    const next = await event(owner, org.id, { title: 'Следующая', ...at(72) });
    const r = await ps[0].post(`/events/${next.id}/bookings`, { seats: 1 });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('unpaid_games');
    expect(r.body.details.games).toMatchObject([{ bookingId: b.id, eventId: past.id, title: 'Прошлая', dueKop: 1500 }]);
    expect((await ps[0].get('/me/unpaid')).body.games).toHaveLength(1);
    expect((await ps[0].post(`/events/${next.id}/waitlist`, { seats: 1 })).body.code).toBe('unpaid_games');

    // Отметил «оплатил» — ждёт подтверждения организатора, записываться уже можно
    await ps[0].post(`/bookings/${b.id}/payments`, { method: 'transfer' });
    expect((await ps[0].get('/me/unpaid')).body.games).toHaveLength(0);
    expect((await ps[0].post(`/events/${next.id}/bookings`, { seats: 1 })).status).toBe(201);
  });
});
