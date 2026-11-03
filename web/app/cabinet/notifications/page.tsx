'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Caption, Card, ChipButton, EmptyState, ToneIcon, useToast } from '@volley/design-system';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { cx } from '../../_components/cx';
import { errorText } from '../../_lib/api/client';
import { FEED_CATEGORY_LABEL, FEED_DAYS, unreadOf, useFeed, useMarkRead } from '../../_lib/api/feed';
import { useCurrentOrgId } from '../org.store';
import { cabinetNotification } from './notifications.data';
import styles from './Notifications.module.css';

/** Уведомления организатора (GET /me/notifications?audience=organizer&orgId): фильтр по категории — только
 *  те, что есть в ленте; группы по дням; действие отмечает строку прочитанной и ведёт на экран кабинета.
 *  «Прочитать всё» — POST /me/notifications/read с id строк этой ленты (лента игрока не трогается). */
export default function NotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const feed = useFeed('organizer', useCurrentOrgId());
  const markRead = useMarkRead();
  const raw = feed.data?.items ?? [];
  const items = raw.map(n => cabinetNotification(n));
  const unread = unreadOf(raw);

  const cats = Object.keys(FEED_CATEGORY_LABEL).filter(c => items.some(n => n.cat === c));
  const filters = [{ value: 'all', label: 'Все' }, ...cats.map(c => ({ value: c, label: FEED_CATEGORY_LABEL[c] }))];
  const current = filters.some(f => f.value === filter) ? filter : 'all';
  const filtered = current === 'all' ? items : items.filter(n => n.cat === current);

  const readAll = () =>
    markRead.mutate(
      unread.map(n => n.id),
      { onSuccess: () => toast('Все отмечены прочитанными'), onError: e => toast(errorText(e), { tone: 'danger' }) },
    );

  const open = (id: string, read: boolean, action: { href: string; download?: boolean }) => {
    if (!read) markRead.mutate([id]);
    // Файл выгрузки — ссылка на API: браузер скачивает его сам, страница остаётся
    if (action.download) window.location.assign(action.href);
    else router.push(action.href);
  };

  return (
    <CabinetPage
      title="Уведомления"
      sub="Платежи, записи и заявки игроков"
      actions={
        unread.length ? (
          <Button variant="ghost" size="sm" icon="check" disabled={markRead.isPending} onClick={readAll}>
            Прочитать всё
          </Button>
        ) : null
      }
    >
      {feed.error && !feed.data ? (
        <Card variant="paper" className={styles.emptyState}>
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
      ) : !feed.data ? null : items.length === 0 ? (
        <Card variant="paper" className={styles.emptyState}>
          <EmptyState
            icon="bell"
            tone="bone"
            title="Уведомлений пока нет"
            description="Здесь появятся платежи на подтверждение, записи и отмены игроков, заявки на вступление."
          />
        </Card>
      ) : (
        <div className={styles.filters} role="radiogroup" aria-label="Категория уведомлений">
          {filters.map(f => (
            <ChipButton
              key={f.value}
              size="md"
              role="radio"
              selected={current === f.value}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </ChipButton>
          ))}
        </div>
      )}

      <div className={styles.days}>
        {items.length > 0 && filtered.length === 0 ? (
          <Card variant="paper" className={styles.emptyCard}>
            <p className={styles.empty}>В этой категории уведомлений нет.</p>
          </Card>
        ) : null}
        {FEED_DAYS.map(day => {
          const dayItems = filtered.filter(n => n.day === day);
          if (!dayItems.length) return null;
          const headingId = `notif-${day}`;
          return (
            <section key={day} aria-labelledby={headingId}>
              <Caption as="h2" id={headingId} className={styles.dayTitle}>
                {day}
              </Caption>
              <Card variant="paper" as="ul" className={styles.list}>
                {dayItems.map(n => (
                  <li key={n.id} className={cx(styles.row, n.read && styles.read)}>
                    {/* Точка «не прочитано» — бейджем на углу иконки: не зависит от высоты строки */}
                    <span className={styles.lead}>
                      <ToneIcon icon={n.icon} tone={n.tone} />
                      {!n.read ? <span className={styles.dot} role="img" aria-label="Не прочитано" /> : null}
                    </span>
                    <div className={styles.body}>
                      <div className={styles.top}>
                        <h3 className={styles.title}>{n.title}</h3>
                        <span className={styles.time}>{n.time}</span>
                      </div>
                      {n.action ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="chevronR"
                          iconPosition="right"
                          href={n.action.href}
                          onClick={e => {
                            e.preventDefault();
                            if (n.action) open(n.id, n.read, n.action);
                          }}
                          className={styles.action}
                        >
                          {n.action.label}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </Card>
            </section>
          );
        })}
      </div>
    </CabinetPage>
  );
}
