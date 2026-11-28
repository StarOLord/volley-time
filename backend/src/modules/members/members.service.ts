import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import type { z } from 'zod';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db, type Tx } from '../../db/db';
import { bookings, events, invites, memberships, organizations, users, type MembershipStatus, type Role } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { newInviteCode } from '../../shared/tokens';
import { roleAtLeast } from '../auth/auth.guard';
import { creditBalances, creditKey } from '../money/money.ops';
import { StorageService } from '../storage/storage.service';
import type { JoinResult, MemberSchema, MemberTab } from './members.dto';

type Member = z.infer<typeof MemberSchema>;
type Membership = typeof memberships.$inferSelect;

/** Попадает ли участник во вкладку. «Все» — без заблокированных; «Активные» — без гостей. */
export function inTab(m: Pick<Member, 'status' | 'role'>, tab: MemberTab): boolean {
  switch (tab) {
    case 'all':
      return m.status !== 'blocked';
    case 'active':
      return m.status === 'active' && m.role !== 'guest';
    case 'request':
      return m.status === 'request';
    case 'guest':
      return m.status === 'active' && m.role === 'guest';
    case 'blocked':
      return m.status === 'blocked';
    case 'any':
      return true;
  }
}

const VISIBLE: MembershipStatus[] = ['active', 'requested', 'blocked'];

@Injectable()
export class MembersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly storage: StorageService,
  ) {}

  /* ---------- Кабинет: список и решения ---------- */

  async list(orgId: string, tab: MemberTab) {
    const rows = await this.db
      .select({ m: memberships, u: users })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.orgId, orgId))
      .orderBy(desc(memberships.createdAt));

    const visible = rows.filter(r => VISIBLE.includes(r.m.status));
    // Предоплата: оплаченные и отменённые игроком записи (26.11.2026) — организатор видит её у игрока
    const credits = await creditBalances(this.db, visible.map(r => r.u.id), [orgId]);
    const all: Member[] = visible
      .map(({ m, u }) => ({
        userId: u.id,
        name: [u.firstName, u.lastName].filter(Boolean).join(' '),
        firstName: u.firstName,
        lastName: u.lastName,
        tg: u.tgUsername,
        photoUrl: u.photoUrl,
        role: m.role,
        status: m.status === 'requested' ? 'request' : (m.status as 'active' | 'blocked'),
        joinedVia: m.joinedVia,
        requestedAt: m.requestedAt?.toISOString() ?? null,
        joinedAt: m.joinedAt?.toISOString() ?? null,
        creditKop: credits.get(creditKey(orgId, u.id)) ?? 0,
      }));
    const count = (t: MemberTab) => all.filter(m => inTab(m, t)).length;
    return {
      items: all.filter(m => inTab(m, tab)),
      counts: { all: count('all'), active: count('active'), request: count('request'), guest: count('guest'), blocked: count('blocked') },
    };
  }

  /** Записи игрока на события группы — последние 100, новые сверху (окно игрока в кабинете, 26.11.2026). */
  async bookings(orgId: string, userId: string) {
    const rows = await this.db
      .select({ b: bookings, ev: { title: events.title, startsAt: events.startsAt, status: events.status } })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .where(and(eq(events.orgId, orgId), eq(bookings.userId, userId)))
      .orderBy(desc(events.startsAt))
      .limit(100);
    return {
      items: rows.map(({ b, ev }) => ({
        id: b.id,
        eventId: b.eventId,
        title: ev.title,
        startsAt: ev.startsAt.toISOString(),
        seats: b.seats,
        status: b.status,
        payStatus: b.payStatus,
        amountKop: b.amountKop,
        eventCancelled: ev.status === 'cancelled',
      })),
    };
  }

  /** Строка участника под блокировкой + проверка, что актор вправе действовать над целью. */
  private async target(tx: Tx, orgId: string, actor: { id: string; role: Role }, userId: string): Promise<Membership> {
    const [m] = await tx
      .select()
      .from(memberships)
      .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)))
      .for('update');
    if (!m || m.status === 'left' || m.status === 'declined') throw Errors.notFound('Участник');
    if (userId === actor.id) throw Errors.invalid('Нельзя применить к себе');
    if (m.role === 'owner') throw Errors.forbidden('Владельца нельзя изменить — сначала передайте владение');
    // Организатора меняет только владелец
    if (m.role === 'organizer' && actor.role !== 'owner') throw Errors.forbidden();
    return m;
  }

  async approve(orgId: string, actor: { id: string; role: Role }, userId: string) {
    await this.db.transaction(async tx => {
      const m = await this.target(tx, orgId, actor, userId);
      if (m.status !== 'requested') throw Errors.conflict('not_requested', 'Заявки нет или она уже рассмотрена');
      const now = new Date();
      await tx
        .update(memberships)
        .set({ status: 'active', decidedBy: actor.id, decidedAt: now, joinedAt: now, updatedAt: now })
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
      await audit(tx, { orgId, actorId: actor.id, action: 'member.approve', target: userId });
      await emit(tx, 'MembershipApproved', { orgId, userId, by: actor.id });
    });
  }

  async decline(orgId: string, actor: { id: string; role: Role }, userId: string) {
    await this.db.transaction(async tx => {
      const m = await this.target(tx, orgId, actor, userId);
      if (m.status !== 'requested') throw Errors.conflict('not_requested', 'Заявки нет или она уже рассмотрена');
      const now = new Date();
      await tx
        .update(memberships)
        .set({ status: 'declined', decidedBy: actor.id, decidedAt: now, updatedAt: now })
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
      await audit(tx, { orgId, actorId: actor.id, action: 'member.decline', target: userId });
      await emit(tx, 'MembershipDeclined', { orgId, userId, by: actor.id });
    });
  }

  async block(orgId: string, actor: { id: string; role: Role }, userId: string) {
    await this.setStatus(orgId, actor, userId, 'blocked', 'member.block');
  }

  async unblock(orgId: string, actor: { id: string; role: Role }, userId: string) {
    await this.db.transaction(async tx => {
      const m = await this.target(tx, orgId, actor, userId);
      if (m.status !== 'blocked') throw Errors.conflict('not_blocked', 'Участник не заблокирован');
      await tx
        .update(memberships)
        .set({ status: 'active', role: m.role === 'organizer' ? 'player' : m.role, updatedAt: new Date() })
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
      await audit(tx, { orgId, actorId: actor.id, action: 'member.unblock', target: userId });
    });
  }

  async remove(orgId: string, actor: { id: string; role: Role }, userId: string) {
    await this.setStatus(orgId, actor, userId, 'left', 'member.remove');
  }

  private async setStatus(orgId: string, actor: { id: string; role: Role }, userId: string, status: MembershipStatus, action: string) {
    await this.db.transaction(async tx => {
      const m = await this.target(tx, orgId, actor, userId);
      await tx
        .update(memberships)
        // Заблокированный организатор теряет роль
        .set({ status, role: m.role === 'organizer' ? 'player' : m.role, decidedBy: actor.id, decidedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
      await audit(tx, { orgId, actorId: actor.id, action, target: userId, data: { from: m.status } });
    });
  }

  async setRole(orgId: string, actor: { id: string; role: Role }, userId: string, role: Exclude<Role, 'owner'>) {
    if (role === 'organizer' && actor.role !== 'owner') throw Errors.forbidden('Назначать организаторов может только владелец');
    await this.db.transaction(async tx => {
      const m = await this.target(tx, orgId, actor, userId);
      if (m.status !== 'active') throw Errors.conflict('not_active', 'Роль меняется только у участников группы');
      await tx
        .update(memberships)
        .set({ role, updatedAt: new Date() })
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
      await audit(tx, { orgId, actorId: actor.id, action: 'member.role', target: userId, data: { from: m.role, to: role } });
    });
  }

  /* ---------- Invite-ссылки ---------- */

  inviteLink = (code: string) => `https://t.me/${this.config.TELEGRAM_BOT_USERNAME}?start=org_${code}`;

  async listInvites(orgId: string) {
    const rows = await this.db
      .select()
      .from(invites)
      .where(and(eq(invites.orgId, orgId), isNull(invites.revokedAt)))
      .orderBy(desc(invites.createdAt));
    return { items: rows.map(i => this.inviteView(i)) };
  }

  async createInvite(orgId: string, actorId: string) {
    return this.db.transaction(async tx => {
      const [inv] = await tx.insert(invites).values({ orgId, code: newInviteCode(), createdBy: actorId }).returning();
      await audit(tx, { orgId, actorId, action: 'invite.create', target: inv.code });
      return this.inviteView(inv);
    });
  }

  async revokeInvite(orgId: string, actorId: string, code: string) {
    await this.db.transaction(async tx => {
      const [inv] = await tx
        .update(invites)
        .set({ revokedAt: new Date() })
        .where(and(eq(invites.orgId, orgId), eq(invites.code, code), isNull(invites.revokedAt)))
        .returning();
      if (!inv) throw Errors.notFound('Приглашение');
      await audit(tx, { orgId, actorId, action: 'invite.revoke', target: code });
    });
  }

  private inviteView(i: typeof invites.$inferSelect) {
    return { code: i.code, link: this.inviteLink(i.code), createdAt: i.createdAt.toISOString(), createdBy: i.createdBy };
  }

  /* ---------- Со стороны игрока ---------- */

  /** Вступление со страницы группы или из бота (join_<slug>): open → active; approval → заявка. */
  async joinBySlug(userId: string, slug: string, via: 'catalog' | 'bot' = 'catalog'): Promise<z.infer<typeof JoinResult>> {
    const org = await this.orgBySlug(slug);
    return this.join(userId, org, via === 'bot' ? 'bot' : 'catalog', org.joinMode === 'open');
  }

  /** Invite-ссылка org_<code>: пускает без заявки в любом режиме. */
  async joinByInvite(userId: string, code: string): Promise<z.infer<typeof JoinResult>> {
    const [row] = await this.db
      .select({ org: organizations })
      .from(invites)
      .innerJoin(organizations, eq(organizations.id, invites.orgId))
      .where(and(eq(invites.code, code), isNull(invites.revokedAt), isNull(organizations.archivedAt)));
    if (!row) throw Errors.notFound('Приглашение');
    return this.join(userId, row.org, 'invite', true);
  }

  private async join(
    userId: string,
    org: typeof organizations.$inferSelect,
    via: 'catalog' | 'bot' | 'invite',
    direct: boolean,
  ): Promise<z.infer<typeof JoinResult>> {
    if (org.blockedAt) throw Errors.notFound('Группа');
    const base = { orgId: org.id, slug: org.slug, name: org.name };
    return this.db.transaction(async tx => {
      const [existing] = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.orgId, org.id), eq(memberships.userId, userId)))
        .for('update');
      if (existing?.status === 'blocked') throw Errors.blocked({ org: org.name });
      if (existing?.status === 'active') return { ...base, status: 'active' as const, already: true };
      // Заявка уже есть: invite её «проводит», повторный клик — ничего не меняет
      if (existing?.status === 'requested' && !direct) return { ...base, status: 'requested' as const, already: true };

      const now = new Date();
      const status = direct ? 'active' : 'requested';
      const values = {
        status,
        role: existing?.role === 'guest' ? ('guest' as const) : ('player' as const),
        joinedVia: via,
        requestedAt: direct ? null : now,
        joinedAt: direct ? now : null,
        decidedBy: null,
        decidedAt: null,
        updatedAt: now,
      } as const;
      if (existing) {
        await tx.update(memberships).set(values).where(and(eq(memberships.orgId, org.id), eq(memberships.userId, userId)));
      } else {
        await tx.insert(memberships).values({ orgId: org.id, userId, ...values });
      }
      if (direct) await emit(tx, 'MemberJoined', { orgId: org.id, userId, via });
      else await emit(tx, 'MembershipRequested', { orgId: org.id, userId });
      return { ...base, status, already: false };
    });
  }

  /** Отозвать заявку или выйти из группы. Владелец выйти не может — сначала передать владение. */
  async leave(userId: string, slug: string) {
    const org = await this.orgBySlug(slug);
    await this.db.transaction(async tx => {
      const [m] = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.orgId, org.id), eq(memberships.userId, userId)))
        .for('update');
      if (!m || !['active', 'requested'].includes(m.status)) throw Errors.notFound('Участие');
      if (m.role === 'owner') throw Errors.conflict('owner_cannot_leave', 'Владелец не может выйти — сначала передайте владение');
      await tx
        .update(memberships)
        .set({ status: 'left', role: m.role === 'organizer' ? 'player' : m.role, updatedAt: new Date() })
        .where(and(eq(memberships.orgId, org.id), eq(memberships.userId, userId)));
      if (m.status === 'active') await audit(tx, { orgId: org.id, actorId: userId, action: 'member.leave', target: userId });
    });
  }

  async myMemberships(userId: string) {
    const rows = await this.db
      .select({ m: memberships, o: organizations })
      .from(memberships)
      .innerJoin(organizations, eq(organizations.id, memberships.orgId))
      .where(and(eq(memberships.userId, userId), ne(memberships.status, 'left'), isNull(organizations.archivedAt)))
      .orderBy(organizations.name);
    return {
      items: rows.map(({ m, o }) => ({
        orgId: o.id,
        slug: o.slug,
        name: o.name,
        logoUrl: this.storage.publicUrl(o.logoKey),
        role: m.role,
        status: m.status,
      })),
    };
  }

  private async orgBySlug(slug: string) {
    const [org] = await this.db
      .select()
      .from(organizations)
      .where(and(eq(organizations.slug, slug.toLowerCase()), isNull(organizations.archivedAt)));
    if (!org) throw Errors.notFound('Группа');
    return org;
  }

  /** Активные организаторы и владелец — кому слать заявки. */
  async organizers(orgId: string) {
    const rows = await this.db
      .select({ userId: memberships.userId, role: memberships.role })
      .from(memberships)
      .where(and(eq(memberships.orgId, orgId), eq(memberships.status, 'active')));
    return rows.filter(r => roleAtLeast(r.role, 'organizer')).map(r => r.userId);
  }
}
