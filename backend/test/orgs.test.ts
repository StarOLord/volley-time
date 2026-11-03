import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, reservedSlugs } from '../src/db/schema';
import { createTestApp, dbOf, login, resetDb } from './helpers';

let app: NestFastifyApplication;
beforeAll(async () => (app = await createTestApp()));
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb(dbOf(app));
  await dbOf(app).insert(reservedSlugs).values([{ slug: 'cabinet' }, { slug: 'mini' }]);
});

describe('orgs', () => {
  it('создание: транслит-slug, «-2» при занятости, владелец, доступ none, /me видит организацию', async () => {
    const owner = await login(app, 'Иван');
    const a = await owner.post('/orgs', { name: 'СпайкКлуб Гомель', city: 'Гомель' });
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({ slug: 'spaykklub-gomel', role: 'owner', listed: true, joinMode: 'open', timezone: 'Europe/Minsk' });
    expect(a.body.access).toMatchObject({ kind: 'none', credits: 0 });

    const b = await owner.post('/orgs', { name: 'СпайкКлуб  Гомель!', city: 'Гомель' });
    expect(b.body.slug).toBe('spaykklub-gomel-2');
    const reserved = await owner.post('/orgs', { name: 'Cabinet', city: 'Минск' });
    expect(reserved.body.slug).toBe('cabinet-2');

    const me = await owner.get('/me');
    expect(me.body.access).toBe('ok');
    expect(me.body.orgs.map((o: { slug: string }) => o.slug)).toEqual(['spaykklub-gomel', 'spaykklub-gomel-2', 'cabinet-2']);
    const audit = await dbOf(app).select().from(auditLog).where(eq(auditLog.action, 'org.create'));
    expect(audit).toHaveLength(3);
  });

  it('название без букв и цифр — 422', async () => {
    const owner = await login(app);
    const r = await owner.post('/orgs', { name: '!!!', city: 'Минск' });
    expect(r.status).toBe(422);
  });

  it('настройки и приватность: organizer меняет, player — 403, чужой — 404', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Группа', city: 'Минск' })).body;
    const player = await login(app, 'Петя');
    await player.post(`/clubs/${org.slug}/join`);
    const stranger = await login(app, 'Чужой');

    const s = await owner.patch(`/orgs/${org.id}/settings`, { maxSeatsPerPlayer: 3, transferDetails: 'BY00 ...' });
    expect(s.body).toMatchObject({ maxSeatsPerPlayer: 3, cancelCutoffMin: 240, transferDetails: 'BY00 ...' });
    const card = await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: true, transfer: true, erip: false, card: true } });
    expect(card.status).toBe(409);
    expect(card.body.code).toBe('merchant_required');

    const p = await owner.patch(`/orgs/${org.id}/privacy`, { listed: false, joinMode: 'approval' });
    expect(p.body).toEqual({ listed: false, joinMode: 'approval' });

    expect((await player.get(`/orgs/${org.id}`)).status).toBe(200);
    expect((await player.patch(`/orgs/${org.id}/privacy`, { listed: true })).status).toBe(403);
    expect((await stranger.get(`/orgs/${org.id}`)).status).toBe(404);
    expect((await stranger.get(`/orgs/${org.id}/settings`)).status).toBe(404);
  });

  it('передача владения и удаление — только owner, с подтверждением slug', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Передача', city: 'Минск' })).body;
    const p = await login(app, 'Петя');
    await p.post(`/clubs/${org.slug}/join`);

    expect((await p.post(`/orgs/${org.id}/transfer`, { userId: owner.userId })).status).toBe(403);
    expect((await owner.post(`/orgs/${org.id}/transfer`, { userId: p.userId })).status).toBe(204);
    expect((await p.get(`/orgs/${org.id}`)).body.role).toBe('owner');
    expect((await owner.get(`/orgs/${org.id}`)).body.role).toBe('organizer');

    expect((await p.del(`/orgs/${org.id}`, { confirmSlug: 'wrong' })).status).toBe(422);
    expect((await p.del(`/orgs/${org.id}`, { confirmSlug: org.slug })).status).toBe(204);
    expect((await p.get(`/orgs/${org.id}`)).status).toBe(404);
  });

  it('залы: CRUD, удаление — архивом', async () => {
    const owner = await login(app);
    const org = (await owner.post('/orgs', { name: 'Залы', city: 'Минск' })).body;
    const v = await owner.post(`/orgs/${org.id}/venues`, { name: 'Школа №24', address: 'ул. Кропоткина 91', rateKop: 1500 });
    expect(v.status).toBe(201);
    expect((await owner.patch(`/orgs/${org.id}/venues/${v.body.id}`, { rateKop: 2000 })).body.rateKop).toBe(2000);
    expect((await owner.del(`/orgs/${org.id}/venues/${v.body.id}`)).status).toBe(204);
    expect((await owner.get(`/orgs/${org.id}/venues`)).body.items).toEqual([]);
  });
});
