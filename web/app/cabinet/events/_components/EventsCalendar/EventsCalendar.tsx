'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button, Caption, Card, Chip, IconButton, Skeleton, capacityTone } from '@volley/design-system';
import { cx } from '../../../../_components/cx';
import type { ApiEvent } from '../../../../_lib/api/events';
import { eventRoute } from '../../../routes';
import { plural } from '../../../cabinet.data';
import { MONTH_GEN, MONTH_TITLE } from '../../events.data';
import styles from './EventsCalendar.module.css';

const DOWS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const DOW_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

const keyOf = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const DOT: Record<string, string> = { flame: styles.dotFlame, grass: styles.dotGrass, amber: styles.dotAmber, rose: styles.dotRose };

/** Ступень тепловой шкалы по заполнению дня (самая полная тренировка дня), --vt-heat-1…4. */
const heatOf = (pct: number) => (pct >= 95 ? styles.heat4 : pct >= 80 ? styles.heat3 : pct >= 65 ? styles.heat2 : styles.heat1);

interface EventsCalendarProps {
  /** События сетки месяца (запрос с границами from / to — с хвостами соседних недель). */
  events: ApiEvent[];
  year: number;
  /** 1–12. */
  month: number;
  onMonth: (year: number, month: number) => void;
  /** Данные месяца ещё грузятся: дни без заливки, справа — болванки. */
  loading?: boolean;
  /** «Сегодня» — для демо и тестов; по умолчанию текущая дата. */
  today?: Date;
}

/** Календарь «Месяц» (28.11.2026, вариант 10 демо «Обзора»): тепловая карта заполнения по дням —
 *  чем синее день, тем полнее зал; справа — тренировки выбранного дня, строка ведёт в карточку события.
 *  Отменённые события заливку не дают: день только с отменой — серый с пометкой «отмена». */
export function EventsCalendar({ events, year, month, onMonth, loading, today = new Date() }: EventsCalendarProps) {
  const todayKey = keyOf(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const inThisMonth = today.getFullYear() === year && today.getMonth() + 1 === month;
  const [picked, setPicked] = useState<string | null>(null);

  const byDay = new Map<string, ApiEvent[]>();
  for (const e of events) byDay.set(e.dayKey, [...(byDay.get(e.dayKey) ?? []), e]);
  for (const list of byDay.values()) list.sort((a, b) => a.t.localeCompare(b.t));

  const days = new Date(year, month, 0).getDate();
  const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const weeks = Math.ceil((lead + days) / 7);
  const monthPrefix = keyOf(year, month, 1).slice(0, 8);
  const sel = picked?.startsWith(monthPrefix) ? picked : inThisMonth ? todayKey : keyOf(year, month, 1);

  const live = events.filter(e => e.dayKey.startsWith(monthPrefix) && !e.cancelled);
  const avg = live.length ? Math.round(live.reduce((a, e) => a + e.meter, 0) / live.length) : 0;

  const shift = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setPicked(null);
    onMonth(d.getFullYear(), d.getMonth() + 1);
  };

  const selDate = new Date(Number(sel.slice(0, 4)), Number(sel.slice(5, 7)) - 1, Number(sel.slice(8, 10)));
  const selList = byDay.get(sel) ?? [];
  const selTitle = `${sel === todayKey ? 'Сегодня' : DOW_FULL[selDate.getDay()].replace(/^./, c => c.toUpperCase())}, ${selDate.getDate()} ${MONTH_GEN[selDate.getMonth()]}`;

  return (
    <div className={styles.wrap}>
      <Card variant="paper" as="section" className={styles.month} aria-labelledby="ev-month">
        <div className={styles.head}>
          <div className={styles.titles}>
            <h2 id="ev-month" className={styles.title}>
              {MONTH_TITLE[month - 1]} {year}
            </h2>
            <span className={styles.summary}>
              {loading ? '…' : live.length ? `${live.length} ${plural(live.length, ['тренировка', 'тренировки', 'тренировок'])} · заполнение ${avg}%` : 'Тренировок нет'}
            </span>
          </div>
          <div className={styles.nav}>
            <IconButton icon="chevronL" label="Предыдущий месяц" size="sm" onClick={() => shift(-1)} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPicked(todayKey);
                onMonth(today.getFullYear(), today.getMonth() + 1);
              }}
            >
              Сегодня
            </Button>
            <IconButton icon="chevronR" label="Следующий месяц" size="sm" onClick={() => shift(1)} />
          </div>
        </div>

        <div className={styles.grid} style={{ gridTemplateRows: `auto repeat(${weeks}, minmax(0, 1fr))` }} role="group" aria-label={`Дни: ${MONTH_TITLE[month - 1]} ${year}`}>
          {DOWS.map(d => (
            <Caption key={d} as="span" className={styles.dow} aria-hidden>
              {d}
            </Caption>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`lead${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const n = i + 1;
            const key = keyOf(year, month, n);
            const list = byDay.get(key) ?? [];
            const active = list.filter(e => !e.cancelled);
            const fill = active.length ? Math.max(...active.map(e => e.meter)) : null;
            const onlyCancelled = list.length > 0 && active.length === 0;
            const label = `${n} ${MONTH_GEN[month - 1]}${key === todayKey ? ', сегодня' : ''}${
              active.length ? `, тренировок: ${active.length}, заполнение ${fill}%` : onlyCancelled ? ', тренировка отменена' : ', тренировок нет'
            }`;
            return (
              <div
                key={key}
                role="button"
                tabIndex={0}
                aria-pressed={key === sel}
                aria-label={label}
                className={cx(styles.cell, fill === null ? styles.heat0 : heatOf(fill), key === sel && styles.sel)}
                onClick={() => setPicked(key)}
                onKeyDown={e => (e.key === 'Enter' || e.key === ' ' ? (e.preventDefault(), setPicked(key)) : undefined)}
              >
                <span className={styles.cellTop}>
                  <span className={cx(styles.num, key === todayKey && styles.today)}>{n}</span>
                  {active.length > 1 ? <span className={styles.many}>×{active.length}</span> : null}
                </span>
                {fill !== null ? (
                  <span className={styles.pct}>{fill}%</span>
                ) : onlyCancelled ? (
                  <span className={styles.cancel}>отмена</span>
                ) : null}
              </div>
            );
          })}
        </div>
        <span className={styles.legend} aria-hidden>
          <span>меньше</span>
          <span className={cx(styles.legendCell, styles.heat1)} />
          <span className={cx(styles.legendCell, styles.heat2)} />
          <span className={cx(styles.legendCell, styles.heat3)} />
          <span className={cx(styles.legendCell, styles.heat4)} />
          <span>полный зал</span>
        </span>
      </Card>

      <Card variant="paper" as="section" className={styles.day} aria-labelledby="ev-day">
        <div className={styles.dayHead}>
          <h2 id="ev-day" className={styles.title}>
            {selTitle}
          </h2>
          {selList.length ? <span className={styles.summary}>{`${selList.length} ${plural(selList.length, ['событие', 'события', 'событий'])}`}</span> : null}
        </div>
        {loading ? (
          <div className={styles.dayList}>
            <Skeleton width="80%" />
            <Skeleton width="60%" />
          </div>
        ) : selList.length ? (
          <ul className={styles.dayList}>
            {selList.map(e => (
              <li key={e.id}>
                <Link href={eventRoute(e.id)} className={cx(styles.row, (e.past || e.cancelled) && styles.rowPast)}>
                  <span className={styles.time}>
                    {e.t}
                    <span className={styles.timeEnd}>{e.endT}</span>
                  </span>
                  <span className={styles.grow}>
                    <span className={styles.rowTitle}>{e.m}</span>
                    <span className={styles.rowSub}>{e.venue}</span>
                    {e.cancelled ? (
                      <Chip tone="rose" className={styles.rowChip}>{e.st}</Chip>
                    ) : e.draft ? (
                      <Chip tone="amber" className={styles.rowChip}>{e.st}</Chip>
                    ) : e.wait ? (
                      <Chip tone="queue" className={styles.rowChip}>{`очередь ${e.wait}`}</Chip>
                    ) : null}
                  </span>
                  <span className={styles.fill}>
                    <span className={cx(styles.dot, e.cancelled ? styles.dotNone : DOT[capacityTone(e.meter)])} aria-hidden />
                    {e.main}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.dayEmpty}>{sel === todayKey ? 'Сегодня тренировок нет.' : 'В этот день тренировок нет.'}</p>
        )}
      </Card>
    </div>
  );
}
