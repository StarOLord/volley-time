/** Адреса Mini App. Игрок — /mini, организатор — /mini/org. Один источник для таб-бара, ссылок и переходов. */
export const MINI_ROUTES = {
  home: '/mini',
  subs: '/mini/subs',
  subsBuy: '/mini/subs/buy',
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
} as const;

export const eventRoute = (id: string) => `/mini/events/${id}`;
export const bookRoute = (id: string) => `/mini/events/${id}/book`;
/** Оплата через свой ЕРИП организации: запись (booking + event) или абонемент (plan). Сумма — подсказка игроку,
 *  сколько ввести в банке; сервер считает свою. */
export const eripPayRoute = (p: { org: string; amountKop: number; title: string } & ({ booking: string; event?: string } | { plan: string })) =>
  `/mini/pay/erip?${new URLSearchParams(Object.entries(p).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]]))).toString()}`;
export const orgEventRoute = (id: string) => `/mini/org/events/${id}`;
export const orgPlanRoute = (id: string) => `/mini/org/plans/${id}`;
/** Раздел настроек организации — те же разделы, что `?tab=` в кабинете. */
export const orgSettingsRoute = (tab: string) => `/mini/org/settings/${tab}`;
