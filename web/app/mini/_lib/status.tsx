import { Chip } from '@volley/design-system';
import type { ApiEvent } from '../../_lib/api/events';
import { isFull } from '../mini.data';

/** Статус события для игрока — ось «моё участие», затем состояние события (PATTERNS.md → «Статусная модель»). */
export function playerStatus(e: ApiEvent) {
  const b = e.dto.myBooking;
  const w = e.dto.myWaitlist;
  if (e.cancelled) return <Chip tone="rose">Отменено</Chip>;
  if (b) return <Chip tone="mine">Иду</Chip>;
  if (w?.status === 'offered') return <Chip tone="amber">Место для вас</Chip>;
  if (w) return <Chip tone="queue">В очереди · {w.ahead + 1}-й</Chip>;
  if (e.closed || e.dto.booking === 'closed') return <Chip tone="state">Запись закрыта</Chip>;
  if (e.dto.booking === 'not_open') return <Chip tone="state">Запись скоро</Chip>;
  if (isFull(e)) return <Chip tone="queue">Мест нет</Chip>;
  return null;
}
