import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from '../../db/db';
import { events, waitlistEntries } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { MIN } from '../../shared/time';
import { emit } from '../../shared/outbox';

/* Ядро мест. Всё, что меняет занятость события, идёт в транзакции под SELECT … FOR UPDATE
   на строке события (BACKEND_PLAN §5.7, §6): запись, отмена, лист ожидания, изменение вместимости.
   Свободно = capacity − seats_taken − seats_held; seats_held — места, удержанные за предложениями
   из листа ожидания до решения (окно 30 мин). */

export type EventRow = typeof events.$inferSelect;

export const OFFER_WINDOW_MIN = 30;

export async function lockEvent(tx: Tx, eventId: string): Promise<EventRow> {
  const [ev] = await tx.select().from(events).where(eq(events.id, eventId)).for('update');
  if (!ev) throw Errors.notFound('Событие');
  return ev;
}

export const freeSeats = (ev: Pick<EventRow, 'capacity' | 'seatsTaken' | 'seatsHeld'>) => ev.capacity - ev.seatsTaken - ev.seatsHeld;

/** Изменить счётчики события (под блокировкой); возвращает новую строку. */
export async function adjustSeats(tx: Tx, ev: EventRow, delta: { taken?: number; held?: number }): Promise<EventRow> {
  const [next] = await tx
    .update(events)
    .set({
      seatsTaken: sql`${events.seatsTaken} + ${delta.taken ?? 0}`,
      seatsHeld: sql`${events.seatsHeld} + ${delta.held ?? 0}`,
      version: sql`${events.version} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(events.id, ev.id))
    .returning();
  return next;
}

/** Предложить освободившиеся места очереди: по порядку, каждому, чьи места помещаются.
    Предложенные места удерживаются (seats_held) до решения или истечения окна. */
export async function allocate(tx: Tx, ev: EventRow, now = new Date()): Promise<EventRow> {
  let free = freeSeats(ev);
  if (free <= 0 || ev.status !== 'open' || ev.startsAt <= now) return ev;
  const waiting = await tx
    .select()
    .from(waitlistEntries)
    .where(and(eq(waitlistEntries.eventId, ev.id), eq(waitlistEntries.status, 'waiting')))
    .orderBy(asc(waitlistEntries.position));
  let held = 0;
  // Окно не дольше, чем до начала
  const expiresAt = new Date(Math.min(now.getTime() + OFFER_WINDOW_MIN * MIN, ev.startsAt.getTime()));
  for (const w of waiting) {
    if (free <= 0) break;
    if (w.seats > free) continue;
    await tx.update(waitlistEntries).set({ status: 'offered', offerExpiresAt: expiresAt, updatedAt: now }).where(eq(waitlistEntries.id, w.id));
    await emit(tx, 'WaitlistOffered', { eventId: ev.id, entryId: w.id, userId: w.userId, seats: w.seats, expiresAt: expiresAt.toISOString() });
    free -= w.seats;
    held += w.seats;
  }
  return held ? adjustSeats(tx, ev, { held }) : ev;
}
