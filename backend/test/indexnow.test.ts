import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { IndexNowService } from '../src/modules/indexnow/indexnow.service';
import { createTestApp, dbOf, login, resetDb, testConfig } from './helpers';

/* IndexNow: создание и правка группы каталога → POST в Яндекс со страницей группы и её города.
   Задержка в тестах большая — отправку запускает flush(); таймер проверяется отдельно. */

const ENV = { INDEXNOW_KEY: 'test-indexnow-key-1234', APP_URL: 'https://volleytime.app', INDEXNOW_DELAY_SEC: '3600' };

let app: NestFastifyApplication;
let indexNow: IndexNowService;
let fetchMock: MockInstance<typeof fetch>;
beforeAll(async () => {
  app = await createTestApp(ENV);
  indexNow = app.get(IndexNowService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb(dbOf(app));
  fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 202 }));
});
afterEach(async () => {
  indexNow.onModuleDestroy();
  vi.restoreAllMocks();
});

const sent = () =>
  fetchMock.mock.calls.map(([url, init]) => ({ url, ...(JSON.parse(String(init?.body)) as { host: string; key: string; keyLocation: string; urlList: string[] }) }));

describe('IndexNow', () => {
  it('новая группа каталога: страница группы и города одним запросом после задержки', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Смэш Бобруйск', city: 'г. Бобруйск' })).body;
    expect(fetchMock).not.toHaveBeenCalled();

    await indexNow.flush();
    expect(sent()).toEqual([
      {
        url: 'https://yandex.com/indexnow',
        host: 'volleytime.app',
        key: ENV.INDEXNOW_KEY,
        keyLocation: 'https://volleytime.app/indexnow-key.txt',
        urlList: [`https://volleytime.app/${org.slug}`, 'https://volleytime.app/players/bobruisk'],
      },
    ]);
  });

  it('правки копятся: смена города — старый и новый город в одном запросе', async () => {
    const owner = await login(app);
    const org = (await owner.post('/orgs', { name: 'Пляж', city: 'Минск' })).body;
    await owner.patch(`/orgs/${org.id}`, { city: 'СПб', description: 'Пляжка' });
    await indexNow.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sent()[0].urlList.sort()).toEqual(
      [`https://volleytime.app/${org.slug}`, 'https://volleytime.app/players/minsk', 'https://volleytime.app/players/sankt-peterburg'].sort(),
    );
  });

  it('скрытие из каталога — пинг (страница закрылась), правка скрытой и смена joinMode — нет', async () => {
    const owner = await login(app);
    const org = (await owner.post('/orgs', { name: 'Тихая', city: 'Гомель' })).body;
    await indexNow.flush();
    fetchMock.mockClear();

    await owner.patch(`/orgs/${org.id}/privacy`, { listed: false });
    await indexNow.flush();
    expect(sent()[0].urlList).toEqual([`https://volleytime.app/${org.slug}`, 'https://volleytime.app/players/gomel']);
    fetchMock.mockClear();

    await owner.patch(`/orgs/${org.id}`, { description: 'Только свои' });
    await owner.patch(`/orgs/${org.id}/privacy`, { joinMode: 'approval' });
    await indexNow.flush();
    expect(fetchMock).not.toHaveBeenCalled();

    await owner.patch(`/orgs/${org.id}/privacy`, { listed: true });
    await indexNow.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ошибка сети или ответ 4xx не ломают запрос организатора', async () => {
    const owner = await login(app);
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    const r = await owner.post('/orgs', { name: 'Сеть', city: 'Минск' });
    expect(r.status).toBe(201);
    await expect(indexNow.flush()).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(new Response('bad key', { status: 403 }));
    await owner.patch(`/orgs/${r.body.id}`, { name: 'Сеть 2' });
    await expect(indexNow.flush()).resolves.toBeUndefined();
  });
});

describe('IndexNow: включение и таймер', () => {
  const org = { slug: 'smash', city: 'Минск', listed: true, archivedAt: null, blockedAt: null, catalogHiddenAt: null } as never;

  it('без INDEXNOW_KEY (staging, локально) — выключено', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const svc = new IndexNowService(testConfig({ INDEXNOW_DELAY_SEC: '0' }));
    svc.orgChanged(null, org);
    await svc.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('отправка по таймеру без flush()', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 200 }));
    const svc = new IndexNowService(testConfig({ ...ENV, INDEXNOW_DELAY_SEC: '0' }));
    svc.orgChanged(null, org);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    svc.onModuleDestroy();
  });
});
