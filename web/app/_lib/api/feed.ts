'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IconName, ToneIconTone } from '@volley/design-system';
import type { Schemas } from '@volley/api-client';
import { api, unwrap } from './client';
import { DEFAULT_TZ, dayLabel, zoned } from './format';

/* ---------- Лента уведомлений — GET /me/notifications, POST /me/notifications/read ----------
   Одна лента на человека: audience=player — Mini App игрока, audience=organizer&orgId — кабинет и
   Mini App организатора. Здесь — запросы и общий маппинг шаблона в иконку, тон, день и время;
   карточки и адреса действий каждый экран собирает сам. */

export type FeedItem = Schemas['FeedDto']['items'][number];
export type FeedAudience = 'player' | 'organizer';

export const FEED_DAYS = ['Сегодня', 'Вчера', 'Ранее'] as const;
export type FeedDay = (typeof FEED_DAYS)[number];

const feedKey = (audience?: FeedAudience, orgId?: string) => ['me', 'notifications', ...(audience ? [audience, orgId] : [])] as const;

/** Лента: игрока — вся, организатора — только выбранной организации (без orgId не запрашивается). */
export function useFeed(audience: FeedAudience, orgId?: string) {
  return useQuery({
    queryKey: feedKey(audience, orgId),
    queryFn: () => unwrap(api.GET('/api/v1/me/notifications', { params: { query: { audience, limit: 50, ...(orgId ? { orgId } : {}) } } })),
    enabled: audience === 'player' || !!orgId,
    refetchInterval: 30_000,
  });
}

/** Непрочитанные в загруженной ленте. `unread` из ответа считает по всем лентам человека (игрок + все
 *  организации), поэтому счётчик экрана — по самим строкам. */
export const unreadOf = (items: FeedItem[] | undefined) => (items ?? []).filter(n => !n.read);

/** Отметить прочитанными. Передавать ids строк своей ленты: без ids сервер отмечает все ленты человека. */
export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => unwrap(api.POST('/api/v1/me/notifications/read', { body: { ids } })),
    onSettled: () => qc.invalidateQueries({ queryKey: feedKey() }),
  });
}

/* ---------- Вид строки ---------- */

const LOOK: Record<string, [IconName, ToneIconTone]> = {
  'event.reminder': ['clock', 'flame'],
  'payment.confirmed': ['check', 'grass'],
  'payment.rejected': ['close', 'rose'],
  'payment.failed': ['close', 'rose'],
  'payment.refunded': ['wallet', 'amber'],
  'payment.pending': ['wallet', 'amber'],
  'waitlist.offered': ['bell', 'amber'],
  'waitlist.expired': ['clock', 'bone'],
  'event.cancelled': ['close', 'rose'],
  'event.changed': ['calendar', 'flame'],
  'event.published': ['calendar', 'grass'],
  'series.published': ['calendar', 'grass'],
  'subscription.activated': ['ticket', 'grass'],
  'subscription.expiring': ['ticket', 'amber'],
  'subscription.expired': ['ticket', 'bone'],
  'booking.debt': ['wallet', 'rose'],
  'booking.created': ['user', 'flame'],
  'booking.cancelled': ['close', 'rose'],
  'booking.cancelled_by_organizer': ['close', 'rose'],
  'member.approved': ['check', 'grass'],
  'member.declined': ['close', 'rose'],
  'member.requested': ['users', 'flame'],
  'member.joined': ['users', 'grass'],
  'event.summary': ['chart', 'flame'],
  'report.weekly': ['chart', 'grass'],
  'export.ready': ['arrowD', 'grass'],
};

/** Иконка и тон по шаблону; незнакомый шаблон — колокольчик. */
export const feedLook = (template: string): [IconName, ToneIconTone] => LOOK[template] ?? ['bell', 'bone'];

/** День группы («Сегодня / Вчера / Ранее») и время строки: сегодня и вчера — часы, раньше — дата. */
export function feedWhen(createdAt: string, now = new Date()): { day: FeedDay; time: string } {
  const z = zoned(createdAt, DEFAULT_TZ);
  const today = zoned(now, DEFAULT_TZ).key;
  const yesterday = zoned(new Date(now.getTime() - 86_400_000), DEFAULT_TZ).key;
  const day: FeedDay = z.key === today ? 'Сегодня' : z.key === yesterday ? 'Вчера' : 'Ранее';
  return { day, time: day === 'Ранее' ? dayLabel(createdAt) : z.time };
}

/** Категории ленты (поле category) — подписи фильтра. */
export const FEED_CATEGORY_LABEL: Record<string, string> = {
  payments: 'Платежи',
  bookings: 'Записи',
  members: 'Игроки',
  events: 'События',
  subscriptions: 'Абонементы',
  billing: 'Биллинг',
  reports: 'Отчёты',
};

/** Куда ведёт уведомление организатора — экран называет каждый клиент своим адресом.
 *  event — карточка события (action.eventId), download — файл выгрузки (action.exportId). */
export type OrganizerTarget = 'payments' | 'requests' | 'members' | 'events' | 'event' | 'reports' | 'download';

const ORGANIZER_ACTION: Record<string, { label: string; target: OrganizerTarget }> = {
  'payment.pending': { label: 'Проверить платежи', target: 'payments' },
  'member.requested': { label: 'Открыть заявки', target: 'requests' },
  'member.joined': { label: 'Игроки', target: 'members' },
  'booking.created': { label: 'События', target: 'events' },
  'booking.cancelled': { label: 'События', target: 'events' },
  'event.summary': { label: 'Открыть событие', target: 'event' },
  'report.weekly': { label: 'Отчёты', target: 'reports' },
  'export.ready': { label: 'Скачать файл', target: 'download' },
};

/** Действие строки: подпись, экран и id сущности из action (событие, выгрузка). Нет нужного id — без действия. */
export function organizerAction(n: Pick<FeedItem, 'template' | 'action'>): { label: string; target: OrganizerTarget; id?: string } | undefined {
  const a = ORGANIZER_ACTION[n.template];
  if (!a) return undefined;
  const act = (n.action ?? {}) as { kind?: string; eventId?: unknown; exportId?: unknown };
  if (a.target === 'event') return typeof act.eventId === 'string' ? { ...a, id: act.eventId } : { label: 'События', target: 'events' };
  if (a.target === 'download') return act.kind === 'export.download' && typeof act.exportId === 'string' ? { ...a, id: act.exportId } : undefined;
  return a;
}
