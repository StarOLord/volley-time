/* Расписание игрока: события API → карточка, дни недели с отметками (главная и экран «Расписание»). */
import type { ApiEvent } from '../../_lib/api/events';
import type { ScheduleCardData, ScheduleCardStatus } from '../schedule/_components/ScheduleCard/ScheduleCard';
import { addDaysKey, dowShort, keyDate } from '../mini.data';

export function scheduleCard(e: ApiEvent): ScheduleCardData {
  return {
    time: e.t,
    end: e.endT,
    durationMin: e.dto.durationMin,
    title: e.m,
    coach: e.dto.coach?.name ?? null,
    venue: e.dto.venue?.name ?? 'Зал не указан',
    address: e.dto.venue?.address ?? '',
    taken: e.dto.seatsTaken,
    capacity: e.dto.capacity,
    note: e.dto.note?.trim() || null,
  };
}

/** Участие игрока → бейдж карточки. Прошедшая: отметка организатора о посещении, без неё — «Прошла». */
export function scheduleStatus(e: ApiEvent): ScheduleCardStatus {
  const b = e.dto.myBooking;
  if (e.past) return b?.attendance === 'attended' ? 'attended' : b?.attendance === 'no_show' ? 'no_show' : 'past';
  if (b) return 'booked';
  if (e.dto.myWaitlist) return 'waitlist';
  return 'open';
}

export interface WeekDay {
  key: string;
  name: string;
  date: number;
  today: boolean;
  past: boolean;
  /** game — у группы есть игра, mine — игрок записан на игру этого дня (ещё не прошедшую). */
  mark?: 'game' | 'mine';
}

/** Семь дней недели (понедельник — ключ week) с отметками по событиям. */
export function weekDays(week: string, today: string, events: ApiEvent[]): WeekDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDaysKey(week, i);
    const list = events.filter(e => e.dayKey === key && !e.cancelled);
    const mark = list.some(e => e.dto.myBooking && !e.past) ? 'mine' : list.length ? 'game' : undefined;
    return { key, name: dowShort(i), date: keyDate(key).getUTCDate(), today: key === today, past: key < today, mark };
  });
}
