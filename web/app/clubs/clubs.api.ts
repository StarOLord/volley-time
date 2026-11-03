/* ============================================================
   Каталог и страница группы — API (GET /api/v1/clubs, /clubs/:slug) и адаптер DTO → Club.
   Серверные компоненты берут данные с ISR (serverApi(revalidate)), клиент — через api.
   В API этапов 1–2 нет абонементов (этап 3), поэтому plans пустые; цена разовой игры и дни игр
   выводятся из ближайших событий.
   ============================================================ */
import type { AvatarTone } from '@volley/design-system';
import type { Schemas } from '@volley/api-client';
import { api, isApiError, serverApi, unwrap } from '../_lib/api/client';
import type { Club, ClubEvent, ClubLevel } from './clubs.data';

export type ClubPageDto = Schemas['ClubPageDto'];
type CatalogItem = Schemas['CatalogResponseDto']['items'][number];
type EventDto = ClubPageDto['events'][number];

const LEVELS: ClubLevel[] = ['novice', 'mid', 'pro'];
const levelOf = (v: unknown): ClubLevel | null => (LEVELS.includes(v as ClubLevel) ? (v as ClubLevel) : null);

const TONES: AvatarTone[] = ['ink', 'flame', 'amber', 'grass', 'orange'];
const toneOf = (s: string) => TONES[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();

const DOW = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Событие API → строка расписания: дата и время — в часовом поясе организации. */
function eventFromDto(e: EventDto, timeZone: string): ClubEvent & { weekday: number; at: number } {
  const d = new Date(e.startsAt);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleString('ru-RU', { ...o, timeZone });
  const [day, month] = part({ day: 'numeric', month: 'long' }).split(' ');
  const wd = part({ weekday: 'short' }).replace('.', '').toLowerCase();
  return {
    id: e.id,
    dow: cap(wd),
    day: Number(day),
    month,
    time: part({ hour: '2-digit', minute: '2-digit', hour12: false }),
    title: e.title,
    venue: e.venue ?? '',
    price: e.priceKop / 100,
    capacity: e.capacity,
    taken: e.taken,
    wait: e.waitlist || undefined,
    closed: e.closed || undefined,
    // Пн = 0 … Вс = 6 — для строки «дни игр»
    weekday: DOW.indexOf(wd),
    at: d.getTime(),
  };
}

/** Самое частое значение (цена разовой игры). */
const mode = (xs: number[]) => {
  const c = new Map<number, number>();
  xs.forEach(x => c.set(x, (c.get(x) ?? 0) + 1));
  return [...c].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
};

const hours = (min: number) => {
  const h = min / 60;
  if (!Number.isInteger(h)) return `${min} мин`;
  const m10 = h % 10;
  const word = m10 === 1 && h % 100 !== 11 ? 'час' : m10 >= 2 && m10 <= 4 && (h % 100 < 12 || h % 100 > 14) ? 'часа' : 'часов';
  return `${h} ${word}`;
};

const PAY: Record<string, string> = { cash: 'наличными', transfer: 'переводом', erip: 'через ЕРИП', card: 'картой онлайн', bepaid: 'картой' };

function rulesOf(r: ClubPageDto['rules']): string[] {
  const out = [r.cancelCutoffMin ? `Отмена записи — не позже чем за ${hours(r.cancelCutoffMin)} до начала` : 'Отмена записи — в любое время'];
  if (r.maxSeatsPerPlayer > 1) out.push(`До ${r.maxSeatsPerPlayer} мест одной записью: можно привести друзей`);
  const pay = r.paymentMethods.map(m => PAY[m]).filter(Boolean);
  if (pay.length) out.push(`Оплата организатору: ${pay.join(' или ')}`);
  return out;
}

/** Страница группы из API → Club. */
export function clubFromPage(dto: ClubPageDto, now = Date.now()): Club {
  const tz = dto.timezone;
  const events = dto.events.map(e => eventFromDto(e, tz));
  const lines = dto.description.split('\n').map(l => l.trim()).filter(Boolean);
  const week = now + 7 * 86_400_000;
  const days = [...new Set(events.map(e => e.weekday))].sort((a, b) => a - b).map(i => DOW[i]);
  const organizer = dto.organizer;
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    city: dto.city,
    district: dto.district ?? '',
    level: levelOf(dto.level),
    days: days.length ? days.join(' · ') : 'расписание готовится',
    tagline: lines[0] ?? '',
    about: lines.length > 1 ? lines.slice(1) : lines,
    players: dto.players,
    perWeek: events.filter(e => e.at < week).length,
    price: mode(events.map(e => e.price)),
    since: String(new Date(dto.since).getFullYear()),
    logo: dto.logoUrl ?? undefined,
    privacy: { listed: dto.listed, joinMode: dto.joinMode },
    organizer: organizer
      ? { name: organizer.name, init: initialsOf(organizer.name), tone: toneOf(organizer.name), tg: organizer.tg ?? '', photo: organizer.photoUrl ?? undefined }
      : null,
    venues: dto.venues,
    events: events.map(({ weekday: _w, at: _a, ...e }) => e),
    plans: [],
    rules: rulesOf(dto.rules),
  };
}

/** Строка каталога → Club для карточки: из расписания — только ближайшая игра (nextEvent), по ней же цена. */
function clubFromCatalog(c: CatalogItem): Club {
  const next = c.nextEvent
    ? eventFromDto({ ...c.nextEvent, venue: '', durationMin: 0, waitlist: 0, closed: false } as EventDto, c.timezone)
    : null;
  return {
    id: c.slug,
    slug: c.slug,
    name: c.name,
    city: c.city,
    district: c.district ?? '',
    level: levelOf(c.level),
    days: '',
    tagline: c.tagline,
    about: [c.tagline],
    players: c.players,
    perWeek: 0,
    price: next ? next.price : null,
    since: '',
    logo: c.logoUrl ?? undefined,
    privacy: { listed: true, joinMode: c.joinMode },
    organizer: null,
    venues: [],
    events: next ? [(({ weekday: _w, at: _a, ...e }) => e)(next)] : [],
    plans: [],
    rules: [],
  };
}

/** Секунд до пересборки страниц каталога и группы. */
export const CLUBS_REVALIDATE = 30;

/** Страница группы для сервера. null — такой группы нет (404). */
export async function fetchClubPage(slug: string, revalidate = CLUBS_REVALIDATE): Promise<ClubPageDto | null> {
  try {
    return await unwrap(serverApi(revalidate).GET('/api/v1/clubs/{slug}', { params: { path: { slug } } }));
  } catch (e) {
    if (isApiError(e, 404)) return null;
    throw e;
  }
}

/** Группы каталога: карточка с ближайшей игрой и её ценой. null — API недоступен. */
export async function fetchCatalogClubs(revalidate = CLUBS_REVALIDATE): Promise<Club[] | null> {
  const client = serverApi(revalidate);
  const items: CatalogItem[] = [];
  try {
    // Страницы по 50 (предел API), пока есть курсор
    let cursor: string | null = null;
    do {
      const query: { limit: number; cursor?: string } = cursor ? { limit: 50, cursor } : { limit: 50 };
      const page = await unwrap(client.GET('/api/v1/clubs', { params: { query } }));
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor && items.length < 500);
  } catch {
    return null;
  }
  return items.map(c => clubFromCatalog(c));
}

/** Страница группы в браузере — с cookie-сессией: myStatus игрока и свежая приватность. */
export const fetchClubPageLive = (slug: string) => unwrap(api.GET('/api/v1/clubs/{slug}', { params: { path: { slug } } }));
