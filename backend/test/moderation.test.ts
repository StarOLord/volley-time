import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { users } from '../src/db/schema';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { createTestApp, createTestWorker, dbOf, login, resetDb } from './helpers';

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

async function setup() {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Модерация ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  const admin = await login(app, 'Админ');
  await dbOf(app).update(users).set({ isAdmin: true }).where(eq(users.id, admin.userId));
  const player = await login(app, 'Петя');
  return { owner, org, admin, player };
}

const inCatalog = async (slug: string) =>
  ((await app.inject({ method: 'GET', url: '/api/v1/clubs?limit=50' })).json().items as { slug: string }[]).some(c => c.slug === slug);

describe('жалобы на группы (постмодерация каталога)', () => {
  it('жалоба → уведомление админу → «скрыть из каталога» закрывает все жалобы; вернуть в каталог', async () => {
    const { org, admin, player } = await setup();
    const other = await login(app, 'Вася');
    expect(await inCatalog(org.slug)).toBe(true);

    const r = await player.post(`/clubs/${org.slug}/reports`, { reason: 'scam', comment: 'Просят предоплату на карту' });
    expect(r.status).toBe(201);
    expect((await player.post(`/clubs/${org.slug}/reports`, { reason: 'fake' })).body.code).toBe('already_reported');
    await other.post(`/clubs/${org.slug}/reports`, { reason: 'fake' });
    expect((await player.post('/clubs/no-such-club/reports', { reason: 'fake' })).status).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/v1/clubs/${org.slug}/reports`, payload: { reason: 'fake' } })).statusCode).toBe(401);

    await worker.get(OutboxProcessor).tick();
    expect(((await admin.get('/me/notifications')).body.items as { template: string }[]).map(n => n.template)).toContain('club.reported');

    expect((await player.get('/admin/reports')).status).toBe(403);
    const open = (await admin.get('/admin/reports')).body.items;
    expect(open).toHaveLength(2);
    expect(open.find((x: { reason: string }) => x.reason === 'scam')).toMatchObject({ comment: 'Просят предоплату на карту', org: { slug: org.slug, openReports: 2, hidden: false } });

    await admin.post(`/admin/reports/${r.body.id}/resolve`, { decision: 'hidden', reason: 'Проверяем' });
    expect((await admin.get('/admin/reports')).body.items).toHaveLength(0);
    expect(await inCatalog(org.slug)).toBe(false);
    // Страница по ссылке работает
    expect((await app.inject({ method: 'GET', url: `/api/v1/clubs/${org.slug}` })).statusCode).toBe(200);
    const listed = (await admin.get(`/admin/orgs?q=${encodeURIComponent(org.name)}`)).body.items[0];
    expect(listed).toMatchObject({ catalogHidden: { reason: 'Проверяем' }, openReports: 0 });

    await admin.post(`/admin/orgs/${org.id}/catalog`, { hidden: false });
    expect(await inCatalog(org.slug)).toBe(true);
  });

  it('отклонить жалобу — группа остаётся; «заблокировать» — группа недоступна', async () => {
    const { org, admin, player } = await setup();
    const a = (await player.post(`/clubs/${org.slug}/reports`, { reason: 'offensive' })).body;
    await admin.post(`/admin/reports/${a.id}/resolve`, { decision: 'dismissed' });
    expect(await inCatalog(org.slug)).toBe(true);
    expect((await admin.post(`/admin/reports/${a.id}/resolve`, { decision: 'dismissed' })).body.code).toBe('report_closed');

    const b = (await player.post(`/clubs/${org.slug}/reports`, { reason: 'fake' })).body;
    await admin.post(`/admin/reports/${b.id}/resolve`, { decision: 'blocked', reason: 'Фейк' });
    expect(await inCatalog(org.slug)).toBe(false);
    expect((await app.inject({ method: 'GET', url: `/api/v1/clubs/${org.slug}` })).statusCode).toBe(404);
    expect((await admin.get('/admin/reports?status=all')).body.items.map((x: { decision: string }) => x.decision).sort()).toEqual(['blocked', 'dismissed']);
  });
});
