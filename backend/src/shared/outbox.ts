import { outbox } from '../db/schema';
import type { Tx } from '../db/db';

/* Доменные события внутри монолита — через outbox: запись в той же транзакции, что и изменение,
   публикация воркером (BACKEND_PLAN §3). Откатилась транзакция — события нет. */

export interface DomainEvents {
  MembershipRequested: { orgId: string; userId: string };
  MembershipApproved: { orgId: string; userId: string; by: string };
  MembershipDeclined: { orgId: string; userId: string; by: string };
  MemberJoined: { orgId: string; userId: string; via: string };
  BookingCreated: { eventId: string; bookingId: string; userId: string; seats: number; source: 'self' | 'waitlist' | 'organizer' };
  BookingCancelled: { eventId: string; bookingId: string; userId: string; seats: number; by: string };
  /** Места освободились и предложены первому в очереди: окно до expiresAt. */
  WaitlistOffered: { eventId: string; entryId: string; userId: string; seats: number; expiresAt: string };
  WaitlistExpired: { eventId: string; entryId: string; userId: string };
  EventCancelled: { eventId: string; by: string; reason: string | null; userIds: string[] };
  EventChanged: { eventId: string; fields: string[] };
  /** Организатор опубликовал тренировку или серию (count — сколько событий серии создано сразу) — игрокам группы. */
  EventPublished: { eventId: string; seriesId: string | null };
  EventReminder: { eventId: string; kind: '24h' | '2h' | '1h' };
  /** Игрок отметил «оплатил» — организаторам на подтверждение. */
  PaymentPending: { paymentId: string };
  PaymentConfirmed: { paymentId: string };
  PaymentRejected: { paymentId: string };
  PaymentRefunded: { paymentId: string };
  SubscriptionExpiring: { subscriptionId: string; reason: 'date' | 'sessions' };
  /** Игрок не оплатил начавшуюся тренировку — напоминание через сутки, один раз (27.11.2026). */
  DebtReminder: { bookingId: string };
  SubscriptionExpired: { subscriptionId: string };
  /** Абонемент из очереди начал действовать: предыдущий закончился. */
  SubscriptionActivated: { subscriptionId: string };
  /** Баланс опустился до порога. */
  CreditsLow: { orgId: string; balance: number };
  /** Планировщик не смог оплатить события серии — созданы черновиками. */
  SeriesDrafted: { orgId: string; seriesId: string; count: number };
  TrialRequested: { orgId: string };
  ClubReported: { orgId: string; reportId: string; reason: string };
  /** Переписка поддержки начала ждать ответа (первое сообщение пользователя после ответа или «решено»). */
  SupportWaiting: { threadId: string; userId: string };
  TrialApproved: { orgId: string; until: string };
  TrialDeclined: { orgId: string };
  TrialEnded: { orgId: string; bonus: number };
  CreditsPurchaseRequested: { purchaseId: string };
  CreditsPurchased: { purchaseId: string };
  ExportReady: { exportId: string };
  EventFinished: { eventId: string };
  WeeklyReport: { orgId: string; weekFrom: string; weekTo: string };
}
export type DomainEventType = keyof DomainEvents;

export async function emit<T extends DomainEventType>(tx: Tx, type: T, payload: DomainEvents[T]) {
  await tx.insert(outbox).values({ type, payload: payload as unknown as Record<string, unknown> });
}
