import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, isNull, or, type SQL } from 'drizzle-orm';
import { DB, type Db, type Tx } from '../../db/db';
import {
  bookings,
  botReceipts,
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
import { formatMoney } from '../../shared/money';
import { formatLocal } from '../../shared/time';
import { isProviderPayment, MerchantGateway } from '../online/gateway.service';
import { StorageService } from '../storage/storage.service';
import { activateQueued, activateQueuedAndNotify, creditBalance, dueKop, ledgerIncome, lockCredit, paidForBooking, recomputeBookingPay } from './money.ops';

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
/** Чек из бота подхватывается экраном оплаты, пока свежий: дальше это, скорее всего, чек прошлой оплаты. */
export const BOT_RECEIPT_TTL_MS = 2 * 60 * 60_000;

/** Запись, за которую можно отправить чек ЕРИП: активна, событие не отменено, у группы включён ЕРИП, есть долг и нет
 *  ждущей подтверждения оплаты. */
export interface EripDue {
  bookingId: string;
  /** «Основа · пн, 30 ноября, 20:00 · 15,00 Br» — подпись кнопки в боте. */
  label: string;
  dueKop: number;
}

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

/** Платёж за запись отменённого события. Онлайн (карта, ЕРИП через bePaid) — к возврату: деньги уходят обратно на
 *  карту автоматически, не вышло — задача «Вернуть». Наличные, перевод и свой ЕРИП организации организатор не
 *  возвращает (решение 26.11.2026): они остаются предоплатой игрока в группе (money.ops → creditBalances). */
export async function markRefundDue(tx: Tx, bookingIds: string[], now = new Date()) {
  if (!bookingIds.length) return [];
  return tx
    .update(payments)
    .set({ refundDueAt: now, updatedAt: now })
    .where(
      and(
        inArray(payments.bookingId, bookingIds),
        eq(payments.status, 'succeeded'),
        isNull(payments.refundDueAt),
        or(eq(payments.method, 'card'), and(eq(payments.method, 'erip'), isNotNull(payments.providerRef))),
      ),
    )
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

  /** Чек, присланный боту: сохраняется как чек из Mini App и становится «последним чеком» игрока. */
  async saveBotReceipt(userId: string, body: Buffer, type: ReceiptType) {
    const { receiptKey } = await this.uploadReceipt(userId, body, type);
    const now = new Date();
    const row = { receiptKey, receiptType: type, createdAt: now, usedAt: null, paymentId: null };
    await this.db
      .insert(botReceipts)
      .values({ userId, ...row })
      .onConflictDoUpdate({ target: botReceipts.userId, set: row });
    return { receiptKey };
  }

  /** Последний свежий чек из бота (GET /me/receipts/bot). Не отправлен — экран «Оплата через ЕРИП» отправляет его сам;
   *  отправлен — bookingId: экран этой записи показывает, что чек уже у организатора. */
  async botReceipt(userId: string, now = new Date()) {
    const [r] = await this.db
      .select({ r: botReceipts, bookingId: payments.bookingId, subscriptionId: payments.subscriptionId })
      .from(botReceipts)
      .leftJoin(payments, eq(payments.id, botReceipts.paymentId))
      .where(eq(botReceipts.userId, userId));
    if (!r || now.getTime() - r.r.createdAt.getTime() > BOT_RECEIPT_TTL_MS) return null;
    return {
      receiptKey: r.r.receiptKey,
      type: r.r.receiptType,
      receivedAt: r.r.createdAt.toISOString(),
      usedAt: r.r.usedAt?.toISOString() ?? null,
      bookingId: r.bookingId ?? null,
      subscriptionId: r.subscriptionId ?? null,
    };
  }

  /** Чек ушёл в платёж — отмечаем: второй раз из бота его не отправить, экран видит, куда он ушёл. */
  private async consumeBotReceipt(userId: string, receiptKey: string | null | undefined, paymentId: string) {
    if (!receiptKey) return;
    await this.db
      .update(botReceipts)
      .set({ usedAt: new Date(), paymentId })
      .where(and(eq(botReceipts.userId, userId), eq(botReceipts.receiptKey, receiptKey), isNull(botReceipts.usedAt)));
  }

  /** Записи игрока, за которые можно отправить чек ЕРИП (кнопки бота), — ближайшие первыми. */
  async eripDue(userId: string): Promise<EripDue[]> {
    const rows = await this.db
      .select({ b: bookings, title: events.title, startsAt: events.startsAt, tz: organizations.timezone, currency: organizations.currency, settings: organizations.settings })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .innerJoin(organizations, eq(organizations.id, events.orgId))
      .where(and(eq(bookings.userId, userId), eq(bookings.status, 'active'), inArray(events.status, ['open', 'closed', 'finished'])))
      .orderBy(events.startsAt);
    const out: EripDue[] = [];
    for (const r of rows) {
      if (!{ ...DEFAULT_ORG_SETTINGS, ...r.settings }.paymentMethods.erip || r.b.payStatus === 'subscription') continue;
      const due = dueKop(r.b, await paidForBooking(this.db, r.b.id));
      if (due <= 0) continue;
      const [pending] = await this.db.select({ id: payments.id }).from(payments).where(and(eq(payments.bookingId, r.b.id), eq(payments.status, 'pending')));
      if (pending) continue;
      out.push({ bookingId: r.b.id, dueKop: due, label: `${r.title} · ${formatLocal(r.startsAt, r.tz)} · ${formatMoney(due, r.currency)}` });
    }
    return out;
  }

  /** Чек платежа — организатору (права на платёж проверяет OrgRole). */
  async receipt(paymentId: string) {
    const [p] = await this.db.select({ key: payments.receiptKey, type: payments.receiptType }).from(payments).where(eq(payments.id, paymentId));
    if (!p?.key) throw Errors.notFound('Чек');
    return this.receiptFile(p.key, p.type);
  }

  async receiptFile(key: string, type: string | null) {
    return { body: await this.storage.get(key), contentType: type ?? 'application/octet-stream', name: key.split('/').pop()! };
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
    const label: Record<PaymentMethod, string> = { cash: 'наличные', transfer: 'переводы', card: 'оплату картой', erip: 'оплату через ЕРИП', balance: 'предоплату' };
    if (method !== 'balance' && !s.paymentMethods[method]) throw Errors.conflict('method_disabled', `Организатор не принимает ${label[method]}`);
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
    if ('receiptKey' in receipt) await this.consumeBotReceipt(actor.id, receipt.receiptKey, result.payment.id);
    return { ...paymentView(result.payment), created: result.created };
  }

  /** «Подтвердить» — оплатить запись предоплатой (оплаченная и отменённая раньше запись в этой группе). Списывается
   *  min(предоплата, долг); остаток долга — обычной оплатой. Платёж сразу подтверждён, прихода в кассе нет. */
  async payFromCredit(bookingId: string, userId: string) {
    const result = await this.db.transaction(async tx => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
      if (!b || b.userId !== userId) throw Errors.notFound('Запись');
      if (b.status === 'cancelled') throw Errors.conflict('not_active', 'Запись отменена');
      const [ev] = await tx.select({ orgId: events.orgId, id: events.id }).from(events).where(eq(events.id, b.eventId));
      await lockCredit(tx, ev.orgId, userId);
      const due = dueKop(b, await paidForBooking(tx, b.id));
      if (due <= 0) throw Errors.conflict('nothing_due', b.payStatus === 'subscription' ? 'Запись оплачена абонементом' : 'Запись уже оплачена');
      const credit = await creditBalance(tx, ev.orgId, userId);
      if (credit <= 0) throw Errors.conflict('no_credit', 'Оплаченных тренировок нет');
      const amountKop = Math.min(credit, due);
      const now = new Date();
      const [p] = await tx
        .insert(payments)
        .values({ orgId: ev.orgId, userId, purpose: 'booking', bookingId: b.id, method: 'balance', amountKop, status: 'succeeded', confirmedBy: userId, confirmedAt: now })
        .returning();
      await recomputeBookingPay(tx, b.id);
      await audit(tx, { orgId: ev.orgId, actorId: userId, action: 'payment.credit', target: ev.id, data: { paymentId: p.id, bookingId: b.id, amountKop } });
      return { payment: p, dueKop: due - amountKop };
    });
    return { ...paymentView(result.payment), dueKop: result.dueKop };
  }

  /** Покупка абонемента игроком: абонемент ждёт подтверждения оплаты. */
  async purchase(orgId: string, planId: string, userId: string, method: OfflineMethod, receiptKey?: string | null) {
    const receipt = this.receiptFor(userId, method, receiptKey);
    const result = await this.db.transaction(async tx => {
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
    await this.consumeBotReceipt(userId, receiptKey, result.payment.id);
    return result;
  }

  /** Организатор выдаёт абонемент игроку. С `method` — сразу принимает оплату (платёж + приход в кассу);
   *  без него — просто начисляет (26.11.2026, «Игроки» → «Начислить абонемент»): без платежа и записи
   *  в кассе, абонемент встаёт в очередь и начинает действовать, если действующего нет; игроку — уведомление. */
  async issue(orgId: string, actorId: string, userId: string, planId: string, method?: OfflineMethod) {
    return this.db.transaction(async tx => {
      const [m] = await tx
        .select({ status: memberships.status })
        .from(memberships)
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
      if (m?.status !== 'active') throw Errors.invalid('Игрок не в группе', { field: 'userId' });
      const [plan] = await tx.select().from(plans).where(and(eq(plans.id, planId), eq(plans.orgId, orgId)));
      if (!plan || plan.status === 'draft') throw Errors.notFound('Абонемент');
      const sub = await this.newSubscription(tx, orgId, userId, plan, actorId, 'pending');
      if (!method) {
        const now = new Date();
        await tx.update(subscriptions).set({ status: 'queued', updatedAt: now }).where(eq(subscriptions.id, sub.id));
        await tx.insert(subscriptionMovements).values({ subscriptionId: sub.id, delta: sub.sessionsTotal ?? 0, reason: 'purchase', createdBy: actorId });
        await activateQueuedAndNotify(tx, orgId, userId, now);
        await audit(tx, { orgId, actorId, action: 'subscription.grant', target: sub.id, data: { planId, userId } });
        return { subscriptionId: sub.id, payment: null };
      }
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
        // Оплачен — в очередь; начнёт действовать сразу, если действующего абонемента в группе нет,
        // иначе — когда тот закончится (решение продукта 26.11.2026)
        await tx.update(subscriptions).set({ status: 'queued', updatedAt: now }).where(eq(subscriptions.id, sub.id));
        await tx.insert(subscriptionMovements).values({ subscriptionId: sub.id, delta: sub.sessionsTotal ?? 0, reason: 'purchase', createdBy: actorId });
        await activateQueued(tx, sub.orgId, sub.userId, now);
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
    if (cur.method === 'balance') throw Errors.conflict('credit_payment', 'Оплачено предоплатой игрока — деньги уже в кассе. Отмените запись: предоплата вернётся игроку');
    if (isProviderPayment(cur) && !opts.fromProvider) {
      if (!cur.providerUid) throw Errors.conflict('provider_uid_missing', 'Нет номера транзакции провайдера — верните через кабинет bePaid');
      await this.gateway.refund(cur.orgId, { uid: cur.providerUid, amountKop: cur.amountKop, reason: comment ?? 'Возврат', method: cur.method });
    }
    return paymentView(
      await this.db.transaction(async tx => {
        const p = await this.lock(tx, paymentId);
        if (p.status !== 'succeeded') throw Errors.conflict('not_succeeded', 'Вернуть можно только подтверждённый платёж');
        // Оплата отменённой записи — это предоплата игрока; потраченную вернуть деньгами нельзя
        if (p.bookingId && !p.refundDueAt) {
          const [bk] = await tx.select({ status: bookings.status }).from(bookings).where(eq(bookings.id, p.bookingId));
          if (bk?.status === 'cancelled') {
            await lockCredit(tx, p.orgId, p.userId);
            if ((await creditBalance(tx, p.orgId, p.userId)) < p.amountKop)
              throw Errors.conflict('credit_used', 'Игрок уже оплатил этой суммой другую тренировку — вернуть деньги нельзя');
          }
        }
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
            // Вернули действующий — начинает действовать следующий из очереди
            if (sub.status === 'active') await activateQueuedAndNotify(tx, sub.orgId, sub.userId, now);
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
