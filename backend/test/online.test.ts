import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import { createSign, generateKeyPairSync } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ledgerEntries, orgMerchants, payments, paymentWebhooks } from '../src/db/schema';
import { FakeProvider } from '../src/modules/online/fake.provider';
import { OnlineService } from '../src/modules/online/online.service';
import { PAYMENT_PROVIDER } from '../src/modules/online/provider';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { localDate } from '../src/shared/time';
import { createTestApp, createTestWorker, dbOf, login, resetDb, unlimited, type Client } from './helpers';

let app: NestFastifyApplication;
let worker: INestApplicationContext;
let fake: FakeProvider;
beforeAll(async () => {
  app = await createTestApp();
  worker = await createTestWorker();
  fake = app.get<FakeProvider>(PAYMENT_PROVIDER);
});
afterAll(async () => {
  await worker.close();
  await app.close();
});
beforeEach(() => resetDb(dbOf(app)));

const SHOP = { shopId: '361', secretKey: 'b8647b68898b084b836474ed8d61ffe117c9a01168d867f24953b776ddcb134d' };
const basic = (s = SHOP) => `Basic ${Buffer.from(`${s.shopId}:${s.secretKey}`).toString('base64')}`;

function at(hours: number) {
  const d = new Date(Date.now() + hours * 3600_000);
  d.setUTCMinutes(0, 0, 0);
  return { date: localDate(d, 'Europe/Minsk'), time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) };
}

/** Группа с подключённым мерчантом и включённой картой, игрок записан на платное событие. */
async function setup(opts: { publicKey?: string } = {}) {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Онлайн ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  await unlimited(app, org.id);
  const m = await owner.req('PUT', `/orgs/${org.id}/merchant`, { ...SHOP, eripServiceNo: '12345', testMode: true, publicKey: opts.publicKey ?? null });
  expect(m.status).toBe(200);
  await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: true, transfer: true, card: true, erip: false } });
  const player = await login(app, 'Петя');
  await player.post(`/clubs/${org.slug}/join`);
  const ev = (await owner.post(`/orgs/${org.id}/events`, { title: 'Основа', ...at(48), durationMin: 120, capacity: 10, priceKop: 1500 })).body.event;
  const booking = (await player.post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
  return { owner, org, player, ev, booking };
}

function webhook(orgId: string, tx: Record<string, unknown>, headers: Record<string, string> = { authorization: basic() }, raw?: string) {
  const payload = raw ?? JSON.stringify({ transaction: tx });
  return app.inject({ method: 'POST', url: `/api/v1/payments/webhooks/bepaid/${orgId}`, headers: { 'content-type': 'application/json', ...headers }, payload });
}

const paid = (paymentId: string, over: Record<string, unknown> = {}) => ({ uid: `uid-${paymentId.slice(0, 8)}`, tracking_id: paymentId, type: 'payment', status: 'successful', amount: 1500, currency: 'BYN', ...over });
const tick = () => worker.get(OutboxProcessor).tick();
const feed = async (c: Client) => (await c.get('/me/notifications')).body.items as { template: string; title: string }[];

describe('мерчант', () => {
  it('подключает только владелец; ключи проверяются; секрет хранится зашифрованным; онлайн-способы — только с мерчантом', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Мерчант', city: 'Минск' })).body;
    expect((await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: true, transfer: true, card: true, erip: false } })).body.code).toBe('merchant_required');
    const p = await login(app);
    await p.post(`/clubs/${org.slug}/join`);
    expect((await p.req('PUT', `/orgs/${org.id}/merchant`, { ...SHOP })).status).toBe(403);
    const bad = await owner.req('PUT', `/orgs/${org.id}/merchant`, { shopId: '1', secretKey: 'wrong-key', testMode: true });
    expect(bad.status).toBe(422);
    expect(bad.body.message).toBe('bePaid не принял Shop ID и секретный ключ');
    const ok = await owner.req('PUT', `/orgs/${org.id}/merchant`, { ...SHOP });
    expect(ok.body).toMatchObject({ connected: true, shopId: '361', testMode: true, eripAvailable: false });
    expect(JSON.stringify(ok.body)).not.toContain(SHOP.secretKey);
    expect(ok.body.notificationUrl).toMatch(new RegExp(`/api/v1/payments/webhooks/bepaid/${org.id}$`));
    const [row] = await dbOf(app).select().from(orgMerchants).where(eq(orgMerchants.orgId, org.id));
    expect(row.secretKeyEnc).not.toContain(SHOP.secretKey);
    expect((await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: true, transfer: true, card: true, erip: true } })).body.code).toBe('erip_required');
    expect((await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: true, transfer: true, card: true, erip: false } })).status).toBe(200);
    // Отключение выключает онлайн-способы
    await owner.del(`/orgs/${org.id}/merchant`);
    expect((await owner.get(`/orgs/${org.id}/settings`)).body.paymentMethods.card).toBe(false);
  });
});

describe('оплата картой', () => {
  it('ссылка на оплату → webhook successful → оплачено, касса; повтор webhook-а ничего не задваивает', async () => {
    const { owner, org, player, ev, booking } = await setup();
    const c = await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' });
    expect(c.status).toBe(201);
    expect(c.body).toMatchObject({ status: 'created', method: 'card', amountKop: 1500, eripAccount: null });
    expect(c.body.redirectUrl).toContain(`tracking_id=${c.body.id}`);
    const again = await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' });
    expect(again.body).toMatchObject({ id: c.body.id, redirectUrl: c.body.redirectUrl });
    expect((await owner.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).status).toBe(404);

    // Подлинность: без Basic / с чужими ключами — 401
    expect((await webhook(org.id, paid(c.body.id), {})).statusCode).toBe(401);
    expect((await webhook(org.id, paid(c.body.id), { authorization: basic({ shopId: '361', secretKey: 'nope' }) })).statusCode).toBe(401);

    const r = await webhook(org.id, paid(c.body.id));
    expect(r.statusCode).toBe(200);
    expect(r.json().result).toBe('succeeded');
    expect((await webhook(org.id, paid(c.body.id))).json().result).toBe('duplicate');

    const st = (await player.get(`/payments/${c.body.id}`)).body;
    expect(st).toMatchObject({ status: 'succeeded', redirectUrl: null, test: true });
    expect((await player.get(`/events/${ev.id}`)).body.myBooking).toMatchObject({ payStatus: 'paid', dueKop: 0 });
    const income = await dbOf(app).select().from(ledgerEntries).where(eq(ledgerEntries.paymentId, c.body.id));
    expect(income).toHaveLength(1);
    expect(income[0]).toMatchObject({ method: 'card', amountKop: 1500, createdBy: null });
    await tick();
    expect((await feed(player))[0].template).toBe('payment.confirmed');
    // Оплачено — новой ссылки нет
    expect((await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body.code).toBe('nothing_due');
  });

  it('сумма не совпала — платёж не засчитывается; отказ банка → failed, уведомление, новая попытка', async () => {
    const { org, player, booking } = await setup();
    const c = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    expect((await webhook(org.id, paid(c.id, { amount: 100 }))).json().result).toBe('amount_mismatch');
    expect((await player.get(`/payments/${c.id}`)).body.status).toBe('created');

    expect((await webhook(org.id, paid(c.id, { uid: 'u-fail', status: 'failed' }))).json().result).toBe('failed');
    expect((await player.get(`/payments/${c.id}`)).body.status).toBe('failed');
    await tick();
    expect((await feed(player))[0]).toMatchObject({ template: 'payment.failed', title: expect.stringMatching(/^Оплата 15,00 Br не прошла/) });
    const retry = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    expect(retry.id).not.toBe(c.id);
  });

  it('подпись Content-Signature: с публичным ключом магазина неверная подпись — 401', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pub = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const { org, player, booking } = await setup({ publicKey: pub });
    const c = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    const raw = JSON.stringify({ transaction: paid(c.id) });
    const sig = createSign('RSA-SHA256').update(raw).sign(privateKey, 'base64');
    expect((await webhook(org.id, {}, { authorization: basic(), 'content-signature': 'AAAA' }, raw)).statusCode).toBe(401);
    // Подпись считается по сырому телу: другое форматирование того же JSON — уже не то
    const reformatted = JSON.stringify(JSON.parse(raw), null, 2);
    expect((await webhook(org.id, {}, { authorization: basic(), 'content-signature': sig }, reformatted)).statusCode).toBe(401);
    expect((await webhook(org.id, {}, { authorization: basic(), 'content-signature': sig }, raw)).json().result).toBe('succeeded');
  });
});

describe('сверка, брошенные платежи', () => {
  it('ЕРИП через bePaid не принимается; webhook потерялся — сверка находит оплату у провайдера', async () => {
    const { org, player, booking } = await setup();
    expect((await player.post(`/bookings/${booking.id}/payments/online`, { method: 'erip' })).status).toBe(422);
    const c = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    expect(c.eripAccount).toBeNull();
    // Сверка идёт в воркере — у него свой экземпляр провайдера
    const wfake = worker.get<FakeProvider>(PAYMENT_PROVIDER);
    wfake.setResult(c.id, { status: 'successful', amountKop: 1500 });
    const online = worker.get(OnlineService);
    expect(await online.reconcile(new Date(Date.now() + 6 * 60_000))).toBe(1);
    expect((await player.get(`/payments/${c.id}`)).body.status).toBe('succeeded');
    // Тот же результат webhook-ом позже — дубликат по uid:status
    const tx = wfake.results.get(c.id)![0];
    expect((await webhook(org.id, { uid: tx.uid, tracking_id: c.id, type: 'payment', status: 'successful', amount: 1500, currency: 'BYN' })).json().result).toBe('duplicate');
  });

  it('без результата 3 дня — брошен (failed); поздняя оплата всё равно засчитывается', async () => {
    const { org, player, booking } = await setup();
    const c = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    const online = worker.get(OnlineService);
    expect(await online.reconcile(new Date(Date.now() + 4 * 86_400_000))).toBe(1);
    expect((await player.get(`/payments/${c.id}`)).body).toMatchObject({ status: 'failed', rejectReason: 'abandoned' });
    expect((await webhook(org.id, paid(c.id))).json().result).toBe('succeeded');
    expect((await player.get(`/payments/${c.id}`)).body.status).toBe('succeeded');
  });
});

describe('возвраты онлайн', () => {
  it('организатор возвращает: сначала у провайдера, потом сторно; провайдер отказал — 502, платёж не тронут', async () => {
    const { owner, org, player, booking } = await setup();
    const c = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    await webhook(org.id, paid(c.id, { uid: 'uid-refund-me' }));

    fake.failNextRefund = true;
    const bad = await owner.post(`/payments/${c.id}/refund`, { comment: 'Отмена' });
    expect(bad.status).toBe(502);
    expect(bad.body.code).toBe('provider_error');
    expect((await player.get(`/payments/${c.id}`)).body.status).toBe('succeeded');

    const ok = await owner.post(`/payments/${c.id}/refund`, { comment: 'Отмена' });
    expect(ok.body.status).toBe('refunded');
    expect(fake.refunds.at(-1)).toMatchObject({ uid: 'uid-refund-me', amountKop: 1500 });
    const ledger = await dbOf(app).select().from(ledgerEntries).where(eq(ledgerEntries.orgId, org.id));
    expect(ledger.map(e => e.amountKop).sort()).toEqual([-1500, 1500]);
  });

  it('возврат из кабинета bePaid (webhook refund) — локальный возврат без повторного вызова провайдера', async () => {
    const { org, player, booking } = await setup();
    const c = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    await webhook(org.id, paid(c.id, { uid: 'uid-parent' }));
    const before = fake.refunds.length;
    const r = await webhook(org.id, { uid: 'uid-r1', parent_uid: 'uid-parent', type: 'refund', status: 'successful', amount: 1500, currency: 'BYN' });
    expect(r.json().result).toBe('refunded');
    expect(fake.refunds.length).toBe(before);
    expect((await player.get(`/payments/${c.id}`)).body.status).toBe('refunded');
    const hooks = await dbOf(app).select().from(paymentWebhooks).where(eq(paymentWebhooks.orgId, org.id));
    expect(hooks.map(h => h.result).sort()).toEqual(['refunded', 'succeeded']);
  });
});

describe('абонемент онлайн', () => {
  it('покупка картой → webhook → абонемент активен; способ выключен — 409', async () => {
    const { owner, org, player } = await setup();
    const plan = (await owner.post(`/orgs/${org.id}/plans`, { kind: 'sessions', sessions: 4, priceKop: 6000, validDays: 30, status: 'sale' })).body;
    const c = (await player.post(`/orgs/${org.id}/plans/${plan.id}/purchase/online`, { method: 'card' })).body;
    expect(c).toMatchObject({ purpose: 'subscription', amountKop: 6000, status: 'created' });
    expect((await player.post(`/orgs/${org.id}/plans/${plan.id}/purchase/online`, { method: 'card' })).body.id).toBe(c.id);
    await webhook(org.id, paid(c.id, { amount: 6000 }));
    expect((await player.get('/me/subscriptions')).body.items[0]).toMatchObject({ status: 'active', sessionsLeft: 4 });

    await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: true, transfer: true, card: false, erip: false } });
    const plan2 = (await owner.post(`/orgs/${org.id}/plans`, { kind: 'sessions', sessions: 8, priceKop: 11000, validDays: 45, status: 'sale' })).body;
    expect((await player.post(`/orgs/${org.id}/plans/${plan2.id}/purchase/online`, { method: 'card' })).body.code).toBe('method_disabled');
    const all = await dbOf(app).select().from(payments).where(eq(payments.orgId, org.id));
    expect(all.filter(p => p.status === 'succeeded')).toHaveLength(1);
  });
});

describe('отмена события организатором (решение №3)', () => {
  it('онлайн-оплата возвращается автоматически; не вышло у bePaid — остаётся задачей «Вернуть»', async () => {
    const { owner, org, player, ev, booking } = await setup();
    const c = (await player.post(`/bookings/${booking.id}/payments/online`, { method: 'card' })).body;
    await webhook(org.id, paid(c.id, { uid: 'uid-auto' }));
    expect((await owner.post(`/events/${ev.id}/cancel`, { reason: 'Зал закрыт' })).status).toBe(201);
    expect((await player.get(`/payments/${c.id}`)).body.status).toBe('refunded');
    expect(fake.refunds.at(-1)).toMatchObject({ uid: 'uid-auto', amountKop: 1500 });
    expect((await owner.get(`/orgs/${org.id}/payments?status=refund_due`)).body.items).toHaveLength(0);

    // Второй игрок: bePaid отказал — платёж в задачах, организатор возвращает вручную
    const p2 = await login(app, 'Вася');
    await p2.post(`/clubs/${org.slug}/join`);
    const ev2 = (await owner.post(`/orgs/${org.id}/events`, { title: 'Вторая', ...at(72), durationMin: 120, capacity: 10, priceKop: 1500 })).body.event;
    const b2 = (await p2.post(`/events/${ev2.id}/bookings`, { seats: 1 })).body;
    const c2 = (await p2.post(`/bookings/${b2.id}/payments/online`, { method: 'card' })).body;
    await webhook(org.id, paid(c2.id, { uid: 'uid-fail' }));
    fake.failNextRefund = true;
    await owner.post(`/events/${ev2.id}/cancel`, { reason: null });
    const due = (await owner.get(`/orgs/${org.id}/payments?status=refund_due`)).body.items;
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ id: c2.id, status: 'succeeded', refundDueAt: expect.any(String) });
    expect((await owner.post(`/payments/${c2.id}/refund`, { comment: 'Событие отменено' })).body.status).toBe('refunded');
    expect((await owner.get(`/orgs/${org.id}/payments?status=refund_due`)).body.items).toHaveLength(0);
  });
});
