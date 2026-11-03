import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { DB, type Db, type Tx } from '../../db/db';
import { clubReports, organizations, REPORT_REASONS, users } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';

export type ReportReason = (typeof REPORT_REASONS)[number];
type Decision = 'hidden' | 'blocked' | 'dismissed';

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(' ');

/* Модерация каталога (BACKEND_PLAN §10, вопрос №6 — постмодерация): любой вошедший пользователь
   жалуется на группу со страницы группы, админ решает — скрыть из каталога, заблокировать или
   отклонить жалобу. Решение по группе закрывает все её открытые жалобы. Всё — в audit_log. */
@Injectable()
export class ModerationService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async report(userId: string, slug: string, reason: ReportReason, comment: string) {
    const [org] = await this.db
      .select({ id: organizations.id })
      .from(organizations)
      .where(and(eq(organizations.slug, slug.toLowerCase()), isNull(organizations.archivedAt), isNull(organizations.blockedAt)));
    if (!org) throw Errors.notFound('Группа');
    return this.db.transaction(async tx => {
      const [row] = await tx.insert(clubReports).values({ orgId: org.id, reporterId: userId, reason, comment }).onConflictDoNothing().returning();
      if (!row) throw Errors.conflict('already_reported', 'Вы уже пожаловались на эту группу — жалоба на рассмотрении');
      await audit(tx, { orgId: org.id, actorId: userId, action: 'club.report', target: row.id, data: { reason } });
      await emit(tx, 'ClubReported', { orgId: org.id, reportId: row.id, reason });
      return { id: row.id, status: row.status };
    });
  }

  async list(status: 'open' | 'resolved' | 'dismissed' | 'all', limit: number) {
    const where: SQL[] = [];
    if (status !== 'all') where.push(eq(clubReports.status, status));
    const rows = await this.db
      .select({
        r: clubReports,
        org: { id: organizations.id, slug: organizations.slug, name: organizations.name, city: organizations.city, hiddenAt: organizations.catalogHiddenAt, blockedAt: organizations.blockedAt },
        u: { id: users.id, firstName: users.firstName, lastName: users.lastName, tg: users.tgUsername },
        openForOrg: sql<number>`(select count(*)::int from ${clubReports} c where c.org_id = ${clubReports.orgId} and c.status = 'open')`,
      })
      .from(clubReports)
      .innerJoin(organizations, eq(organizations.id, clubReports.orgId))
      .innerJoin(users, eq(users.id, clubReports.reporterId))
      .where(where.length ? and(...where) : undefined)
      .orderBy(desc(clubReports.createdAt))
      .limit(limit);
    return {
      items: rows.map(({ r, org, u, openForOrg }) => ({
        id: r.id,
        reason: r.reason,
        comment: r.comment,
        status: r.status,
        decision: r.decision,
        createdAt: r.createdAt.toISOString(),
        decidedAt: r.decidedAt?.toISOString() ?? null,
        org: { id: org.id, slug: org.slug, name: org.name, city: org.city, hidden: !!org.hiddenAt, blocked: !!org.blockedAt, openReports: openForOrg },
        reporter: { id: u.id, name: fullName(u), tg: u.tg },
      })),
    };
  }

  /** Решение по жалобе. hidden / blocked действуют на группу и закрывают все её открытые жалобы. */
  async resolve(reportId: string, adminId: string, decision: Decision, reason: string | null) {
    return this.db.transaction(async tx => {
      const [r] = await tx.select().from(clubReports).where(eq(clubReports.id, reportId)).for('update');
      if (!r) throw Errors.notFound('Жалоба');
      if (r.status !== 'open') throw Errors.conflict('report_closed', 'Жалоба уже рассмотрена');
      const now = new Date();
      if (decision === 'dismissed') {
        await tx.update(clubReports).set({ status: 'dismissed', decision, decidedBy: adminId, decidedAt: now }).where(eq(clubReports.id, r.id));
      } else {
        if (decision === 'hidden') await this.setHidden(tx, r.orgId, true, reason, now);
        else await tx.update(organizations).set({ blockedAt: now, blockedReason: reason, updatedAt: now }).where(eq(organizations.id, r.orgId));
        await tx
          .update(clubReports)
          .set({ status: 'resolved', decision, decidedBy: adminId, decidedAt: now })
          .where(and(eq(clubReports.orgId, r.orgId), eq(clubReports.status, 'open')));
      }
      await audit(tx, { orgId: r.orgId, actorId: adminId, action: `admin.report_${decision}`, target: r.id, data: { reason } });
    });
  }

  /** Скрыть группу из каталога или вернуть её туда (без жалобы — например, после исправления). */
  async catalog(orgId: string, adminId: string, hidden: boolean, reason: string | null) {
    return this.db.transaction(async tx => {
      await this.setHidden(tx, orgId, hidden, reason, new Date());
      await audit(tx, { orgId, actorId: adminId, action: hidden ? 'admin.org_hide' : 'admin.org_unhide', data: { reason } });
    });
  }

  private async setHidden(tx: Tx, orgId: string, hidden: boolean, reason: string | null, now: Date) {
    const [o] = await tx
      .update(organizations)
      .set({ catalogHiddenAt: hidden ? now : null, catalogHiddenReason: hidden ? reason : null, updatedAt: now })
      .where(eq(organizations.id, orgId))
      .returning({ id: organizations.id });
    if (!o) throw Errors.notFound('Организация');
  }
}
