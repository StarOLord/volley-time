'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, ChipButton, EmptyState, IconButton, List } from '@volley/design-system';
import { useCurrentOrgId } from '../../../cabinet/org.store';
import { EVENT_FILTERS, type EventFilter } from '../../../cabinet/events/events.data';
import { errorText } from '../../../_lib/api/client';
import { useOrgEvents } from '../../../_lib/api/events';
import { EventRow } from '../../_components/EventRow/EventRow';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { MINI_ROUTES, orgEventRoute } from '../../routes';
import { orgStatus } from '../_lib/org';
import styles from './OrgEvents.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

const EMPTY: Record<EventFilter, string> = {
  all: 'Событий пока нет',
  open: 'Нет событий с открытой записью',
  past: 'Прошедших событий нет',
  cancelled: 'Отменённых событий нет',
};

/** Все события организации (GET /orgs/:id/events?filter) — фильтры списка кабинета: все, открыта запись,
 *  прошедшие, отменённые. Сначала предстоящие по дате, затем прошедшие — новые сверху. */
export default function OrgEventsPage() {
  const router = useRouter();
  const [filter, setFilter] = useState<EventFilter>('all');
  const list = useOrgEvents(useCurrentOrgId(), filter);
  const counts = list.data?.counts;
  const rows = useMemo(() => {
    const items = list.data?.items ?? [];
    return [...items].sort(
      (x, y) => Number(x.past) - Number(y.past) || (x.past ? y.dto.startsAt.localeCompare(x.dto.startsAt) : x.dto.startsAt.localeCompare(y.dto.startsAt)),
    );
  }, [list.data]);

  return (
    <MiniPage
      title="События"
      sub={counts ? `${counts.upcoming} впереди` : undefined}
      back={MINI_ROUTES.org}
      tabs="org"
      actions={<IconButton icon="plus" label="Новая тренировка" onClick={() => router.push(MINI_ROUTES.orgEventNew)} />}
    >
      <div role="radiogroup" aria-label="Фильтр событий" className={styles.filters}>
        {EVENT_FILTERS.map(f => (
          <ChipButton key={f.value} size="md" role="radio" selected={filter === f.value} onClick={() => setFilter(f.value)}>
            {f.count && counts ? `${f.label} · ${counts[f.count]}` : f.label}
          </ChipButton>
        ))}
      </div>

      {list.error && !list.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="calendar" tone="rose" title="Не удалось загрузить события" description={errorText(list.error)} actions={<Button size="sm" onClick={() => void list.refetch()}>Повторить</Button>} />
        </Card>
      ) : !list.data ? (
        <ListSkeleton lead="badge" rows={5} label="Загружаем события" />
      ) : rows.length ? (
        <List className={styles.list}>
          {rows.map(e => (
            <EventRow key={e.id} event={e} status={orgStatus(e)} onClick={() => router.push(orgEventRoute(e.id, 'events'))} />
          ))}
        </List>
      ) : (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            size="sm"
            icon="calendar"
            title={EMPTY[filter]}
            actions={
              filter === 'all' ? (
                <Button size="sm" icon="plus" onClick={() => router.push(MINI_ROUTES.orgEventNew)}>
                  Новая тренировка
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}
    </MiniPage>
  );
}
