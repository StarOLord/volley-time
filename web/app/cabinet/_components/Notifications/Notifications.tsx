'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Caption, Drawer, EmptyState, IconButton, Segmented, ToneIcon, useToast } from '@volley/design-system';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';
import { cx } from '../../../_components/cx';
import { errorText } from '../../../_lib/api/client';
import { FEED_CATEGORY_LABEL, FEED_DAYS, unreadOf, useFeed, useMarkRead } from '../../../_lib/api/feed';
import { useCurrentOrgId } from '../../org.store';
import { cabinetNotification, type CabinetNotification } from './notifications.data';
import styles from './Notifications.module.css';

/* «Уведомления» — колокольчик в шапке кабинета (между действиями страницы и «Что нового») и шторка справа
   с лентой организатора выбранной организации (GET /me/notifications?audience=organizer&orgId). Метка на
   границе кнопки — есть непрочитанные. Строка целиком ведёт на экран действия и отмечает её прочитанной;
   «Прочитать всё» — в шапке шторки. Описание — pages/cabinet.md → «Уведомления». Отдельной страницы нет (27.11.2026). */

export function Notifications() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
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

  const openRow = (n: CabinetNotification) => {
    if (!n.read) markRead.mutate([n.id]);
    if (!n.action) return;
    // Файл выгрузки — ссылка на API: браузер скачивает его сам, шторка остаётся
    if (n.action.download) window.location.assign(n.action.href);
    else {
      setOpen(false);
      router.push(n.action.href);
    }
  };

  return (
    <>
      <IconButton
        icon="bell"
        label="Уведомления"
        badge={unread.length > 0}
        badgePlacement="edge"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      />
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Уведомления"
        actions={
          unread.length ? (
            <Button variant="ghost" icon="check" disabled={markRead.isPending} onClick={readAll}>
              Прочитать всё
            </Button>
          ) : null
        }
        toolbar={
          filters.length > 2 ? (
            <Segmented aria-label="Категория уведомлений" fullWidth options={filters} value={current} onChange={setFilter} />
          ) : undefined
        }
      >
        {feed.error && !feed.data ? (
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
        ) : !feed.data ? (
          <ListSkeleton rows={6} label="Загружаем уведомления" />
        ) : !items.length ? (
          <EmptyState
            icon="bell"
            tone="bone"
            title="Уведомлений пока нет"
            description="Здесь появятся платежи на подтверждение, записи и отмены игроков, заявки на вступление."
          />
        ) : (
          <div className={styles.days}>
            {FEED_DAYS.map(day => {
              const list = filtered.filter(n => n.day === day);
              if (!list.length) return null;
              return (
                <section key={day} aria-label={day} className={styles.day}>
                  <Caption as="h3" className={styles.dayTitle}>
                    {day}
                  </Caption>
                  <ul className={styles.list}>
                    {list.map(n => (
                      <li key={n.id}>
                        <a
                          href={n.action?.href ?? '#'}
                          className={cx(styles.row, n.read && styles.read)}
                          aria-label={`${n.read ? '' : 'Новое. '}${n.title}${n.action ? `. ${n.action.label}` : ''}`}
                          onClick={e => {
                            e.preventDefault();
                            openRow(n);
                          }}
                        >
                          <ToneIcon icon={n.icon} tone={n.read ? 'bone' : n.tone} />
                          <span className={styles.body}>
                            <span className={styles.title}>{n.title}</span>
                            <span className={styles.meta}>
                              {n.time} · {FEED_CATEGORY_LABEL[n.cat] ?? 'Прочее'}
                            </span>
                          </span>
                          <span className={styles.aside}>{n.read ? null : <span className={styles.dot} aria-hidden />}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </Drawer>
    </>
  );
}
