'use client';

import { useRouter } from 'next/navigation';
import { Button, Card, DateBadge, EmptyState, Meter } from '@volley/design-system';
import { evDate } from '../cabinet.data';
import { useOrgEvents } from '../../_lib/api/events';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES, eventRoute } from '../routes';
import { UPCOMING_LIMIT } from './dashboard.data';
import styles from './Dashboard.module.css';

/** Ближайшие события (GET /orgs/:id/events?filter=upcoming): дата, заполненность и переход в карточку события.
 *  Статусы оплаты и очереди убраны (решение продукта) — они в карточке события. */
export function UpcomingEvents() {
  const router = useRouter();
  const list = useOrgEvents(useCurrentOrgId(), 'upcoming');
  const upcoming = (list.data?.items ?? []).filter(e => !e.past && !e.cancelled).slice(0, UPCOMING_LIMIT);

  const go = (href: string) => (e: { preventDefault(): void }) => {
    e.preventDefault();
    router.push(href);
  };

  return (
    <Card variant="paper" as="section" className={styles.panel} aria-labelledby="dash-upcoming">
      <div className={styles.head}>
        <h2 id="dash-upcoming" className={styles.h}>
          Ближайшие события
        </h2>
        <Button
          variant="ghost"
          size="sm"
          icon="chevronR"
          iconPosition="right"
          href={CABINET_ROUTES.events}
          onClick={go(CABINET_ROUTES.events)}
        >
          Все события
        </Button>
      </div>

      {list.data && upcoming.length === 0 ? (
        <EmptyState
          size="sm"
          titleAs="h3"
          icon="calendar"
          title="Событий пока нет"
          description="Создайте первую тренировку — игроки увидят её в Mini App и смогут записаться."
          actions={
            <Button size="sm" icon="plus" href={CABINET_ROUTES.eventNew} onClick={go(CABINET_ROUTES.eventNew)}>
              Новое событие
            </Button>
          }
          className={styles.emptyState}
        />
      ) : null}
      <ul className={styles.events}>
        {upcoming.map(e => (
          <li key={e.id} className={styles.event}>
            <DateBadge dow={e.dow} day={e.dnum} label={evDate(e)} />
            <div className={styles.eventBody}>
              <div className={styles.eventTop}>
                <div className={styles.eventName}>{e.m}</div>
                <span className={styles.eventFill} aria-label={`Занято ${e.main} мест`}>
                  {e.main}
                </span>
              </div>
              <div className={styles.eventMeta}>
                {e.t} · {e.venue}
              </div>
              <Meter value={e.meter} tone="capacity" label={`Заполненность ${e.meter}%`} className={styles.meter} />
            </div>
            <div className={styles.eventSide}>
              <Button
                variant="ghost"
                size="sm"
                icon="chevronR"
                iconPosition="right"
                href={eventRoute(e.id)}
                onClick={go(eventRoute(e.id))}
                aria-label={`Открыть событие «${e.m}», ${evDate(e)}`}
              >
                Открыть
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
