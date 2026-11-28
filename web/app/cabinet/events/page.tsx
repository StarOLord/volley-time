'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button, Card, EmptyState, Segmented, useConfirm, useToast } from '@volley/design-system';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { errorText } from '../../_lib/api/client';
import { useEventAction, useOrgEvents, type ApiEvent, type EventAction } from '../../_lib/api/events';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES, eventRoute } from '../routes';
import { EventsCalendar } from './_components/EventsCalendar/EventsCalendar';
import { EventsTable } from './_components/EventsTable/EventsTable';
import { EVENTS_VIEW_OPTIONS, monthRange, sortEvents, type EventFilter, type EventsView } from './events.data';
import { useCreditsRequired } from '../../_components/useCreditsRequired';
import styles from './events.module.css';

const CANCEL_TEXT =
  'Все записи будут отменены, игроки получат уведомление, сессии абонементов вернутся. Оплату картой вернём автоматически, а наличные, переводы и ЕРИП останутся у вас — игрокам они засчитаются как оплата следующей тренировки.';

/** События — календарь (по умолчанию, 28.11.2026) и список: GET /orgs/:id/events?filter (календарь — с границами
 *  месяца). Страница на высоту окна: календарь и таблица растягиваются, таблица листается страницами.
 *  Действия в меню строки — публикация черновика, закрытие и открытие записи, отмена. */
export default function EventsPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [view, setView] = useState<EventsView>('calendar');
  const [filter, setFilter] = useState<EventFilter>('all');
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  const orgId = useCurrentOrgId();
  const calendar = view === 'calendar';
  const range = useMemo(() => (calendar ? monthRange(month.year, month.month) : undefined), [calendar, month]);
  const list = useOrgEvents(orgId, calendar ? 'all' : filter, range);
  const action = useEventAction();
  const counts = list.data?.counts;
  const rows = useMemo(() => sortEvents(list.data?.items ?? []), [list.data]);
  /* Счётчики — по всей организации, не по месяцу: ноль везде — событий нет совсем */
  const nothing = !!counts && counts.upcoming + counts.past + counts.cancelled === 0;

  const creditsRequired = useCreditsRequired();
  const DONE: Record<EventAction, (e: ApiEvent) => string> = {
    publish: e => `«${e.m}» опубликовано`,
    close: () => 'Запись закрыта',
    reopen: () => 'Запись открыта',
    cancel: e => `«${e.m}» отменено`,
  };
  const run = async (e: ApiEvent, a: EventAction) => {
    if (a === 'cancel' && !(await confirm({ title: 'Отменить событие?', description: CANCEL_TEXT, confirmLabel: 'Отменить', danger: true }))) return;
    action.mutate(
      { id: e.id, action: a },
      { onSuccess: () => toast(DONE[a](e)), onError: err => creditsRequired(err) || toast(errorText(err), { tone: 'danger' }) },
    );
  };

  return (
    <CabinetPage
      title="События"
      fill
      toolbar={<Segmented<EventsView> aria-label="Вид" options={EVENTS_VIEW_OPTIONS} value={view} onChange={setView} />}
      actions={
        <Button icon="plus" href={CABINET_ROUTES.eventNew}>
          Новая тренировка
        </Button>
      }
    >
      {list.error && !list.data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="calendar"
            tone="rose"
            title="Не удалось загрузить события"
            description={errorText(list.error)}
            actions={<Button size="sm" onClick={() => void list.refetch()}>Повторить</Button>}
          />
        </Card>
      ) : nothing ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="calendar"
            title="Событий пока нет"
            description="Создайте первую тренировку — игроки увидят её в Mini App и смогут записаться. Регулярные тренировки — повтором «Каждую неделю»: даты создаются сами."
            actions={
              <Button size="sm" icon="plus" href={CABINET_ROUTES.eventNew}>
                Новая тренировка
              </Button>
            }
          />
        </Card>
      ) : calendar ? (
        <EventsCalendar events={rows} year={month.year} month={month.month} loading={!list.data} onMonth={(year, m) => setMonth({ year, month: m })} />
      ) : (
        <EventsTable
          rows={rows}
          loading={!list.data}
          filter={filter}
          onFilter={setFilter}
          counts={counts}
          onOpen={e => router.push(eventRoute(e.id))}
          onAction={(e, a) => void run(e, a)}
        />
      )}
    </CabinetPage>
  );
}
