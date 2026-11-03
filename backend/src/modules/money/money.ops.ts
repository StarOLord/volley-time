import { and, asc, eq, gt, inArray, isNull, lte, ne, notExists, or, sql } from 'drizzle-orm';
import type { Tx } from '../../db/db';
import { bookings, DEFAULT_ORG_SETTINGS, events, ledgerEntries, organizations, payments, subscriptionMovements, subscriptions } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';

/* Денежные операции внутри транзакций вызывающего сервиса (запись, отмена, платежи).
   Правила:
   - сумма записи фиксируется при записи (bookings.amount_kop = цена × места);
   - статус оплаты записи считается из подтверждённых платежей, а не ставится руками;
   - абонемент покрывает запись целиком: пакет — списывает столько сессий, сколько мест;
     безлимит — только запись на одно место; иначе запись оплачивается деньгами;
   - каждое списание и возврат сессий — строка subscription_movements;
   - каждый подтверждённый платёж — одна запись прихода в кассе (уникальный индекс). */

type Booking = typeof bookings.$inferSelect;
type Payment = typeof payments.$inferSelect;
type Subscription = typeof subscriptions.$inferSelect;

/** Сессия, на которую можно записаться абонементом: активен и действует в момент начала события. */
function usable(sub: Subscription, seats: number, startsAt: Date) {
  if (sub.status !== 'active') return false;
  if (sub.startsAt && sub.startsAt > startsAt) return false;
  if (sub.expiresAt && sub.expiresAt <= startsAt) return false;
  return sub.kind === 'unlimited' ? seats === 1 : (sub.sessionsLeft ?? 0) >= seats;
}

/** Списать сессии с подходящего абонемента (раньше всех истекающего). Возвращает id абонемента или null. */
export async function debitSubscription(
  tx: Tx,
  ev: { orgId: string; startsAt: Date },
  userId: string,
  bookingId: string,
  seats: number,
  actorId: string,
): Promise<string | null> {
  const [org] = await tx.select({ settings: organizations.settings }).from(organizations).where(eq(organizations.id, ev.orgId));
  if (!{ ...DEFAULT_ORG_SETTINGS, ...org?.settings }.subscriptionsEnabled) return null;
  const candidates = await tx
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.orgId, ev.orgId),
        eq(subscriptions.userId, userId),
        eq(subscriptions.status, 'active'),
        or(isNull(subscriptions.expiresAt), gt(subscriptions.expiresAt, ev.startsAt)),
      ),
    )
    .orderBy(sql`${subscriptions.expiresAt} asc nulls last`, asc(subscriptions.createdAt))
    .for('update');
  const sub = candidates.find(s => usable(s, seats, ev.startsAt));
  if (!sub) return null;
  if (sub.kind === 'sessions') {
    const [after] = await tx
      .update(subscriptions)
      .set({ sessionsLeft: sql`${subscriptions.sessionsLeft} - ${seats}`, updatedAt: new Date() })
      .where(eq(subscriptions.id, sub.id))
      .returning();
    // Осталась одна сессия — предупредить (один раз)
    if (after.sessionsLeft === 1 && !after.expiringNotifiedAt) {
      await tx.update(subscriptions).set({ expiringNotifiedAt: new Date() }).where(eq(subscriptions.id, sub.id));
      await emit(tx, 'SubscriptionExpiring', { subscriptionId: sub.id, reason: 'sessions' });
    }
  }
  await tx.insert(subscriptionMovements).values({ subscriptionId: sub.id, bookingId, delta: sub.kind === 'sessions' ? -seats : 0, reason: 'debit', createdBy: actorId });
  return sub.id;
}

/** Вернуть сессии записи на абонемент (отмена, уменьшение мест, отмена события). */
export async function returnSubscription(tx: Tx, booking: Pick<Booking, 'id' | 'subscriptionId'>, seats: number, actorId: string) {
  if (!booking.subscriptionId) return;
  const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.id, booking.subscriptionId)).for('update');
  if (!sub) return;
  if (sub.kind === 'sessions') {
    await tx
      .update(subscriptions)
      .set({ sessionsLeft: sql`${subscriptions.sessionsLeft} + ${seats}`, updatedAt: new Date() })
      .where(eq(subscriptions.id, sub.id));
  }
  await tx.insert(subscriptionMovements).values({ subscriptionId: sub.id, bookingId: booking.id, delta: sub.kind === 'sessions' ? seats : 0, reason: 'return', createdBy: actorId });
}

/** Подтверждено по записи (копейки). */
export async function paidForBooking(tx: Tx, bookingId: string): Promise<number> {
  const [r] = await tx
    .select({ sum: sql<number>`coalesce(sum(${payments.amountKop}), 0)::int` })
    .from(payments)
    .where(and(eq(payments.bookingId, bookingId), eq(payments.status, 'succeeded')));
  return r.sum;
}

/** Пересчитать статус оплаты записи по платежам. Абонементная запись остаётся «subscription». */
export async function recomputeBookingPay(tx: Tx, bookingId: string) {
  const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId));
  if (!b || b.payStatus === 'subscription') return b;
  const paid = await paidForBooking(tx, bookingId);
  const [refunded] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.bookingId, bookingId), eq(payments.status, 'refunded')))
    .limit(1);
  const payStatus: Booking['payStatus'] = paid >= b.amountKop ? 'paid' : refunded && paid === 0 ? 'refunded' : 'pending';
  const [next] = await tx.update(bookings).set({ payStatus }).where(eq(bookings.id, bookingId)).returning();
  return next;
}

/** Сколько ещё должен игрок по записи. */
export const dueKop = (b: Pick<Booking, 'amountKop' | 'payStatus'>, paid: number) => (b.payStatus === 'subscription' ? 0 : Math.max(0, b.amountKop - paid));

/** Подтверждённый платёж → приход в кассу (один раз на платёж). */
export async function ledgerIncome(tx: Tx, p: Payment, actorId: string | null, eventId: string | null) {
  await tx
    .insert(ledgerEntries)
    .values({
      orgId: p.orgId,
      kind: 'income',
      category: p.purpose === 'subscription' ? 'subscription' : 'training_fee',
      amountKop: p.amountKop,
      method: p.method,
      occurredAt: p.confirmedAt ?? new Date(),
      userId: p.userId,
      eventId,
      paymentId: p.id,
      createdBy: actorId,
    })
    .onConflictDoNothing();
}

/** Срок абонемента от момента активации. */
export function activationDates(validDays: number | null, now = new Date()) {
  return { startsAt: now, expiresAt: validDays ? new Date(now.getTime() + validDays * 86_400_000) : null };
}

/** Истёкшие по сроку абонементы (планировщик). */
export async function expireSubscriptions(tx: Tx, now = new Date()) {
  const done = await tx
    .select({ id: subscriptions.id, sessionsLeft: subscriptions.sessionsLeft })
    .from(subscriptions)
    .where(and(eq(subscriptions.status, 'active'), lte(subscriptions.expiresAt, now)))
    .for('update', { skipLocked: true });
  for (const s of done) {
    // Сгоревшие сессии — тоже движением
    await tx
      .update(subscriptions)
      .set({ status: 'expired', sessionsLeft: s.sessionsLeft === null ? null : 0, updatedAt: now })
      .where(eq(subscriptions.id, s.id));
  }
  for (const s of done) {
    if (s.sessionsLeft) await tx.insert(subscriptionMovements).values({ subscriptionId: s.id, delta: -s.sessionsLeft, reason: 'expire' });
    await emit(tx, 'SubscriptionExpired', { subscriptionId: s.id });
  }
  return done.length;
}

/** «+N / −N мест» у абонементной записи: доп. сессии с того же абонемента или возврат. */
export async function adjustSubscriptionSeats(tx: Tx, booking: Pick<Booking, 'id' | 'subscriptionId'>, delta: number, actorId: string) {
  if (!booking.subscriptionId || delta === 0) return;
  if (delta < 0) return returnSubscription(tx, booking, -delta, actorId);
  const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.id, booking.subscriptionId)).for('update');
  if (!sub || sub.status !== 'active' || sub.kind === 'unlimited' || (sub.sessionsLeft ?? 0) < delta) {
    throw Errors.conflict('subscription_insufficient', 'На абонементе не хватает сессий для доп. мест', { left: sub?.sessionsLeft ?? 0 });
  }
  await tx.update(subscriptions).set({ sessionsLeft: sql`${subscriptions.sessionsLeft} - ${delta}`, updatedAt: new Date() }).where(eq(subscriptions.id, sub.id));
  await tx.insert(subscriptionMovements).values({ subscriptionId: sub.id, bookingId: booking.id, delta: -delta, reason: 'debit', createdBy: actorId });
}

/** Неоплаченные игры игрока в группе: событие уже началось (в том числе неявка — она считается
    сыгранной), запись не покрыта ни деньгами, ни абонементом, и игрок не отметил «оплатил».
    Пока такие есть, новая запись в группе закрыта (решение продукта 15.10.2026). */
export async function unpaidGames(tx: Tx, orgId: string | null, userId: string, now = new Date()) {
  const rows = await tx
    .select({ bookingId: bookings.id, orgId: events.orgId, eventId: events.id, title: events.title, startsAt: events.startsAt, amountKop: bookings.amountKop })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(
      and(
        orgId ? eq(events.orgId, orgId) : undefined,
        eq(bookings.userId, userId),
        inArray(bookings.status, ['active', 'attended', 'no_show']),
        ne(events.status, 'cancelled'),
        lte(events.startsAt, now),
        eq(bookings.payStatus, 'pending'),
        gt(bookings.amountKop, 0),
        notExists(tx.select({ id: payments.id }).from(payments).where(and(eq(payments.bookingId, bookings.id), inArray(payments.status, ['pending', 'created'])))),
      ),
    )
    .orderBy(asc(events.startsAt));
  const out = [];
  for (const r of rows) {
    const due = r.amountKop - (await paidForBooking(tx, r.bookingId));
    if (due > 0) out.push({ bookingId: r.bookingId, orgId: r.orgId, eventId: r.eventId, title: r.title, startsAt: r.startsAt.toISOString(), dueKop: due });
  }
  return out;
}

/** Запись закрыта, пока не оплачены прошедшие игры в этой группе: 409 unpaid_games со списком. */
export async function assertNoUnpaidGames(tx: Tx, orgId: string, userId: string, now = new Date()) {
  const games = await unpaidGames(tx, orgId, userId, now);
  if (games.length) {
    const what = games.length === 1 ? `прошлую игру «${games[0].title}»` : `прошлые игры (${games.length})`;
    throw Errors.conflict('unpaid_games', `Сначала оплатите ${what} — потом можно записываться`, { games });
  }
}
