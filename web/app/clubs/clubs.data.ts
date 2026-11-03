/* ============================================================
   Каталог групп и публичные страницы организаций — типы, адреса, формат.
   Данные — из API (GET /api/v1/clubs, /clubs/:slug), адаптер DTO → Club — clubs.api.ts.
   Видимость в каталоге и режим вступления задаёт организатор в кабинете
   («Доступ и видимость», PATCH /orgs/:id/privacy).
   ============================================================ */
import type { AvatarTone } from '@volley/design-system';
import { plural } from '../cabinet/cabinet.data';
import type { JoinMode, OrgPrivacy } from '../cabinet/privacy.store';
import { BOT_USERNAME, PUBLIC_HOST } from '../_lib/site';

export type { JoinMode, OrgPrivacy };

/* ---------- Адреса ---------- */

export const CLUBS_ROUTES = {
  players: '/players',
  catalog: '/clubs',
  organizers: '/',
} as const;

/** Публичная страница группы — короткая ссылка организации: volleytime.app/<slug> (на staging — свой хост). */
export const clubRoute = (slug: string) => `/${slug}`;
export const clubUrl = (slug: string) => `${PUBLIC_HOST}/${slug}`;
/** Вход в группу через бота этого окружения: бот добавит игрока или создаст заявку. */
export const joinDeepLink = (slug: string) => `https://t.me/${BOT_USERNAME}?start=join_${slug}`;
/** Группа в Mini App — для тех, кто уже вступил. */
export const miniAppLink = (slug: string) => `https://t.me/${BOT_USERNAME}/app?startapp=${slug}`;
export const tgLink = (handle: string) => `https://t.me/${handle}`;

/* ---------- Типы ---------- */

export type ClubLevel = 'novice' | 'mid' | 'pro';

export const LEVEL_LABEL: Record<ClubLevel, string> = {
  novice: 'Начальный',
  mid: 'Средний',
  pro: 'Продвинутый',
};

export const JOIN_LABEL: Record<JoinMode, string> = {
  open: 'Свободный вход',
  approval: 'По заявке',
};

export interface ClubEvent {
  id: string;
  /** «Пт». */
  dow: string;
  day: number;
  month: string;
  /** «19:30». */
  time: string;
  title: string;
  venue: string;
  /** Цена места, Br. */
  price: number;
  capacity: number;
  taken: number;
  /** В листе ожидания. */
  wait?: number;
  /** Запись закрыта организатором. */
  closed?: boolean;
}

export interface ClubPlan {
  name: string;
  price: number;
  /** «8 сессий · 30 дней · 13,75 Br за игру». */
  note: string;
  popular?: boolean;
}

export interface Club {
  /** id организации в API. */
  id: string;
  slug: string;
  name: string;
  city: string;
  /** Район или ориентир: «Центр», «Сухарево». */
  district: string;
  /** Уровень не задан — чип и подпись не показываются. */
  level: ClubLevel | null;
  /** Дни игр: «ср · пт · сб · вс». */
  days: string;
  /** Одна строка для карточки каталога. */
  tagline: string;
  /** Абзацы «О группе» на странице. */
  about: string[];
  players: number;
  /** Игр в неделю. */
  perWeek: number;
  /** Цена разовой игры, Br (самая частая среди ближайших игр); null — игр пока нет. */
  price: number | null;
  since: string;
  logo?: string;
  privacy: OrgPrivacy;
  organizer: { name: string; init: string; tone: AvatarTone; tg: string; photo?: string } | null;
  venues: { name: string; address: string }[];
  events: ClubEvent[];
  plans: ClubPlan[];
  /** Правила записи: отмена, места на игрока, оплата. */
  rules: string[];
}

/** Порядок городов в фильтре: по числу групп, при равенстве — по алфавиту. */
export function citiesOf(clubs: Club[]): { city: string; count: number }[] {
  const counts = new Map<string, number>();
  clubs.forEach(c => counts.set(c.city, (counts.get(c.city) ?? 0) + 1));
  return [...counts].map(([city, count]) => ({ city, count })).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, 'ru'));
}

/* ---------- Формат ---------- */

export { plural };
export const groupsWord = (n: number) => plural(n, ['группа', 'группы', 'групп']);
export const playersWord = (n: number) => plural(n, ['игрок', 'игрока', 'игроков']);
export const citiesWord = (n: number) => plural(n, ['город', 'города', 'городов']);
export const seatsWord = (n: number) => plural(n, ['место', 'места', 'мест']);
/** 15 → «15 Br», 12.5 → «12,50 Br». */
export const br = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')} Br`;
export const eventDate = (e: ClubEvent) => `${e.dow} · ${e.day} ${e.month}`;
export const seatsLeft = (e: ClubEvent) => Math.max(0, e.capacity - e.taken);
/** Ближайшая игра с записью — для карточки каталога. */
export const nextEvent = (c: Club) => c.events.find(e => !e.closed);
