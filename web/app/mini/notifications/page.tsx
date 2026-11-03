'use client';

import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, useToast } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { unreadOf, useFeed, useMarkRead } from '../../_lib/api/feed';
import { useAcceptWaitlist, useConfirmBooking } from '../../_lib/api/player';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { NotifFeed } from '../_components/NotifFeed/NotifFeed';
import { FEED_DAYS, feedItem, playerActions } from '../_lib/feed';
import { MINI_ROUTES } from '../routes';
import styles from './Notifications.module.css';

/** Уведомления игрока (GET /me/notifications?audience=player): напоминания, оплаты, место из листа ожидания.
 *  «Хочу войти» — POST /waitlist/:id/accept, «Подтверждаю» — POST /bookings/:id/confirm. */
export default function PlayerNotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const feed = useFeed('player');
  const markRead = useMarkRead();
  const accept = useAcceptWaitlist();
  const confirmBooking = useConfirmBooking();
  const raw = feed.data?.items ?? [];
  const list = raw.map(n => feedItem(n, playerActions(n)));
  const unread = unreadOf(raw);
  const fail = (e: unknown) => toast(errorText(e), { tone: 'danger' });

  return (
    <MiniPage
      title="Уведомления"
      back={MINI_ROUTES.home}
      tabs="player"
      actions={
        unread.length ? (
          <Button size="sm" variant="ghost" onClick={() => markRead.mutate(unread.map(n => n.id), { onSuccess: () => toast('Все отмечены прочитанными') })}>
            Прочитать всё
          </Button>
        ) : undefined
      }
    >
      {feed.error && !feed.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState icon="bell" tone="rose" title="Не удалось загрузить уведомления" description={errorText(feed.error)} actions={<Button size="sm" onClick={() => void feed.refetch()}>Повторить</Button>} />
        </Card>
      ) : !feed.data ? null : list.length === 0 ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState icon="bell" tone="bone" title="Уведомлений пока нет" description="Здесь появятся напоминания о тренировках, подтверждения оплат и свободные места из листа ожидания." />
        </Card>
      ) : (
        <NotifFeed
          items={list}
          days={FEED_DAYS}
          onAction={(n, _label, href) => {
            const src = raw.find(x => x.id === n.id);
            markRead.mutate([n.id]);
            const a = src?.action as { kind?: string; entryId?: string; bookingId?: string } | null | undefined;
            if (a?.kind === 'waitlist.offer' && a.entryId)
              accept.mutate({ entryId: a.entryId, eventId: '' }, { onSuccess: () => toast('Вы в составе!'), onError: fail });
            else if (a?.kind === 'booking.reminder' && a.bookingId)
              confirmBooking.mutate({ bookingId: a.bookingId }, { onSuccess: () => toast('Спасибо, ждём на тренировке'), onError: fail });
            else if (href) router.push(href);
          }}
        />
      )}
    </MiniPage>
  );
}
