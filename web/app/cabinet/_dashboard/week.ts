'use client';

import { useMemo } from 'react';
import { DEFAULT_TZ, zoned } from '../../_lib/api/format';
import { useOrgEvents, type ApiEvent } from '../../_lib/api/events';
import { useCurrentOrgId } from '../org.store';

export interface WeekDay {
  /** «2026-11-27» — ключ дня в часовом поясе организации. */
  key: string;
  /** «пт». */
  dow: string;
  day: number;
  today: boolean;
  events: ApiEvent[];
}

const DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

/** Семь дней начиная с сегодня (часовой пояс организации) и тренировки по дням — из ближайших событий.
 *  Отменённые и прошедшие не входят. Места — сумма по неделе. */
export function useWeek() {
  const list = useOrgEvents(useCurrentOrgId(), 'upcoming');
  return useMemo(() => {
    const events = (list.data?.items ?? []).filter(e => !e.cancelled && !e.past);
    const tz = events[0]?.dto.timezone ?? DEFAULT_TZ;
    const now = Date.now();
    const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
      const z = zoned(new Date(now + i * 86_400_000), tz);
      return { key: z.key, dow: DOW[z.weekday], day: z.day, today: i === 0, events: events.filter(e => e.dayKey === z.key) };
    });
    const inWeek = days.flatMap(d => d.events);
    return {
      ready: !!list.data,
      error: list.error,
      days,
      seats: inWeek.reduce((a, e) => a + e.joinedCount, 0),
      capacity: inWeek.reduce((a, e) => a + e.capacity, 0),
    };
  }, [list.data, list.error]);
}
