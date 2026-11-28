import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { memberships, organizations, users } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { StorageService } from '../storage/storage.service';
import type { z } from 'zod';
import type { MeResponse } from './auth.dto';

@Injectable()
export class MeService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly storage: StorageService,
  ) {}

  async me(userId: string): Promise<z.infer<typeof MeResponse>> {
    const [u] = await this.db.select().from(users).where(eq(users.id, userId));
    if (!u) throw Errors.unauthorized();

    const playersCount = sql<number>`(select count(*)::int from ${memberships} m2
      where m2.org_id = ${organizations.id} and m2.status = 'active' and m2.role <> 'guest')`;
    const rows = await this.db
      .select({
        id: organizations.id,
        slug: organizations.slug,
        name: organizations.name,
        city: organizations.city,
        logoKey: organizations.logoKey,
        role: memberships.role,
        blockedAt: organizations.blockedAt,
        blockedReason: organizations.blockedReason,
        players: playersCount,
      })
      .from(memberships)
      .innerJoin(organizations, eq(organizations.id, memberships.orgId))
      .where(
        and(
          eq(memberships.userId, userId),
          eq(memberships.status, 'active'),
          inArray(memberships.role, ['owner', 'organizer']),
          isNull(organizations.archivedAt),
        ),
      )
      .orderBy(organizations.createdAt);

    const orgs = rows.map(r => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      role: r.role,
      logoUrl: this.storage.publicUrl(r.logoKey),
      city: r.city,
      players: r.players,
      blocked: !!r.blockedAt,
    }));
    const playing = await this.db
      .select({ id: organizations.id, slug: organizations.slug, name: organizations.name, logoKey: organizations.logoKey })
      .from(memberships)
      .innerJoin(organizations, eq(organizations.id, memberships.orgId))
      .where(
        and(
          eq(memberships.userId, userId),
          eq(memberships.status, 'active'),
          eq(memberships.role, 'player'),
          isNull(organizations.archivedAt),
          isNull(organizations.blockedAt),
        ),
      )
      .orderBy(organizations.createdAt);

    const usable = orgs.filter(o => !o.blocked);
    const blockedOrg = rows.find(r => r.blockedAt);

    let access: 'ok' | 'no-access' | 'blocked' = usable.length ? 'ok' : 'no-access';
    let blocked: z.infer<typeof MeResponse>['blocked'] = null;
    if (u.blockedAt) {
      access = 'blocked';
      blocked = { org: null, date: u.blockedAt.toISOString(), reason: null };
    } else if (!usable.length && blockedOrg) {
      access = 'blocked';
      blocked = { org: blockedOrg.name, date: blockedOrg.blockedAt!.toISOString(), reason: blockedOrg.blockedReason };
    }

    return {
      user: {
        id: u.id,
        tgId: u.tgId,
        username: u.tgUsername,
        firstName: u.firstName,
        lastName: u.lastName,
        photoUrl: u.photoUrl,
        isAdmin: u.isAdmin,
      },
      orgs,
      playing: playing.map(({ logoKey, ...o }) => ({ ...o, logoUrl: this.storage.publicUrl(logoKey) })),
      access,
      blocked,
      billingEnabled: this.config.BILLING_ENABLED,
      creditsSaleEnabled: this.config.CREDITS_SALE_ENABLED,
    };
  }
}
