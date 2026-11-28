/* ============================================================
   Кабинет организатора — общие форматы, метки и типы экранов
   (VtEvent, Person, RosterRow…); их заполняют адаптеры API (web/app/_lib/api).
   ============================================================ */
import type { AvatarTone } from '@volley/design-system';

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

/* ---------- Игроки ---------- */

export interface Person {
  /** id пользователя (из API). */
  id?: string;
  name: string;
  init: string;
  tone: AvatarTone;
}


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
export type Method = 'cash' | 'transfer' | 'erip' | 'card' | 'online' | 'subscription' | 'balance';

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
  balance: 'предоплата',
};
