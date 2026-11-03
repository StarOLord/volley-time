'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { Button, Caption, Card, ChipButton, IconButton, capacityTone, useActionSheet } from '@volley/design-system';
import { cx } from '../../../../_components/cx';
import type { ApiEvent } from '../../../../_lib/api/events';
import { eventRoute } from '../../../routes';
import { MONTH_GEN, MONTH_SHORT, MONTH_TITLE } from '../../events.data';
import styles from './EventsCalendar.module.css';

const DOWS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
/** Сколько плашек событий помещается в ячейку; остальные — «+N ещё». */
const SHOWN = 2;

interface Cell {
  m: number;
  d: number;
  /** «2026-10-16» — ключ дня, как ApiEvent.dayKey. */
  key: string;
}

const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Сетка месяца с понедельника: хвост прошлого месяца, весь месяц, начало следующего до конца недели. */
function monthCells(year: number, month: number): Cell[] {
  const first = new Date(year, month - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month, 0).getDate();
  const total = Math.ceil((lead + days) / 7) * 7;
  const cells: Cell[] = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(year, month - 1, 1 - lead + i);
    cells.push({ m: d.getMonth() + 1, d: d.getDate(), key: keyOf(d) });
  }
  return cells;
}

const INTERACTIVE = 'a,button';

interface EventsCalendarProps {
  events: ApiEvent[];
  year: number;
  /** 1–12. */
  month: number;
  onMonth: (year: number, month: number) => void;
}

/** Календарь событий на месяц: события месяца — запросом с границами сетки (from / to). */
export function EventsCalendar({ events, year, month, onMonth }: EventsCalendarProps) {
  const router = useRouter();
  const openSheet = useActionSheet();

  const byDay = new Map<string, ApiEvent[]>();
  for (const e of events) {
    byDay.set(e.dayKey, [...(byDay.get(e.dayKey) ?? []), e].sort((a, b) => a.t.localeCompare(b.t)));
  }
  const shift = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    onMonth(d.getFullYear(), d.getMonth() + 1);
  };
  const today = new Date();

  const openDay = (list: ApiEvent[], c: Cell) => {
    if (list.length === 1) {
      router.push(eventRoute(list[0].id));
      return;
    }
    openSheet({
      title: `${c.d} ${MONTH_SHORT[c.m - 1]} · ${list.length} события`,
      sub: 'Выберите тренировку',
      items: list.map(e => ({
        icon: 'calendar' as const,
        label: `${e.t} · ${e.m}`,
        sub: e.main,
        onSelect: () => router.push(eventRoute(e.id)),
      })),
    });
  };

  /* Клик по свободному месту ячейки — как в макете; клавиатура — через плашки и счётчик. */
  const onCellClick = (list: ApiEvent[], c: Cell) => (ev: MouseEvent<HTMLDivElement>) => {
    if (!list.length || (ev.target as Element).closest(INTERACTIVE)) return;
    openDay(list, c);
  };

  return (
    <Card variant="paper" className={styles.card}>
      <div className={styles.head}>
        <h2 className={styles.title}>
          {MONTH_TITLE[month - 1]} {year}
        </h2>
        <div className={styles.nav}>
          <IconButton icon="chevronL" label="Предыдущий месяц" size="sm" onClick={() => shift(-1)} />
          <Button variant="ghost" size="sm" onClick={() => onMonth(today.getFullYear(), today.getMonth() + 1)}>
            Сегодня
          </Button>
          <IconButton icon="chevronR" label="Следующий месяц" size="sm" onClick={() => shift(1)} />
        </div>
      </div>

      <div className={styles.scroll}>
        <div className={styles.grid}>
          {DOWS.map(d => (
            <Caption key={d} className={styles.dow} aria-hidden>
              {d}
            </Caption>
          ))}
          {monthCells(year, month).map(c => {
            const list = byDay.get(c.key) ?? [];
            const dim = c.m !== month;
            const extra = list.length - SHOWN;
            const dayLabel = `${c.d} ${MONTH_GEN[c.m - 1]}`;
            return (
              <div
                key={c.key}
                className={cx(styles.cell, dim && styles.dim, list.length > 0 && styles.has)}
                onClick={onCellClick(list, c)}
              >
                <div className={styles.cellHead}>
                  <span className={styles.day}>{c.d}</span>
                  {list.length > 1 && (
                    <ChipButton
                      size="sm"
                      aria-label={`${dayLabel}: ${list.length} события — выбрать`}
                      onClick={() => openDay(list, c)}
                    >
                      {list.length}
                    </ChipButton>
                  )}
                </div>
                {list.slice(0, SHOWN).map(e => (
                  <Link
                    key={e.id}
                    href={eventRoute(e.id)}
                    className={cx(styles.pill, e.past || e.cancelled ? styles.past : styles[capacityTone(e.meter)])}
                    aria-label={`${dayLabel}, ${e.t} · ${e.m} · ${e.main}`}
                  >
                    <span className={styles.pillTitle}>
                      {e.t} {e.m}
                    </span>
                    <span className={styles.pillSub}>
                      {e.main}
                      {e.pending ? ` · +${e.pending}` : ''}
                    </span>
                  </Link>
                ))}
                {extra > 0 && (
                  <ChipButton size="sm" className={styles.more} onClick={() => openDay(list, c)}>
                    +{extra} ещё
                  </ChipButton>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
