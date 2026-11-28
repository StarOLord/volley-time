import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'drizzle-orm';
import { inject } from 'vitest';
import { NestFactory } from '@nestjs/core';
import { createApiApp } from '../src/app.factory';
import { WorkerModule } from '../src/app.module';
import { loadConfig, type AppConfig } from '../src/config/config';
import { DB, type Db } from '../src/db/db';
import { orgAccess } from '../src/db/schema';
import { eq } from 'drizzle-orm';
import { sign, webAppSecret, widgetSecret } from '../src/shared/telegram-auth';

export const BOT_TOKEN = '123456:test-token';

/** Тестовый конфиг. Биллинг по умолчанию включён — тесты credits проверяют механику; выключенный — billing.test.ts. */
export function testConfig(env: Record<string, string> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: inject('dbUrl'),
    REDIS_URL: inject('redisUrl'),
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TELEGRAM_BOT_USERNAME: 'test_bot',
    TELEGRAM_DRY_RUN: 'true',
    APP_SECRET: 'test-secret-test-secret-test-secret',
    AUTH_DEV_LOGIN: 'false',
    LOG_LEVEL: 'silent',
    BILLING_ENABLED: 'true',
    CREDITS_SALE_ENABLED: 'true',
    ...env,
  });
}

export async function createTestApp(env: Record<string, string> = {}) {
  const app = await createApiApp(testConfig(env), { logger: false });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

/** Контекст воркера (outbox, доставка уведомлений) — как main.worker.ts, без запуска очередей. */
export async function createTestWorker(env: Record<string, string> = {}) {
  return NestFactory.createApplicationContext(WorkerModule.forRoot(testConfig(env)), { logger: false });
}

export const dbOf = (app: NestFastifyApplication) => app.get<Db>(DB);

/** Бесплатный период на 90 дней — чтобы тесты, не про credits, публиковали события без баланса. */
export async function unlimited(app: NestFastifyApplication, orgId: string) {
  await dbOf(app).update(orgAccess).set({ kind: 'trial', trialUntil: new Date(Date.now() + 90 * 86_400_000) }).where(eq(orgAccess.orgId, orgId));
}

export async function resetDb(db: Db) {
  await db.execute(sql`truncate users, organizations, sessions, outbox, audit_log, idempotency_keys, reserved_slugs, sport_dictionaries, credit_purchases cascade`);
}

/** initData Mini App, подписанный тестовым токеном бота — как от Telegram. */
export function initData(user: { id: number; first_name: string; username?: string; last_name?: string }, authDate = Math.floor(Date.now() / 1000)) {
  const fields: Record<string, string> = { auth_date: String(authDate), query_id: 'AAE', user: JSON.stringify(user) };
  return new URLSearchParams({ ...fields, hash: sign(fields, webAppSecret(BOT_TOKEN)) }).toString();
}

export function widgetData(user: { id: number; first_name: string; username?: string }, authDate = Math.floor(Date.now() / 1000)) {
  const fields: Record<string, string> = { id: String(user.id), first_name: user.first_name, auth_date: String(authDate) };
  if (user.username) fields.username = user.username;
  return { ...fields, hash: sign(fields, widgetSecret(BOT_TOKEN)) };
}

export class Client {
  constructor(
    private readonly app: NestFastifyApplication,
    readonly token: string,
    readonly userId: string,
  ) {}

  async req<T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await this.app.inject({
      method,
      url: `/api/v1${url}`,
      headers: { authorization: `Bearer ${this.token}`, ...headers },
      ...(body !== undefined ? { payload: body as object } : {}),
    });
    return { status: res.statusCode, body: (res.body ? res.json() : undefined) as T, headers: res.headers };
  }
  get = <T = any>(url: string) => this.req<T>('GET', url);
  /** Новая группа не принимает оплату (все способы выключены). В тестах после POST /orgs включаем наличные и перевод —
   *  как у настроенной группы; тест без способов передаёт `{ 'x-test-raw-org': '1' }`. */
  post = async <T = any>(url: string, body?: unknown, headers?: Record<string, string>) => {
    const raw = headers?.['x-test-raw-org'];
    const res = await this.req<T>('POST', url, body ?? {}, headers);
    if (url === '/orgs' && res.status === 201 && !raw) {
      await this.req('PATCH', `/orgs/${(res.body as { id: string }).id}/settings`, { paymentMethods: { cash: true, transfer: true, erip: false, card: false } });
    }
    return res;
  };
  patch = <T = any>(url: string, body: unknown) => this.req<T>('PATCH', url, body);
  del = <T = any>(url: string, body?: unknown) => this.req<T>('DELETE', url, body);
}

let nextTgId = 500_000;
/** Войти как новый пользователь Telegram через Mini App. */
export async function login(app: NestFastifyApplication, firstName = 'Игрок', username?: string) {
  const tgId = nextTgId++;
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/telegram/webapp',
    payload: { initData: initData({ id: tgId, first_name: firstName, username }) },
  });
  if (res.statusCode !== 200) throw new Error(`login failed: ${res.statusCode} ${res.body}`);
  const { token, userId } = res.json();
  return new Client(app, token, userId);
}
