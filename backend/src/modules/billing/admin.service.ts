import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, isNotNull, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { DB, type Db } from '../../db/db';
import { auditLog, clubReports, creditAccounts, creditPurchases, memberships, orgAccess, organizations, sessions, users } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { accessView, purchaseView } from './billing.service';
import { addCredits } from './credits.ops';

const like = (q: string) => `%${q.replace(/[\\%_]/g, c => `\\${c}`)}%`;
const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(' ');

/* Админка платформы (BACKEND_PLAN §5.14), доступ — users.is_admin. Все действия — в audit_log. */
@Injectable()
export class AdminService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async orgs(q: { q?: string; access?: 'none' | 'requested' | 'trial' | 'credits'; blocked?: boolean; limit: number }) {
    const where: SQL[] = [];
    if (q.q) where.push(or(ilike(organizations.name, like(q.q)), ilike(organizations.slug, like(q.q)), ilike(organizations.city, like(q.q)))!);
    if (q.access) where.push(eq(orgAccess.kind, q.access));
    if (q.blocked !== undefined) where.push(q.blocked ? isNotNull(organizations.blockedAt) : isNull(organizations.blockedAt));
    const rows = await this.db
      .select({
        o: organizations,
        access: orgAccess,
        balance: creditAccounts.balance,
        players: sql<number>`(select count(*)::int from ${memberships} m where m.org_id = "organizations"."id" and m.status = 'active')`,
        openReports: sql<number>`(select count(*)::int from ${clubReports} r where r.org_id = "organizations"."id" and r.status = 'open')`,
        owner: sql<{ id: string; name: string; tg: string | null } | null>`(select json_build_object('id', u.id, 'name', trim(u.first_name || ' ' || coalesce(u.last_name, '')), 'tg', u.tg_username)
          from ${memberships} m join ${users} u on u.id = m.user_id where m.org_id = "organizations"."id" and m.role = 'owner' and m.status = 'active' limit 1)`,
      })
      .from(organizations)
      .leftJoin(orgAccess, eq(orgAccess.orgId, organizations.id))
      .leftJoin(creditAccounts, eq(creditAccounts.orgId, organizations.id))
      .where(where.length ? and(...where) : undefined)
      // Запросы бесплатного периода — сверху
      .orderBy(sql`${orgAccess.kind} = 'requested' desc`, desc(organizations.createdAt))
      .limit(q.limit);
    return {
      items: rows.map(r => ({
        id: r.o.id,
        slug: r.o.slug,
        name: r.o.name,
        city: r.o.city,
        createdAt: r.o.createdAt.toISOString(),
        archived: !!r.o.archivedAt,
        blocked: r.o.blockedAt ? { at: r.o.blockedAt.toISOString(), reason: r.o.blockedReason } : null,
        catalogHidden: r.o.catalogHiddenAt ? { at: r.o.catalogHiddenAt.toISOString(), reason: r.o.catalogHiddenReason } : null,
        openReports: r.openReports,
        access: accessView(r.access ?? undefined),
        balance: r.balance ?? 0,
        players: r.players,
        owner: r.owner,
      })),
    };
  }

  async users(q: { q?: string; blocked?: boolean; limit: number }) {
    const where: SQL[] = [];
    if (q.q) where.push(or(ilike(users.firstName, like(q.q)), ilike(users.lastName, like(q.q)), ilike(users.tgUsername, like(q.q)))!);
    if (q.blocked !== undefined) where.push(q.blocked ? isNotNull(users.blockedAt) : isNull(users.blockedAt));
    const rows = await this.db
      .select()
      .from(users)
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(users.createdAt))
      .limit(q.limit);
    return {
      items: rows.map(u => ({
        id: u.id,
        tgId: u.tgId,
        name: fullName(u),
        tg: u.tgUsername,
        isAdmin: u.isAdmin,
        blockedAt: u.blockedAt?.toISOString() ?? null,
        botBlocked: !!u.botBlockedAt,
        createdAt: u.createdAt.toISOString(),
      })),
    };
  }

  private async lockAccess(tx: Parameters<Parameters<Db['transaction']>[0]>[0], orgId: string) {
    const [org] = await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId));
    if (!org) throw Errors.notFound('Организация');
    await tx.insert(orgAccess).values({ orgId, kind: 'none' }).onConflictDoNothing();
    const [a] = await tx.select().from(orgAccess).where(eq(orgAccess.orgId, orgId)).for('update');
    return a;
  }

  /** Одобрить бесплатный период на `days` дней (и без запроса — по решению админа). */
  async approveTrial(orgId: string, adminId: string, days: number) {
    return this.db.transaction(async tx => {
      await this.lockAccess(tx, orgId);
      const now = new Date();
      const until = new Date(now.getTime() + days * 86_400_000);
      const [a] = await tx
        .update(orgAccess)
        .set({ kind: 'trial', trialUntil: until, decidedBy: adminId, updatedAt: now })
        .where(eq(orgAccess.orgId, orgId))
        .returning();
      await audit(tx, { orgId, actorId: adminId, action: 'admin.trial_approve', data: { days, until: until.toISOString() } });
      await emit(tx, 'TrialApproved', { orgId, until: until.toISOString() });
      return accessView(a, now);
    });
  }

  async declineTrial(orgId: string, adminId: string) {
    return this.db.transaction(async tx => {
      const cur = await this.lockAccess(tx, orgId);
      if (cur.kind !== 'requested') throw Errors.conflict('not_requested', 'Запроса нет');
      const [a] = await tx.update(orgAccess).set({ kind: 'none', decidedBy: adminId, updatedAt: new Date() }).where(eq(orgAccess.orgId, orgId)).returning();
      await audit(tx, { orgId, actorId: adminId, action: 'admin.trial_decline' });
      await emit(tx, 'TrialDeclined', { orgId });
      return accessView(a);
    });
  }

  async grant(orgId: string, adminId: string, credits: number, comment: string) {
    return this.db.transaction(async tx => {
      const [org] = await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId));
      if (!org) throw Errors.notFound('Организация');
      const balance = await addCredits(tx, orgId, { kind: 'grant', delta: credits, comment: comment || 'Начисление от платформы', createdBy: adminId });
      await audit(tx, { orgId, actorId: adminId, action: 'admin.credits_grant', data: { credits, comment } });
      return { balance };
    });
  }

  async purchases(status: 'pending' | 'paid' | 'cancelled' | 'all') {
    const rows = await this.db
      .select({ p: creditPurchases, org: { slug: organizations.slug, name: organizations.name } })
      .from(creditPurchases)
      .innerJoin(organizations, eq(organizations.id, creditPurchases.orgId))
      .where(status === 'all' ? undefined : eq(creditPurchases.status, status))
      .orderBy(desc(creditPurchases.createdAt))
      .limit(200);
    return { items: rows.map(r => ({ ...purchaseView(r.p), org: r.org })) };
  }

  /** Деньги за пакет пришли → credits на баланс. */
  async confirmPurchase(purchaseId: string, adminId: string) {
    return this.db.transaction(async tx => {
      const [p] = await tx.select().from(creditPurchases).where(eq(creditPurchases.id, purchaseId)).for('update');
      if (!p) throw Errors.notFound('Счёт');
      if (p.status !== 'pending') throw Errors.conflict('not_pending', 'Счёт уже обработан');
      const [done] = await tx
        .update(creditPurchases)
        .set({ status: 'paid', decidedBy: adminId, decidedAt: new Date() })
        .where(eq(creditPurchases.id, p.id))
        .returning();
      await addCredits(tx, p.orgId, { kind: 'purchase', delta: p.credits, purchaseId: p.id, comment: `Пакет ${p.credits} credits`, createdBy: adminId });
      await audit(tx, { orgId: p.orgId, actorId: adminId, action: 'admin.purchase_confirm', target: p.id, data: { credits: p.credits, priceKop: p.priceKop } });
      await emit(tx, 'CreditsPurchased', { purchaseId: p.id });
      return purchaseView(done);
    });
  }

  async cancelPurchase(purchaseId: string, adminId: string, comment: string | null) {
    return this.db.transaction(async tx => {
      const [p] = await tx
        .update(creditPurchases)
        .set({ status: 'cancelled', decidedBy: adminId, decidedAt: new Date(), comment })
        .where(and(eq(creditPurchases.id, purchaseId), eq(creditPurchases.status, 'pending')))
        .returning();
      if (!p) throw Errors.conflict('not_pending', 'Счёт не найден или уже обработан');
      await audit(tx, { orgId: p.orgId, actorId: adminId, action: 'admin.purchase_cancel', target: p.id, data: { comment } });
      return purchaseView(p);
    });
  }

  async blockOrg(orgId: string, adminId: string, reason: string | null) {
    return this.db.transaction(async tx => {
      const [o] = await tx.update(organizations).set({ blockedAt: new Date(), blockedReason: reason, updatedAt: new Date() }).where(eq(organizations.id, orgId)).returning();
      if (!o) throw Errors.notFound('Организация');
      await audit(tx, { orgId, actorId: adminId, action: 'admin.org_block', data: { reason } });
    });
  }

  async unblockOrg(orgId: string, adminId: string) {
    return this.db.transaction(async tx => {
      const [o] = await tx.update(organizations).set({ blockedAt: null, blockedReason: null, updatedAt: new Date() }).where(eq(organizations.id, orgId)).returning();
      if (!o) throw Errors.notFound('Организация');
      await audit(tx, { orgId, actorId: adminId, action: 'admin.org_unblock' });
    });
  }

  /** Блокировка пользователя: все сессии гасятся, дальше API отвечает 403 blocked. */
  async blockUser(userId: string, adminId: string, reason: string | null) {
    if (userId === adminId) throw Errors.invalid('Нельзя заблокировать себя');
    return this.db.transaction(async tx => {
      const [u] = await tx.update(users).set({ blockedAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId)).returning();
      if (!u) throw Errors.notFound('Пользователь');
      await tx.delete(sessions).where(eq(sessions.userId, userId));
      await audit(tx, { orgId: null, actorId: adminId, action: 'admin.user_block', target: userId, data: { reason } });
    });
  }

  async unblockUser(userId: string, adminId: string) {
    return this.db.transaction(async tx => {
      const [u] = await tx.update(users).set({ blockedAt: null, updatedAt: new Date() }).where(eq(users.id, userId)).returning();
      if (!u) throw Errors.notFound('Пользователь');
      await audit(tx, { orgId: null, actorId: adminId, action: 'admin.user_unblock', target: userId });
    });
  }

  async auditLog(q: { orgId?: string; actorId?: string; action?: string; before?: string; limit: number }) {
    const where: SQL[] = [];
    if (q.orgId) where.push(eq(auditLog.orgId, q.orgId));
    if (q.actorId) where.push(eq(auditLog.actorId, q.actorId));
    if (q.action) where.push(ilike(auditLog.action, `${q.action.replace(/[\\%_]/g, c => `\\${c}`)}%`));
    if (q.before) where.push(lt(auditLog.at, new Date(q.before)));
    const rows = await this.db
      .select({ a: auditLog, actor: { firstName: users.firstName, lastName: users.lastName }, org: { slug: organizations.slug, name: organizations.name } })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.actorId))
      .leftJoin(organizations, eq(organizations.id, auditLog.orgId))
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(auditLog.at), desc(auditLog.id))
      .limit(q.limit);
    return {
      items: rows.map(r => ({
        id: r.a.id,
        at: r.a.at.toISOString(),
        action: r.a.action,
        target: r.a.target,
        data: r.a.data,
        actor: r.actor?.firstName ? { id: r.a.actorId!, name: fullName(r.actor as { firstName: string; lastName: string | null }) } : null,
        org: r.org?.slug ? { id: r.a.orgId!, slug: r.org.slug, name: r.org.name! } : null,
      })),
      nextBefore: rows.length === q.limit ? rows[rows.length - 1].a.at.toISOString() : null,
    };
  }

  /** Админы платформы — кому слать запросы бесплатного периода и счета. */
  async adminIds() {
    return (await this.db.select({ id: users.id }).from(users).where(and(eq(users.isAdmin, true), isNull(users.blockedAt)))).map(r => r.id);
  }
}
