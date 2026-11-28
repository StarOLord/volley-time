import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNotNull, isNull, like, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { DB, type Db, type Tx } from '../../db/db';
import {
  creditAccounts,
  events,
  eventSeries,
  payments,
  waitlistEntries,
  DEFAULT_ORG_SETTINGS,
  orgSettingsOf,
  memberships,
  orgAccess,
  organizations,
  orgMerchants,
  reservedSlugs,
  type OrgSettings,
  type Role,
} from '../../db/schema';
import { audit } from '../../shared/audit';
import { parseEripLink } from '../../shared/erip';
import { Errors } from '../../shared/errors';
import { RESERVED_SLUGS, pickSlug, slugify } from '../../shared/slug';
import { IndexNowService } from '../indexnow/indexnow.service';
import { StorageService } from '../storage/storage.service';
import type { CreateOrgDto, OrgSchema, UpdateOrgDto } from './orgs.dto';

type Org = typeof organizations.$inferSelect;

/** Реквизиты ЕРИП: ссылка проверяется и нормализуется, лицевой счёт без своего — из ссылки. */
function normalizeErip(e: OrgSettings['erip']): OrgSettings['erip'] {
  const path = e.path.trim();
  if (!e.link?.trim()) return { link: null, account: e.account.trim(), path };
  const info = parseEripLink(e.link);
  if (!info) throw Errors.invalid('Проверьте поля', [{ path: 'erip.link', message: 'Это не платёжная ссылка ЕРИП' }]);
  return { link: info.link, account: e.account.trim() || info.account || '', path };
}

@Injectable()
export class OrgsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly storage: StorageService,
    private readonly indexNow: IndexNowService,
  ) {}

  /** Создание: slug — транслит с «-2», «-3»; создатель — owner; доступ — none (бесплатный период не запрошен). */
  async create(userId: string, dto: CreateOrgDto) {
    if (!slugify(dto.name)) throw Errors.invalid('Добавьте в название хотя бы одну букву или цифру — из них соберётся ссылка');
    // Гонка за один slug ловится уникальным индексом — пробуем ещё раз
    for (let attempt = 0; ; attempt++) {
      try {
        const created = await this.db.transaction(async tx => {
          const slug = await this.freeSlug(tx, dto.name);
          const [org] = await tx
            .insert(organizations)
            .values({ slug, name: dto.name, city: dto.city, description: dto.description, timezone: dto.timezone, settings: DEFAULT_ORG_SETTINGS })
            .returning();
          await tx.insert(memberships).values({
            orgId: org.id,
            userId,
            role: 'owner',
            status: 'active',
            joinedVia: 'created',
            joinedAt: new Date(),
          });
          await tx.insert(orgAccess).values({ orgId: org.id, kind: 'none' });
          await tx.insert(creditAccounts).values({ orgId: org.id, balance: 0 });
          await audit(tx, { orgId: org.id, actorId: userId, action: 'org.create', target: org.slug });
          return org;
        });
        this.indexNow.orgChanged(null, created);
        return created;
      } catch (e) {
        if (attempt < 3 && isUniqueViolation(e, 'organizations_slug_uq')) continue;
        throw e;
      }
    }
  }

  private async freeSlug(tx: Tx, name: string): Promise<string> {
    const base = slugify(name) || 'club';
    const prefix = base.slice(0, 20);
    const taken = new Set<string>(RESERVED_SLUGS);
    const rows = await tx
      .select({ slug: organizations.slug })
      .from(organizations)
      .where(or(eq(organizations.slug, base), like(organizations.slug, `${prefix}%`)));
    rows.forEach(r => taken.add(r.slug));
    (await tx.select().from(reservedSlugs)).forEach(r => taken.add(r.slug));
    const slug = pickSlug(name, s => taken.has(s));
    if (!slug) throw Errors.invalid('Не удалось собрать ссылку из названия');
    return slug;
  }

  async get(orgId: string): Promise<Org> {
    const [org] = await this.db.select().from(organizations).where(eq(organizations.id, orgId));
    if (!org) throw Errors.notFound('Организация');
    return org;
  }

  async view(orgId: string, role: Role): Promise<z.infer<typeof OrgSchema>> {
    const org = await this.get(orgId);
    const [acc] = await this.db.select().from(orgAccess).where(eq(orgAccess.orgId, orgId));
    const [credits] = await this.db.select().from(creditAccounts).where(eq(creditAccounts.orgId, orgId));
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      sport: org.sport,
      city: org.city,
      district: org.district,
      description: org.description,
      timezone: org.timezone,
      currency: org.currency,
      logoUrl: this.storage.publicUrl(org.logoKey),
      listed: org.listed,
      joinMode: org.joinMode,
      archivedAt: org.archivedAt?.toISOString() ?? null,
      createdAt: org.createdAt.toISOString(),
      role,
      access: {
        kind: acc?.kind ?? 'none',
        trialUntil: acc?.trialUntil?.toISOString() ?? null,
        requestedAt: acc?.requestedAt?.toISOString() ?? null,
        credits: credits?.balance ?? 0,
      },
    };
  }

  async update(orgId: string, actorId: string, dto: UpdateOrgDto) {
    if (dto.logoKey && !dto.logoKey.startsWith(`orgs/${orgId}/`)) throw Errors.invalid('Чужой файл логотипа');
    const [before, after] = await this.db.transaction(async tx => {
      const [prev] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).for('update');
      const [next] = await tx.update(organizations).set({ ...dto, updatedAt: new Date() }).where(eq(organizations.id, orgId)).returning();
      await audit(tx, { orgId, actorId, action: 'org.update', data: { fields: Object.keys(dto) } });
      return [prev, next];
    });
    this.indexNow.orgChanged(before, after);
  }

  async settings(orgId: string): Promise<OrgSettings> {
    const org = await this.get(orgId);
    return orgSettingsOf(org.settings);
  }

  async updateSettings(orgId: string, actorId: string, patch: Partial<Omit<OrgSettings, 'notify'>> & { notify?: Partial<OrgSettings['notify']> }) {
    return this.db.transaction(async tx => {
      const [org] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).for('update');
      const cur = orgSettingsOf(org.settings);
      const next: OrgSettings = { ...cur, ...patch, notify: { ...cur.notify, ...patch.notify } };
      if (patch.erip) next.erip = normalizeErip(patch.erip);
      // Карта — только с подключённым мерчантом bePaid
      if (patch.paymentMethods?.card) {
        const [m] = await tx.select().from(orgMerchants).where(and(eq(orgMerchants.orgId, orgId), eq(orgMerchants.status, 'active')));
        if (!m) throw Errors.conflict('merchant_required', 'Онлайн-оплата включается после подключения bePaid');
      }
      // ЕРИП — свой у организации: нужны ссылка или лицевой счёт
      if (next.paymentMethods.erip && !next.erip.link && !next.erip.account)
        throw Errors.conflict('erip_required', 'Для ЕРИП укажите платёжную ссылку или лицевой счёт');
      await tx.update(organizations).set({ settings: next, updatedAt: new Date() }).where(eq(organizations.id, orgId));
      await audit(tx, { orgId, actorId, action: 'org.settings', data: { fields: Object.keys(patch) } });
      return next;
    });
  }

  async privacy(orgId: string) {
    const org = await this.get(orgId);
    return { listed: org.listed, joinMode: org.joinMode };
  }

  async updatePrivacy(orgId: string, actorId: string, patch: { listed?: boolean; joinMode?: 'open' | 'approval' }) {
    const [before, after] = await this.db.transaction(async tx => {
      const [prev] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).for('update');
      const [org] = await tx
        .update(organizations)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(organizations.id, orgId))
        .returning();
      await audit(tx, { orgId, actorId, action: 'org.privacy', data: patch });
      return [prev, org];
    });
    // Каталог и индекс зависят только от listed; joinMode на странице — мелочь, переобход не нужен
    if (before.listed !== after.listed) this.indexNow.orgChanged(before, after);
    return { listed: after.listed, joinMode: after.joinMode };
  }

  logoUploadUrl(orgId: string, contentType: string) {
    return this.storage.presignUpload(`orgs/${orgId}`, contentType);
  }

  /** Закрыть группу (архив или удаление) можно, только когда никто не ждёт: нет будущих тренировок с записями
   *  или листом ожидания, оплат на проверке и невыполненных возвратов. Иначе игроки остались бы без уведомлений и денег. */
  private async assertCanClose(tx: Tx, orgId: string) {
    const now = new Date();
    const [busy] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(events)
      .where(
        and(
          eq(events.orgId, orgId),
          inArray(events.status, ['open', 'closed']),
          gt(events.startsAt, now),
          or(
            gt(events.seatsTaken, 0),
            gt(events.seatsHeld, 0),
            sql`exists (select 1 from ${waitlistEntries} w where w.event_id = ${events.id} and w.status in ('waiting', 'offered'))`,
          ),
        ),
      );
    if (busy.n) throw Errors.conflict('upcoming_bookings', `Сначала отмените будущие тренировки с записями (${busy.n}) — игроки получат уведомление`, { count: busy.n });
    const [pend] = await tx.select({ n: sql<number>`count(*)::int` }).from(payments).where(and(eq(payments.orgId, orgId), eq(payments.status, 'pending')));
    if (pend.n) throw Errors.conflict('payments_pending', `Сначала подтвердите или отклоните оплаты на проверке (${pend.n})`, { count: pend.n });
    const [due] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(payments)
      .where(and(eq(payments.orgId, orgId), eq(payments.status, 'succeeded'), isNotNull(payments.refundDueAt)));
    if (due.n) throw Errors.conflict('refunds_due', `Сначала оформите возвраты по отменённым тренировкам (${due.n})`, { count: due.n });
  }

  /** Архив: группа пропадает из кабинета, каталога и Mini App; данные остаются. Серии останавливаются,
   *  будущие тренировки без записей отменяются (уведомлять некого). Вернуть — через поддержку. */
  async archive(orgId: string, actorId: string) {
    await this.db.transaction(async tx => {
      const [org] = await tx.select().from(organizations).where(eq(organizations.id, orgId)).for('update');
      if (org.archivedAt) throw Errors.conflict('archived', 'Группа уже в архиве');
      await this.assertCanClose(tx, orgId);
      const now = new Date();
      await tx.update(eventSeries).set({ stoppedAt: now }).where(and(eq(eventSeries.orgId, orgId), isNull(eventSeries.stoppedAt)));
      await tx
        .update(events)
        .set({ status: 'cancelled', cancelledAt: now, cancelReason: 'Группа в архиве', updatedAt: now })
        .where(and(eq(events.orgId, orgId), inArray(events.status, ['draft', 'open', 'closed']), gt(events.startsAt, now)));
      await tx.update(organizations).set({ archivedAt: now, listed: false, updatedAt: now }).where(eq(organizations.id, orgId));
      await audit(tx, { orgId, actorId, action: 'org.archive' });
    });
  }

  /** Передать владение активному организатору/игроку группы; прежний владелец становится организатором. */
  async transfer(orgId: string, actorId: string, toUserId: string) {
    if (toUserId === actorId) throw Errors.invalid('Вы уже владелец');
    await this.db.transaction(async tx => {
      const [target] = await tx
        .select()
        .from(memberships)
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, toUserId), eq(memberships.status, 'active')))
        .for('update');
      if (!target || !['organizer', 'player'].includes(target.role)) throw Errors.invalid('Передать можно только участнику группы');
      await tx
        .update(memberships)
        .set({ role: 'organizer', updatedAt: new Date() })
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, actorId)));
      await tx
        .update(memberships)
        .set({ role: 'owner', updatedAt: new Date() })
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, toUserId)));
      await audit(tx, { orgId, actorId, action: 'org.transfer', target: toUserId });
    });
  }

  async remove(orgId: string, actorId: string, confirmSlug: string) {
    const org = await this.get(orgId);
    if (org.slug !== confirmSlug) throw Errors.invalid('Короткая ссылка не совпадает', { field: 'confirmSlug' });
    await this.db.transaction(async tx => {
      await this.assertCanClose(tx, orgId);
      await audit(tx, { orgId: null, actorId, action: 'org.delete', target: org.slug, data: { orgId, name: org.name } });
      await tx.delete(organizations).where(eq(organizations.id, orgId));
    });
  }

  /** Организации пользователя с нужными ролями (для /me и бота). */
  async listForUser(userId: string, roles: Role[]) {
    return this.db
      .select({ org: organizations, role: memberships.role })
      .from(memberships)
      .innerJoin(organizations, eq(organizations.id, memberships.orgId))
      .where(and(eq(memberships.userId, userId), eq(memberships.status, 'active'), inArray(memberships.role, roles)));
  }
}

export function isUniqueViolation(e: unknown, constraint?: string): boolean {
  const err = (e as { cause?: unknown })?.cause ?? e;
  const pg = err as { code?: string; constraint_name?: string };
  return pg?.code === '23505' && (!constraint || pg.constraint_name === constraint);
}
