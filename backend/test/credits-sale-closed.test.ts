import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { creditPackages, users } from '../src/db/schema';
import { localDate } from '../src/shared/time';
import { createTestApp, dbOf, login, resetDb } from './helpers';

/* Биллинг включён, продажа пакетов закрыта (решение 21.10.2026): публикация без credits — 402,
   доступ — только бесплатный период от админа; покупка — 409 credits_sale_disabled. */

const CLOSED = { CREDITS_SALE_ENABLED: 'false' };

let app: NestFastifyApplication;
beforeAll(async () => {
  app = await createTestApp(CLOSED);
});
afterAll(() => app.close());
beforeEach(() => resetDb(dbOf(app)));

function at(hours: number) {
  const d = new Date(Date.now() + hours * 3600_000);
  d.setUTCMinutes(0, 0, 0);
  return { date: localDate(d, 'Europe/Minsk'), time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) };
}

describe('продажа credits закрыта', () => {
  it('флаг отдаётся фронту; покупка — 409; публикация — 402, пока админ не одобрит бесплатный период', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: `Продажа ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
    const admin = await login(app, 'Админ');
    await dbOf(app).update(users).set({ isAdmin: true }).where(eq(users.id, admin.userId));

    expect((await owner.get('/me')).body).toMatchObject({ billingEnabled: true, creditsSaleEnabled: false });
    expect((await owner.get(`/orgs/${org.id}/billing`)).body).toMatchObject({ billingEnabled: true, creditsSaleEnabled: false });

    const [pkg] = await dbOf(app).select().from(creditPackages).where(eq(creditPackages.active, true));
    if (pkg) {
      const buy = await owner.post(`/orgs/${org.id}/credits/purchase`, { packageId: pkg.id });
      expect(buy.status).toBe(409);
      expect(buy.body.code).toBe('credits_sale_disabled');
    }

    const event = { title: 'Основа', ...at(48), durationMin: 120, capacity: 10, priceKop: 0 };
    expect((await owner.post(`/orgs/${org.id}/events`, event)).body.code).toBe('credits_required');
    expect((await owner.post(`/orgs/${org.id}/trial/request`)).body.kind).toBe('requested');
    expect((await admin.post(`/admin/orgs/${org.id}/trial`, { days: 30 })).status).toBeLessThan(300);
    expect((await owner.post(`/orgs/${org.id}/events`, event)).status).toBe(201);
  });
});
