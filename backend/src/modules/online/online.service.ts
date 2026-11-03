import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, inArray, lt } from 'drizzle-orm';
import { createVerify, timingSafeEqual } from 'node:crypto';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db, type Tx } from '../../db/db';
import { bookings, DEFAULT_ORG_SETTINGS, events, orgMerchants, organizations, paymentWebhooks, payments, plans, subscriptions } from '../../db/schema';
import { audit } from '../../shared/audit';
import { encryptSecret } from '../../shared/crypto';
import { AppError, Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { formatLocal } from '../../shared/time';
import { dueKop, paidForBooking } from '../money/money.ops';
import { paymentView, PaymentsService } from '../money/payments.service';
import { MerchantGateway } from './gateway.service';
import type { ProviderTransaction } from './provider';

type Payment = typeof payments.$inferSelect;
type OnlineMethod = 'card' | 'erip';

const PAID = 'successful';
const FAILED = new Set(['failed', 'expired', 'declined', 'error']);
/** Онлайн-платёж без результата дольше — считается брошенным. */
const ABANDON_AFTER_MS = 3 * 86_400_000;

export interface MerchantInput {
  shopId: string;
  secretKey: string;
  publicKey: string | null;
  eripServiceNo: string | null;
  testMode: boolean;
}

/* Онлайн-оплата через мерчанта организации (BACKEND_PLAN §5.9, этап 5): деньги игроков идут
   напрямую организатору. Поток: checkout у провайдера → игрок платит → webhook (или сверка) →
   платёж succeeded → касса и статус записи / абонемента. Повторный webhook ничего не меняет. */
@Injectable()
export class OnlineService {
  private readonly log = new Logger('Online');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly gateway: MerchantGateway,
    private readonly payments: PaymentsService,
  ) {}

  /* ---------- Мерчант ---------- */

  async merchantView(orgId: string) {
    const [m] = await this.db.select().from(orgMerchants).where(eq(orgMerchants.orgId, orgId));
    return {
      connected: m?.status === 'active',
      provider: m?.provider ?? null,
      shopId: m?.shopId ?? null,
      testMode: m?.testMode ?? null,
      eripAvailable: !!m?.eripServiceNo && m.status === 'active',
      signatureCheck: !!m?.publicKey,
      connectedAt: m?.connectedAt.toISOString() ?? null,
      /** Сюда bePaid шлёт уведомления (указывается в checkout автоматически). */
      notificationUrl: this.notificationUrl(orgId),
    };
  }

  private notificationUrl(orgId: string) {
    return `${this.config.API_PUBLIC_URL.replace(/\/$/, '')}/api/v1/payments/webhooks/${this.gateway.provider.name === 'fake' ? 'bepaid' : this.gateway.provider.name}/${orgId}`;
  }

  /** Подключить мерчанта: ключи проверяются у провайдера, секрет хранится зашифрованным. */
  async connect(orgId: string, actorId: string, dto: MerchantInput) {
    const ok = await this.gateway.provider
      .verifyCredentials({ shopId: dto.shopId, secretKey: dto.secretKey, testMode: dto.testMode, eripServiceNo: dto.eripServiceNo })
      .catch(e => {
        throw new AppError('provider_error', 'Платёжная система недоступна — попробуйте позже', 502, { message: String(e) });
      });
    if (!ok) throw Errors.invalid('bePaid не принял Shop ID и секретный ключ', { field: 'secretKey' });
    await this.db.transaction(async tx => {
      const values = {
        shopId: dto.shopId,
        secretKeyEnc: encryptSecret(dto.secretKey, this.config),
        publicKey: dto.publicKey,
        eripServiceNo: dto.eripServiceNo,
        testMode: dto.testMode,
        status: 'active' as const,
        connectedBy: actorId,
        updatedAt: new Date(),
      };
      await tx.insert(orgMerchants).values({ orgId, ...values }).onConflictDoUpdate({ target: orgMerchants.orgId, set: values });
      await audit(tx, { orgId, actorId, action: 'merchant.connect', data: { shopId: dto.shopId, testMode: dto.testMode, erip: !!dto.eripServiceNo } });
    });
    return this.merchantView(orgId);
  }

  /** Отключить: онлайн-способы в настройках выключаются сразу. */
  async disconnect(orgId: string, actorId: string) {
    await this.db.transaction(async tx => {
      const [m] = await tx.update(orgMerchants).set({ status: 'disabled', updatedAt: new Date() }).where(eq(orgMerchants.orgId, orgId)).returning();
      if (!m) throw Errors.notFound('Мерчант');
      const [org] = await tx.select({ settings: organizations.settings }).from(organizations).where(eq(organizations.id, orgId)).for('update');
      const s = { ...DEFAULT_ORG_SETTINGS, ...org.settings };
      await tx
        .update(organizations)
        .set({ settings: { ...s, paymentMethods: { ...s.paymentMethods, card: false } }, updatedAt: new Date() })
        .where(eq(organizations.id, orgId));
      await audit(tx, { orgId, actorId, action: 'merchant.disconnect' });
    });
    return this.merchantView(orgId);
  }

  /* ---------- Оплата ---------- */

  /** Онлайн-оплата записи игроком: ссылка на оплату (карта) или счёт ЕРИП. Повтор — та же ссылка. */
  async payBooking(bookingId: string, userId: string, method: OnlineMethod) {
    const prepared = await this.db.transaction(async tx => {
      const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
      if (!b || b.userId !== userId) throw Errors.notFound('Запись');
      if (b.status === 'cancelled') throw Errors.conflict('not_active', 'Запись отменена');
      const [ev] = await tx.select({ orgId: events.orgId, title: events.title, startsAt: events.startsAt }).from(events).where(eq(events.id, b.eventId));
      await this.payments.assertMethod(tx, ev.orgId, method);
      const due = dueKop(b, await paidForBooking(tx, b.id));
      if (due <= 0) throw Errors.conflict('nothing_due', b.payStatus === 'subscription' ? 'Запись оплачена абонементом' : 'Запись уже оплачена');
      const reuse = await this.reusable(tx, eq(payments.bookingId, b.id), method, due);
      if (reuse) return { payment: reuse, fresh: false };
      const [org] = await tx.select({ tz: organizations.timezone, name: organizations.name }).from(organizations).where(eq(organizations.id, ev.orgId));
      const [p] = await tx
        .insert(payments)
        .values({ orgId: ev.orgId, userId, purpose: 'booking', bookingId: b.id, method, amountKop: due, status: 'created' })
        .returning();
      await audit(tx, { orgId: ev.orgId, actorId: userId, action: 'payment.online_start', target: b.eventId, data: { paymentId: p.id, method, amountKop: due } });
      return { payment: p, fresh: true, description: `${org.name}: ${ev.title}, ${formatLocal(ev.startsAt, org.tz)}` };
    });
    return this.checkout(prepared);
  }

  /** Онлайн-покупка абонемента: абонемент ждёт оплаты, активируется webhook-ом. */
  async purchase(orgId: string, planId: string, userId: string, method: OnlineMethod) {
    const prepared = await this.db.transaction(async tx => {
      const s = await this.payments.assertMethod(tx, orgId, method);
      if (!s.subscriptionsEnabled) throw Errors.conflict('subscriptions_disabled', 'Абонементы сейчас не продаются');
      const [plan] = await tx.select().from(plans).where(and(eq(plans.id, planId), eq(plans.orgId, orgId)));
      if (!plan || plan.status !== 'sale') throw Errors.notFound('Абонемент');
      const [pendingSub] = await tx
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.orgId, orgId), eq(subscriptions.userId, userId), eq(subscriptions.planId, planId), eq(subscriptions.status, 'pending')));
      if (pendingSub) {
        const reuse = await this.reusable(tx, eq(payments.subscriptionId, pendingSub.id), method, plan.priceKop);
        if (reuse) return { payment: reuse, fresh: false };
        throw Errors.conflict('purchase_pending', 'Покупка этого абонемента уже ждёт подтверждения', { subscriptionId: pendingSub.id });
      }
      const sub = await this.payments.newSubscription(tx, orgId, userId, plan, userId, 'pending');
      const [p] = await tx
        .insert(payments)
        .values({ orgId, userId, purpose: 'subscription', subscriptionId: sub.id, method, amountKop: plan.priceKop, status: 'created' })
        .returning();
      const [org] = await tx.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, orgId));
      await audit(tx, { orgId, actorId: userId, action: 'payment.online_start', target: sub.id, data: { paymentId: p.id, method, amountKop: plan.priceKop } });
      return { payment: p, fresh: true, description: `${org.name}: абонемент «${plan.name}»` };
    });
    return this.checkout(prepared);
  }

  /** Незавершённый онлайн-платёж тем же способом и на ту же сумму — вернуть его ссылку. */
  private async reusable(tx: Tx, where: ReturnType<typeof eq>, method: OnlineMethod, amountKop: number) {
    const [p] = await tx
      .select()
      .from(payments)
      .where(and(where, eq(payments.status, 'created'), eq(payments.method, method), eq(payments.amountKop, amountKop), gt(payments.createdAt, new Date(Date.now() - 86_400_000))));
    return p?.providerData?.redirectUrl ? p : null;
  }

  /** Вызов провайдера — вне транзакции; ошибка → платёж failed и 502. */
  private async checkout(prepared: { payment: Payment; fresh: boolean; description?: string }) {
    if (!prepared.fresh) return { ...paymentView(prepared.payment), redirectUrl: prepared.payment.providerData!.redirectUrl!, eripAccount: prepared.payment.providerData?.eripAccount ?? null };
    const p = prepared.payment;
    const m = p.method as OnlineMethod;
    const eripAccount = p.id.replace(/-/g, '').slice(-8).toUpperCase();
    try {
      const creds = await this.gateway.creds(p.orgId);
      const res = await this.gateway.provider.createCheckout(creds, {
        trackingId: p.id,
        amountKop: p.amountKop,
        currency: 'BYN',
        description: prepared.description ?? 'Оплата',
        method: m,
        notificationUrl: this.notificationUrl(p.orgId),
        returnUrl: `${this.config.APP_URL.replace(/\/$/, '')}/mini/pay/return?payment=${p.id}`,
        language: 'ru',
        erip: m === 'erip' ? { orderId: Number(BigInt(`0x${p.id.replace(/-/g, '').slice(-12)}`) % 1_000_000_000_000n), accountNumber: eripAccount, info: [prepared.description ?? 'Оплата'] } : undefined,
      });
      const [done] = await this.db
        .update(payments)
        .set({ providerRef: res.token, providerData: { redirectUrl: res.redirectUrl, eripAccount: m === 'erip' ? eripAccount : undefined, test: creds.testMode }, updatedAt: new Date() })
        .where(eq(payments.id, p.id))
        .returning();
      return { ...paymentView(done), redirectUrl: res.redirectUrl, eripAccount: m === 'erip' ? eripAccount : null };
    } catch (e) {
      await this.failCreated(p.id, 'checkout_error');
      if (e instanceof AppError) throw e;
      this.log.warn(`checkout ${p.id}: ${String(e)}`);
      throw new AppError('provider_error', 'Платёжная система недоступна — попробуйте позже или оплатите наличными / переводом', 502);
    }
  }

  private async failCreated(paymentId: string, reason: string) {
    await this.db.transaction(async tx => {
      const [p] = await tx
        .update(payments)
        .set({ status: 'failed', rejectReason: reason, updatedAt: new Date() })
        .where(and(eq(payments.id, paymentId), eq(payments.status, 'created')))
        .returning();
      // Абонемент, ждавший этой оплаты, — отменён
      if (p?.subscriptionId) await tx.update(subscriptions).set({ status: 'cancelled', updatedAt: new Date() }).where(and(eq(subscriptions.id, p.subscriptionId), eq(subscriptions.status, 'pending')));
    });
  }

  /* ---------- Webhook-и и сверка ---------- */

  /** Webhook bePaid для организации: Basic shop_id:secret_key (+ подпись, если задан публичный ключ).
      Всегда 200 после проверки подлинности — иначе bePaid будет повторять. */
  async webhook(orgId: string, headers: Record<string, string | string[] | undefined>, rawBody: string, body: Record<string, unknown>) {
    const creds = await this.gateway.creds(orgId).catch(() => null);
    if (!creds) throw Errors.notFound('Мерчант');
    const auth = String(headers.authorization ?? '');
    const expected = `Basic ${Buffer.from(`${creds.shopId}:${creds.secretKey}`).toString('base64')}`;
    if (!safeEqual(auth, expected)) throw Errors.unauthorized('Неверная подпись уведомления');
    if (creds.publicKey) {
      const sig = String(headers['content-signature'] ?? '');
      const ok = !!sig && createVerify('RSA-SHA256').update(rawBody).verify(pemKey(creds.publicKey), sig, 'base64');
      if (!ok) throw Errors.unauthorized('Неверная подпись уведомления');
    }
    const t = this.gateway.provider.parseWebhook(body);
    if (!t) return { result: 'ignored' };
    return { result: await this.apply(orgId, t, body) };
  }

  /** Применить транзакцию провайдера (webhook или сверка). Идемпотентно: uid:status — один раз. */
  async apply(orgId: string, t: ProviderTransaction, raw: Record<string, unknown> = t.raw): Promise<string> {
    const provider = this.gateway.provider.name;
    const [hook] = await this.db
      .insert(paymentWebhooks)
      .values({ provider, externalId: `${t.uid}:${t.type}:${t.status}`, orgId, payload: raw })
      .onConflictDoNothing()
      .returning();
    if (!hook) return 'duplicate';
    let result: string;
    let paymentId: string | null;
    try {
      ({ result, paymentId } = await this.applyTransaction(orgId, t));
    } catch (e) {
      // Не помечаем обработанным — повтор webhook-а или сверка попробуют снова
      await this.db.delete(paymentWebhooks).where(eq(paymentWebhooks.id, hook.id));
      throw e;
    }
    await this.db.update(paymentWebhooks).set({ result, paymentId, processedAt: new Date() }).where(eq(paymentWebhooks.id, hook.id));
    return result;
  }

  private async applyTransaction(orgId: string, t: ProviderTransaction): Promise<{ result: string; paymentId: string | null }> {
    // Возврат, сделанный в кабинете bePaid (или подтверждение нашего): локальный возврат без повторного вызова провайдера
    if (t.type === 'refund') {
      if (t.status !== PAID || !t.parentUid) return { result: 'refund_ignored', paymentId: null };
      const [p] = await this.db.select().from(payments).where(and(eq(payments.orgId, orgId), eq(payments.providerUid, t.parentUid)));
      if (!p) return { result: 'refund_unknown_parent', paymentId: null };
      if (p.status !== 'succeeded') return { result: 'refund_already', paymentId: p.id };
      await this.payments.refund(p.id, null, 'Возврат через bePaid', { fromProvider: true });
      return { result: 'refunded', paymentId: p.id };
    }
    if (!t.trackingId) return { result: 'no_tracking_id', paymentId: null };
    const outcome = await this.db.transaction(async tx => {
      const [p] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, t.trackingId!), eq(payments.orgId, orgId)))
        .for('update');
      if (!p) return { result: 'unknown_payment', paymentId: null };
      if (t.amountKop !== p.amountKop || t.currency !== 'BYN') {
        this.log.error(`payment ${p.id}: amount/currency mismatch ${t.amountKop} ${t.currency}`);
        return { result: 'amount_mismatch', paymentId: p.id };
      }
      if (t.status === PAID) {
        if (p.status === 'succeeded' || p.status === 'refunded') return { result: 'already', paymentId: p.id };
        // Оплата пришла и после «брошенного» платежа — деньги получены, засчитываем
        const [withUid] = await tx.update(payments).set({ providerUid: t.uid, updatedAt: new Date() }).where(eq(payments.id, p.id)).returning();
        if (withUid.subscriptionId) await tx.update(subscriptions).set({ status: 'pending' }).where(and(eq(subscriptions.id, withUid.subscriptionId), eq(subscriptions.status, 'cancelled')));
        await this.payments.confirmLocked(tx, withUid, null);
        return { result: 'succeeded', paymentId: p.id };
      }
      if (FAILED.has(t.status)) {
        if (p.status !== 'created' && p.status !== 'pending') return { result: 'ignored_late_failure', paymentId: p.id };
        await tx.update(payments).set({ status: 'failed', providerUid: t.uid, rejectReason: t.status, updatedAt: new Date() }).where(eq(payments.id, p.id));
        if (p.subscriptionId) await tx.update(subscriptions).set({ status: 'cancelled', updatedAt: new Date() }).where(and(eq(subscriptions.id, p.subscriptionId), eq(subscriptions.status, 'pending')));
        await emit(tx, 'PaymentRejected', { paymentId: p.id });
        return { result: 'failed', paymentId: p.id };
      }
      return { result: `waiting:${t.status}`, paymentId: p.id };
    });
    return outcome;
  }

  /** Сверка: незавершённые онлайн-платежи старше 5 минут — статус у провайдера; брошенные — failed. */
  async reconcile(now = new Date()) {
    const open = await this.db
      .select()
      .from(payments)
      .where(and(eq(payments.status, 'created'), inArray(payments.method, ['card', 'erip']), lt(payments.createdAt, new Date(now.getTime() - 5 * 60_000))))
      .limit(200);
    let applied = 0;
    for (const p of open) {
      try {
        const list = await this.gateway.provider.findByTrackingId(await this.gateway.creds(p.orgId), p.id);
        const best = list.find(t => t.status === PAID) ?? list.find(t => FAILED.has(t.status));
        if (best) {
          await this.apply(p.orgId, best);
          applied++;
        } else if (now.getTime() - p.createdAt.getTime() > ABANDON_AFTER_MS) {
          await this.failCreated(p.id, 'abandoned');
          applied++;
        }
      } catch (e) {
        this.log.warn(`reconcile ${p.id}: ${String(e)}`);
      }
    }
    return applied;
  }
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Публичный ключ из кабинета bePaid бывает без PEM-обёртки. */
function pemKey(k: string) {
  if (k.includes('BEGIN')) return k;
  const body = k.replace(/\s+/g, '').match(/.{1,64}/g)!.join('\n');
  return `-----BEGIN PUBLIC KEY-----\n${body}\n-----END PUBLIC KEY-----\n`;
}
