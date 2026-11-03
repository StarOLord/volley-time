/* ============================================================
   Вход в веб-кабинет — только через Telegram (решение продукта: email/OTP нет).
   Telegram Login Widget → POST /api/v1/auth/telegram/widget → cookie-сессия vt_session;
   дальше GET /api/v1/me решает экран: выбор организации, «добро пожаловать» (новичок), «ваши группы» (игрок),
   «заблокировано». Пришёл с лендинга организатора (?intent=organizer) без своих организаций — сразу создание организации.
   Локально без Telegram — POST /api/v1/auth/dev (NEXT_PUBLIC_DEV_LOGIN_TG_ID, на бэкенде AUTH_DEV_LOGIN=true).
   ============================================================ */
import type { Schemas } from '@volley/api-client';
import { api, unwrap } from '../_lib/api/client';
import { canManage, fetchMe, type Me } from '../_lib/api/me';
import { supportLink } from '../_lib/support';

/** Ссылки. */
export const AUTH_LINKS = {
  /** Кабинет организатора. */
  cabinet: '/cabinet',
  /** Создание организации в кабинете — когда своя организация уже есть (кабинет без организаций уводит на вход). */
  createOrg: '/cabinet/organizations/new',
  /** Каталог групп — для игрока, который ищет, где поиграть. */
  players: '/players',
  /** Telegram-бот @volleytime_bot (и Mini App в нём). */
  bot: 'https://t.me/volleytime_bot',
  /** Поддержка платформы — в боте (web/app/_lib/support.ts). */
  support: supportLink('login'),
  /** Поддержка с экрана «заблокировано»: в обращении видно, откуда пришли. */
  supportBlocked: supportLink('blocked'),
  /** Поддержка с ошибки входа в Mini App. */
  supportMini: supportLink('mini'),
  help: supportLink('login'),
  /** Условия использования — web/app/terms. */
  terms: '/terms',
  home: '/',
} as const;

/** Состояния входа в веб-кабинет. */
export type LoginState = 'start' | 'loading' | 'org' | 'welcome' | 'player' | 'create-org' | 'blocked';
export const LOGIN_STATES: LoginState[] = ['start', 'loading', 'org', 'welcome', 'player', 'create-org', 'blocked'];

/** Зачем человек пришёл на вход. organizer — CTA лендинга «Создать группу» (`/login?intent=organizer`):
 *  своих организаций нет → сразу создание организации, без экранов для игрока. */
export type LoginIntent = 'organizer';
export const parseIntent = (v?: string): LoginIntent | undefined => (v === 'organizer' ? v : undefined);

export const BOT_HANDLE = '@volleytime_bot';

export interface Org {
  id: string;
  slug?: string;
  name: string;
  /** Подпись: «Владелец · 14 игроков». */
  role: string;
  /** Загруженный логотип; нет — цветная монограмма (OrgAvatar). */
  logo?: string;
}

/** Группа, где человек — игрок. */
export interface PlayingGroup {
  id: string;
  slug: string;
  name: string;
  logo?: string;
}

export interface BlockedInfo {
  org: string;
  date: string;
  /** Причина блокировки от поддержки; нет — строка не показывается. */
  reason?: string;
}

export interface TgUser {
  name: string;
  handle: string;
  initials: string;
}

/** Итог входа. */
export type AuthResult =
  | { kind: 'orgs'; orgs: Org[] }
  /** Новичок: ни своих организаций, ни групп, где играет. */
  | { kind: 'newcomer' }
  /** Игрок: кабинета нет, но состоит в группах. */
  | { kind: 'player'; groups: PlayingGroup[] }
  | { kind: 'blocked'; info: BlockedInfo };

/* ---------- Telegram Login Widget ----------
   Свою кнопку DS оставляем: скрипт виджета даёт Telegram.Login.auth — окно подтверждения Telegram.
   Скрипт грузится заранее (preloadTelegramWidget), иначе браузер заблокирует всплывающее окно. */

const WIDGET_SRC = 'https://telegram.org/js/telegram-widget.js?22';
const BOT_ID = Number(process.env.NEXT_PUBLIC_TG_BOT_ID) || 0;
/** Локальный вход без Telegram: Telegram id по умолчанию. Пусто — режим выключен. */
export const DEV_LOGIN_TG_ID = process.env.NEXT_PUBLIC_DEV_LOGIN_TG_ID ?? '';

export type WidgetUser = Schemas['WidgetLoginDto'];
interface TgLogin {
  auth(opts: { bot_id: number; request_access?: 'write' }, cb: (user: WidgetUser | false) => void): void;
}
const tgLogin = () => (window as unknown as { Telegram?: { Login?: TgLogin } }).Telegram?.Login;

export function preloadTelegramWidget() {
  if (!BOT_ID || DEV_LOGIN_TG_ID || tgLogin() || document.querySelector(`script[src="${WIDGET_SRC}"]`)) return;
  const s = document.createElement('script');
  s.src = WIDGET_SRC;
  s.async = true;
  document.head.appendChild(s);
}

/** Ошибка входа, которую видит человек. */
export class LoginError extends Error {}

/** Окно Telegram → подписанные данные пользователя. false — окно закрылось без результата: человек
 *  передумал или окно не смогло передать ответ (тогда виджет спрашивает oauth.telegram.org/auth/get
 *  со сторонними cookie, а Safari их блокирует — ответ пустой, хотя в Telegram вход подтверждён). */
function telegramAuth(): Promise<WidgetUser | false> {
  const login = tgLogin();
  if (!BOT_ID || !login) return Promise.reject(new LoginError('Вход через Telegram не настроен — нет NEXT_PUBLIC_TG_BOT_ID'));
  return new Promise(resolve => login.auth({ bot_id: BOT_ID, request_access: 'write' }, resolve));
}

/** Вход в этой же вкладке, без всплывающего окна: Telegram после подтверждения возвращает на эту
 *  страницу с `#tgAuthResult=…` (его разбирает takeRedirectAuth). Запасной путь, когда окно не сработало. */
export function signInRedirect() {
  if (!BOT_ID) throw new LoginError('Вход через Telegram не настроен — нет NEXT_PUBLIC_TG_BOT_ID');
  const url = new URL('/auth', 'https://oauth.telegram.org');
  url.searchParams.set('bot_id', String(BOT_ID));
  url.searchParams.set('origin', window.location.origin);
  url.searchParams.set('request_access', 'write');
  url.searchParams.set('return_to', window.location.href.split('#')[0]);
  window.location.assign(url.toString());
}

/** Результат входа, который Telegram вернул в адресе (`#tgAuthResult=<base64url JSON>`) — после входа
 *  в этой вкладке или когда окно Telegram открылось вкладкой и не нашло нашу страницу. Фрагмент убирается из адреса. */
export function takeRedirectAuth(): WidgetUser | null {
  const match = window.location.hash.match(/[#?&]tgAuthResult=([A-Za-z0-9\-_=]*)$/);
  if (!match) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  try {
    let data = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = data.length % 4;
    if (pad > 1) data += '='.repeat(4 - pad);
    const bytes = Uint8Array.from(window.atob(data), c => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as WidgetUser;
  } catch {
    return null;
  }
}

/** Подписанные данные Telegram → cookie-сессия. */
export async function completeTelegramLogin(user: WidgetUser) {
  await unwrap(api.POST('/api/v1/auth/telegram/widget', { body: user }));
}

/** Вход: Telegram (или dev-вход) → cookie-сессия. false — человек передумал. */
export async function signIn(devTgId?: string): Promise<boolean> {
  if (DEV_LOGIN_TG_ID) {
    const tgId = Number(devTgId || DEV_LOGIN_TG_ID);
    if (!Number.isInteger(tgId) || tgId <= 0) throw new LoginError('Telegram id — целое положительное число');
    // Имя — только для нового пользователя: у существующего dev-вход его не меняет
    await unwrap(api.POST('/api/v1/auth/dev', { body: { tgId, firstName: 'Игрок', lastName: String(tgId), kind: 'cookie' } }));
    return true;
  }
  const user = await telegramAuth();
  if (!user) return false;
  await completeTelegramLogin(user);
  return true;
}

export const signOut = () => unwrap(api.POST('/api/v1/auth/logout')).catch(() => undefined);

/* ---------- /me → экран ---------- */

const ROLE_WORD: Record<string, string> = { owner: 'Владелец', organizer: 'Организатор' };

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');

export function resultOf(me: Me): AuthResult {
  if (me.access === 'blocked' && me.blocked) {
    return { kind: 'blocked', info: { org: me.blocked.org ?? '—', date: fmtDate(me.blocked.date), reason: me.blocked.reason ?? undefined } };
  }
  const orgs = me.orgs.filter(canManage);
  if (me.access !== 'ok' || !orgs.length) {
    const groups = me.playing.map(g => ({ id: g.id, slug: g.slug, name: g.name, logo: g.logoUrl ?? undefined }));
    return groups.length ? { kind: 'player', groups } : { kind: 'newcomer' };
  }
  return {
    kind: 'orgs',
    orgs: orgs.map(o => ({
      id: o.id,
      slug: o.slug,
      name: o.name,
      role: `${ROLE_WORD[o.role] ?? o.role} · ${o.players ? `${o.players} ${playersWord(o.players)}` : 'новая организация'}`,
      logo: o.logoUrl ?? undefined,
    })),
  };
}

export const loadAuthResult = async () => resultOf(await fetchMe());

/** Первая организация — прямо на экране входа: кабинет без организации не открывается.
 *  Создатель становится владельцем; ссылку собирает бэкенд, часовой пояс — по устройству. */
export const createOrganization = (o: { name: string; city: string; timezone: string }) =>
  unwrap(api.POST('/api/v1/orgs', { body: { name: o.name.trim(), city: o.city.trim(), description: '', timezone: o.timezone } }));

const playersWord = (n: number) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'игрок';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'игрока';
  return 'игроков';
};

/* ---------- Демо-данные доски состояний (/login/states) ---------- */

export const DEMO_ORGS: Org[] = [
  { id: 'vt-minsk', name: 'VolleyTime Минск', role: 'Владелец · 14 игроков', logo: '/demo/org-vt-minsk.svg' },
  { id: 'spike', name: 'СпайкКлуб', role: 'Владелец · новая организация' },
];

export const DEMO_PLAYING: PlayingGroup[] = [
  { id: 'vt-minsk', slug: 'vt-minsk', name: 'VolleyTime Минск', logo: '/demo/org-vt-minsk.svg' },
  { id: 'spike', slug: 'spike', name: 'СпайкКлуб' },
];

export const DEMO_BLOCKED: BlockedInfo = {
  org: 'MinskVolley.PRO',
  date: '14 сентября 2026',
  reason: 'жалобы игроков на оплату',
};

export const DEMO_TG_USER: TgUser = { name: 'Артём Кравцов', handle: '@artyomk', initials: 'АК' };

export const DEMO_GROUP = {
  name: 'Volley Time Минск',
  organizer: 'Иван Петренко',
  organizerInitials: 'ИП',
};
