/** Адреса Mini App. Игрок — /mini, организатор — /mini/org. Один источник для таб-бара, ссылок и переходов. */
export const MINI_ROUTES = {
  home: '/mini',
  schedule: '/mini/schedule',
  subs: '/mini/subs',
  subsBuy: '/mini/subs/buy',
  subsHistory: '/mini/subs/history',
  profile: '/mini/profile',
  reminders: '/mini/profile/reminders',
  bookings: '/mini/bookings',
  notifications: '/mini/notifications',
  join: '/mini/join',
  newGroup: '/mini/new-group',

  org: '/mini/org',
  orgEvents: '/mini/org/events',
  orgEventNew: '/mini/org/events/new',
  orgPayments: '/mini/org/payments',
  orgLedger: '/mini/org/ledger',
  orgMembers: '/mini/org/members',
  orgNotifications: '/mini/org/notifications',
  orgReports: '/mini/org/reports',
  orgPlans: '/mini/org/plans',
  orgPlanNew: '/mini/org/plans/new',
  orgSettings: '/mini/org/settings',
  orgCoaches: '/mini/org/coaches',
  orgVenues: '/mini/org/venues',
} as const;

/** Откуда открыли событие игрока — туда ведёт «Назад» (без параметра — на главную). */
export type EventFrom = 'schedule' | 'bookings' | 'notifications';
const EVENT_BACK: Record<EventFrom, string> = { schedule: '/mini/schedule', bookings: '/mini/bookings', notifications: '/mini/notifications' };
const withFrom = (path: string, from?: string) => (from ? `${path}?from=${from}` : path);
export const eventRoute = (id: string, from?: EventFrom) => withFrom(`/mini/events/${id}`, from);
/** «Назад» из события игрока: на экран-источник из `?from=`, иначе — на главную. */
export const eventBack = (from: string | null) => EVENT_BACK[from as EventFrom] ?? '/mini';
/** Проверить значение `?from=` события игрока (чужое — как не указано). */
export const eventFrom = (from: string | null): EventFrom | undefined => (from && from in EVENT_BACK ? (from as EventFrom) : undefined);
/** Оплата через свой ЕРИП организации: запись (booking + event) или абонемент (plan). Сумма — подсказка игроку,
 *  сколько ввести в банке; сервер считает свою. */
export const eripPayRoute = (p: { org: string; amountKop: number; title: string } & ({ booking: string; event?: string } | { plan: string })) =>
  `/mini/pay/erip?${new URLSearchParams(Object.entries(p).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]]))).toString()}`;
/** Откуда организатор открыл событие — туда ведёт «Назад» (без параметра — на «Обзор»). */
export type OrgEventFrom = 'events' | 'notifications';
const ORG_EVENT_BACK: Record<OrgEventFrom, string> = { events: '/mini/org/events', notifications: '/mini/org/notifications' };
export const orgEventRoute = (id: string, from?: OrgEventFrom) => withFrom(`/mini/org/events/${id}`, from);
export const orgEventBack = (from: string | null) => ORG_EVENT_BACK[from as OrgEventFrom] ?? '/mini/org';
export const orgPlanRoute = (id: string) => `/mini/org/plans/${id}`;
/** Раздел настроек организации — те же разделы, что `?tab=` в кабинете. */
export const orgSettingsRoute = (tab: string) => `/mini/org/settings/${tab}`;
