import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditLog, users } from '../src/db/schema';
import { createTestApp, dbOf, login, resetDb } from './helpers';

/* Админка за Cloudflare Access: JWT из заголовка / cookie проверяется по ключам команды;
   вход админа в чужую организацию — только с Access и с записью admin.org_access в журнал. */

const TEAM = 'volley-test.cloudflareaccess.com';
const AUD = 'aud-tag-1';
const KID = 'kid-1';

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });

function jwt(claims: Record<string, unknown> = {}, key: KeyObject = pair.privateKey, kid = KID) {
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const body = `${b64({ alg: 'RS256', kid, typ: 'JWT' })}.${b64({ iss: `https://${TEAM}`, aud: [AUD], email: 'admin@volleytime.app', iat: now, exp: now + 600, ...claims })}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}

const realFetch = globalThis.fetch;
beforeAll(() => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === `https://${TEAM}/cdn-cgi/access/certs`) {
      return Response.json({ keys: [{ ...pair.publicKey.export({ format: 'jwk' }), kid: KID, alg: 'RS256', use: 'sig' }] });
    }
    return realFetch(input, init);
  });
});
afterAll(() => vi.restoreAllMocks());

async function setup(app: NestFastifyApplication) {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Доступ ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  const admin = await login(app, 'Админ');
  await dbOf(app).update(users).set({ isAdmin: true }).where(eq(users.id, admin.userId));
  return { owner, org, admin };
}

const accessLog = (app: NestFastifyApplication, orgId: string) =>
  dbOf(app)
    .select({ data: auditLog.data, actorId: auditLog.actorId })
    .from(auditLog)
    .where(and(eq(auditLog.orgId, orgId), eq(auditLog.action, 'admin.org_access')));

describe('Cloudflare Access включён', () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    app = await createTestApp({ CF_ACCESS_TEAM_DOMAIN: TEAM, CF_ACCESS_AUD: `other, ${AUD}` });
  });
  afterAll(() => app.close());
  beforeEach(() => resetDb(dbOf(app)));

  it('/admin/* — только с валидным JWT Access', async () => {
    const { owner, admin } = await setup(app);
    const no = await admin.get('/admin/orgs');
    expect(no.status).toBe(403);
    expect(no.body.code).toBe('admin_access_required');

    expect((await admin.req('GET', '/admin/orgs', undefined, { 'cf-access-jwt-assertion': jwt() })).status).toBe(200);
    expect((await admin.req('GET', '/admin/orgs', undefined, { cookie: `CF_Authorization=${jwt()}` })).status).toBe(200);

    for (const bad of [
      jwt({ aud: ['чужое'] }),
      jwt({ iss: 'https://evil.cloudflareaccess.com' }),
      jwt({ exp: Math.floor(Date.now() / 1000) - 3600 }),
      jwt({}, stranger.privateKey),
      jwt({}, pair.privateKey, 'kid-unknown'),
      'not-a-jwt',
    ]) {
      expect((await admin.req('GET', '/admin/orgs', undefined, { 'cf-access-jwt-assertion': bad })).status).toBe(403);
    }

    // JWT Access не делает админом: is_admin по-прежнему нужен
    expect((await owner.req('GET', '/admin/orgs', undefined, { 'cf-access-jwt-assertion': jwt() })).body.code).toBe('forbidden');
  });

  it('чужая организация: без Access админ — как посторонний, с Access — владелец и запись в журнале', async () => {
    const { org, admin } = await setup(app);
    expect((await admin.get(`/orgs/${org.id}`)).status).toBe(404);
    expect(await accessLog(app, org.id)).toHaveLength(0);

    const ok = await admin.req('GET', `/orgs/${org.id}`, undefined, { 'cf-access-jwt-assertion': jwt() });
    expect(ok.status).toBe(200);
    const log = await accessLog(app, org.id);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actorId: admin.userId, data: { method: 'GET', route: '/api/v1/orgs/:id', email: 'admin@volleytime.app' } });
  });
});

describe('Cloudflare Access выключен', () => {
  let app: NestFastifyApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(() => app.close());
  beforeEach(() => resetDb(dbOf(app)));

  it('админка работает по is_admin', async () => {
    const { admin } = await setup(app);
    expect((await admin.get('/admin/orgs')).status).toBe(200);
  });

  it('вход в чужую организацию пишется в журнал: просмотр — раз в час, изменение — каждый раз', async () => {
    const { owner, org, admin } = await setup(app);
    expect((await admin.get(`/orgs/${org.id}`)).status).toBe(200);
    expect((await admin.get(`/orgs/${org.id}`)).status).toBe(200);
    expect((await admin.patch(`/orgs/${org.id}`, { city: 'Гродно' })).status).toBe(200);
    expect((await admin.patch(`/orgs/${org.id}`, { city: 'Брест' })).status).toBe(200);

    const log = await accessLog(app, org.id);
    expect(log.map(l => l.data.method).sort()).toEqual(['GET', 'PATCH', 'PATCH']);
    expect(log[0].data).not.toHaveProperty('email');

    // Участник своей организации журнал не пополняет
    await owner.get(`/orgs/${org.id}`);
    expect(await accessLog(app, org.id)).toHaveLength(3);
  });
});
