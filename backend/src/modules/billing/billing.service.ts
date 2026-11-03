import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { creditAccounts, creditOperations, creditPackages, creditPurchases, events, orgAccess, organizations } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { addDays, isoWeekday, localDate, zonedToUtc } from '../../shared/time';
import { addCredits, LOW_CREDITS, TRIAL_BONUS_CREDITS } from './credits.ops';

type Purchase = typeof creditPurchases.$inferSelect;

export const purchaseView = (p: Purchase) => ({
  id: p.id,
  orgId: p.orgId,
  packageId: p.packageId,
  credits: p.credits,
  priceKop: p.priceKop,
  currency: p.currency,
  invoiceNumber: p.invoiceNumber,
  status: p.status,
  comment: p.comment,
  createdAt: p.createdAt.toISOString(),
  decidedAt: p.decidedAt?.toISOString() ?? null,
});

export function accessView(a: typeof orgAccess.$inferSelect | undefined, now = new Date()) {
  const kind = a?.kind ?? 'none';
  const unlimited = kind === 'trial' && !!a?.trialUntil && a.trialUntil > now;
  return {
    kind,
    trialUntil: a?.trialUntil?.toISOString() ?? null,
    requestedAt: a?.requestedAt?.toISOString() ?? null,
    /** Бесплатный период идёт — события публикуются без credits. */
    unlimited,
    daysLeft: unlimited ? Math.ceil((a!.trialUntil!.getTime() - now.getTime()) / 86_400_000) : 0,
    /** Можно запросить бесплатный период (ещё не было). */
    canRequestTrial: (kind === 'none' || kind === 'credits') && !a?.trialUntil,
  };
}

/* Credits и биллинг группы (BACKEND_PLAN §5.13): баланс, расход по неделям, история, пакеты,
   покупка — счёт + подтверждение админом, запрос бесплатного периода. */
@Injectable()
export class BillingService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Биллинг выключен (BILLING_ENABLED=false): credits не продаём, бесплатный период не нужен. */
  private assertEnabled() {
    if (!this.config.BILLING_ENABLED) throw Errors.conflict('billing_disabled', 'Сейчас Volley Time бесплатен — credits не нужны');
  }

  async billing(orgId: string, weeks = 4) {
    const [org] = await this.db.select({ tz: organizations.timezone }).from(organizations).where(eq(organizations.id, orgId));
    if (!org) throw Errors.notFound('Организация');
    const [acc] = await this.db.select().from(creditAccounts).where(eq(creditAccounts.orgId, orgId));
    const [access] = await this.db.select().from(orgAccess).where(eq(orgAccess.orgId, orgId));
    const now = new Date();
    const today = localDate(now, org.tz);
    const monday = addDays(today, 1 - isoWeekday(today));
    const spend = [];
    for (let i = weeks - 1; i >= 0; i--) {
      const from = addDays(monday, -7 * i);
      const [r] = await this.db
        .select({ n: sql<number>`coalesce(-sum(${creditOperations.delta}), 0)::int` })
        .from(creditOperations)
        .where(
          and(
            eq(creditOperations.orgId, orgId),
            inArray(creditOperations.kind, ['spend', 'refund']),
            gte(creditOperations.createdAt, zonedToUtc(from, '00:00', org.tz)),
            lt(creditOperations.createdAt, zonedToUtc(addDays(from, 7), '00:00', org.tz)),
          ),
        );
      spend.push({ from, to: addDays(from, 6), credits: r.n });
    }
    const monthStart = zonedToUtc(`${today.slice(0, 7)}-01`, '00:00', org.tz);
    const [month] = await this.db
      .select({ n: sql<number>`coalesce(-sum(${creditOperations.delta}), 0)::int` })
      .from(creditOperations)
      .where(and(eq(creditOperations.orgId, orgId), inArray(creditOperations.kind, ['spend', 'refund']), gte(creditOperations.createdAt, monthStart)));
    const history = await this.db
      .select({ op: creditOperations, event: { title: events.title, startsAt: events.startsAt }, invoice: creditPurchases.invoiceNumber, priceKop: creditPurchases.priceKop })
      .from(creditOperations)
      .leftJoin(events, eq(events.id, creditOperations.eventId))
      .leftJoin(creditPurchases, eq(creditPurchases.id, creditOperations.purchaseId))
      .where(eq(creditOperations.orgId, orgId))
      .orderBy(desc(creditOperations.createdAt))
      .limit(50);
    const purchases = await this.db
      .select()
      .from(creditPurchases)
      .where(and(eq(creditPurchases.orgId, orgId), eq(creditPurchases.status, 'pending')))
      .orderBy(desc(creditPurchases.createdAt));
    return {
      billingEnabled: this.config.BILLING_ENABLED,
      creditsSaleEnabled: this.config.CREDITS_SALE_ENABLED,
      balance: acc?.balance ?? 0,
      lowThreshold: LOW_CREDITS,
      access: accessView(access, now),
      trialBonusCredits: TRIAL_BONUS_CREDITS,
      monthSpend: month.n,
      spend,
      history: history.map(h => ({
        id: h.op.id,
        kind: h.op.kind,
        delta: h.op.delta,
        comment: h.op.comment,
        event: h.event?.title ? { id: h.op.eventId!, title: h.event.title, startsAt: h.event.startsAt!.toISOString() } : null,
        purchase: h.invoice ? { invoiceNumber: h.invoice, priceKop: h.priceKop! } : null,
        at: h.op.createdAt.toISOString(),
      })),
      packages: await this.packages(),
      pendingPurchases: purchases.map(purchaseView),
      paymentDetails: this.config.PLATFORM_PAYMENT_DETAILS,
    };
  }

  async packages() {
    const rows = await this.db.select().from(creditPackages).where(eq(creditPackages.active, true)).orderBy(asc(creditPackages.sort));
    return rows.map(p => ({
      id: p.id,
      credits: p.credits,
      priceKop: p.priceKop,
      currency: p.currency,
      perCreditKop: Math.round(p.priceKop / p.credits),
      badge: p.badge,
      featured: p.featured,
    }));
  }

  /** Бесплатный период: запрос → админ одобряет на срок. Один раз на организацию. */
  async requestTrial(orgId: string, actorId: string) {
    this.assertEnabled();
    return this.db.transaction(async tx => {
      await tx.insert(orgAccess).values({ orgId, kind: 'none' }).onConflictDoNothing();
      const [a] = await tx.select().from(orgAccess).where(eq(orgAccess.orgId, orgId)).for('update');
      if (a.kind === 'requested') throw Errors.conflict('trial_requested', 'Запрос уже отправлен — ждём решения');
      if (!accessView(a).canRequestTrial) throw Errors.conflict('trial_unavailable', 'Бесплатный период уже был');
      const now = new Date();
      const [next] = await tx.update(orgAccess).set({ kind: 'requested', requestedAt: now, updatedAt: now }).where(eq(orgAccess.orgId, orgId)).returning();
      await audit(tx, { orgId, actorId, action: 'trial.request' });
      await emit(tx, 'TrialRequested', { orgId });
      return accessView(next, now);
    });
  }

  /** Покупка пакета: счёт на оплату платформе; credits начислит админ после поступления денег. */
  async purchase(orgId: string, actorId: string, packageId: string) {
    this.assertEnabled();
    if (!this.config.CREDITS_SALE_ENABLED) throw Errors.conflict('credits_sale_disabled', 'Покупка credits пока недоступна — запросите бесплатный период');
    return this.db.transaction(async tx => {
      const [pkg] = await tx.select().from(creditPackages).where(and(eq(creditPackages.id, packageId), eq(creditPackages.active, true)));
      if (!pkg) throw Errors.notFound('Пакет');
      const [p] = await tx
        .insert(creditPurchases)
        .values({
          orgId,
          packageId,
          credits: pkg.credits,
          priceKop: pkg.priceKop,
          currency: pkg.currency,
          invoiceNumber: invoiceNumber(this.config.INVOICE_PREFIX),
          requestedBy: actorId,
        })
        .returning();
      await audit(tx, { orgId, actorId, action: 'credits.purchase', target: p.id, data: { credits: p.credits, priceKop: p.priceKop, invoice: p.invoiceNumber } });
      await emit(tx, 'CreditsPurchaseRequested', { purchaseId: p.id });
      return { purchase: purchaseView(p), paymentDetails: this.config.PLATFORM_PAYMENT_DETAILS };
    });
  }

  async cancelPurchase(orgId: string, purchaseId: string, actorId: string) {
    return this.db.transaction(async tx => {
      const [p] = await tx
        .update(creditPurchases)
        .set({ status: 'cancelled', decidedBy: actorId, decidedAt: new Date() })
        .where(and(eq(creditPurchases.id, purchaseId), eq(creditPurchases.orgId, orgId), eq(creditPurchases.status, 'pending')))
        .returning();
      if (!p) throw Errors.notFound('Счёт');
      await audit(tx, { orgId, actorId, action: 'credits.purchase_cancel', target: p.id });
      return purchaseView(p);
    });
  }

  /** Планировщик: бесплатный период закончился → обычная модель + бонус. */
  async endTrials(now = new Date()) {
    // Биллинг выключен — период не кончается: бонус и переход на credits — когда биллинг включат
    if (!this.config.BILLING_ENABLED) return 0;
    const due = await this.db.select().from(orgAccess).where(and(eq(orgAccess.kind, 'trial'), lte(orgAccess.trialUntil, now)));
    for (const a of due) {
      await this.db.transaction(async tx => {
        const [locked] = await tx.select().from(orgAccess).where(and(eq(orgAccess.orgId, a.orgId), eq(orgAccess.kind, 'trial'))).for('update', { skipLocked: true });
        if (!locked) return;
        await tx.update(orgAccess).set({ kind: 'credits', updatedAt: now }).where(eq(orgAccess.orgId, a.orgId));
        await addCredits(tx, a.orgId, { kind: 'grant', delta: TRIAL_BONUS_CREDITS, comment: 'Бонус после бесплатного периода' });
        await emit(tx, 'TrialEnded', { orgId: a.orgId, bonus: TRIAL_BONUS_CREDITS });
      });
    }
    return due.length;
  }
}

/** «VT-LZ3K9Q2A»: префикс + время + случайная часть — уникален, удобно вписать в назначение платежа. */
export function invoiceNumber(prefix: string) {
  const rnd = Math.floor(Math.random() * 36 ** 3)
    .toString(36)
    .padStart(3, '0');
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${rnd.toUpperCase()}`;
}
