'use client';

import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, IconButton, useActionSheet, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { organizerAction, unreadOf, useFeed, useMarkRead, type OrganizerTarget } from '../../../_lib/api/feed';
import { useCurrentOrgId } from '../../../cabinet/org.store';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { NotifFeed } from '../../_components/NotifFeed/NotifFeed';
import { FEED_DAYS, feedItem } from '../../_lib/feed';
import { MINI_ROUTES, orgEventRoute, orgSettingsRoute } from '../../routes';
import styles from './OrgNotifications.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

/** Куда ведёт действие уведомления в Mini App: та же лента, что в кабинете, адреса — свои.
 *  Файл выгрузки скачивается только в веб-кабинете (cookie-сессия сайта) — в Mini App без кнопки. */
const TARGET_HREF: Record<OrganizerTarget, ((id?: string) => string) | null> = {
  payments: () => MINI_ROUTES.orgPayments,
  requests: () => `${MINI_ROUTES.orgMembers}?seg=request`,
  members: () => MINI_ROUTES.orgMembers,
  events: () => MINI_ROUTES.org,
  event: id => orgEventRoute(id!, 'notifications'),
  reports: () => MINI_ROUTES.orgReports,
  download: null,
};

/** Уведомления организатора (GET /me/notifications?audience=organizer&orgId): записи и отмены, оплаты на
 *  подтверждение, заявки и вступления. Действие отмечает строку прочитанной (POST /me/notifications/read). */
export default function OrgNotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const openSheet = useActionSheet();
  const feed = useFeed('organizer', useCurrentOrgId());
  const markRead = useMarkRead();
  const raw = feed.data?.items ?? [];
  const unread = unreadOf(raw);
  const items = raw.map(n => {
    const a = organizerAction(n);
    const href = a && TARGET_HREF[a.target]?.(a.id);
    return feedItem(n, a && href ? [{ label: a.label, href, primary: !n.read }] : undefined);
  });

  const readAll = () =>
    markRead.mutate(
      unread.map(n => n.id),
      { onSuccess: () => toast('Все отмечены прочитанными'), onError: e => toast(errorText(e), { tone: 'danger' }) },
    );

  return (
    <MiniPage
      title="Уведомления"
      back={MINI_ROUTES.org}
      tabs="org"
      actions={
        <IconButton
          icon="more"
          label="Действия"
          onClick={() =>
            openSheet({
              title: 'Уведомления',
              items: [
                ...(unread.length ? [{ icon: 'check' as const, label: 'Прочитать всё', onSelect: readAll }] : []),
                { icon: 'settings', label: 'Настройки уведомлений', onSelect: () => router.push(orgSettingsRoute('notifications')) },
              ],
            })
          }
        />
      }
    >
      {feed.error && !feed.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="bell"
            tone="rose"
            title="Не удалось загрузить уведомления"
            description={errorText(feed.error)}
            actions={
              <Button size="sm" onClick={() => void feed.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : !feed.data ? (
        <ListSkeleton rows={5} label="Загружаем уведомления" />
      ) : items.length === 0 ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState icon="bell" tone="bone" title="Новых событий нет" description="Сюда приходят записи и отмены, оплаты на подтверждение, заявки и вступления в группу." />
        </Card>
      ) : (
        <NotifFeed
          items={items}
          days={FEED_DAYS}
          onAction={(n, _label, href) => {
            if (!n.read) markRead.mutate([n.id]);
            if (href) router.push(href);
          }}
        />
      )}
    </MiniPage>
  );
}
