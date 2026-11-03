import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq, gt } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { DB, type Db } from '../../db/db';
import { auditLog, bookings, eventSeries, events, exportJobs, ledgerEntries, memberships, organizations, payments, waitlistEntries, type Role } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { AccessService } from './access.service';
import { ADMIN, ALLOW_BLOCKED, IS_PUBLIC, ORG_ROLE, type OrgRoleMeta, type OrgSource } from './auth.decorators';
import { AuthService, SESSION_COOKIE } from './auth.service';

const RANK: Record<Role, number> = { guest: 0, player: 1, organizer: 2, owner: 3 };
export const roleAtLeast = (role: Role, min: Role) => RANK[role] >= RANK[min];

/** Просмотр чужой организации админом пишется в журнал не чаще раза в час; изменения — каждый раз. */
const ADMIN_VIEW_AUDIT_MS = 3600_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Глобальный guard: сессия (cookie кабинета или Bearer Mini App) → request.user;
    @OrgRole — активное членство с ролью не ниже нужной → request.org. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    @Inject(DB) private readonly db: Db,
    private readonly access: AccessService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const req = ctx.switchToHttp().getRequest<FastifyRequest>();
    const meta = <T>(key: string) => this.reflector.getAllAndOverride<T>(key, [ctx.getHandler(), ctx.getClass()]);

    const token = bearer(req) ?? req.cookies?.[SESSION_COOKIE];
    if (token) req.user = (await this.auth.resolve(token)) ?? undefined;

    if (meta<boolean>(IS_PUBLIC)) return true;
    if (!req.user) throw Errors.unauthorized();
    // Заблокирован платформой — только /me (экран «Доступ ограничен») и выход
    if (req.user.blockedAt && !meta<boolean>(ALLOW_BLOCKED)) throw Errors.blocked({ user: true });
    if (meta<boolean>(ADMIN)) {
      if (!req.user.isAdmin) throw Errors.forbidden();
      if (this.access.enabled && !(await this.access.identify(req))) throw Errors.adminAccessRequired();
    }

    const orgMeta = meta<OrgRoleMeta>(ORG_ROLE);
    if (orgMeta) {
      const params = req.params as Record<string, string>;
      const raw = orgMeta.from === 'org' ? (params.orgId ?? params.id) : params.id;
      const what = orgMeta.from === 'org' ? 'Организация' : ENTITY_NAME[orgMeta.from];
      if (!raw || !UUID_RE.test(raw)) throw Errors.notFound(what);
      const orgId = orgMeta.from === 'org' ? raw : await this.orgOf(orgMeta.from, raw);
      if (!orgId) throw Errors.notFound(what);
      const entityId = orgMeta.from === 'org' ? undefined : raw;

      const [m] = await this.db
        .select({ role: memberships.role, status: memberships.status, blockedAt: organizations.blockedAt })
        .from(memberships)
        .innerJoin(organizations, eq(organizations.id, memberships.orgId))
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, req.user.id)))
        .limit(1);
      if (!m || m.status !== 'active') {
        // Админ платформы в чужой организации — права владельца, но только с входом через Access и с записью в журнал
        if (req.user.isAdmin) {
          const who = this.access.enabled ? await this.access.identify(req) : { email: null };
          if (who) {
            await this.auditAdminAccess(req, orgId, who.email);
            req.org = { orgId, role: 'owner', entityId };
            return true;
          }
        }
        // Чужая организация неотличима от несуществующей; событие видно в каталоге — тогда «не участник»
        if (orgMeta.from === 'org') throw Errors.notFound('Организация');
        throw Errors.notMember();
      }
      if (m.blockedAt && !req.user.isAdmin) throw Errors.blocked();
      if (!roleAtLeast(m.role, orgMeta.role)) throw Errors.forbidden();
      req.org = { orgId, role: m.role, entityId };
    }
    return true;
  }

  private async auditAdminAccess(req: FastifyRequest, orgId: string, email: string | null) {
    const actorId = req.user!.id;
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (read) {
      const [recent] = await this.db
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.orgId, orgId),
            eq(auditLog.actorId, actorId),
            eq(auditLog.action, 'admin.org_access'),
            gt(auditLog.at, new Date(Date.now() - ADMIN_VIEW_AUDIT_MS)),
          ),
        )
        .limit(1);
      if (recent) return;
    }
    await audit(this.db, {
      orgId,
      actorId,
      action: 'admin.org_access',
      data: { method: req.method, route: req.routeOptions?.url ?? req.url.split('?')[0], ...(email ? { email } : {}) },
    });
  }

  private async orgOf(from: Exclude<OrgSource, 'org'>, id: string): Promise<string | undefined> {
    const one = async (q: Promise<{ orgId: string }[]>) => (await q)[0]?.orgId;
    switch (from) {
      case 'event':
        return one(this.db.select({ orgId: events.orgId }).from(events).where(eq(events.id, id)));
      case 'series':
        return one(this.db.select({ orgId: eventSeries.orgId }).from(eventSeries).where(eq(eventSeries.id, id)));
      case 'booking':
        return one(this.db.select({ orgId: events.orgId }).from(bookings).innerJoin(events, eq(events.id, bookings.eventId)).where(eq(bookings.id, id)));
      case 'payment':
        return one(this.db.select({ orgId: payments.orgId }).from(payments).where(eq(payments.id, id)));
      case 'ledger':
        return one(this.db.select({ orgId: ledgerEntries.orgId }).from(ledgerEntries).where(eq(ledgerEntries.id, id)));
      case 'export':
        return one(this.db.select({ orgId: exportJobs.orgId }).from(exportJobs).where(eq(exportJobs.id, id)));
      case 'waitlist':
        return one(
          this.db.select({ orgId: events.orgId }).from(waitlistEntries).innerJoin(events, eq(events.id, waitlistEntries.eventId)).where(eq(waitlistEntries.id, id)),
        );
    }
  }
}

const ENTITY_NAME: Record<Exclude<OrgSource, 'org'>, string> = {
  event: 'Событие',
  booking: 'Запись',
  waitlist: 'Заявка в листе ожидания',
  series: 'Серия',
  payment: 'Платёж',
  ledger: 'Запись кассы',
  export: 'Выгрузка',
};

function bearer(req: FastifyRequest): string | undefined {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7).trim() || undefined : undefined;
}
