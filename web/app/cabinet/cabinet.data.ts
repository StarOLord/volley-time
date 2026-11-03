/* ============================================================
   Кабинет организатора — общие демо-данные и правила
   (источник — art/Volley Time Кабинет организатора.html: atoms.jsx,
   screens-web.jsx).
   Типы экранов (VtEvent, Person, RosterRow…) — их заполняют адаптеры
   API (web/app/_lib/api); демо-профили организаций и игроки — для
   разделов, которые ещё на фикстурах (отчёты, биллинг).
   ============================================================ */
import type { AvatarTone } from '@volley/design-system';
import type { OrgId } from './org.store';

/* ---------- Формат ---------- */

/** 15 → «15,00 Br». */
export const byn = (n: number) => `${n.toFixed(2).replace('.', ',')} Br`;

/** Склонение: plural(3, ['место', 'места', 'мест']). */
export const plural = (n: number, [one, few, many]: [string, string, string]) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

/* ---------- Организация и пользователь ---------- */

export interface OrgProfile {
  id: OrgId;
  name: string;
  role: string;
  players: number;
  bot: string;
  invite: string;
  miniApp: string;
  slug: string;
  /** Загруженный логотип; нет — цветная монограмма (OrgAvatar). */
  logo?: string;
}

export const ORG: OrgProfile = {
  id: 'vt-minsk',
  name: 'VolleyTime Минск',
  role: 'Owner',
  players: 14,
  bot: '@volleytime_bot',
  invite: 't.me/volleytime_bot?start=org_7gK4nT',
  miniApp: 't.me/volleytime_bot/app',
  slug: 'vt-minsk',
  logo: '/demo/org-vt-minsk.svg',
};

/** «СпайкКлуб» — только что созданная организация: ни игроков, ни событий. */
export const ORG_SPIKE: OrgProfile = {
  id: 'spike',
  name: 'СпайкКлуб',
  role: 'Owner',
  players: 0,
  bot: '@volleytime_bot',
  invite: 't.me/volleytime_bot?start=org_spK9qa',
  miniApp: 't.me/volleytime_bot/app',
  slug: 'spaykklub',
};

export const ORG_PROFILES: Record<OrgId, OrgProfile> = { 'vt-minsk': ORG, spike: ORG_SPIKE };


/* ---------- Игроки ---------- */

export type Level = 'A' | 'B' | 'C';

export interface Person {
  /** id пользователя (из API); в демо-фикстурах нет — ключом служит имя. */
  id?: string;
  name: string;
  init: string;
  tone: AvatarTone;
  level: Level;
}

export const PEOPLE: Person[] = [
  { name: 'Артём', init: 'АР', tone: 'flame', level: 'A' },
  { name: 'Никита', init: 'НК', tone: 'ink', level: 'B' },
  { name: 'Маша', init: 'МА', tone: 'amber', level: 'A' },
  { name: 'Лера', init: 'ЛР', tone: 'grass', level: 'B' },
  { name: 'Игорь', init: 'ИГ', tone: 'ink', level: 'B' },
  { name: 'Соня', init: 'СН', tone: 'flame', level: 'A' },
  { name: 'Денис', init: 'ДН', tone: 'amber', level: 'B' },
  { name: 'Юля', init: 'ЮЛ', tone: 'grass', level: 'C' },
  { name: 'Стас', init: 'СТ', tone: 'ink', level: 'B' },
  { name: 'Катя', init: 'КТ', tone: 'flame', level: 'A' },
  { name: 'Паша', init: 'ПШ', tone: 'amber', level: 'C' },
  { name: 'Даша', init: 'ДШ', tone: 'grass', level: 'B' },
  { name: 'Лёша', init: 'ЛА', tone: 'ink', level: 'A' },
  { name: 'Оля', init: 'ОЛ', tone: 'flame', level: 'B' },
];

/* ---------- Состав события ---------- */

export type PayState = 'paid' | 'pending' | 'subs';

/** Посещение: пришёл, не пришёл (неявка — игра всё равно считается сыгранной), не отмечено. */
export type Attendance = 'attended' | 'no_show' | null;

export interface RosterRow extends Person {
  seats: number;
  pay: PayState;
  /** Запись в API — для приёма оплаты и отметки посещения. */
  bookingId?: string;
  attendance?: Attendance;
}

/* ---------- События ---------- */

export interface VtEvent {
  id: string;
  dow: string;
  dnum: number;
  month: string;
  t: string;
  m: string;
  venue: string;
  /** Занято / всего мест, «12/14». */
  main: string;
  /** Заполненность, %. */
  meter: number;
  joinedCount: number;
  capacity: number;
  /** Оплачено мест, «10/12». */
  paid: string;
  pending: number;
  okAll?: boolean;
  wait?: number;
  /** Статус для таблицы: «Запись», «Мест нет», «Закрыта», «Прошла». */
  st: string;
  past?: boolean;
  closed?: boolean;
  /** Колонка дня недели в календаре (1 = пн). */
  col: number;
}

export const evDate = (e: Pick<VtEvent, 'dow' | 'dnum' | 'month'>) => `${e.dow} ${e.dnum} ${e.month}`;

/* ---------- Касса ---------- */

export type LedgerCategory = 'rent' | 'balls' | 'training_fee' | 'subscription' | 'refund' | 'referee' | 'other';
export type Method = 'cash' | 'transfer' | 'erip' | 'card' | 'online' | 'subscription';

/** Метки для людей — enum остаётся внутренним. */
export const CAT_LABEL: Record<LedgerCategory, string> = {
  rent: 'аренда зала',
  balls: 'мячи / инвентарь',
  training_fee: 'тренировка',
  subscription: 'абонемент',
  refund: 'возврат',
  referee: 'судья / тренер',
  other: 'прочее',
};

export const METHOD_LABEL: Record<Method, string> = {
  cash: 'наличные',
  transfer: 'перевод',
  erip: 'ЕРИП',
  card: 'картой',
  online: 'картой онлайн',
  subscription: 'абонемент',
};

/* ---------- Залы ---------- */

export const LEVELS = [
  { value: 'all', label: 'Любой' },
  { value: 'ba', label: 'B / A' },
  { value: 'a', label: 'A · продвинутый' },
  { value: 'c', label: 'C · новички' },
];
