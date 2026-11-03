/* ---------- Настройки организации — данные экрана (макет WebSettings) ---------- */

/** Разделы настроек: значение в URL (`?tab=`) → подпись в боковом меню. */
export const SETTINGS_TABS = [
  { id: 'profile', label: 'Профиль' },
  { id: 'access', label: 'Доступ и видимость' },
  { id: 'schedule', label: 'Отмена записи' },
  { id: 'booking', label: 'Записи и оплата' },
  { id: 'venues', label: 'Залы и площадки' },
  { id: 'payments', label: 'Способы оплаты' },
  { id: 'online', label: 'Онлайн-оплата' },
  { id: 'notifications', label: 'Уведомления' },
  { id: 'danger', label: 'Опасная зона', danger: true },
] as const;

export type SettingsTabId = (typeof SETTINGS_TABS)[number]['id'];
export const DEFAULT_SETTINGS_TAB: SettingsTabId = 'profile';

/** Онлайн-оплата через bePaid отложена до следующих обновлений (решение 20.10.2026): вкладка «Онлайн-оплата»
 *  скрыта, тумблер карты в «Способах оплаты» недоступен. ЕРИП — свой у организации, от bePaid не зависит. Вернуть — `true`. */
export const ONLINE_PAYMENTS_ENABLED = false;

/** Разделы, которые видны в меню и открываются по `?tab=`. */
export const VISIBLE_SETTINGS_TABS = SETTINGS_TABS.filter(t => ONLINE_PAYMENTS_ENABLED || t.id !== 'online');

export const isSettingsTab = (v: string | null): v is SettingsTabId =>
  v !== null && VISIBLE_SETTINGS_TABS.some(t => t.id === v);

/** Профиль организации — начальные значения формы. */
export const PROFILE = {
  name: 'VolleyTime Минск',
  slug: 'vt-minsk',
  description: 'Любительская группа в Минске. Тренировки 3 раза в неделю.',
  city: 'Минск',
  timezone: 'Europe/Minsk',
};

/** Шаблоны расписания — регулярные слоты. */
export interface ScheduleSlot {
  id: string;
  day: string;
  time: string;
  name: string;
  venue: string;
}

export const SCHEDULE_SLOTS: ScheduleSlot[] = [
  { id: 's1', day: 'Пн', time: '20:00', name: 'Основа', venue: 'Школа №24' },
  { id: 's2', day: 'Ср', time: '20:00', name: 'Основа', venue: 'Школа №24' },
  { id: 's3', day: 'Пт', time: '19:30', name: 'Открытая игра', venue: 'СК «Заслонова»' },
  { id: 's4', day: 'Вс', time: '10:00', name: 'Микст', venue: 'Школа №24' },
];

/** Способы оплаты — ключи paymentMethods в настройках группы (GET / PATCH /orgs/:id/settings). */
export type PayMethodKey = 'cash' | 'transfer' | 'card' | 'erip';

export const PAY_METHODS: { key: PayMethodKey; label: string; sub: string }[] = [
  { key: 'cash', label: 'Наличными организатору', sub: 'Игрок отмечает оплату, вы подтверждаете в кассе' },
  { key: 'transfer', label: 'Перевод на карту', sub: 'По вашим реквизитам; вы подтверждаете, когда деньги придут' },
  { key: 'card', label: 'Картой онлайн (bePaid)', sub: 'Оплата подтверждается сама и попадает в кассу' },
  { key: 'erip', label: 'ЕРИП', sub: 'По вашим реквизитам ЕРИП; вы подтверждаете, когда деньги придут' },
];

/** Уведомления бота: начальные состояния — как в макете. */
export const NOTIFICATIONS = [
  { id: 'n24', label: 'Напоминание за 24 часа', sub: 'Игрокам основного состава', on: true },
  { id: 'n2', label: 'Напоминание за 2 часа', sub: 'С запросом подтверждения', on: true },
  { id: 'spot', label: 'Освободилось место', sub: 'Первому из листа ожидания, TTL 30 мин', on: true },
  { id: 'paid', label: 'Подтверждение оплаты', sub: 'Игроку — когда организатор подтвердил', on: true },
  { id: 'summary', label: 'Итог тренировки', sub: 'Сводка организатору после события', on: false },
  { id: 'weekly', label: 'Еженедельный отчёт', sub: 'Организатору по понедельникам', on: false },
];

/** Опасная зона: необратимые действия. */
export const DANGER_ACTIONS = [
  { id: 'archive', title: 'Архивировать организацию', sub: 'События скроются, данные сохранятся', action: 'Архивировать' },
  { id: 'transfer', title: 'Передать владение', sub: 'Назначить нового owner-а', action: 'Передать' },
  { id: 'delete', title: 'Удалить организацию', sub: 'Все события, касса и записи будут удалены', action: 'Удалить' },
];
