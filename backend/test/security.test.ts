import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildOpenApi } from '../src/app.factory';
import { createTestApp, dbOf, login, resetDb } from './helpers';

/* Ревью прав по всему API (BACKEND_PLAN §6): маршруты перечисляются из OpenAPI —
   новый эндпоинт без guard-а ломает этот тест. */

let app: NestFastifyApplication;
let routes: { method: string; path: string }[];
beforeAll(async () => {
  app = await createTestApp();
  await resetDb(dbOf(app));
  const doc = buildOpenApi(app);
  routes = Object.entries(doc.paths).flatMap(([path, ops]) => Object.keys(ops as object).map(method => ({ method: method.toUpperCase(), path })));
});
afterAll(() => app.close());

/** Публичные — без входа. Всё остальное — 401. */
const PUBLIC = [
  'POST /api/v1/auth/telegram/webapp',
  'POST /api/v1/auth/telegram/widget',
  'POST /api/v1/auth/dev',
  'GET /api/v1/clubs',
  'GET /api/v1/clubs/{slug}',
  'POST /api/v1/payments/webhooks/bepaid/{orgId}',
  'GET /health',
];

const UUID = '01900000-0000-7000-8000-000000000001';
const fill = (path: string) => path.replace(/\{(\w+)\}/g, (_, k: string) => (k === 'slug' ? 'some-club' : k === 'code' ? 'abc' : UUID));

describe('права по всему API', () => {
  it('маршрутов много и все перечислены', () => {
    expect(routes.length).toBeGreaterThan(80);
  });

  it('без входа — 401 везде, кроме публичных', async () => {
    const open: string[] = [];
    for (const r of routes) {
      const key = `${r.method} ${r.path}`;
      const res = await app.inject({ method: r.method as 'GET', url: fill(r.path), payload: r.method === 'GET' ? undefined : {} });
      if (PUBLIC.includes(key)) continue;
      if (res.statusCode !== 401) open.push(`${key} → ${res.statusCode}`);
    }
    expect(open).toEqual([]);
  });

  it('чужая организация: маршруты /orgs/{id}/… — 404 (неотличима от несуществующей), /admin — 403', async () => {
    const owner = await login(app, 'Владелец');
    const org = (await owner.post('/orgs', { name: 'Чужая', city: 'Минск' })).body;
    const stranger = await login(app, 'Чужой');
    const leaks: string[] = [];
    for (const r of routes.filter(x => x.path.startsWith('/api/v1/orgs/{id}'))) {
      const url = fill(r.path).replace(UUID, org.id).replace('/api/v1', '');
      const res = await stranger.req(r.method as 'GET', url, r.method === 'GET' ? undefined : {});
      if (res.status !== 404) leaks.push(`${r.method} ${r.path} → ${res.status}`);
    }
    expect(leaks).toEqual([]);
    const admin: string[] = [];
    for (const r of routes.filter(x => x.path.startsWith('/api/v1/admin'))) {
      const res = await stranger.req(r.method as 'GET', fill(r.path).replace('/api/v1', ''), r.method === 'GET' ? undefined : {});
      if (res.status !== 403) admin.push(`${r.method} ${r.path} → ${res.status}`);
    }
    expect(admin).toEqual([]);
  });
});
