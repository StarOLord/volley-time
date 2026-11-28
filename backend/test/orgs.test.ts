import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, organizations, reservedSlugs } from '../src/db/schema';
import { localDate } from '../src/shared/time';
import { createTestApp, dbOf, login, resetDb, unlimited } from './helpers';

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

  it('служебные адреса сайта заняты и без записей в reserved_slugs: «Демо» → demo-2, «Pay» → pay-2', async () => {
    await dbOf(app).delete(reservedSlugs);
    const owner = await login(app);
    expect((await owner.post('/orgs', { name: 'Демо', city: 'Минск' })).body.slug).toBe('demo-2');
    expect((await owner.post('/orgs', { name: 'Pay', city: 'Минск' })).body.slug).toBe('pay-2');
  });

  it('миграция 0015 переносит группу со служебного адреса на первый свободный', async () => {
    const owner = await login(app);
    const a = await owner.post('/orgs', { name: 'Демо', city: 'Минск' });
    // Как на prod до исправления: группа заняла /demo, а demo-2 уже занят другой
    await dbOf(app).update(organizations).set({ slug: 'demo' }).where(eq(organizations.id, a.body.id));
    expect((await owner.post('/orgs', { name: 'Демо', city: 'Минск' })).body.slug).toBe('demo-2');

    const file = readFileSync(path.join(__dirname, '../src/db/migrations/0015_reserved_slugs.sql'), 'utf8');
    for (const stmt of file.split('--> statement-breakpoint')) await dbOf(app).execute(sql.raw(stmt));
    const [row] = await dbOf(app).select().from(organizations).where(eq(organizations.id, a.body.id));
    expect(row.slug).toBe('demo-3');
  });

  it('название без букв и цифр — 422', async () => {
    const owner = await login(app);
    const r = await owner.post('/orgs', { name: '!!!', city: 'Минск' });
    expect(r.status).toBe(422);
  });

  it('новая группа без способов оплаты: платная тренировка — 409 payment_methods_required, бесплатная — можно', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Без оплаты', city: 'Минск' }, { 'x-test-raw-org': '1' })).body;
    await unlimited(app, org.id);
    expect((await owner.get(`/orgs/${org.id}/settings`)).body.paymentMethods).toEqual({ cash: false, transfer: false, erip: false, card: false });
    const d = new Date(Date.now() + 3 * 86_400_000);
    const ev = (priceKop: number) => ({ title: 'Основа', date: localDate(d, 'Europe/Minsk'), time: '19:00', durationMin: 90, capacity: 12, priceKop });
    const paid = await owner.post(`/orgs/${org.id}/events`, ev(1500));
    expect(paid.status).toBe(409);
    expect(paid.body).toMatchObject({ code: 'payment_methods_required', message: 'Сначала необходимо настроить способы оплаты' });
    const free = await owner.post(`/orgs/${org.id}/events`, ev(0));
    expect(free.status).toBe(201);
    // Бесплатную нельзя сделать платной, пока способов нет
    expect((await owner.patch(`/events/${free.body.event.id}`, { priceKop: 1000 })).body.code).toBe('payment_methods_required');
    await owner.patch(`/orgs/${org.id}/settings`, { paymentMethods: { cash: true, transfer: false, erip: false, card: false } });
    expect((await owner.post(`/orgs/${org.id}/events`, ev(1500))).status).toBe(201);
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

  it('архив и удаление: нельзя с будущими записями и оплатами на проверке; архив отменяет пустые тренировки и прячет группу', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Закрытие', city: 'Минск' })).body;
    await unlimited(app, org.id);
    const p = await login(app, 'Петя');
    await p.post(`/clubs/${org.slug}/join`);
    const d = new Date(Date.now() + 3 * 86_400_000);
    const body = (title: string) => ({ title, date: localDate(d, 'Europe/Minsk'), time: '19:00', durationMin: 90, capacity: 12, priceKop: 1500 });
    const busy = (await owner.post(`/orgs/${org.id}/events`, body('С записью'))).body.event;
    const empty = (await owner.post(`/orgs/${org.id}/events`, body('Пустая'))).body.event;
    const b = (await p.post(`/events/${busy.id}/bookings`, { seats: 1 })).body;

    expect((await p.post(`/orgs/${org.id}/archive`)).status).toBe(403);
    const blocked = await owner.post(`/orgs/${org.id}/archive`);
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('upcoming_bookings');
    expect((await owner.del(`/orgs/${org.id}`, { confirmSlug: org.slug })).body.code).toBe('upcoming_bookings');

    // Отметил «оплатил» и отменил запись — оплата на проверке всё ещё держит группу
    await p.post(`/bookings/${b.id}/payments`, { method: 'cash' });
    await owner.post(`/events/${busy.id}/cancel`, {});
    expect((await owner.post(`/orgs/${org.id}/archive`)).body.code).toBe('payments_pending');
    const pending = (await owner.get(`/orgs/${org.id}/payments?status=pending`)).body.items ?? [];
    for (const x of pending) await owner.post(`/payments/${x.id}/reject`, { reason: 'Тренировка отменена' });

    expect((await owner.post(`/orgs/${org.id}/archive`)).status).toBe(204);
    expect((await owner.get(`/events/${empty.id}`)).body.status).toBe('cancelled');
    expect((await owner.get('/me')).body.orgs.map((o: { id: string }) => o.id)).not.toContain(org.id);
    expect((await owner.post(`/orgs/${org.id}/archive`)).status).toBe(409);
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
