'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  Button,
  Card,
  Chip,
  ChipButton,
  EmptyState,
  Menu,
  Meter,
  Segmented,
  Table,
  useConfirm,
  useToast,
} from '@volley/design-system';
import type { TableColumn } from '@volley/design-system';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { evDate } from '../cabinet.data';
import { errorText } from '../../_lib/api/client';
import { useEventAction, useOrgEvents, type ApiEvent, type EventAction } from '../../_lib/api/events';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES, eventRoute } from '../routes';
import { ScheduleTemplates } from './_components/ScheduleTemplates/ScheduleTemplates';
import { EventsCalendar } from './_components/EventsCalendar/EventsCalendar';
import { EVENT_FILTERS, monthRange, type EventFilter } from './events.data';
import { useCreditsRequired } from '../../_components/useCreditsRequired';
import styles from './events.module.css';

type View = 'list' | 'calendar' | 'templates';

/** События — список и календарь: GET /orgs/:id/events?filter (календарь — с границами месяца).
 *  Действия в меню строки — публикация черновика, закрытие и открытие записи, отмена. */
export default function EventsPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [view, setView] = useState<View>('list');
  const [filter, setFilter] = useState<EventFilter>('all');
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  const orgId = useCurrentOrgId();
  const range = useMemo(() => (view === 'calendar' ? monthRange(month.year, month.month) : undefined), [view, month]);
  const list = useOrgEvents(orgId, filter, range);
  const action = useEventAction();
  const counts = list.data?.counts;
  /* Сначала предстоящие по дате, затем прошедшие — новые сверху */
  const rows = useMemo(() => {
    const items = list.data?.items ?? [];
    return [...items].sort(
      (x, y) => Number(x.past) - Number(y.past) || (x.past ? y.dto.startsAt.localeCompare(x.dto.startsAt) : x.dto.startsAt.localeCompare(y.dto.startsAt)),
    );
  }, [list.data]);
  const nothing = !!counts && filter === 'all' && !range && rows.length === 0;

  const creditsRequired = useCreditsRequired();
  const run = (e: ApiEvent, a: EventAction, done: string) =>
    action.mutate(
      { id: e.id, action: a },
      { onSuccess: () => toast(done), onError: err => creditsRequired(err) || toast(errorText(err), { tone: 'danger' }) },
    );

  const cancelEvent = async (e: ApiEvent) => {
    const ok = await confirm({
      title: 'Отменить событие?',
      description: 'Все записи будут отменены, игроки получат уведомление, сессии абонементов вернутся. Оплату картой вернём автоматически, наличные, переводы и ЕРИП появятся в «Вернуть деньги» на обзоре.',
      confirmLabel: 'Отменить',
      danger: true,
    });
    if (ok) run(e, 'cancel', `«${e.m}» отменено`);
  };

  const columns: TableColumn<ApiEvent>[] = [
    {
      key: 'date',
      header: 'Дата',
      width: '90px',
      render: e => (
        <>
          <div className={styles.dateDay}>
            {e.dow} {e.dnum}
          </div>
          <div className={styles.monoSub}>
            {e.month} · {e.t}
          </div>
        </>
      ),
    },
    {
      key: 'title',
      header: 'Тренировка',
      width: '1.6fr',
      render: e => (
        <>
          <div className={styles.title}>{e.m}</div>
        </>
      ),
    },
    { key: 'venue', header: 'Зал', width: '160px', render: e => <span className={styles.venue}>{e.venue}</span> },
    {
      key: 'roster',
      header: 'Состав',
      width: '140px',
      render: e => (
        <>
          <div className={styles.monoStrong}>{e.main}</div>
          <Meter value={e.meter} tone="capacity" label={`Заполнено ${e.meter}%`} className={styles.meter} />
        </>
      ),
    },
    {
      key: 'paid',
      header: 'Оплаты',
      width: '140px',
      render: e => (
        <>
          <div className={styles.paid}>
            {e.paid}
            {e.pending > 0 && (
              <span className={styles.pending} aria-label={`ещё ${e.pending} ждут подтверждения`}>
                +{e.pending}
              </span>
            )}
          </div>
        </>
      ),
    },
    {
      key: 'status',
      header: 'Статус',
      width: '110px',
      render: e =>
        e.cancelled ? (
          <Chip tone="rose">{e.st}</Chip>
        ) : e.draft ? (
          <Chip tone="amber">{e.st}</Chip>
        ) : e.okAll && e.past ? (
          <Chip tone="grass">OK</Chip>
        ) : e.wait ? (
          <Chip tone="queue">{e.st}</Chip>
        ) : (
          <Chip>{e.st}</Chip>
        ),
    },
    {
      key: 'menu',
      header: '',
      width: '40px',
      align: 'right',
      render: e => (
        <Menu
          label={`Действия с событием «${e.m}», ${evDate(e)}`}
          items={[
            { icon: 'globe', label: 'Открыть событие', onSelect: () => router.push(eventRoute(e.id)) },
            ...(e.past || e.cancelled
              ? []
              : [
                  e.draft
                    ? { icon: 'send' as const, label: 'Опубликовать', onSelect: () => run(e, 'publish', `«${e.m}» опубликовано`) }
                    : e.dto.status === 'closed'
                      ? { icon: 'check' as const, label: 'Открыть запись', onSelect: () => run(e, 'reopen', 'Запись открыта') }
                      : { icon: 'close' as const, label: 'Закрыть запись', onSelect: () => run(e, 'close', 'Запись закрыта') },
                  'divider' as const,
                  { icon: 'close' as const, label: 'Отменить событие', tone: 'danger' as const, onSelect: () => void cancelEvent(e) },
                ]),
          ]}
        />
      ),
    },
  ];

  return (
    <CabinetPage
      title="События"
      sub="Все тренировки и игры организации"
      actions={
        <>
          <Segmented<View>
            aria-label="Вид"
            options={[
              { value: 'list', label: 'Список' },
              { value: 'calendar', label: 'Календарь' },
              { value: 'templates', label: 'Шаблоны' },
            ]}
            value={view}
            onChange={setView}
          />
          <Button size="sm" icon="plus" href={CABINET_ROUTES.eventNew}>
            Новое событие
          </Button>
        </>
      }
    >
      {view === 'templates' ? (
        <ScheduleTemplates />
      ) : list.error && !list.data ? (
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
            description="Создайте первую тренировку — игроки увидят её в Mini App и смогут записаться. Регулярные тренировки удобнее завести шаблоном расписания."
            actions={
              <>
                <Button size="sm" icon="plus" href={CABINET_ROUTES.eventNew}>
                  Новое событие
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setView('templates')}>
                  Шаблоны расписания
                </Button>
              </>
            }
          />
        </Card>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div role="radiogroup" aria-label="Фильтр событий" className={styles.filters}>
              {EVENT_FILTERS.map(f => (
                <ChipButton
                  key={f.value}
                  size="md"
                  role="radio"
                  selected={filter === f.value}
                  count={f.count && counts ? counts[f.count] : undefined}
                  onClick={() => setFilter(f.value)}
                >
                  {f.label}
                </ChipButton>
              ))}
            </div>
          </div>

          {view === 'calendar' ? (
            <EventsCalendar events={rows} year={month.year} month={month.month} onMonth={(year, m) => setMonth({ year, month: m })} />
          ) : (
            <>
              <Table variant="paper"
                aria-label="События"
                columns={columns}
                rows={rows}
                rowKey={e => e.id}
                onRowClick={e => router.push(eventRoute(e.id))}
                rowLabel={e => `${e.m}, ${evDate(e)}, ${e.t}`}
                dimRow={e => e.past || e.cancelled}
                empty={!list.data ? 'Загружаем события…' : filter === 'cancelled' ? 'Отменённых событий нет' : 'Событий нет'}
              />
              <div className={styles.pager}>
                <span>{list.isFetching ? 'Обновляем…' : `Показано ${rows.length}`}</span>
              </div>
            </>
          )}
        </>
      )}
    </CabinetPage>
  );
}
