/* ============================================================
   Серия тренировок — правила (источник — screens-schedule.jsx:
   RecurrenceBlock, хелперы fmtDay / trainings).
   Чистые функции: одна и та же серия на сервере и в браузере.
   ============================================================ */
import { plural } from '../../../../cabinet.data';

export type Freq = 'none' | 'weekly';
export type Span = 'month' | 'quarter' | 'half' | 'year';

export const FREQS: { value: Freq; label: string }[] = [
  { value: 'none', label: 'Один раз' },
  { value: 'weekly', label: 'Каждую неделю' },
];

/** Длительность серии: подпись и число месяцев. */
export const SPANS: { value: Span; label: string; months: number }[] = [
  { value: 'month', label: 'Месяц', months: 1 },
  { value: 'quarter', label: 'Квартал', months: 3 },
  { value: 'half', label: 'Полгода', months: 6 },
  { value: 'year', label: 'Год', months: 12 },
];

const RU_MONTH_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const RU_DOW = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const RU_DOW_DAT = ['воскресеньям', 'понедельникам', 'вторникам', 'средам', 'четвергам', 'пятницам', 'субботам'];
const RU_DOW_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
/** Неделя с понедельника: индексы getDay(). */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** «6 июня». */
export const fmtDay = (d: Date) => `${d.getDate()} ${RU_MONTH_GEN[d.getMonth()]}`;
/** «Сб 6.06». */
export const fmtShort = (d: Date) => `${RU_DOW[d.getDay()]} ${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
/** «суббота, 6 июня 2026». */
export const fmtLong = (d: Date) => `${RU_DOW_FULL[d.getDay()]}, ${fmtDay(d)} ${d.getFullYear()}`;
/** «3 тренировки». */
export const trainings = (n: number) => `${n} ${plural(n, ['тренировка', 'тренировки', 'тренировок'])}`;

/** «2026-06-06» → локальная дата; некорректная строка — null. */
export function parseISODate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Даты серии от первой тренировки: по выбранным дням недели до конца периода. */
export function seriesDates(start: Date, freq: Freq, dows: number[], span: Span): Date[] {
  if (freq === 'none') return [new Date(start)];
  const months = SPANS.find(s => s.value === span)?.months ?? 1;
  const end = new Date(start);
  end.setMonth(end.getMonth() + months);
  const dates: Date[] = [];
  for (const d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
    if (dows.includes(d.getDay())) dates.push(new Date(d));
  }
  return dates;
}

/** Правило словами: «каждую неделю по средам и субботам». */
export function ruleText(freq: Freq, dows: number[]): string {
  if (freq === 'none') return 'Один раз';
  const days = WEEK_ORDER.filter(d => dows.includes(d)).map(d => RU_DOW_DAT[d]);
  const list = days.length > 1 ? `${days.slice(0, -1).join(', ')} и ${days[days.length - 1]}` : days[0];
  return `Каждую неделю по ${list}`;
}

/** Диапазон дат серии; год — только если серия переходит через Новый год. */
export function rangeText(dates: Date[]): string {
  if (dates.length === 0) return '';
  const a = dates[0];
  const b = dates[dates.length - 1];
  if (dates.length === 1) return fmtDay(a);
  const cross = a.getFullYear() !== b.getFullYear();
  const f = (d: Date) => (cross ? `${fmtDay(d)} ${d.getFullYear()}` : fmtDay(d));
  return `${f(a)} — ${f(b)}`;
}
