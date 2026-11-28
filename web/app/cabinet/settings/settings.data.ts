/* ---------- Настройки организации — данные экрана (макет WebSettings) ---------- */

/** Разделы настроек: значение в URL (`?tab=`) → подпись в боковом меню. */
export const SETTINGS_TABS = [
  { id: 'profile', label: 'Профиль' },
  { id: 'access', label: 'Доступ и видимость' },
  { id: 'schedule', label: 'Отмена записи' },
  { id: 'booking', label: 'Записи и оплата' },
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

/** Способы оплаты — ключи paymentMethods в настройках группы (GET / PATCH /orgs/:id/settings). */
export type PayMethodKey = 'cash' | 'transfer' | 'card' | 'erip';

export const PAY_METHODS: { key: PayMethodKey; label: string; sub: string }[] = [
  { key: 'cash', label: 'Наличными организатору', sub: 'Игрок отмечает оплату, вы подтверждаете в кассе' },
  { key: 'transfer', label: 'Перевод на карту', sub: 'По вашим реквизитам; вы подтверждаете, когда деньги придут' },
  { key: 'card', label: 'Картой онлайн (bePaid)', sub: 'Оплата подтверждается сама и попадает в кассу' },
  { key: 'erip', label: 'ЕРИП', sub: 'По вашим реквизитам ЕРИП; вы подтверждаете, когда деньги придут' },
];

/** Опасная зона: архив, передача владения, удаление — только владелец (POST /orgs/:id/archive, /transfer, DELETE /orgs/:id). */
export const DANGER_ACTIONS = [
  { id: 'archive', title: 'Архивировать организацию', sub: 'Группа пропадёт из кабинета, каталога и Mini App, данные сохранятся. Вернуть — через поддержку.', action: 'Архивировать' },
  { id: 'transfer', title: 'Передать владение', sub: 'Новый владелец — игрок или организатор группы. Вы останетесь организатором.', action: 'Передать' },
  { id: 'delete', title: 'Удалить организацию', sub: 'События, касса, абонементы и записи будут удалены навсегда.', action: 'Удалить' },
] as const;
