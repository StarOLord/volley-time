import { and, eq } from 'drizzle-orm';
import type { Tx } from '../../db/db';
import { bookings, creditAccounts, creditOperations, orgAccess } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';

/* Credits внутри транзакций вызывающего сервиса (BACKEND_PLAN §5.6, §5.13).
   1 credit = 1 опубликованное событие. В бесплатный период публикация бесплатна.
   Баланс меняется только операциями: credit_accounts.balance = сумма credit_operations.delta. */

export const LOW_CREDITS = 3;
/** Бонус после окончания бесплатного периода (фронт: TRIAL_BONUS_CREDITS). */
export const TRIAL_BONUS_CREDITS = 5;

export async function isUnlimited(tx: Tx, orgId: string, now = new Date()) {
  const [a] = await tx.select().from(orgAccess).where(eq(orgAccess.orgId, orgId));
  return a?.kind === 'trial' && !!a.trialUntil && a.trialUntil > now;
}

async function lockAccount(tx: Tx, orgId: string) {
  await tx.insert(creditAccounts).values({ orgId, balance: 0 }).onConflictDoNothing();
  const [acc] = await tx.select().from(creditAccounts).where(eq(creditAccounts.orgId, orgId)).for('update');
  return acc;
}

/** Изменить баланс операцией. Пересечение порога «мало credits» сверху вниз — уведомление. */
export async function addCredits(
  tx: Tx,
  orgId: string,
  op: { kind: 'spend' | 'refund' | 'purchase' | 'grant'; delta: number; eventId?: string | null; purchaseId?: string | null; comment?: string; createdBy?: string | null },
) {
  const acc = await lockAccount(tx, orgId);
  const next = acc.balance + op.delta;
  if (next < 0) throw Errors.creditsRequired({ required: -op.delta, balance: acc.balance });
  await tx.insert(creditOperations).values({ orgId, ...op, comment: op.comment ?? '' });
  await tx.update(creditAccounts).set({ balance: next }).where(eq(creditAccounts.orgId, orgId));
  if (acc.balance > LOW_CREDITS && next <= LOW_CREDITS) await emit(tx, 'CreditsLow', { orgId, balance: next });
  return next;
}

/** Оплатить публикацию событий. strict — не хватает → 402 (вызывающая транзакция откатится);
    soft — оплатить сколько хватает, вернуть id оплаченных (остальные вызывающий оставит черновиками). */
export async function chargePublish(tx: Tx, orgId: string, eventIds: string[], actorId: string | null, mode: 'strict' | 'soft' = 'strict', now = new Date()): Promise<string[]> {
  if (!eventIds.length || (await isUnlimited(tx, orgId, now))) return eventIds;
  const acc = await lockAccount(tx, orgId);
  if (acc.balance < eventIds.length && mode === 'strict') throw Errors.creditsRequired({ required: eventIds.length, balance: acc.balance });
  const paid = eventIds.slice(0, Math.min(eventIds.length, acc.balance));
  for (const eventId of paid) await addCredits(tx, orgId, { kind: 'spend', delta: -1, eventId, createdBy: actorId, comment: 'Публикация события' });
  return paid;
}

/** Возврат при отмене: если за событие списывали и запись ещё не открывалась или никто ни разу не записывался. */
export async function refundPublish(tx: Tx, ev: { id: string; orgId: string; bookingOpensAt: Date | null }, actorId: string, now = new Date()) {
  const [spent] = await tx
    .select({ id: creditOperations.id })
    .from(creditOperations)
    .where(and(eq(creditOperations.eventId, ev.id), eq(creditOperations.kind, 'spend')));
  if (!spent) return false;
  const notOpened = !!ev.bookingOpensAt && ev.bookingOpensAt > now;
  const neverBooked = (await tx.$count(bookings, eq(bookings.eventId, ev.id))) === 0;
  if (!notOpened && !neverBooked) return false;
  const [already] = await tx
    .select({ id: creditOperations.id })
    .from(creditOperations)
    .where(and(eq(creditOperations.eventId, ev.id), eq(creditOperations.kind, 'refund')));
  if (already) return false;
  await addCredits(tx, ev.orgId, { kind: 'refund', delta: 1, eventId: ev.id, createdBy: actorId, comment: 'Возврат за отменённое событие' });
  return true;
}

export const balanceOf = async (tx: Tx, orgId: string) =>
  (await tx.select({ b: creditAccounts.balance }).from(creditAccounts).where(eq(creditAccounts.orgId, orgId)))[0]?.b ?? 0;

