import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { verifyInitData } from '../src/shared/telegram-auth';
import { BOT_TOKEN, createTestApp, dbOf, initData, login, resetDb, widgetData } from './helpers';

let app: NestFastifyApplication;
beforeAll(async () => (app = await createTestApp()));
afterAll(() => app.close());
beforeEach(() => resetDb(dbOf(app)));

describe('Telegram initData', () => {
  it('принимает правильную подпись и отвергает подделку и старые данные', () => {
    const data = initData({ id: 42, first_name: 'Ира' });
    expect(verifyInitData(data, BOT_TOKEN)?.id).toBe(42);
    expect(verifyInitData(data, '999:other')).toBeNull();
    expect(verifyInitData(data.replace('42', '43'), BOT_TOKEN)).toBeNull();
    const old = initData({ id: 42, first_name: 'Ира' }, Math.floor(Date.now() / 1000) - 25 * 3600);
    expect(verifyInitData(old, BOT_TOKEN)).toBeNull();
  });

  it('signature (Bot API 8.0) входит в строку проверки hash — как подписывает Telegram', () => {
    // Подпись считается здесь по документации, без кода сервера: все поля, кроме hash, по алфавиту через \n
    const fields = {
      auth_date: String(Math.floor(Date.now() / 1000)),
      query_id: 'AAE',
      signature: 'c2lnbmF0dXJl',
      user: JSON.stringify({ id: 42, first_name: 'Ира' }),
    };
    const check = Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
    const secret = createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const hash = createHmac('sha256', secret).update(check).digest('hex');
    expect(verifyInitData(new URLSearchParams({ ...fields, hash }).toString(), BOT_TOKEN)?.id).toBe(42);
  });
});

describe('auth', () => {
  it('Mini App: initData → Bearer-токен → /me', async () => {
    const c = await login(app, 'Ира', 'ira');
    const me = await c.get('/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ firstName: 'Ира', username: 'ira', isAdmin: false });
    expect(me.body.access).toBe('no-access');
  });

  it('плохая подпись → 401 в едином формате ошибок', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/telegram/webapp', payload: { initData: 'user=%7B%7D&hash=abc&auth_date=1' } });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ code: 'unauthorized' });
  });

  it('Login Widget → httpOnly cookie-сессия; logout её гасит', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/telegram/widget', payload: widgetData({ id: 777, first_name: 'Иван' }) });
    expect(res.statusCode).toBe(200);
    const cookie = res.cookies.find(c => c.name === 'vt_session')!;
    expect(cookie.httpOnly).toBe(true);
    const me = await app.inject({ method: 'GET', url: '/api/v1/me', cookies: { vt_session: cookie.value } });
    expect(me.statusCode).toBe(200);
    await app.inject({ method: 'POST', url: '/api/v1/auth/logout', cookies: { vt_session: cookie.value } });
    const after = await app.inject({ method: 'GET', url: '/api/v1/me', cookies: { vt_session: cookie.value } });
    expect(after.statusCode).toBe(401);
  });

  it('dev-вход не перезаписывает имя существующего пользователя', async () => {
    const { createApiApp } = await import('../src/app.factory');
    const { testConfig } = await import('./helpers');
    const dev = await createApiApp({ ...testConfig(), devLogin: true }, { logger: false });
    await dev.init();
    await dev.getHttpAdapter().getInstance().ready();
    try {
      const call = (firstName: string) =>
        dev.inject({ method: 'POST', url: '/api/v1/auth/dev', payload: { tgId: 4242, firstName, username: 'first_nick', kind: 'bearer' } });
      expect((await call('Иван')).statusCode).toBe(200);
      const second = (await call('Другое имя')).json();
      const me = await dev.inject({ method: 'GET', url: '/api/v1/me', headers: { authorization: `Bearer ${second.token}` } });
      expect(me.json().user).toMatchObject({ firstName: 'Иван', username: 'first_nick' });
    } finally {
      await dev.close();
    }
  });

  it('без входа — 401; dev-вход выключен', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/me' })).statusCode).toBe(401);
    const dev = await app.inject({ method: 'POST', url: '/api/v1/auth/dev', payload: { tgId: 1, firstName: 'X' } });
    expect(dev.statusCode).toBe(404);
  });

  it('валидация тела — 422 с деталями', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/telegram/webapp', payload: {} });
    expect(res.statusCode).toBe(422);
    expect(res.json().details[0].path).toBe('initData');
  });
});
