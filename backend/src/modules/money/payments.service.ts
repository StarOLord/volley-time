import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, isNull, type SQL } from 'drizzle-orm';
import { DB, type Db, type Tx } from '../../db/db';
import {
  bookings,
  DEFAULT_ORG_SETTINGS,
  events,
  ledgerEntries,
  memberships,
  organizations,
  payments,
  plans,
  subscriptionMovements,
  subscriptions,
  users,
  type PaymentMethod,
} from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { isProviderPayment, MerchantGateway } from '../online/gateway.service';
import { StorageService } from '../storage/storage.service';
import { activationDates, dueKop, ledgerIncome, paidForBooking, recomputeBookingPay } from './money.ops';

type Payment = typeof payments.$inferSelect;
export interface Actor {
  id: string;
  organizer: boolean;
}

/** Способы, которые подтверждает организатор: наличные, перевод и свой ЕРИП организации. Карта — через bePaid. */
export const OFFLINE_METHODS = ['cash', 'transfer', 'erip'] as const;
export type OfflineMethod = (typeof OFFLINE_METHODS)[number];

/** Чек об оплате: фото или PDF, до 10 МБ (лимит тела в app.factory.ts). */
export const RECEIPT_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' } as const;
export type ReceiptType = keyof typeof RECEIPT_TYPES;
const receiptPrefix = (userId: string) => `receipts/${userId}/`;

export const paymentView = (p: Payment) => ({
  id: p.id,
  orgId: p.orgId,
  userId: p.userId,
  purpose: p.purpose,
  bookingId: p.bookingId,
  subscriptionId: p.subscriptionId,
  method: p.method,
  amountKop: p.amountKop,
  status: p.status,
  confirmedAt: p.confirmedAt?.toISOString() ?? null,
  rejectReason: p.rejectReason,
  refundedAt: p.refundedAt?.toISOString() ?? null,
  refundDueAt: p.status === 'succeeded' ? (p.refundDueAt?.toISOString() ?? null) : null,
  createdAt: p.createdAt.toISOString(),
  online: isProviderPayment(p),
  hasReceipt: !!p.receiptKey,
});

/** Платёж за запись отменённого события: деньги нужно вернуть. */
export async function markRefundDue(tx: Tx, bookingIds: string[], now = new Date()) {
  if (!bookingIds.length) return [];
  return tx
    .update(payments)
    .set({ refundDueAt: now, updatedAt: now })
    .where(and(inArray(payments.bookingId, bookingIds), eq(payments.status, 'succeeded'), isNull(payments.refundDueAt)))
    .returning();
}

/* Оплаты наличными, переводом и через свой ЕРИП организации (BACKEND_PLAN §5.9): игрок отмечает «оплатил» → pending →
   организатор подтверждает (в кассу) или отклоняет. Организатор может сразу записать полученные
   деньги. Возврат — POST /payments/:id/refund + сторно в кассе. */
@Injectable()
export class PaymentsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly gateway: MerchantGateway,
    private readonly storage: StorageService,
  ) {}

  /** Игрок загружает чек — приватный файл (не через публичный адрес хранилища); ключ потом передаётся в «оплатил». */
  async uploadReceipt(userId: string, body: Buffer, type: ReceiptType) {
    if (!body.length) throw Errors.invalid('Файл чека пустой');
    const key = `${receiptPrefix(userId)}${randomUUID()}.${RECEIPT_TYPES[type]}`;
    await this.storage.put(key, body, type);
    return { receiptKey: key };
  }

  /** Чек платежа — организатору (права на платёж проверяет OrgRole). */
  async receipt(paymentId: string) {
    const [p] = await this.db.select({ key: payments.receiptKey, type: payments.receiptType }).from(payments).where(eq(payments.id, paymentId));
    if (!p?.key) throw Errors.notFound('Чек');
    return { body: await this.storage.get(p.key), contentType: p.type ?? 'application/octet-stream', name: p.key.split('/').pop()! };
  }

  /** «Оплатил через ЕРИП» — только с чеком (решение продукта 22.10.2026); чек — свой, загруженный этим игроком. */
  private receiptFor(userId: string, method: OfflineMethod, receiptKey: string | null | undefined) {
    if (receiptKey && !receiptKey.startsWith(receiptPrefix(userId))) throw Errors.invalid('Чек не найден — загрузите его ещё раз');
    if (method === 'erip' && !receiptKey) throw Errors.conflict('receipt_required', 'Прикрепите чек об оплате через ЕРИП');
    if (!receiptKey) return {};
    const ext = receiptKey.split('.').pop();
    return { receiptKey, receiptType: (Object.entries(RECEIPT_TYPES).find(([, e]) => e === ext)?.[0] ?? null) as string | null };
  }

  async assertMethod(tx: Tx, orgId: string, method: PaymentMethod) {
    const [org] = await tx.select({ settings: organizations.settings }).from(organizations).where(eq(organizations.id, orgId));
    const s = { ...DEFAULT_ORG_SETTINGS, ...org?.settings };
    const label: Record<PaymentMethod, string> = { cash: 'наличные', transfer: 'переводы', card: 'оплату картой', erip: 'оплату через ЕРИП' };
    if (!s.paymentMethods[method]) throw Errors.conflict('method_disabled', `Организатор не принимает ${label[method]}`);
    return s;
  }

  /** Оплата записи. Игрок: «оплатил» → pending. Организатор с received: true — деньги получены, сразу в кассу. */
  async payBooking(bookingId: string, actor: Actor, method: OfflineMethod, received: boolean, receiptKey?: string | null) {
    if (received && !actor.organizer) throw Errors.forbidden('Подтверждает оплату организатор');
    // Чек нужен, когда игрок сам отмечает ЕРИП; организатор, получивший деньги, его не прикладывает
    const receipt = received ? {} : this.receiptFor(actor.id, method, receiptKey);
    const result = await this.db.transaction(async tx => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
      if (!b || (b.userId !== actor.id && !actor.organizer)) throw Errors.notFound('Запись');
      if (b.status === 'cancelled') throw Errors.conflict('not_active', 'Запись отменена');
      const [ev] = await tx.select({ orgId: events.orgId, id: events.id }).from(events).where(eq(events.id, b.eventId));
      await this.assertMethod(tx, ev.orgId, method);
      const due = dueKop(b, await paidForBooking(tx, b.id));
      if (due <= 0) throw Errors.conflict('nothing_due', b.payStatus === 'subscription' ? 'Запись оплачена абонементом' : 'Запись уже оплачена');

      if (!received) {
        // Повторное «оплатил» — тот же платёж
        const [pending] = await tx.select().from(payments).where(and(eq(payments.bookingId, b.id), eq(payments.status, 'pending')));
        if (pending) {
          // Повтор с новым чеком — чек заменяется (первый мог быть не тем файлом)
          if (!receipt.receiptKey) return { payment: pending, created: false };
          const [upd] = await tx.update(payments).set({ ...receipt, method, updatedAt: new Date() }).where(eq(payments.id, pending.id)).returning();
          return { payment: upd, created: false };
        }
        const [p] = await tx
          .insert(payments)
          .values({ orgId: ev.orgId, userId: b.userId, purpose: 'booking', bookingId: b.id, method, amountKop: due, status: 'pending', ...receipt })
          .returning();
        await audit(tx, { orgId: ev.orgId, actorId: actor.id, action: 'payment.mark', target: ev.id, data: { paymentId: p.id, amountKop: due, method } });
        await emit(tx, 'PaymentPending', { paymentId: p.id });
        return { payment: p, created: true };
      }
      // Организатор получил деньги: прежний «оплатил» игрока, если был, подтверждается
      const [pending] = await tx.select().from(payments).where(and(eq(payments.bookingId, b.id), eq(payments.status, 'pending'))).for('update');
      const [p] = pending
        ? await tx.update(payments).set({ method }).where(eq(payments.id, pending.id)).returning()
        : await tx
            .insert(payments)
            .values({ orgId: ev.orgId, userId: b.userId, purpose: 'booking', bookingId: b.id, method, amountKop: due, status: 'pending' })
            .returning();
      return { payment: await this.confirmLocked(tx, p, actor.id), created: true };
    });
    return { ...paymentView(result.payment), created: result.created };
  }

  /** Покупка абонемента игроком: абонемент ждёт подтверждения оплаты. */
  async purchase(orgId: string, planId: string, userId: string, method: OfflineMethod, receiptKey?: string | null) {
    const receipt = this.receiptFor(userId, method, receiptKey);
    return this.db.transaction(async tx => {
      const s = await this.assertMethod(tx, orgId, method);
      if (!s.subscriptionsEnabled) throw Errors.conflict('subscriptions_disabled', 'Абонементы сейчас не продаются');
      const [plan] = await tx.select().from(plans).where(and(eq(plans.id, planId), eq(plans.orgId, orgId)));
      if (!plan || plan.status !== 'sale') throw Errors.notFound('Абонемент');
      const [pendingSub] = await tx
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.orgId, orgId), eq(subscriptions.userId, userId), eq(subscriptions.planId, planId), eq(subscriptions.status, 'pending')));
      if (pendingSub) throw Errors.conflict('purchase_pending', 'Покупка этого абонемента уже ждёт подтверждения', { subscriptionId: pendingSub.id });
      const sub = await this.newSubscription(tx, orgId, userId, plan, userId, 'pending');
      const [p] = await tx
        .insert(payments)
        .values({ orgId, userId, purpose: 'subscription', subscriptionId: sub.id, method, amountKop: plan.priceKop, status: 'pending', ...receipt })
        .returning();
      await audit(tx, { orgId, actorId: userId, action: 'subscription.purchase', target: sub.id, data: { planId, paymentId: p.id } });
      await emit(tx, 'PaymentPending', { paymentId: p.id });
      return { subscriptionId: sub.id, payment: paymentView(p) };
    });
  }

  /** Организатор выдаёт абонемент игроку и сразу принимает оплату. */
  async issue(orgId: string, actorId: string, userId: string, planId: string, method: OfflineMethod) {
    return this.db.transaction(async tx => {
      const [m] = await tx
        .select({ status: memberships.status })
        .from(memberships)
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
      if (m?.status !== 'active') throw Errors.invalid('Игрок не в группе', { field: 'userId' });
      const [plan] = await tx.select().from(plans).where(and(eq(plans.id, planId), eq(plans.orgId, orgId)));
      if (!plan || plan.status === 'draft') throw Errors.notFound('Абонемент');
      const sub = await this.newSubscription(tx, orgId, userId, plan, actorId, 'pending');
      const [p] = await tx
        .insert(payments)
        .values({ orgId, userId, purpose: 'subscription', subscriptionId: sub.id, method, amountKop: plan.priceKop, status: 'pending' })
        .returning();
      await audit(tx, { orgId, actorId, action: 'subscription.issue', target: sub.id, data: { planId, userId } });
      const confirmed = await this.confirmLocked(tx, p, actorId);
      return { subscriptionId: sub.id, payment: paymentView(confirmed) };
    });
  }

  async newSubscription(tx: Tx, orgId: string, userId: string, plan: typeof plans.$inferSelect, createdBy: string, status: 'pending') {
    const [sub] = await tx
      .insert(subscriptions)
      .values({
        orgId,
        userId,
        planId: plan.id,
        name: plan.name,
        kind: plan.kind,
        sessionsTotal: plan.sessions,
        sessionsLeft: plan.kind === 'sessions' ? plan.sessions : null,
        validDays: plan.validDays,
        priceKop: plan.priceKop,
        status,
        createdBy,
      })
      .returning();
    return sub;
  }

  private async lock(tx: Tx, paymentId: string) {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for('update');
    if (!p) throw Errors.notFound('Платёж');
    return p;
  }

  async confirm(paymentId: string, actorId: string) {
    return paymentView(
      await this.db.transaction(async tx => {
        const p = await this.lock(tx, paymentId);
        if (p.status !== 'pending') throw Errors.conflict('not_pending', p.status === 'succeeded' ? 'Платёж уже подтверждён' : 'Платёж не ждёт подтверждения');
        return this.confirmLocked(tx, p, actorId);
      }),
    );
  }

  /** pending / created → succeeded: касса, статус записи / активация абонемента, уведомление.
      actorId null — подтвердил провайдер (webhook / сверка). */
  async confirmLocked(tx: Tx, p: Payment, actorId: string | null): Promise<Payment> {
    const now = new Date();
    const [done] = await tx
      .update(payments)
      .set({ status: 'succeeded', confirmedBy: actorId, confirmedAt: now, updatedAt: now })
      .where(eq(payments.id, p.id))
      .returning();
    let eventId: string | null = null;
    if (done.bookingId) {
      const [b] = await tx
        .select({ eventId: bookings.eventId, status: bookings.status, eventStatus: events.status })
        .from(bookings)
        .innerJoin(events, eq(events.id, bookings.eventId))
        .where(eq(bookings.id, done.bookingId));
      eventId = b?.eventId ?? null;
      await recomputeBookingPay(tx, done.bookingId);
      // Оплату подтвердили уже после отмены события — деньги сразу к возврату
      if (b?.eventStatus === 'cancelled' && b.status === 'cancelled') await markRefundDue(tx, [done.bookingId], now);
    }
    if (done.subscriptionId) {
      const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.id, done.subscriptionId)).for('update');
      if (sub?.status === 'pending') {
        await tx
          .update(subscriptions)
          .set({ status: 'active', ...activationDates(sub.validDays, now), updatedAt: now })
          .where(eq(subscriptions.id, sub.id));
        await tx.insert(subscriptionMovements).values({ subscriptionId: sub.id, delta: sub.sessionsTotal ?? 0, reason: 'purchase', createdBy: actorId });
      }
    }
    await ledgerIncome(tx, done, actorId, eventId);
    await audit(tx, { orgId: done.orgId, actorId, action: 'payment.confirm', target: eventId ?? done.subscriptionId ?? undefined, data: { paymentId: done.id, amountKop: done.amountKop } });
    await emit(tx, 'PaymentConfirmed', { paymentId: done.id });
    return done;
  }

  async reject(paymentId: string, actorId: string, reason: string | null) {
    return paymentView(
      await this.db.transaction(async tx => {
        const p = await this.lock(tx, paymentId);
        if (p.status !== 'pending') throw Errors.conflict('not_pending', 'Платёж не ждёт подтверждения');
        const now = new Date();
        const [done] = await tx.update(payments).set({ status: 'failed', rejectReason: reason, confirmedBy: actorId, updatedAt: now }).where(eq(payments.id, p.id)).returning();
        if (done.subscriptionId) {
          await tx.update(subscriptions).set({ status: 'cancelled', updatedAt: now }).where(and(eq(subscriptions.id, done.subscriptionId), eq(subscriptions.status, 'pending')));
        }
        await audit(tx, { orgId: done.orgId, actorId, action: 'payment.reject', data: { paymentId: done.id, reason } });
        await emit(tx, 'PaymentRejected', { paymentId: done.id });
        return done;
      }),
    );
  }

  /** Возврат: платёж → refunded, сторно прихода в кассе; абонемент аннулируется.
      Онлайн-платёж сначала возвращается у провайдера (fromProvider — возврат уже сделан в bePaid, пришёл webhook). */
  async refund(paymentId: string, actorId: string | null, comment: string | null, opts: { fromProvider?: boolean } = {}) {
    const [cur] = await this.db.select().from(payments).where(eq(payments.id, paymentId));
    if (!cur) throw Errors.notFound('Платёж');
    if (cur.status !== 'succeeded') throw Errors.conflict('not_succeeded', 'Вернуть можно только подтверждённый платёж');
    if (isProviderPayment(cur) && !opts.fromProvider) {
      if (!cur.providerUid) throw Errors.conflict('provider_uid_missing', 'Нет номера транзакции провайдера — верните через кабинет bePaid');
      await this.gateway.refund(cur.orgId, { uid: cur.providerUid, amountKop: cur.amountKop, reason: comment ?? 'Возврат', method: cur.method });
    }
    return paymentView(
      await this.db.transaction(async tx => {
        const p = await this.lock(tx, paymentId);
        if (p.status !== 'succeeded') throw Errors.conflict('not_succeeded', 'Вернуть можно только подтверждённый платёж');
        const now = new Date();
        const [done] = await tx.update(payments).set({ status: 'refunded', refundedBy: actorId, refundedAt: now, updatedAt: now }).where(eq(payments.id, p.id)).returning();
        const [income] = await tx
          .select()
          .from(ledgerEntries)
          .where(and(eq(ledgerEntries.paymentId, p.id), isNull(ledgerEntries.reversesId)));
        if (income) {
          await tx.insert(ledgerEntries).values({
            orgId: income.orgId,
            kind: income.kind,
            category: income.category,
            amountKop: -income.amountKop,
            method: income.method,
            occurredAt: now,
            userId: income.userId,
            eventId: income.eventId,
            reversesId: income.id,
            comment: comment ?? 'Возврат',
            createdBy: actorId,
          });
        }
        if (done.bookingId) await recomputeBookingPay(tx, done.bookingId);
        if (done.subscriptionId) {
          const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.id, done.subscriptionId)).for('update');
          if (sub && sub.status !== 'cancelled') {
            await tx.update(subscriptions).set({ status: 'cancelled', sessionsLeft: sub.sessionsLeft === null ? null : 0, updatedAt: now }).where(eq(subscriptions.id, sub.id));
            if (sub.sessionsLeft) await tx.insert(subscriptionMovements).values({ subscriptionId: sub.id, delta: -sub.sessionsLeft, reason: 'refund', createdBy: actorId });
          }
        }
        await audit(tx, { orgId: done.orgId, actorId, action: 'payment.refund', data: { paymentId: done.id, amountKop: done.amountKop, comment } });
        await emit(tx, 'PaymentRefunded', { paymentId: done.id });
        return done;
      }),
    );
  }

  /** Платежи организации (по умолчанию — ждущие подтверждения), с игроком и предметом оплаты. */
  async list(orgId: string, status: Payment['status'] | 'refund_due' | 'all', userId?: string) {
    const where: SQL[] = [eq(payments.orgId, orgId)];
    if (status === 'refund_due') where.push(eq(payments.status, 'succeeded'), isNotNull(payments.refundDueAt));
    else if (status !== 'all') where.push(eq(payments.status, status));
    if (userId) where.push(eq(payments.userId, userId));
    const rows = await this.db
      .select({
        p: payments,
        u: { firstName: users.firstName, lastName: users.lastName, tg: users.tgUsername, photoUrl: users.photoUrl },
        ev: { id: events.id, title: events.title, startsAt: events.startsAt },
        seats: bookings.seats,
        sub: { name: subscriptions.name },
      })
      .from(payments)
      .innerJoin(users, eq(users.id, payments.userId))
      .leftJoin(bookings, eq(bookings.id, payments.bookingId))
      .leftJoin(events, eq(events.id, bookings.eventId))
      .leftJoin(subscriptions, eq(subscriptions.id, payments.subscriptionId))
      .where(and(...where))
      .orderBy(desc(payments.createdAt))
      .limit(200);
    return {
      items: rows.map(r => ({
        ...paymentView(r.p),
        user: { name: [r.u.firstName, r.u.lastName].filter(Boolean).join(' '), tg: r.u.tg, photoUrl: r.u.photoUrl },
        event: r.ev?.id ? { id: r.ev.id, title: r.ev.title, startsAt: r.ev.startsAt!.toISOString(), seats: r.seats ?? 1 } : null,
        subscription: r.sub?.name ? { name: r.sub.name } : null,
      })),
    };
  }

  /** Есть ли у записей ждущие подтверждения платежи (для «Мои записи»). */
  async pendingFor(bookingIds: string[]) {
    if (!bookingIds.length) return new Set<string>();
    const rows = await this.db
      .select({ bookingId: payments.bookingId })
      .from(payments)
      .where(and(inArray(payments.bookingId, bookingIds), eq(payments.status, 'pending')));
    return new Set(rows.map(r => r.bookingId!));
  }
}

export type { PaymentMethod };
