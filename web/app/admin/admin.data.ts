/* ============================================================
   Админка платформы — адреса, метки и формат. Данные — /api/v1/admin/* (web/app/_lib/api/admin.ts).
   ============================================================ */
import type { ChipTone } from '@volley/design-system';
import type { AccessKind, AdminOrg } from '../_lib/api/admin';
import { dayLabel, zoned } from '../_lib/api/format';
import { plural } from '../cabinet/cabinet.data';

export const ADMIN_ROUTES = {
  orgs: '/admin',
  purchases: '/admin/purchases',
  reports: '/admin/reports',
  support: '/admin/support',
  users: '/admin/users',
  audit: '/admin/audit',
} as const;

export const daysWord = (n: number) => plural(n, ['день', 'дня', 'дней']);

/** Доступ организации — чип в таблице. */
export function accessChip(a: AdminOrg['access']): { label: string; tone: ChipTone } {
  switch (a.kind) {
    case 'requested':
      return { label: 'Запрос периода', tone: 'amber' };
    case 'trial':
      return a.unlimited ? { label: `Период · ${a.daysLeft} дн.`, tone: 'grass' } : { label: 'Период истёк', tone: 'neutral' };
    case 'credits':
      return { label: 'Credits', tone: 'neutral' };
    case 'none':
      return { label: 'Нет доступа', tone: 'neutral' };
  }
}

export const ACCESS_TABS: { value: 'all' | AccessKind | 'blocked'; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'requested', label: 'Запросы периода' },
  { value: 'trial', label: 'Бесплатный период' },
  { value: 'credits', label: 'Credits' },
  { value: 'none', label: 'Без доступа' },
  { value: 'blocked', label: 'Заблокированы' },
];

/** «15 окт 2026» — дата в таблицах админки. */
export function dateLabel(iso: string) {
  const z = zoned(iso);
  return `${dayLabel(iso)} ${z.year}`;
}

/** «15 октября, 14:22». */
export function dateTimeLabel(iso: string) {
  return `${dayLabel(iso)}, ${zoned(iso).time}`;
}

/** Действия журнала — людьми. Неизвестное действие показывается кодом. */
export const AUDIT_ACTION: Record<string, string> = {
  'admin.trial_approve': 'Одобрен бесплатный период',
  'admin.trial_decline': 'Отказ в бесплатном периоде',
  'admin.credits_grant': 'Начислены credits',
  'admin.org_block': 'Организация заблокирована',
  'admin.org_unblock': 'Организация разблокирована',
  'admin.user_block': 'Пользователь заблокирован',
  'admin.user_unblock': 'Пользователь разблокирован',
  'admin.purchase_confirm': 'Счёт оплачен',
  'admin.purchase_cancel': 'Счёт отменён админом',
  'club.report': 'Жалоба на группу',
  'admin.report_hidden': 'Скрыта из каталога по жалобе',
  'admin.report_blocked': 'Заблокирована по жалобе',
  'admin.report_dismissed': 'Жалоба отклонена',
  'admin.org_hide': 'Скрыта из каталога',
  'admin.org_unhide': 'Возвращена в каталог',
  'admin.org_access': 'Админ работал в организации',
  'trial.request': 'Запрос бесплатного периода',
  'credits.purchase': 'Счёт на пакет credits',
  'credits.purchase_cancel': 'Счёт отменён',
  'org.create': 'Создана организация',
  'org.update': 'Изменён профиль',
  'org.settings': 'Изменены настройки',
  'org.privacy': 'Изменена приватность',
  'org.archive': 'Организация в архиве',
  'org.delete': 'Организация удалена',
  'org.transfer': 'Передано владение',
  'event.create': 'Создано событие',
  'event.update': 'Изменено событие',
  'event.cancel': 'Отменено событие',
  'series.create': 'Создана серия',
  'series.stop': 'Остановлена серия',
  'member.approve': 'Принят игрок',
  'member.decline': 'Отклонена заявка',
  'member.role': 'Сменена роль',
  'member.leave': 'Игрок вышел',
  'member.unblock': 'Игрок разблокирован',
  'payment.confirm': 'Платёж подтверждён',
  'payment.reject': 'Платёж отклонён',
  'payment.refund': 'Платёж возвращён',
  'ledger.create': 'Запись в кассе',
  'ledger.reverse': 'Сторно в кассе',
  'venue.create': 'Добавлен зал',
  'venue.archive': 'Зал в архиве',
  'plan.create': 'Создан абонемент',
  'subscription.issue': 'Выдан абонемент',
  'subscription.grant': 'Начислен абонемент (без оплаты)',
};

/** Фильтр журнала по действию — самые нужные админу. */
export const AUDIT_FILTERS = [
  { value: '', label: 'Все действия' },
  { value: 'admin.', label: 'Действия админов' },
  ...['trial.request', 'admin.trial_approve', 'admin.trial_decline', 'credits.purchase', 'admin.purchase_confirm', 'admin.purchase_cancel', 'admin.credits_grant', 'admin.org_block', 'club.report', 'admin.org_hide', 'admin.user_block', 'admin.org_access', 'event.create', 'series.create', 'event.cancel'].map(
    a => ({ value: a, label: AUDIT_ACTION[a] }),
  ),
];

/* ---------- Поддержка ---------- */

export const SUPPORT_STATUS: Record<'new' | 'in_progress' | 'resolved', { label: string; tone: ChipTone }> = {
  new: { label: 'Новое', tone: 'flame' },
  in_progress: { label: 'В работе', tone: 'neutral' },
  resolved: { label: 'Решено', tone: 'grass' },
};

/** Вложение — людьми: «Фото», «Файл»… */
export const ATTACHMENT_LABEL: Record<string, string> = {
  photo: 'Фото',
  document: 'Файл',
  video: 'Видео',
  audio: 'Аудио',
  voice: 'Голосовое',
  video_note: 'Видеосообщение',
  animation: 'GIF',
  sticker: 'Стикер',
};

/** «12,4 КБ» — размер файла. */
export function sizeLabel(bytes: number | null) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}

