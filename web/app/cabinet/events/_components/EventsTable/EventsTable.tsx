'use client';

import { Chip, ChipButton, Menu, Meter, Table, type TableColumn } from '@volley/design-system';
import type { ApiEvent, EventAction, EventCounts } from '../../../../_lib/api/events';
import { evDate, plural } from '../../../cabinet.data';
import { EVENT_FILTERS, type EventFilter } from '../../events.data';
import styles from './EventsTable.module.css';

export interface EventsTableProps {
  rows: ApiEvent[];
  loading?: boolean;
  filter: EventFilter;
  onFilter: (f: EventFilter) => void;
  counts?: EventCounts;
  /** Открыть карточку события. */
  onOpen: (e: ApiEvent) => void;
  /** Действие из меню строки: публикация, закрытие / открытие записи, отмена (страница подтверждает отмену). */
  onAction: (e: ApiEvent, a: EventAction) => void;
}

/** Таблица «События» (28.11.2026): над таблицей фильтры слева, поиск по названию и залу — справа,
 *  строк столько, сколько помещается в окне (пагинация). Текст 14 / 13, как у «Игроков». */
export function EventsTable({ rows, loading, filter, onFilter, counts, onOpen, onAction }: EventsTableProps) {
  const columns: TableColumn<ApiEvent>[] = [
    {
      key: 'date',
      header: 'Дата',
      width: '110px',
      render: e => (
        <>
          <div className={styles.strong}>
            {e.dow} {e.dnum}
          </div>
          <div className={styles.monoSub}>
            {e.month} · {e.t}
          </div>
        </>
      ),
    },
    { key: 'title', header: 'Тренировка', width: 'minmax(180px, 1.6fr)', render: e => <div className={styles.strong}>{e.m}</div> },
    { key: 'venue', header: 'Зал', width: 'minmax(140px, 1fr)', render: e => <span className={styles.muted}>{e.venue}</span> },
    {
      key: 'roster',
      header: 'Состав',
      width: '140px',
      render: e => (
        <>
          <div className={styles.num}>{e.main}</div>
          <Meter value={e.meter} tone="capacity" label={`Заполнено ${e.meter}%`} className={styles.meter} />
        </>
      ),
    },
    {
      key: 'paid',
      header: 'Оплаты',
      width: '120px',
      render: e => (
        <div className={styles.num}>
          {e.paid}
          {e.pending > 0 && (
            <span className={styles.pending} aria-label={`ещё ${e.pending} ждут подтверждения`}>
              +{e.pending}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Статус',
      width: '120px',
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
            { icon: 'globe', label: 'Открыть событие', onSelect: () => onOpen(e) },
            ...(e.past || e.cancelled
              ? []
              : [
                  e.draft
                    ? { icon: 'send' as const, label: 'Опубликовать', onSelect: () => onAction(e, 'publish') }
                    : e.dto.status === 'closed'
                      ? { icon: 'check' as const, label: 'Открыть запись', onSelect: () => onAction(e, 'reopen') }
                      : { icon: 'close' as const, label: 'Закрыть запись', onSelect: () => onAction(e, 'close') },
                  'divider' as const,
                  { icon: 'close' as const, label: 'Отменить событие', tone: 'danger' as const, onSelect: () => onAction(e, 'cancel') },
                ]),
          ]}
        />
      ),
    },
  ];

  return (
    <Table
      variant="paper"
      aria-label="События"
      columns={columns}
      rows={rows}
      rowKey={e => e.id}
      onRowClick={onOpen}
      rowLabel={e => `${e.m}, ${evDate(e)}, ${e.t}`}
      dimRow={e => e.past || e.cancelled}
      loading={loading}
      empty={filter === 'cancelled' ? 'Отменённых событий нет' : 'Событий нет'}
      pageSize="fill"
      countLabel={n => `${n} ${plural(n, ['событие', 'события', 'событий'])}`}
      search={{ text: e => `${e.m} ${e.venue}` }}
      toolbar={
        <div role="radiogroup" aria-label="Фильтр событий" className={styles.filters}>
          {EVENT_FILTERS.map(f => (
            <ChipButton
              key={f.value}
              size="md"
              role="radio"
              selected={filter === f.value}
              count={f.count && counts ? counts[f.count] : undefined}
              onClick={() => onFilter(f.value)}
            >
              {f.label}
            </ChipButton>
          ))}
        </div>
      }
    />
  );
}
