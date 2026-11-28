import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../src/db/seed';
import { createTestApp, dbOf, login, resetDb } from './helpers';

let app: NestFastifyApplication;
beforeAll(async () => {
  app = await createTestApp();
  await resetDb(dbOf(app));
  await seed(dbOf(app));
});
afterAll(() => app.close());

const get = async (url: string) => {
  const r = await app.inject({ method: 'GET', url: `/api/v1${url}` });
  return { status: r.statusCode, body: r.json(), headers: r.headers };
};

describe('catalog (сиды демо)', () => {
  it('сиды идемпотентны', async () => {
    const r = await seed(dbOf(app));
    expect(r).toEqual({ orgs: 10, vtActive: 16 });
  });

  it('только listed, без входа, с кэшем и счётчиками городов', async () => {
    const r = await get('/clubs?limit=50');
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('public, max-age=60');
    const slugs = r.body.items.map((c: { slug: string }) => c.slug);
    expect(slugs).toContain('vt-minsk');
    expect(slugs).not.toContain('pvt-volley');
    expect(r.body.cities[0]).toEqual({ city: 'Минск', count: 4 });
    const vt = r.body.items.find((c: { slug: string }) => c.slug === 'vt-minsk');
    expect(vt.players).toBe(15);
    // uuid организации — по нему считается цвет монограммы, как в кабинете и Mini App
    expect(vt.id).toMatch(/^[0-9a-f-]{36}$/);
    // Ближайшая игра из сидов — одним запросом, с ценой и заполненностью
    expect(vt.nextEvent).toMatchObject({ priceKop: expect.any(Number), capacity: expect.any(Number) });
    expect(new Date(vt.nextEvent.startsAt).getTime()).toBeGreaterThan(Date.now());
    expect(vt.nextEvent.startsAt).toMatch(/Z$/);
    expect(r.body.items.find((c: { slug: string }) => c.slug === 'smash-gomel').nextEvent).toBeNull();
  });

  it('фильтры и курсорная пагинация', async () => {
    expect((await get('/clubs?city=Гомель')).body.items.map((c: { slug: string }) => c.slug)).toEqual(['smash-gomel']);
    expect((await get('/clubs?q=пляж')).body.items.map((c: { slug: string }) => c.slug)).toEqual(['pesok-brest']);
    const open = (await get('/clubs?open=true&limit=50')).body.items;
    expect(open.every((c: { joinMode: string }) => c.joinMode === 'open')).toBe(true);
    const p1 = await get('/clubs?limit=3');
    const p2 = await get(`/clubs?limit=3&cursor=${p1.body.nextCursor}`);
    expect(p2.body.items).toHaveLength(3);
    expect(p2.body.items[0].slug).not.toBe(p1.body.items[2].slug);
  });

  it('страница группы: и для скрытой по ссылке; ссылки бота; myStatus для вошедшего', async () => {
    const hidden = await get('/clubs/pvt-volley');
    expect(hidden.status).toBe(200);
    expect(hidden.body.listed).toBe(false);
    const vt = await get('/clubs/vt-minsk');
    expect(vt.body).toMatchObject({ joinMode: 'approval', organizer: { name: 'Иван Петренко', tg: 'ivan_petrenko' }, myStatus: null });
    expect(vt.body.venues).toHaveLength(3);
    expect(vt.body.links.join).toBe('https://t.me/test_bot?start=join_vt-minsk');

    const p = await login(app);
    await p.post('/clubs/vt-minsk/join');
    expect((await p.get('/clubs/vt-minsk')).body.myStatus).toBe('requested');
    expect((await get('/clubs/nope')).status).toBe(404);
  });
});
