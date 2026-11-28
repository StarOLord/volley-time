/* ============================================================
   События — справочники и правила экранов «События» и «Карточка события».
   Данные — из API (web/app/_lib/api/events.ts).
   ============================================================ */
import type { ApiEvent, EventCounts, EventFilter as ApiFilter, RosterDto } from '../../_lib/api/events';
import { whenLabel } from '../../_lib/api/format';

/* ---------- Фильтры списка ---------- */

export type EventFilter = Exclude<ApiFilter, 'upcoming'>;

export const EVENT_FILTERS: { value: EventFilter; label: string; count?: keyof EventCounts }[] = [
  { value: 'all', label: 'Все' },
  { value: 'open', label: 'Открыта запись', count: 'open' },
  { value: 'past', label: 'Прошедшие' },
  { value: 'cancelled', label: 'Отменённые' },
];

/* ---------- Вид: календарь (по умолчанию, 28.11.2026) или список ---------- */

export type EventsView = 'calendar' | 'list';

export const EVENTS_VIEW_OPTIONS: { value: EventsView; label: string }[] = [
  { value: 'calendar', label: 'Календарь' },
  { value: 'list', label: 'Список' },
];

/** Порядок списка: сначала предстоящие по дате, затем прошедшие — новые сверху. */
export function sortEvents(items: ApiEvent[]) {
  return [...items].sort(
    (x, y) => Number(x.past) - Number(y.past) || (x.past ? y.dto.startsAt.localeCompare(x.dto.startsAt) : x.dto.startsAt.localeCompare(y.dto.startsAt)),
  );
}

/* ---------- Календарь ---------- */

export const MONTH_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const MONTH_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MONTH_TITLE = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

/** Границы сетки месяца (с хвостами соседних недель, ±7 дней с запасом на часовой пояс) — from / to запроса. */
export function monthRange(year: number, month: number) {
  return {
    from: new Date(Date.UTC(year, month - 1, 1 - 7)).toISOString(),
    to: new Date(Date.UTC(year, month, 1 + 7)).toISOString(),
  };
}

/* ---------- Журнал события ---------- */

export interface LogEntry {
  at: string;
  text: string;
}

const ACTION: Record<string, string> = {
  'event.create': 'создал событие',
  'event.update': 'изменил событие',
  'event.publish': 'опубликовал событие',
  'event.close': 'закрыл запись',
  'event.reopen': 'открыл запись',
  'event.cancel': 'отменил событие',
  'booking.create': 'записался',
  'booking.cancel': 'отменил запись',
  'booking.seats': 'изменил число мест',
  'booking.attendance': 'отметил посещение',
  'waitlist.join': 'встал в лист ожидания',
  'waitlist.leave': 'вышел из листа ожидания',
  'waitlist.pass': 'отказался от места',
  'payment.mark': 'отметил оплату',
  'payment.confirm': 'подтвердил оплату',
  'payment.reject': 'отклонил оплату',
  'payment.refund': 'вернул оплату',
};

/** Журнал из GET /events/:id/roster: новые сверху, время — в часовом поясе организации. */
export function eventLog(log: RosterDto['log'], timeZone: string): LogEntry[] {
  return [...log]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(l => ({ at: whenLabel(l.at, timeZone), text: `${l.actor ?? 'Система'} ${ACTION[l.action] ?? l.action}` }));
}
