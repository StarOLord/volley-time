import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { coaches, DEFAULT_ORG_SETTINGS, events, memberships, organizations, plans, users, venues, waitlistEntries } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { StorageService } from '../storage/storage.service';
import type { CatalogQueryDto, CatalogResponseDto, ClubPageDto } from './catalog.dto';

/* В запросе к одной таблице drizzle пишет колонку без имени таблицы ("id") — внутри подзапроса
   это был бы id подзапроса. Поэтому внешняя колонка — явно, с таблицей. */
const orgIdRef = sql.raw('"organizations"."id"');

const playersCount = sql<number>`(select count(*)::int from ${memberships} m
  where m.org_id = ${orgIdRef} and m.status = 'active' and m.role <> 'guest')`;

/** Ближайшая игра группы одним подзапросом — без N+1 на стороне фронта. */
const nextEvent = sql<{ id: string; title: string; startsAt: string; priceKop: number; capacity: number; taken: number } | null>`(
  select json_build_object('id', e.id, 'title', e.title, 'startsAt', e.starts_at, 'priceKop', e.price_kop,
    'capacity', e.capacity, 'taken', e.seats_taken + e.seats_held)
  from ${events} e
  where e.org_id = ${orgIdRef} and e.status in ('open', 'closed') and e.starts_at > now()
  order by e.starts_at limit 1)`;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, c => `\\${c}`);

/* Публичный каталог и страница группы (без входа). В каталоге — только listed;
   страница открывается по ссылке и для скрытых групп. */
@Injectable()
export class CatalogService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly storage: StorageService,
  ) {}

  async list(q: CatalogQueryDto): Promise<CatalogResponseDto> {
    const sport = q.sport ?? this.config.BRAND_SPORT;
    const visible = and(
      eq(organizations.listed, true),
      isNull(organizations.archivedAt),
      isNull(organizations.blockedAt),
      isNull(organizations.catalogHiddenAt),
      eq(organizations.sport, sport),
    );
    const where: (SQL | undefined)[] = [visible];
    if (q.city) where.push(ilike(organizations.city, escapeLike(q.city)));
    if (q.open) where.push(eq(organizations.joinMode, 'open'));
    if (q.level) where.push(eq(organizations.level, q.level));
    if (q.q) {
      const like = `%${escapeLike(q.q)}%`;
      where.push(or(ilike(organizations.name, like), ilike(organizations.city, like), ilike(organizations.district, like)));
    }
    // Курсор — slug последней карточки (сортировка по имени, slug — тай-брейк)
    if (q.cursor) {
      const [after] = await this.db.select({ name: organizations.name, slug: organizations.slug }).from(organizations).where(eq(organizations.slug, q.cursor));
      if (after) where.push(or(gt(organizations.name, after.name), and(eq(organizations.name, after.name), gt(organizations.slug, after.slug))));
    }

    const rows = await this.db
      .select({
        id: organizations.id,
        slug: organizations.slug,
        name: organizations.name,
        city: organizations.city,
        district: organizations.district,
        level: organizations.level,
        description: organizations.description,
        logoKey: organizations.logoKey,
        joinMode: organizations.joinMode,
        players: playersCount,
        nextEvent,
        timezone: organizations.timezone,
        currency: organizations.currency,
      })
      .from(organizations)
      .where(and(...where))
      .orderBy(asc(organizations.name), asc(organizations.slug))
      .limit(q.limit + 1);

    const cities = await this.db
      .select({ city: organizations.city, count: sql<number>`count(*)::int` })
      .from(organizations)
      .where(visible)
      .groupBy(organizations.city)
      .orderBy(sql`count(*) desc`, asc(organizations.city));

    const page = rows.slice(0, q.limit);
    return {
      items: page.map(r => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        city: r.city,
        district: r.district,
        level: r.level,
        tagline: r.description.split('\n')[0].slice(0, 140),
        logoUrl: this.storage.publicUrl(r.logoKey),
        joinMode: r.joinMode,
        players: r.players,
        // json_build_object отдаёт время в формате Postgres — приводим к ISO
        nextEvent: r.nextEvent ? { ...r.nextEvent, startsAt: new Date(r.nextEvent.startsAt).toISOString() } : null,
        timezone: r.timezone,
        currency: r.currency,
      })),
      nextCursor: rows.length > q.limit ? page[page.length - 1].slug : null,
      cities,
    };
  }

  async page(slug: string, userId?: string): Promise<ClubPageDto> {
    const [org] = await this.db
      .select({ o: organizations, players: playersCount })
      .from(organizations)
      .where(and(eq(organizations.slug, slug.toLowerCase()), isNull(organizations.archivedAt), isNull(organizations.blockedAt)));
    if (!org) throw Errors.notFound('Группа');
    const o = org.o;

    const [owner] = await this.db
      .select({ firstName: users.firstName, lastName: users.lastName, tg: users.tgUsername, photoUrl: users.photoUrl })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.orgId, o.id), eq(memberships.role, 'owner'), eq(memberships.status, 'active')));
    const vs = await this.db
      .select({ name: venues.name, address: venues.address })
      .from(venues)
      .where(and(eq(venues.orgId, o.id), isNull(venues.archivedAt)))
      .orderBy(venues.createdAt);
    const now = new Date();
    const evs = await this.db
      .select({
        e: events,
        venue: venues.name,
        coach: coaches.name,
        waitlist: sql<number>`(select count(*)::int from ${waitlistEntries} w where w.event_id = ${events.id} and w.status in ('waiting', 'offered'))`,
      })
      .from(events)
      .leftJoin(venues, eq(venues.id, events.venueId))
      .leftJoin(coaches, eq(coaches.id, events.coachId))
      .where(and(eq(events.orgId, o.id), inArray(events.status, ['open', 'closed']), gt(events.startsAt, now)))
      .orderBy(asc(events.startsAt))
      .limit(10);
    const s0 = { ...DEFAULT_ORG_SETTINGS, ...o.settings };
    const onSale = s0.subscriptionsEnabled
      ? await this.db.select().from(plans).where(and(eq(plans.orgId, o.id), eq(plans.status, 'sale'))).orderBy(asc(plans.priceKop))
      : [];
    let myStatus: ClubPageDto['myStatus'] = null;
    if (userId) {
      const [m] = await this.db
        .select({ status: memberships.status })
        .from(memberships)
        .where(and(eq(memberships.orgId, o.id), eq(memberships.userId, userId)));
      myStatus = m?.status ?? null;
    }

    const s = { ...DEFAULT_ORG_SETTINGS, ...o.settings };
    const bot = this.config.TELEGRAM_BOT_USERNAME;
    return {
      id: o.id,
      slug: o.slug,
      name: o.name,
      sport: o.sport,
      city: o.city,
      district: o.district,
      level: o.level,
      description: o.description,
      logoUrl: this.storage.publicUrl(o.logoKey),
      listed: o.listed,
      joinMode: o.joinMode,
      players: org.players,
      since: o.createdAt.toISOString(),
      organizer: owner
        ? { name: [owner.firstName, owner.lastName].filter(Boolean).join(' '), tg: owner.tg, photoUrl: owner.photoUrl }
        : null,
      venues: vs,
      rules: {
        cancelCutoffMin: s.cancelCutoffMin,
        maxSeatsPerPlayer: s.maxSeatsPerPlayer,
        paymentMethods: Object.entries(s.paymentMethods).filter(([, on]) => on).map(([k]) => k),
        erip: s.paymentMethods.erip ? s.erip : null,
      },
      events: evs.map(({ e, venue, coach, waitlist }) => ({
        id: e.id,
        title: e.title,
        startsAt: e.startsAt.toISOString(),
        durationMin: e.durationMin,
        venue,
        coach,
        note: e.note,
        priceKop: e.priceKop,
        capacity: e.capacity,
        taken: e.seatsTaken + e.seatsHeld,
        waitlist,
        closed: e.status === 'closed' || now >= e.bookingClosesAt,
      })),
      plans: onSale.map(p => ({
        id: p.id,
        name: p.name,
        kind: p.kind,
        priceKop: p.priceKop,
        perSessionKop: p.kind === 'sessions' && p.sessions ? Math.round(p.priceKop / p.sessions) : null,
        validDays: p.validDays,
        popular: p.popular,
      })),
      timezone: o.timezone,
      currency: o.currency,
      links: { join: `https://t.me/${bot}?start=join_${o.slug}`, miniApp: `https://t.me/${bot}/app?startapp=${o.slug}` },
      myStatus,
    };
  }
}
