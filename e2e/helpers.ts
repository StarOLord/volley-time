import { createHmac } from 'node:crypto';
import postgres from 'postgres';
import { expect, request, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { API_URL, BOT_TOKEN, WEB_URL } from './env';

/* Хелперы E2E: пользователи, вход и подготовка данных через API. Подготовку делаем запросами,
   проверяемый сценарий — только через интерфейс. */

let seq = 0;
/** Новый пользователь Telegram на прогон: id не пересекается с сидами (100 000 0xx / 100 000 1xx). */
export function newTgUser(firstName = 'Тест') {
  const id = 900_000_000 + (Date.now() % 1_000_000) * 10 + (seq++ % 10);
  return { id, first_name: firstName, last_name: `E2E${id % 10_000}`, username: `e2e_${id}` };
}
export type TgUser = ReturnType<typeof newTgUser>;

/** API от имени пользователя (dev-вход, Bearer). */
export async function apiAs(user: { id: number; first_name: string; last_name?: string }): Promise<APIRequestContext> {
  const anon = await request.newContext({ baseURL: API_URL });
  const r = await anon.post('/api/v1/auth/dev', { data: { tgId: user.id, firstName: user.first_name, lastName: user.last_name, kind: 'bearer' } });
  if (!r.ok()) throw new Error(`dev-вход ${user.id}: ${r.status()} ${await r.text()}`);
  const { token } = await r.json();
  await anon.dispose();
  return request.newContext({ baseURL: API_URL, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
}

export async function json<T = any>(res: Promise<import('@playwright/test').APIResponse>): Promise<T> {
  const r = await res;
  if (!r.ok()) throw new Error(`${r.url()} → ${r.status()}: ${await r.text()}`);
  return r.status() === 204 ? (undefined as T) : r.json();
}

/** Кабинет: cookie-сессия на домене сайта (как после входа через Telegram Login Widget). */
export async function signInCabinet(context: BrowserContext, user: { id: number; first_name: string; last_name?: string }) {
  const r = await context.request.post(`${WEB_URL}/api/v1/auth/dev`, {
    data: { tgId: user.id, firstName: user.first_name, lastName: user.last_name, kind: 'cookie' },
  });
  if (!r.ok()) throw new Error(`dev-вход в кабинет: ${r.status()} ${await r.text()}`);
}

/** initData Mini App, подписанный токеном тестового бота — так же, как его подписывает Telegram. */
export function signInitData(user: TgUser, startParam?: string): string {
  const fields: Record<string, string> = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: `e2e${user.id}`,
    user: JSON.stringify(user),
    ...(startParam ? { start_param: startParam } : {}),
  };
  const check = Object.keys(fields).sort().map(k => `${k}=${fields[k]}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

/** Открыть Mini App «внутри Telegram»: подменяем telegram-web-app.js на объект WebApp с подписанным initData. */
export async function openMini(page: Page, user: TgUser, path = '/mini', startParam?: string) {
  const initData = signInitData(user, startParam);
  await page.route(/telegram-web-app\.js/, route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.addInitScript(
    ({ initData, startParam }) => {
      const noop = () => undefined;
      const button = { show: noop, hide: noop, onClick: noop, offClick: noop, setText: noop, enable: noop, disable: noop, setParams: noop };
      (window as any).Telegram = {
        WebApp: {
          initData,
          initDataUnsafe: startParam ? { start_param: startParam } : {},
          version: '8.0',
          platform: 'e2e',
          colorScheme: 'light',
          themeParams: {},
          ready: noop,
          expand: noop,
          close: noop,
          setHeaderColor: noop,
          setBackgroundColor: noop,
          setBottomBarColor: noop,
          onEvent: noop,
          offEvent: noop,
          openLink: (url: string) => window.open(url, '_blank'),
          openTelegramLink: noop,
          showAlert: (_: string, cb?: () => void) => cb?.(),
          showConfirm: (_: string, cb?: (ok: boolean) => void) => cb?.(true),
          HapticFeedback: { impactOccurred: noop, notificationOccurred: noop, selectionChanged: noop },
          BackButton: button,
          MainButton: button,
          SecondaryButton: button,
          SettingsButton: button,
        },
      };
    },
    { initData, startParam },
  );
  await page.goto(path);
}

/* ---------- Демо-группа из сидов ---------- */

export interface Demo {
  owner: APIRequestContext;
  orgId: string;
}

/** Владелец демо-группы и её id. */
export async function demoOrg(ownerTgId: number, slug: string): Promise<Demo> {
  const owner = await apiAs({ id: ownerTgId, first_name: 'Иван', last_name: 'Петренко' });
  const me = await json<{ orgs: { id: string; slug: string }[] }>(owner.get('/api/v1/me'));
  const org = me.orgs.find(o => o.slug === slug);
  if (!org) throw new Error(`E2E: у владельца нет группы ${slug} — сиды не применились?`);
  return { owner, orgId: org.id };
}

let dayShift = 0;
/** Дата через N дней в формате YYYY-MM-DD (Минск). Каждое событие — свой день, чтобы не путаться в расписании. */
function futureDate() {
  const d = new Date(Date.now() + (3 + dayShift++) * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Minsk' }).format(d);
}

/** Открытое для записи событие в группе. Название уникально на прогон — по нему тест находит событие в интерфейсе. */
export async function createEvent(demo: Demo, opts: { title?: string; priceKop?: number; capacity?: number } = {}) {
  const title = opts.title ?? `E2E игра ${Date.now() % 100_000}`;
  const r = await json<{ event: { id: string; title: string; startsAt: string; timezone: string } }>(
    demo.owner.post(`/api/v1/orgs/${demo.orgId}/events`, {
      data: { title, date: futureDate(), time: '19:00', durationMin: 120, capacity: opts.capacity ?? 12, priceKop: opts.priceKop ?? 1500, publish: true },
    }),
  );
  return r.event;
}

/** Игрок в составе группы: заявка от его имени и одобрение владельцем. */
export async function addMember(demo: Demo, slug: string, user: TgUser) {
  const player = await apiAs(user);
  await json(player.post(`/api/v1/clubs/${slug}/join`));
  const me = await json<{ user: { id: string } }>(player.get('/api/v1/me'));
  const approve = await demo.owner.post(`/api/v1/orgs/${demo.orgId}/members/${me.user.id}/approve`);
  // В группе со свободным вступлением одобрять нечего
  if (!approve.ok() && approve.status() !== 409) throw new Error(`approve: ${approve.status()} ${await approve.text()}`);
  return { player, userId: me.user.id };
}

/** Mini App игрока: главная → плитка «Расписание» → неделя и день события → карточка события.
 *  Лента листается стрелкой «Следующая неделя», день выбирается по «Пн 30» в ленте. */
export async function openEventFromSchedule(page: Page, event: { title: string; startsAt: string; timezone: string }) {
  const day = (d: Date) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: event.timezone, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' })
        .formatToParts(d)
        .map(x => [x.type, x.value]),
    ) as Record<string, string>;
    const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday);
    return { dow, date: Number(p.day), utc: Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)) };
  };
  const now = day(new Date());
  const at = day(new Date(event.startsAt));
  const weeks = Math.round((at.utc - at.dow * 86_400_000 - (now.utc - now.dow * 86_400_000)) / (7 * 86_400_000));

  await page.getByRole('button', { name: /^(Смотреть все|Расписание)/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Расписание' })).toBeVisible();
  // Название недели в ленте — как в mini/schedule/page.tsx: «Эта неделя», «Следующая неделя», «Через N недели»
  const weekName = (n: number) => (n === 1 ? 'Следующая неделя' : n < 5 ? `Через ${n} недели` : `Через ${n} недель`);
  for (let i = 1; i <= weeks; i++) {
    await page.getByRole('button', { name: 'Следующая неделя' }).click();
    await expect(page.getByText(weekName(i), { exact: true })).toBeVisible();
  }
  const DOW = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  await page.getByRole('button', { name: new RegExp(`^${DOW[at.dow]}\\s*${at.date}$`) }).click();
  await page.getByRole('button', { name: new RegExp(event.title) }).click();
}

/** Кабинет организатора: вход через /login и выбор организации — как это делает человек. */
export async function openCabinet(page: Page, tgId: number, orgName: string) {
  await page.goto('/login');
  await page.getByLabel('Telegram id · локальный вход').fill(String(tgId));
  await page.getByRole('button', { name: 'Войти через Telegram' }).click();
  const pick = page.getByRole('button', { name: new RegExp(orgName) });
  // Одна организация — выбора нет, сразу кабинет
  await Promise.race([pick.waitFor(), page.waitForURL(/\/cabinet/)]);
  if (await pick.isVisible()) await pick.click();
  await page.waitForURL(/\/cabinet/);
}

/** Сдвинуть событие в прошлое (через API нельзя): игра «прошла», запись по ней — долг, если не оплачена. */
export async function moveEventToPast(eventId: string, hoursAgo = 3) {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) throw new Error('E2E: нет E2E_DATABASE_URL — на внешнем стенде сценарий недоступен');
  const sql = postgres(url, { max: 1 });
  try {
    await sql`update events set starts_at = now() - make_interval(hours => ${hoursAgo}) where id = ${eventId}`;
  } finally {
    await sql.end();
  }
}
