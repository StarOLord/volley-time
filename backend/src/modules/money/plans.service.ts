import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lte, ne, sql, type SQL } from 'drizzle-orm';
import { DB, type Db } from '../../db/db';
import { ledgerEntries, organizations, plans, subscriptionMovements, subscriptions, users } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { plural } from '../../shared/money';
import { emit } from '../../shared/outbox';
import { localDate, zonedToUtc } from '../../shared/time';

type Plan = typeof plans.$inferSelect;
type Subscription = typeof subscriptions.$inferSelect;

export interface PlanInput {
  kind: 'sessions' | 'unlimited';
  sessions: number | null;
  priceKop: number;
  validDays: number | null;
  status: 'sale' | 'hidden' | 'draft';
  popular: boolean;
}

/** Название следует из параметров: «8 сессий», «Безлимит / месяц», «Безлимит / 45 дней» — как во фронте. */
export function planName(kind: Plan['kind'], sessions: number | null, validDays: number | null) {
  if (kind === 'sessions') return `${sessions ?? 0} ${plural(sessions ?? 0, ['сессия', 'сессии', 'сессий'])}`;
  return validDays === 30 ? 'Безлимит / месяц' : `Безлимит / ${validDays ?? 0} ${plural(validDays ?? 0, ['день', 'дня', 'дней'])}`;
}

/** «Истекает»: на неделе или осталась одна сессия. */
export const EXPIRING_DAYS = 7;
export function subState(s: Subscription, now = new Date()): 'pending' | 'queued' | 'active' | 'expiring' | 'expired' | 'cancelled' {
  if (s.status !== 'active') return s.status;
  const soon = s.expiresAt && s.expiresAt.getTime() - now.getTime() <= EXPIRING_DAYS * 86_400_000;
  return soon || s.sessionsLeft === 1 ? 'expiring' : 'active';
}

export const subscriptionView = (s: Subscription, now = new Date()) => ({
  id: s.id,
  orgId: s.orgId,
  userId: s.userId,
  planId: s.planId,
  name: s.name,
  kind: s.kind,
  sessionsTotal: s.sessionsTotal,
  sessionsLeft: s.sessionsLeft,
  priceKop: s.priceKop,
  status: s.status,
  state: subState(s, now),
  startsAt: s.startsAt?.toISOString() ?? null,
  expiresAt: s.expiresAt?.toISOString() ?? null,
  createdAt: s.createdAt.toISOString(),
});

/* Планы абонементов и абонементы игроков (BACKEND_PLAN §5.8). Купленный абонемент хранит копию
   параметров плана: изменение или скрытие плана не трогает проданные. */
@Injectable()
export class PlansService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private validate(p: PlanInput) {
    if (p.kind === 'sessions' && (!p.sessions || p.sessions < 1)) throw Errors.invalid('Укажите число сессий', { field: 'sessions' });
    if (p.kind === 'unlimited' && !p.validDays) throw Errors.invalid('Безлимит — только со сроком действия', { field: 'validDays' });
  }

  private view(p: Plan, sold: number) {
    return {
      id: p.id,
      name: p.name,
      kind: p.kind,
      sessions: p.sessions,
      priceKop: p.priceKop,
      /** Цена одной сессии; для безлимита — null. */
      perSessionKop: p.kind === 'sessions' && p.sessions ? Math.round(p.priceKop / p.sessions) : null,
      validDays: p.validDays,
      status: p.status,
      popular: p.popular,
      sold,
    };
  }

  async list(orgId: string, organizer: boolean) {
    const where: SQL[] = [eq(plans.orgId, orgId)];
    if (!organizer) where.push(eq(plans.status, 'sale'));
    const rows = await this.db.select().from(plans).where(and(...where)).orderBy(asc(plans.priceKop));
    const sold = rows.length
      ? await this.db
          .select({ planId: subscriptions.planId, n: sql<number>`count(*)::int` })
          .from(subscriptions)
          .where(and(inArray(subscriptions.planId, rows.map(r => r.id)), inArray(subscriptions.status, ['queued', 'active', 'expired'])))
          .groupBy(subscriptions.planId)
      : [];
    return { items: rows.map(p => this.view(p, sold.find(s => s.planId === p.id)?.n ?? 0)) };
  }

  async create(orgId: string, actorId: string, dto: PlanInput) {
    this.validate(dto);
    return this.db.transaction(async tx => {
      const [p] = await tx
        .insert(plans)
        .values({ orgId, ...dto, sessions: dto.kind === 'sessions' ? dto.sessions : null, name: planName(dto.kind, dto.sessions, dto.validDays) })
        .returning();
      await audit(tx, { orgId, actorId, action: 'plan.create', target: p.id, data: { name: p.name, priceKop: p.priceKop } });
      return this.view(p, 0);
    });
  }

  async update(orgId: string, planId: string, actorId: string, patch: Partial<PlanInput>) {
    return this.db.transaction(async tx => {
      const [cur] = await tx.select().from(plans).where(and(eq(plans.id, planId), eq(plans.orgId, orgId))).for('update');
      if (!cur) throw Errors.notFound('Абонемент');
      const next = { ...cur, ...patch } as PlanInput & Plan;
      this.validate(next);
      const [p] = await tx
        .update(plans)
        .set({ ...patch, sessions: next.kind === 'sessions' ? next.sessions : null, name: planName(next.kind, next.sessions, next.validDays), updatedAt: new Date() })
        .where(eq(plans.id, planId))
        .returning();
      await audit(tx, { orgId, actorId, action: 'plan.update', target: planId, data: { fields: Object.keys(patch) } });
      const [{ n }] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(subscriptions)
        .where(and(eq(subscriptions.planId, planId), inArray(subscriptions.status, ['queued', 'active', 'expired'])));
      return this.view(p, n);
    });
  }

  /** Абонементы игроков группы и KPI экрана «Абонементы». */
  async subscriptions(orgId: string, state: 'all' | 'active' | 'expiring' | 'expired' | 'pending' | 'queued') {
    const now = new Date();
    const rows = await this.db
      .select({ s: subscriptions, u: { firstName: users.firstName, lastName: users.lastName, tg: users.tgUsername, photoUrl: users.photoUrl } })
      .from(subscriptions)
      .innerJoin(users, eq(users.id, subscriptions.userId))
      .where(and(eq(subscriptions.orgId, orgId), ne(subscriptions.status, 'cancelled')))
      .orderBy(desc(subscriptions.createdAt));
    const items = rows
      .map(({ s, u }) => ({ ...subscriptionView(s, now), user: { name: [u.firstName, u.lastName].filter(Boolean).join(' '), tg: u.tg, photoUrl: u.photoUrl } }))
      .filter(x => state === 'all' || (state === 'active' ? x.state === 'active' || x.state === 'expiring' : x.state === state));

    // Месяц — в поясе организации
    const [org] = await this.db.select({ tz: organizations.timezone }).from(organizations).where(eq(organizations.id, orgId));
    const today = localDate(now, org.tz);
    const monthStart = zonedToUtc(`${today.slice(0, 7)}-01`, '00:00', org.tz);
    const live = rows.filter(r => r.s.status === 'active');
    const [revenue] = await this.db
      .select({ sum: sql<number>`coalesce(sum(${ledgerEntries.amountKop}), 0)::int` })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.orgId, orgId), eq(ledgerEntries.category, 'subscription'), gte(ledgerEntries.occurredAt, monthStart)));
    return {
      items,
      kpi: {
        active: live.length,
        players: new Set(live.map(r => r.s.userId)).size,
        soldThisMonth: rows.filter(r => r.s.startsAt && r.s.startsAt >= monthStart).length,
        revenueThisMonthKop: revenue.sum,
        expiringThisWeek: live.filter(r => subState(r.s, now) === 'expiring').length,
        pending: rows.filter(r => r.s.status === 'pending').length,
      },
    };
  }

  /** Мои абонементы (все группы или одна) с историей списаний. */
  async mine(userId: string, orgId?: string) {
    const where: SQL[] = [eq(subscriptions.userId, userId), ne(subscriptions.status, 'cancelled')];
    if (orgId) where.push(eq(subscriptions.orgId, orgId));
    const rows = await this.db
      .select({ s: subscriptions, org: { slug: organizations.slug, name: organizations.name } })
      .from(subscriptions)
      .innerJoin(organizations, eq(organizations.id, subscriptions.orgId))
      .where(and(...where))
      .orderBy(desc(subscriptions.createdAt));
    const moves = rows.length
      ? await this.db
          .select()
          .from(subscriptionMovements)
          .where(inArray(subscriptionMovements.subscriptionId, rows.map(r => r.s.id)))
          .orderBy(desc(subscriptionMovements.createdAt))
      : [];
    return {
      items: rows.map(({ s, org }) => ({
        ...subscriptionView(s),
        org,
        movements: moves
          .filter(m => m.subscriptionId === s.id)
          .slice(0, 50)
          .map(m => ({ id: m.id, delta: m.delta, reason: m.reason, bookingId: m.bookingId, at: m.createdAt.toISOString() })),
      })),
    };
  }

  /** Планировщик: «скоро закончится» за 3 дня до конца срока — один раз. */
  async expiringByDate(now = new Date()) {
    return this.db.transaction(async tx => {
      const due = await tx
        .update(subscriptions)
        .set({ expiringNotifiedAt: now })
        .where(
          and(
            eq(subscriptions.status, 'active'),
            sql`${subscriptions.expiringNotifiedAt} is null`,
            lte(subscriptions.expiresAt, new Date(now.getTime() + 3 * 86_400_000)),
          ),
        )
        .returning({ id: subscriptions.id });
      for (const d of due) await emit(tx, 'SubscriptionExpiring', { subscriptionId: d.id, reason: 'date' });
      return due.length;
    });
  }
}
