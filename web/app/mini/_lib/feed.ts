import { feedLook, feedWhen, type FeedItem as ApiFeedItem } from '../../_lib/api/feed';
import type { FeedItem } from '../_components/NotifFeed/NotifFeed';
import { MINI_ROUTES, eventRoute } from '../routes';

/* Лента GET /me/notifications → карточки NotifFeed. Иконка, тон и день — общим маппингом
   (_lib/api/feed.ts); кнопки — свои у игрока (предложение места, напоминание) и организатора. */

export { FEED_DAYS } from '../../_lib/api/feed';

type Actions = FeedItem['actions'];

export function feedItem(n: ApiFeedItem, actions?: Actions, now = new Date()): FeedItem {
  const [icon, tone] = feedLook(n.template);
  return { id: n.id, icon, tone, title: n.title, ...feedWhen(n.createdAt, now), read: n.read, actions };
}

/** Кнопки уведомления игрока. */
export function playerActions(n: ApiFeedItem): Actions {
  const kind = n.action?.kind;
  if (kind === 'waitlist.offer' && !n.read) return [{ label: 'Подтвердить запись', primary: true }];
  if (kind === 'booking.reminder' && !n.read) return [{ label: 'Подтверждаю', primary: true }];
  if (n.template.startsWith('subscription.')) return [{ label: 'Приобрести ещё', href: '/mini/subs/buy' }];
  // Новая тренировка — на её карточку («Назад» вернёт в уведомления); серия — в «Расписание»
  if (n.template === 'event.published' && typeof n.action?.eventId === 'string') return [{ label: 'Записаться', href: eventRoute(n.action.eventId, 'notifications') }];
  if (n.template === 'series.published') return [{ label: 'Расписание', href: MINI_ROUTES.schedule }];
  // Тренировка не оплачена — на её карточку: там «Оплатить»
  if (n.template === 'booking.debt' && typeof n.action?.eventId === 'string') return [{ label: 'Оплатить', primary: true, href: eventRoute(n.action.eventId, 'notifications') }];
  return undefined;
}
