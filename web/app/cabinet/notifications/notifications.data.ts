/* ============================================================
   Уведомления организатора — лента GET /me/notifications?audience=organizer&orgId.
   Иконка, тон и день — общим маппингом (_lib/api/feed.ts); действие строки ведёт
   на экран кабинета — адрес из CABINET_ROUTES.
   ============================================================ */
import type { IconName, ToneIconTone } from '@volley/design-system';
import { feedLook, feedWhen, organizerAction, type FeedDay, type FeedItem, type OrganizerTarget } from '../../_lib/api/feed';
import { exportDownloadUrl } from '../../_lib/api/reports';
import { CABINET_ROUTES, eventRoute } from '../routes';

export interface CabinetNotification {
  id: string;
  /** Категория ленты (payments, bookings, members…) — по ней фильтр. */
  cat: string;
  icon: IconName;
  tone: ToneIconTone;
  title: string;
  time: string;
  day: FeedDay;
  read: boolean;
  /** download — ссылка на файл выгрузки: браузер скачивает его сам, без перехода по экранам. */
  action?: { label: string; href: string; download?: boolean };
}

const TARGET_HREF: Record<OrganizerTarget, (id?: string) => string> = {
  payments: () => CABINET_ROUTES.ledger,
  requests: () => `${CABINET_ROUTES.members}?tab=request`,
  members: () => CABINET_ROUTES.members,
  events: () => CABINET_ROUTES.events,
  event: id => eventRoute(id!),
  reports: () => CABINET_ROUTES.reports,
  download: id => exportDownloadUrl(id!),
};

export function cabinetNotification(n: FeedItem, now = new Date()): CabinetNotification {
  const [icon, tone] = feedLook(n.template);
  const a = organizerAction(n);
  return {
    id: n.id,
    cat: n.category,
    icon,
    tone,
    title: n.title,
    ...feedWhen(n.createdAt, now),
    read: n.read,
    action: a ? { label: a.label, href: TARGET_HREF[a.target](a.id), download: a.target === 'download' } : undefined,
  };
}
