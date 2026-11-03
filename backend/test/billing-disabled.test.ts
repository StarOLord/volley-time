import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq, gt } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { creditOperations, creditPackages, eventSeries, events, orgAccess, users } from '../src/db/schema';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { SchedulerService } from '../src/modules/scheduler/scheduler.service';
import { emit } from '../src/shared/outbox';
import { addDays, localDate } from '../src/shared/time';
import { createTestApp, createTestWorker, dbOf, login, resetDb, type Client } from './helpers';

/* Запуск бесплатно (решение 15.10.2026): BILLING_ENABLED=false — публикация без credits и 402,
   покупка и бесплатный период закрыты, планировщик не делает черновики, «мало credits» не шлётся. */

const OFF = { BILLING_ENABLED: 'false' };

let app: NestFastifyApplication;
let worker: INestApplicationContext;
beforeAll(async () => {
  app = await createTestApp(OFF);
  worker = await createTestWorker(OFF);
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
  const org = (await owner.post('/orgs', { name: `Бесплатно ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  return { owner, org };
}

const newEvent = (owner: Client, orgId: string, over: Record<string, unknown> = {}) =>
  owner.post(`/orgs/${orgId}/events`, { title: 'Основа', ...at(48), durationMin: 120, capacity: 10, priceKop: 0, ...over });
const ops = (orgId: string) => dbOf(app).$count(creditOperations, eq(creditOperations.orgId, orgId));
const feed = async (c: Client) => (await c.get('/me/notifications')).body.items as { template: string; title: string }[];

describe('биллинг выключен', () => {
  it('флаг отдаётся фронту: /me и /orgs/:id/billing → billingEnabled: false', async () => {
    const { owner, org } = await setup();
    expect((await owner.get('/me')).body.billingEnabled).toBe(false);
    expect((await owner.get(`/orgs/${org.id}/billing`)).body).toMatchObject({ billingEnabled: false, balance: 0 });
  });

  it('новая группа без credits и бесплатного периода публикует событие, черновик и серию; ничего не списано', async () => {
    const { owner, org } = await setup();
    const r = await newEvent(owner, org.id);
    expect(r.status).toBe(201);
    expect(r.body.event.status).toBe('open');

    const draft = await newEvent(owner, org.id, { title: 'Черновик', publish: false });
    expect((await owner.post(`/events/${draft.body.event.id}/publish`)).body.status).toBe('open');

    const series = await newEvent(owner, org.id, { title: 'Серия', repeat: { weekdays: [1, 3] } });
    expect(series.status).toBe(201);
    expect(series.body.created).toBeGreaterThan(5);
    expect(await dbOf(app).$count(events, and(eq(events.seriesId, series.body.seriesId), eq(events.status, 'open')))).toBe(series.body.created);

    expect(await ops(org.id)).toBe(0);
    expect((await owner.get(`/orgs/${org.id}/billing`)).body.balance).toBe(0);
  });

  it('покупка пакета и запрос бесплатного периода — 409 billing_disabled', async () => {
    const { owner, org } = await setup();
    const [pkg] = await dbOf(app).select().from(creditPackages).where(eq(creditPackages.active, true));
    if (pkg) expect((await owner.post(`/orgs/${org.id}/credits/purchase`, { packageId: pkg.id })).body.code).toBe('billing_disabled');
    const trial = await owner.post(`/orgs/${org.id}/trial/request`);
    expect(trial.status).toBe(409);
    expect(trial.body.code).toBe('billing_disabled');
  });

  it('планировщик: серия дописывается опубликованной без credits, бесплатный период не заканчивается, «мало credits» не шлётся', async () => {
    const { owner, org } = await setup();
    const s = (await newEvent(owner, org.id, { title: 'Серия', repeat: { weekdays: [2] } })).body;
    const [series] = await dbOf(app).select().from(eventSeries).where(eq(eventSeries.id, s.seriesId));
    const cut = addDays(series.materializedUntil, -21);
    await dbOf(app).update(eventSeries).set({ materializedUntil: cut }).where(eq(eventSeries.id, s.seriesId));
    const far = await dbOf(app)
      .delete(events)
      .where(and(eq(events.seriesId, s.seriesId), gt(events.startsAt, new Date(`${cut}T23:59:59Z`))))
      .returning({ id: events.id });
    expect(far.length).toBeGreaterThanOrEqual(2);
    // Истёкший бесплатный период — при выключенном биллинге не трогаем (бонус — когда биллинг включат)
    await dbOf(app).insert(orgAccess).values({ orgId: org.id, kind: 'trial', trialUntil: new Date(Date.now() - 1000) }).onConflictDoUpdate({
      target: orgAccess.orgId,
      set: { kind: 'trial', trialUntil: new Date(Date.now() - 1000) },
    });

    const r = await worker.get(SchedulerService).tick();
    expect(r.materialized).toBe(far.length);
    expect(r.trialsEnded).toBe(0);
    const recreated = await dbOf(app).select().from(events).where(and(eq(events.seriesId, s.seriesId), gt(events.startsAt, new Date(`${cut}T23:59:59Z`))));
    expect(recreated.every(e => e.status === 'open')).toBe(true);
    expect((await dbOf(app).select().from(orgAccess).where(eq(orgAccess.orgId, org.id)))[0].kind).toBe('trial');
    expect(await ops(org.id)).toBe(0);

    await dbOf(app).transaction(tx => emit(tx, 'CreditsLow', { orgId: org.id, balance: 0 }));
    await worker.get(OutboxProcessor).tick();
    expect((await feed(owner)).map(n => n.template)).not.toEqual(expect.arrayContaining(['credits.low', 'series.drafted', 'trial.ended']));
  });

  it('админ по-прежнему может начислить credits — механика на будущее', async () => {
    const { owner, org } = await setup();
    const admin = await login(app, 'Админ');
    await dbOf(app).update(users).set({ isAdmin: true }).where(eq(users.id, admin.userId));
    expect((await admin.post(`/admin/orgs/${org.id}/credits`, { credits: 5 })).status).toBeLessThan(300);
    expect((await owner.get(`/orgs/${org.id}/billing`)).body.balance).toBe(5);
    await newEvent(owner, org.id);
    expect((await owner.get(`/orgs/${org.id}/billing`)).body.balance).toBe(5);
  });
});
