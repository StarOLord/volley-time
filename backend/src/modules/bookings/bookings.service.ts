import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, lte, max, sql } from 'drizzle-orm';
import { DB, type Db, type Tx } from '../../db/db';
import { bookings, coaches, events, HELD_BOOKING_STATUSES, organizations, venues, waitlistEntries } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { MIN, tsParam } from '../../shared/time';
import { adjustSubscriptionSeats, assertNoUnpaidGames, unpaidGames, debitSubscription, recomputeBookingPay, returnSubscription } from '../money/money.ops';
import { adjustSeats, allocate, freeSeats, lockEvent, type EventRow } from './seats';

type Booking = typeof bookings.$inferSelect;
type Entry = typeof waitlistEntries.$inferSelect;
export interface Actor {
  id: string;
  /** Организатор группы: отменяет чужие записи и без срока отмены. */
  organizer: boolean;
}

export const bookingView = (b: Booking) => ({
  id: b.id,
  eventId: b.eventId,
  userId: b.userId,
  seats: b.seats,
  status: b.status,
  payStatus: b.payStatus,
  amountKop: b.amountKop,
  subscriptionId: b.subscriptionId,
  source: b.source,
  confirmed: !!b.confirmedAt,
  createdAt: b.createdAt.toISOString(),
  cancelledAt: b.cancelledAt?.toISOString() ?? null,
});

export const entryView = (w: Entry, ahead: number) => ({
  id: w.id,
  eventId: w.eventId,
  userId: w.userId,
  seats: w.seats,
  status: w.status,
  /** Сколько заявок впереди в очереди. */
  ahead,
  offerExpiresAt: w.offerExpiresAt?.toISOString() ?? null,
  createdAt: w.createdAt.toISOString(),
});

/** Можно ли сейчас записаться: событие открыто, окно записи идёт, ещё не началось. */
export function bookingWindow(ev: EventRow, now = new Date()): 'open' | 'not_open' | 'closed' {
  if (ev.status !== 'open') return 'closed';
  if (ev.bookingOpensAt && now < ev.bookingOpensAt) return 'not_open';
  if (now >= ev.bookingClosesAt || now >= ev.startsAt) return 'closed';
  return 'open';
}

/** До какого момента игрок может отменить запись сам. */
export const cancelUntil = (ev: Pick<EventRow, 'startsAt' | 'cancelCutoffMin'>) => new Date(ev.startsAt.getTime() - ev.cancelCutoffMin * MIN);

/* Запись, отмена, лист ожидания (BACKEND_PLAN §5.7). Каждая операция — транзакция под
   блокировкой строки события; уведомления — через outbox. */
@Injectable()
export class BookingsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async book(eventId: string, userId: string, seats: number, now = new Date()) {
    return this.db.transaction(async tx => {
      const ev = await lockEvent(tx, eventId);
      this.assertCanBook(ev, now);
      await assertNoUnpaidGames(tx, ev.orgId, userId, now);
      if (seats > ev.maxSeatsPerPlayer) throw Errors.invalid(`Не больше ${ev.maxSeatsPerPlayer} мест одной записью`, { max: ev.maxSeatsPerPlayer });
      const [existing] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.eventId, eventId), eq(bookings.userId, userId), inArray(bookings.status, [...HELD_BOOKING_STATUSES])));
      if (existing) throw Errors.conflict('already_booked', 'Вы уже записаны', { bookingId: existing.id });
      const free = freeSeats(ev);
      if (seats > free) throw Errors.conflict('full', free > 0 ? `Осталось мест: ${free}` : 'Мест нет — можно встать в лист ожидания', { available: free, waitlist: true });

      const booking = await this.insertBooking(tx, ev, userId, seats, 'self');
      await adjustSeats(tx, ev, { taken: seats });
      // Записался напрямую — его заявка в очереди больше не нужна
      await tx
        .update(waitlistEntries)
        .set({ status: 'left', updatedAt: now })
        .where(and(eq(waitlistEntries.eventId, eventId), eq(waitlistEntries.userId, userId), eq(waitlistEntries.status, 'waiting')));
      return bookingView(booking);
    });
  }

  private assertCanBook(ev: EventRow, now: Date) {
    if (ev.status === 'draft') throw Errors.notFound('Событие');
    if (ev.status === 'cancelled') throw Errors.conflict('event_cancelled', 'Событие отменено');
    const w = bookingWindow(ev, now);
    if (w === 'not_open') throw Errors.conflict('booking_not_open', 'Запись ещё не открыта', { opensAt: ev.bookingOpensAt?.toISOString() });
    if (w === 'closed') throw Errors.conflict('booking_closed', 'Запись закрыта');
  }

  private async insertBooking(tx: Tx, ev: EventRow, userId: string, seats: number, source: Booking['source']) {
    // Бесплатное событие сразу «оплачено»; платное — с абонемента, если он покрывает запись, иначе ждёт оплаты
    let [b] = await tx
      .insert(bookings)
      .values({ eventId: ev.id, userId, seats, source, amountKop: ev.priceKop * seats, payStatus: ev.priceKop === 0 ? 'paid' : 'pending' })
      .returning();
    if (ev.priceKop > 0) {
      const subscriptionId = await debitSubscription(tx, ev, userId, b.id, seats, userId);
      if (subscriptionId) [b] = await tx.update(bookings).set({ payStatus: 'subscription', subscriptionId }).where(eq(bookings.id, b.id)).returning();
    }
    await audit(tx, { orgId: ev.orgId, actorId: userId, action: 'booking.create', target: ev.id, data: { bookingId: b.id, userId, seats, source } });
    await emit(tx, 'BookingCreated', { eventId: ev.id, bookingId: b.id, userId, seats, source });
    return b;
  }

  /** Строка записи + блокировка её события (сначала событие — один порядок блокировок везде). */
  private async lockBooking(tx: Tx, bookingId: string) {
    const [b0] = await tx.select({ eventId: bookings.eventId }).from(bookings).where(eq(bookings.id, bookingId));
    if (!b0) throw Errors.notFound('Запись');
    const ev = await lockEvent(tx, b0.eventId);
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
    return { ev, b };
  }

  async cancel(bookingId: string, actor: Actor, now = new Date()) {
    return this.db.transaction(async tx => {
      const { ev, b } = await this.lockBooking(tx, bookingId);
      if (b.userId !== actor.id && !actor.organizer) throw Errors.notFound('Запись');
      if (b.status === 'cancelled') throw Errors.conflict('not_active', 'Запись уже отменена');
      if (!actor.organizer && now >= cancelUntil(ev)) {
        throw Errors.conflict('cutoff_passed', 'Срок отмены прошёл — напишите организатору', { cancelUntil: cancelUntil(ev).toISOString() });
      }
      const [cancelled] = await tx
        .update(bookings)
        .set({ status: 'cancelled', cancelledAt: now, cancelledBy: actor.id })
        .where(eq(bookings.id, b.id))
        .returning();
      if (b.payStatus === 'subscription') await returnSubscription(tx, b, b.seats, actor.id);
      // Оплаченные деньгами: возврат — решением организатора (POST /payments/:id/refund)
      const after = await adjustSeats(tx, ev, { taken: -b.seats });
      await audit(tx, { orgId: ev.orgId, actorId: actor.id, action: 'booking.cancel', target: ev.id, data: { bookingId: b.id, userId: b.userId, seats: b.seats } });
      await emit(tx, 'BookingCancelled', { eventId: ev.id, bookingId: b.id, userId: b.userId, seats: b.seats, by: actor.id });
      // SpotFreed: освободившиеся места сразу уходят очереди
      await allocate(tx, after, now);
      return bookingView(cancelled);
    });
  }

  /** «+N мест»: изменить число мест в своей записи. Уменьшение — по тем же правилам, что отмена. */
  async changeSeats(bookingId: string, actor: Actor, seats: number, now = new Date()) {
    return this.db.transaction(async tx => {
      const { ev, b } = await this.lockBooking(tx, bookingId);
      if (b.userId !== actor.id && !actor.organizer) throw Errors.notFound('Запись');
      if (b.status === 'cancelled') throw Errors.conflict('not_active', 'Запись отменена');
      if (seats === b.seats) return bookingView(b);
      if (seats > ev.maxSeatsPerPlayer) throw Errors.invalid(`Не больше ${ev.maxSeatsPerPlayer} мест одной записью`, { max: ev.maxSeatsPerPlayer });
      const delta = seats - b.seats;
      if (delta > 0) {
        if (!actor.organizer) {
          this.assertCanBook(ev, now);
          await assertNoUnpaidGames(tx, ev.orgId, b.userId, now);
        }
        if (delta > freeSeats(ev)) throw Errors.conflict('full', 'Столько свободных мест нет', { available: freeSeats(ev), waitlist: false });
      } else if (!actor.organizer && now >= cancelUntil(ev)) {
        throw Errors.conflict('cutoff_passed', 'Срок отмены прошёл — напишите организатору');
      }
      if (b.payStatus === 'subscription') await adjustSubscriptionSeats(tx, b, delta, actor.id);
      // Цена места — зафиксированная при записи
      const unit = b.seats ? b.amountKop / b.seats : ev.priceKop;
      await tx.update(bookings).set({ seats, amountKop: Math.round(unit * seats) }).where(eq(bookings.id, b.id));
      const next = (await recomputeBookingPay(tx, b.id))!;
      const after = await adjustSeats(tx, ev, { taken: delta });
      await audit(tx, { orgId: ev.orgId, actorId: actor.id, action: 'booking.seats', target: ev.id, data: { bookingId: b.id, from: b.seats, to: seats } });
      if (delta < 0) await allocate(tx, after, now);
      return bookingView(next);
    });
  }

  /** Кнопка «Подтверждаю» в напоминании. */
  async confirm(bookingId: string, userId: string) {
    const [b] = await this.db
      .update(bookings)
      .set({ confirmedAt: new Date() })
      .where(and(eq(bookings.id, bookingId), eq(bookings.userId, userId), inArray(bookings.status, [...HELD_BOOKING_STATUSES])))
      .returning();
    if (!b) throw Errors.conflict('not_active', 'Запись не найдена или отменена');
    return bookingView(b);
  }

  /** Организатор (или его помощник) отмечает «пришёл / не пришёл» — до начала (игрок пришёл в зал), во время
   *  и после тренировки (решение продукта 22.10.2026). Неявка считается сыгранной игрой: долг за неё остаётся. */
  async attendance(bookingId: string, actorId: string, attended: boolean) {
    return this.db.transaction(async tx => {
      const { ev, b } = await this.lockBooking(tx, bookingId);
      if (ev.status === 'cancelled') throw Errors.conflict('event_cancelled', 'Событие отменено');
      if (b.status === 'cancelled') throw Errors.conflict('not_active', 'Запись отменена');
      const [next] = await tx
        .update(bookings)
        .set({ status: attended ? 'attended' : 'no_show' })
        .where(eq(bookings.id, b.id))
        .returning();
      await audit(tx, { orgId: ev.orgId, actorId, action: 'booking.attendance', target: ev.id, data: { bookingId: b.id, attended } });
      return bookingView(next);
    });
  }

  /* ---------- Лист ожидания ---------- */

  async joinWaitlist(eventId: string, userId: string, seats: number, now = new Date()) {
    return this.db.transaction(async tx => {
      const ev = await lockEvent(tx, eventId);
      if (ev.status === 'draft') throw Errors.notFound('Событие');
      if (ev.status !== 'open' || now >= ev.startsAt) throw Errors.conflict('booking_closed', 'Запись закрыта');
      if (seats > ev.maxSeatsPerPlayer) throw Errors.invalid(`Не больше ${ev.maxSeatsPerPlayer} мест одной записью`, { max: ev.maxSeatsPerPlayer });
      await assertNoUnpaidGames(tx, ev.orgId, userId, now);
      const [booked] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(and(eq(bookings.eventId, eventId), eq(bookings.userId, userId), inArray(bookings.status, [...HELD_BOOKING_STATUSES])));
      if (booked) throw Errors.conflict('already_booked', 'Вы уже записаны', { bookingId: booked.id });
      const [live] = await tx
        .select({ id: waitlistEntries.id })
        .from(waitlistEntries)
        .where(and(eq(waitlistEntries.eventId, eventId), eq(waitlistEntries.userId, userId), inArray(waitlistEntries.status, ['waiting', 'offered'])));
      if (live) throw Errors.conflict('already_waiting', 'Вы уже в листе ожидания', { entryId: live.id });
      // Места есть и запись идёт — нужно просто записаться
      if (seats <= freeSeats(ev) && bookingWindow(ev, now) === 'open') {
        throw Errors.conflict('seats_available', 'Места есть — запишитесь', { available: freeSeats(ev) });
      }
      const [{ last }] = await tx.select({ last: max(waitlistEntries.position) }).from(waitlistEntries).where(eq(waitlistEntries.eventId, eventId));
      const [entry] = await tx
        .insert(waitlistEntries)
        .values({ eventId, userId, seats, position: (last ?? 0) + 1 })
        .returning();
      await audit(tx, { orgId: ev.orgId, actorId: userId, action: 'waitlist.join', target: ev.id, data: { entryId: entry.id, seats } });
      return entryView(entry, await this.ahead(tx, entry));
    });
  }

  private async ahead(tx: Tx, e: Entry) {
    return tx.$count(
      waitlistEntries,
      and(eq(waitlistEntries.eventId, e.eventId), inArray(waitlistEntries.status, ['waiting', 'offered']), lt(waitlistEntries.position, e.position)),
    );
  }

  private async lockEntry(tx: Tx, entryId: string) {
    const [e0] = await tx.select({ eventId: waitlistEntries.eventId }).from(waitlistEntries).where(eq(waitlistEntries.id, entryId));
    if (!e0) throw Errors.notFound('Заявка в листе ожидания');
    const ev = await lockEvent(tx, e0.eventId);
    const [e] = await tx.select().from(waitlistEntries).where(eq(waitlistEntries.id, entryId)).for('update');
    return { ev, e };
  }

  /** Выйти из очереди или отказаться от предложенного места («Пас»). */
  async leaveWaitlist(entryId: string, actor: Actor, now = new Date()) {
    return this.db.transaction(async tx => {
      const { ev, e } = await this.lockEntry(tx, entryId);
      if (e.userId !== actor.id && !actor.organizer) throw Errors.notFound('Заявка в листе ожидания');
      if (e.status !== 'waiting' && e.status !== 'offered') throw Errors.conflict('not_waiting', 'Заявка уже неактуальна');
      await tx.update(waitlistEntries).set({ status: 'left', updatedAt: now }).where(eq(waitlistEntries.id, e.id));
      await audit(tx, { orgId: ev.orgId, actorId: actor.id, action: e.status === 'offered' ? 'waitlist.pass' : 'waitlist.leave', target: ev.id, data: { entryId: e.id } });
      if (e.status === 'offered') {
        const after = await adjustSeats(tx, ev, { held: -e.seats });
        await allocate(tx, after, now);
      }
    });
  }

  /** «Хочу войти»: только в окне предложения; места уже удержаны — становятся записью. */
  async acceptOffer(entryId: string, userId: string, now = new Date()) {
    const result = await this.db.transaction(async tx => {
      const { ev, e } = await this.lockEntry(tx, entryId);
      if (e.userId !== userId) throw Errors.notFound('Заявка в листе ожидания');
      if (e.status !== 'offered') throw Errors.conflict('no_offer', e.status === 'waiting' ? 'Место пока не освободилось' : 'Предложение неактуально');
      if (!e.offerExpiresAt || now >= e.offerExpiresAt) {
        await this.expireEntry(tx, ev, e, now);
        return { expired: true as const };
      }
      await assertNoUnpaidGames(tx, ev.orgId, userId, now);
      await tx.update(waitlistEntries).set({ status: 'accepted', updatedAt: now }).where(eq(waitlistEntries.id, e.id));
      const booking = await this.insertBooking(tx, ev, userId, e.seats, 'waitlist');
      await adjustSeats(tx, ev, { held: -e.seats, taken: e.seats });
      return { expired: false as const, booking: bookingView(booking) };
    });
    // Истечение фиксируем (коммит), а клиенту — понятная ошибка
    if (result.expired) throw Errors.conflict('offer_expired', 'Время на подтверждение вышло');
    return result.booking;
  }

  private async expireEntry(tx: Tx, ev: EventRow, e: Entry, now: Date) {
    await tx.update(waitlistEntries).set({ status: 'expired', updatedAt: now }).where(eq(waitlistEntries.id, e.id));
    await emit(tx, 'WaitlistExpired', { eventId: ev.id, entryId: e.id, userId: e.userId });
    const after = await adjustSeats(tx, ev, { held: -e.seats });
    await allocate(tx, after, now);
  }

  /** Планировщик: истёкшие предложения → следующему в очереди. */
  async expireOffers(now = new Date()): Promise<number> {
    const due = await this.db
      .selectDistinct({ eventId: waitlistEntries.eventId })
      .from(waitlistEntries)
      .where(and(eq(waitlistEntries.status, 'offered'), lte(waitlistEntries.offerExpiresAt, now)));
    let n = 0;
    for (const { eventId } of due) {
      await this.db.transaction(async tx => {
        let ev = await lockEvent(tx, eventId);
        const expired = await tx
          .select()
          .from(waitlistEntries)
          .where(and(eq(waitlistEntries.eventId, eventId), eq(waitlistEntries.status, 'offered'), lte(waitlistEntries.offerExpiresAt, now)))
          .for('update');
        for (const e of expired) {
          await tx.update(waitlistEntries).set({ status: 'expired', updatedAt: now }).where(eq(waitlistEntries.id, e.id));
          await emit(tx, 'WaitlistExpired', { eventId, entryId: e.id, userId: e.userId });
          ev = await adjustSeats(tx, ev, { held: -e.seats });
          n++;
        }
        await allocate(tx, ev, now);
      });
    }
    return n;
  }

  /* ---------- Игрок: мои записи ---------- */

  /** Неоплаченные прошедшие игры игрока (по всем группам): пока они есть, запись в группе закрыта. */
  async unpaid(userId: string, now = new Date()) {
    return { games: await unpaidGames(this.db, null, userId, now) };
  }

  async mine(userId: string, scope: 'upcoming' | 'past', now = new Date()) {
    const upcoming = scope === 'upcoming';
    const rows = await this.db
      .select({ b: bookings, e: events, org: { id: organizations.id, slug: organizations.slug, name: organizations.name, timezone: organizations.timezone }, venue: { name: venues.name, address: venues.address }, coach: coaches.name })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .innerJoin(organizations, eq(organizations.id, events.orgId))
      .leftJoin(venues, eq(venues.id, events.venueId))
      .leftJoin(coaches, eq(coaches.id, events.coachId))
      .where(
        and(
          eq(bookings.userId, userId),
          upcoming ? gte(sql`${events.startsAt} + ${events.durationMin} * interval '1 minute'`, tsParam(now)) : lt(sql`${events.startsAt} + ${events.durationMin} * interval '1 minute'`, tsParam(now)),
          upcoming ? inArray(bookings.status, [...HELD_BOOKING_STATUSES]) : sql`true`,
        ),
      )
      .orderBy(upcoming ? asc(events.startsAt) : desc(events.startsAt))
      .limit(100);
    const waitlist = upcoming
      ? await this.db
          .select({ w: waitlistEntries, e: events, org: { id: organizations.id, slug: organizations.slug, name: organizations.name, timezone: organizations.timezone } })
          .from(waitlistEntries)
          .innerJoin(events, eq(events.id, waitlistEntries.eventId))
          .innerJoin(organizations, eq(organizations.id, events.orgId))
          .where(and(eq(waitlistEntries.userId, userId), inArray(waitlistEntries.status, ['waiting', 'offered']), gte(events.startsAt, now)))
          .orderBy(asc(events.startsAt))
      : [];
    const eventBrief = (e: EventRow) => ({ id: e.id, title: e.title, startsAt: e.startsAt.toISOString(), durationMin: e.durationMin, status: e.status, priceKop: e.priceKop });
    return {
      bookings: rows.map(r => ({
        ...bookingView(r.b),
        event: { ...eventBrief(r.e), venue: r.venue?.name ? r.venue : null, coach: r.coach ?? null, note: r.e.note, cancelUntil: cancelUntil(r.e).toISOString() },
        org: r.org,
      })),
      waitlist: await Promise.all(waitlist.map(async r => ({ ...entryView(r.w, await this.ahead(this.db, r.w)), event: eventBrief(r.e), org: r.org }))),
    };
  }
}
