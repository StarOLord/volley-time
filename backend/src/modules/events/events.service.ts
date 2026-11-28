import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db, type Tx } from '../../db/db';
import {
  auditLog,
  bookings,
  DEFAULT_ORG_SETTINGS,
  type OrgSettings,
  HELD_BOOKING_STATUSES,
  payments,
  eventSeries,
  events,
  organizations,
  users,
  venues,
  coaches,
  waitlistEntries,
  type SeriesRule,
  type SeriesTemplate,
} from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { addDays, isoWeekday, localDate, MIN, tsParam, zonedToUtc } from '../../shared/time';
import { bookingWindow, cancelUntil, entryView } from '../bookings/bookings.service';
import { adjustSeats, allocate, freeSeats, lockEvent, type EventRow } from '../bookings/seats';
import { chargePublish, refundPublish } from '../billing/credits.ops';
import { coachViews } from '../coaches/coaches.module';
import { creditBalances, creditKey, dueKop, returnSubscription } from '../money/money.ops';
import { markRefundDue, PaymentsService } from '../money/payments.service';
import { isProviderPayment } from '../online/gateway.service';
import type { CreateEventDto, EventSchema, EventsQueryDto, UpdateEventDto } from './events.dto';

/** На сколько вперёд серия создаёт события; планировщик дописывает дальше. */
export const SERIES_HORIZON_DAYS = 56;

type EventView = z.infer<typeof EventSchema>;
type Org = typeof organizations.$inferSelect;

const endsAt = sql`${events.startsAt} + ${events.durationMin} * interval '1 minute'`;

/* События и серии (BACKEND_PLAN §5.6). Публикация списывает 1 credit (в бесплатный период — бесплатно),
   не хватает — 402 credits_required; черновик бесплатен. Биллинг выключен (BILLING_ENABLED=false) —
   публикация бесплатна всем. */
@Injectable()
export class EventsService {
  private readonly log = new Logger('Events');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly payments: PaymentsService,
  ) {}

  /** Оплатить публикацию (credits.ops → chargePublish); биллинг выключен — всё бесплатно, ничего не списывается. */
  private charge(tx: Tx, orgId: string, eventIds: string[], actorId: string | null, mode: 'strict' | 'soft' = 'strict', now = new Date()) {
    return this.config.BILLING_ENABLED ? chargePublish(tx, orgId, eventIds, actorId, mode, now) : Promise.resolve(eventIds);
  }

  private async org(tx: Tx, orgId: string): Promise<Org> {
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, orgId));
    if (!org) throw Errors.notFound('Организация');
    return org;
  }

  private async assertVenue(tx: Tx, orgId: string, venueId: string | null | undefined) {
    if (!venueId) return;
    const [v] = await tx.select({ id: venues.id }).from(venues).where(and(eq(venues.id, venueId), eq(venues.orgId, orgId), isNull(venues.archivedAt)));
    if (!v) throw Errors.invalid('Зал не найден', { field: 'venueId' });
  }

  /** Тренер — из справочника этой группы и не в архиве. */
  private async assertCoach(tx: Tx, orgId: string, coachId: string | null | undefined) {
    if (!coachId) return;
    const [c] = await tx.select({ id: coaches.id }).from(coaches).where(and(eq(coaches.id, coachId), eq(coaches.orgId, orgId), isNull(coaches.archivedAt)));
    if (!c) throw Errors.invalid('Тренер не найден', { field: 'coachId' });
  }

  /** Поля события из шаблона и местной даты/времени. */
  private eventValues(org: Org, t: SeriesTemplate, date: string, time: string, extra: { seriesId?: string; createdBy: string | null }) {
    const startsAt = zonedToUtc(date, time, org.timezone);
    const now = new Date();
    return {
      orgId: org.id,
      seriesId: extra.seriesId ?? null,
      venueId: t.venueId,
      coachId: t.coachId ?? null,
      note: t.note ?? null,
      title: t.title,
      startsAt,
      durationMin: t.durationMin,
      capacity: t.capacity,
      priceKop: t.priceKop,
      maxSeatsPerPlayer: t.maxSeatsPerPlayer,
      cancelCutoffMin: t.cancelCutoffMin,
      bookingOpensAt: t.openBeforeMin ? new Date(startsAt.getTime() - t.openBeforeMin * MIN) : null,
      bookingClosesAt: new Date(startsAt.getTime() - t.closeBeforeMin * MIN),
      status: t.publish ? ('open' as const) : ('draft' as const),
      publishedAt: t.publish ? now : null,
      createdBy: extra.createdBy,
    };
  }

  async create(orgId: string, actorId: string, dto: CreateEventDto) {
    return this.db.transaction(async tx => {
      const org = await this.org(tx, orgId);
      await this.assertVenue(tx, orgId, dto.venueId);
      await this.assertCoach(tx, orgId, dto.coachId);
      const s = { ...DEFAULT_ORG_SETTINGS, ...org.settings };
      assertPayable(s, dto.priceKop);
      const template: SeriesTemplate = {
        title: dto.title,
        venueId: dto.venueId,
        coachId: dto.coachId,
        note: dto.note,
        durationMin: dto.durationMin,
        capacity: dto.capacity,
        priceKop: dto.priceKop,
        maxSeatsPerPlayer: dto.maxSeatsPerPlayer ?? s.maxSeatsPerPlayer,
        cancelCutoffMin: dto.cancelCutoffMin ?? s.cancelCutoffMin,
        closeBeforeMin: dto.closeBeforeMin,
        openBeforeMin: dto.openBeforeMin,
        publish: dto.publish,
      };
      const startsAt = zonedToUtc(dto.date, dto.time, org.timezone);
      if (startsAt <= new Date()) throw Errors.invalid('Начало — в прошлом', { field: 'date' });

      if (!dto.repeat) {
        const [ev] = await tx.insert(events).values(this.eventValues(org, template, dto.date, dto.time, { createdBy: actorId })).returning();
        // Публикация — 1 credit (в бесплатный период — бесплатно); не хватает — 402, событие не создаётся
        if (template.publish) await this.charge(tx, orgId, [ev.id], actorId);
        if (template.publish) await emit(tx, 'EventPublished', { eventId: ev.id, seriesId: null });
        await audit(tx, { orgId, actorId, action: 'event.create', target: ev.id, data: { title: ev.title, status: ev.status } });
        return { eventId: ev.id, seriesId: null, created: 1 };
      }

      if (dto.repeat.until && dto.repeat.until < dto.date) throw Errors.invalid('Серия заканчивается раньше, чем начинается', { field: 'repeat.until' });
      const rule: SeriesRule = { weekdays: [...new Set(dto.repeat.weekdays)].sort(), time: dto.time, until: dto.repeat.until };
      const [series] = await tx
        .insert(eventSeries)
        .values({ orgId, rule, template, materializedUntil: addDays(dto.date, -1), createdBy: actorId })
        .returning();
      // Первое событие — в выбранный день, даже если он не из дней серии
      const first = rule.weekdays.includes(isoWeekday(dto.date))
        ? null
        : (await tx.insert(events).values(this.eventValues(org, template, dto.date, dto.time, { seriesId: series.id, createdBy: actorId })).returning())[0];
      const ids = await this.materialize(tx, org, series, addDays(localDate(new Date(), org.timezone), SERIES_HORIZON_DAYS), actorId);
      const all = first ? [first.id, ...ids] : ids;
      if (!all.length) throw Errors.invalid('В выбранные дни серии нет ни одного события', { field: 'repeat' });
      // Серия платит сразу за все опубликованные события на 8 недель
      if (template.publish) await this.charge(tx, orgId, all, actorId);
      // Серия — одно уведомление на всю серию, не на каждую дату; дописанные позже даты не уведомляют
      if (template.publish) await emit(tx, 'EventPublished', { eventId: all[0], seriesId: series.id });
      await audit(tx, { orgId, actorId, action: 'series.create', target: series.id, data: { rule, events: all.length } });
      return { eventId: all[0], seriesId: series.id, created: all.length };
    });
  }

  /** Создать события серии с materializedUntil+1 по horizon (включительно). Возвращает id новых. */
  async materialize(tx: Tx, org: Org, series: typeof eventSeries.$inferSelect, horizon: string, actorId: string | null): Promise<string[]> {
    if (series.stoppedAt) return [];
    const last = series.rule.until && series.rule.until < horizon ? series.rule.until : horizon;
    const values = [];
    const now = new Date();
    for (let d = addDays(series.materializedUntil, 1); d <= last; d = addDays(d, 1)) {
      if (!series.rule.weekdays.includes(isoWeekday(d))) continue;
      const v = this.eventValues(org, series.template, d, series.rule.time, { seriesId: series.id, createdBy: actorId ?? series.createdBy });
      if (v.startsAt > now) values.push(v);
    }
    const rows = values.length
      ? await tx.insert(events).values(values).onConflictDoNothing({ target: [events.seriesId, events.startsAt] }).returning({ id: events.id, startsAt: events.startsAt })
      : [];
    if (last > series.materializedUntil) await tx.update(eventSeries).set({ materializedUntil: last }).where(eq(eventSeries.id, series.id));
    return rows.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).map(r => r.id);
  }

  /** Планировщик: дописать серии до горизонта. */
  async extendSeries(now = new Date()): Promise<number> {
    const due = await this.db
      .select({ s: eventSeries, org: organizations })
      .from(eventSeries)
      .innerJoin(organizations, eq(organizations.id, eventSeries.orgId))
      .where(and(isNull(eventSeries.stoppedAt), isNull(organizations.archivedAt)));
    let n = 0;
    for (const { s, org } of due) {
      const horizon = addDays(localDate(now, org.timezone), SERIES_HORIZON_DAYS);
      if (s.materializedUntil >= horizon || (s.rule.until && s.materializedUntil >= s.rule.until)) continue;
      n += (await this.db.transaction(async tx => {
        const [locked] = await tx.select().from(eventSeries).where(eq(eventSeries.id, s.id)).for('update', { skipLocked: true });
        if (!locked) return [];
        const ids = await this.materialize(tx, org, locked, horizon, null);
        if (locked.template.publish && ids.length) {
          // Не хватает credits — остальные события серии остаются черновиками, владельцу — предупреждение
          const paid = new Set(await this.charge(tx, org.id, ids, null, 'soft', now));
          const unpaid = ids.filter(id => !paid.has(id));
          if (unpaid.length) {
            await tx.update(events).set({ status: 'draft', publishedAt: null }).where(inArray(events.id, unpaid));
            await emit(tx, 'SeriesDrafted', { orgId: org.id, seriesId: locked.id, count: unpaid.length });
          }
        }
        return ids;
      })).length;
    }
    return n;
  }

  /** Остановить серию: будущие события без записей отменяются, с записями — остаются. */
  async stopSeries(seriesId: string, actorId: string) {
    return this.db.transaction(async tx => {
      const [s] = await tx.select().from(eventSeries).where(eq(eventSeries.id, seriesId)).for('update');
      if (!s) throw Errors.notFound('Серия');
      if (s.stoppedAt) return { cancelled: 0 };
      const now = new Date();
      await tx.update(eventSeries).set({ stoppedAt: now }).where(eq(eventSeries.id, seriesId));
      const cancelled = await tx
        .update(events)
        .set({ status: 'cancelled', cancelledAt: now, cancelReason: 'Серия остановлена', updatedAt: now })
        .where(and(eq(events.seriesId, seriesId), gt(events.startsAt, now), inArray(events.status, ['draft', 'open', 'closed']), eq(events.seatsTaken, 0), eq(events.seatsHeld, 0)))
        .returning({ id: events.id, bookingOpensAt: events.bookingOpensAt });
      for (const c of cancelled) await refundPublish(tx, { id: c.id, orgId: s.orgId, bookingOpensAt: c.bookingOpensAt }, actorId, now);
      if (cancelled.length) {
        await tx
          .update(waitlistEntries)
          .set({ status: 'left', updatedAt: now })
          .where(and(inArray(waitlistEntries.eventId, cancelled.map(c => c.id)), eq(waitlistEntries.status, 'waiting')));
      }
      await audit(tx, { orgId: s.orgId, actorId, action: 'series.stop', target: seriesId, data: { cancelled: cancelled.length } });
      return { cancelled: cancelled.length };
    });
  }

  /* ---------- Чтение ---------- */

  private async views(rows: EventRow[], userId?: string): Promise<EventView[]> {
    if (!rows.length) return [];
    const ids = rows.map(r => r.id);
    const coachIds = [...new Set(rows.map(r => r.coachId).filter((v): v is string => !!v))];
    const coachRows = coachIds.length ? await coachViews(this.db, await this.db.select().from(coaches).where(inArray(coaches.id, coachIds))) : [];
    const [orgRows, venueRows, waitRows, payRows, mine, myWait] = await Promise.all([
      this.db.select({ id: organizations.id, timezone: organizations.timezone, currency: organizations.currency }).from(organizations).where(inArray(organizations.id, [...new Set(rows.map(r => r.orgId))])),
      this.db.select().from(venues).where(inArray(venues.id, rows.map(r => r.venueId).filter((v): v is string => !!v).concat('00000000-0000-0000-0000-000000000000'))),
      this.db
        .select({ eventId: waitlistEntries.eventId, n: sql<number>`count(*)::int` })
        .from(waitlistEntries)
        .where(and(inArray(waitlistEntries.eventId, ids), inArray(waitlistEntries.status, ['waiting', 'offered'])))
        .groupBy(waitlistEntries.eventId),
      this.db
        .select({
          eventId: bookings.eventId,
          paid: sql<number>`coalesce(sum(${bookings.seats}) filter (where ${bookings.payStatus} in ('paid', 'subscription')), 0)::int`,
          pending: sql<number>`coalesce(sum(${bookings.seats}) filter (where ${bookings.payStatus} = 'pending'), 0)::int`,
        })
        .from(bookings)
        .where(and(inArray(bookings.eventId, ids), inArray(bookings.status, ['active', 'attended', 'no_show'])))
        .groupBy(bookings.eventId),
      userId ? this.db.select().from(bookings).where(and(inArray(bookings.eventId, ids), eq(bookings.userId, userId), inArray(bookings.status, [...HELD_BOOKING_STATUSES]))) : [],
      userId
        ? this.db.select().from(waitlistEntries).where(and(inArray(waitlistEntries.eventId, ids), eq(waitlistEntries.userId, userId), inArray(waitlistEntries.status, ['waiting', 'offered'])))
        : [],
    ]);
    // Оплата моих записей: подтверждено и ждёт подтверждения
    const myPay = mine.length
      ? await this.db
          .select({
            bookingId: payments.bookingId,
            paid: sql<number>`coalesce(sum(${payments.amountKop}) filter (where ${payments.status} = 'succeeded'), 0)::int`,
            pending: sql<number>`count(*) filter (where ${payments.status} = 'pending')::int`,
          })
          .from(payments)
          .where(inArray(payments.bookingId, mine.map(b => b.id)))
          .groupBy(payments.bookingId)
      : [];
    // Предоплата игрока в группах его записей — для «Подтвердить» вместо оплаты (26.11.2026)
    const credits = userId ? await creditBalances(this.db, [userId], [...new Set(rows.filter(r => r.priceKop > 0).map(r => r.orgId))]) : new Map<string, number>();
    const myWaitAhead = new Map<string, number>();
    for (const w of myWait) {
      myWaitAhead.set(
        w.id,
        await this.db.$count(waitlistEntries, and(eq(waitlistEntries.eventId, w.eventId), inArray(waitlistEntries.status, ['waiting', 'offered']), lt(waitlistEntries.position, w.position))),
      );
    }
    const now = new Date();
    return rows.map(e => {
      const org = orgRows.find(o => o.id === e.orgId)!;
      const v = venueRows.find(x => x.id === e.venueId);
      const pay = payRows.find(p => p.eventId === e.id);
      const b = mine.find(x => x.eventId === e.id);
      const w = myWait.find(x => x.eventId === e.id);
      return {
        id: e.id,
        orgId: e.orgId,
        seriesId: e.seriesId,
        title: e.title,
        startsAt: e.startsAt.toISOString(),
        endsAt: new Date(e.startsAt.getTime() + e.durationMin * MIN).toISOString(),
        durationMin: e.durationMin,
        timezone: org.timezone,
        venue: v ? { id: v.id, name: v.name, address: v.address } : null,
        coach: (c => (c ? { id: c.id, name: c.name, photoUrl: c.photoUrl } : null))(coachRows.find(c => c.id === e.coachId)),
        note: e.note,
        capacity: e.capacity,
        seatsTaken: e.seatsTaken,
        seatsHeld: e.seatsHeld,
        seatsFree: freeSeats(e),
        waitlist: waitRows.find(x => x.eventId === e.id)?.n ?? 0,
        seatsPaid: pay?.paid ?? 0,
        seatsPending: pay?.pending ?? 0,
        priceKop: e.priceKop,
        currency: org.currency,
        maxSeatsPerPlayer: e.maxSeatsPerPlayer,
        cancelCutoffMin: e.cancelCutoffMin,
        cancelUntil: cancelUntil(e).toISOString(),
        bookingOpensAt: e.bookingOpensAt?.toISOString() ?? null,
        bookingClosesAt: e.bookingClosesAt.toISOString(),
        status: e.status,
        booking: bookingWindow(e, now),
        cancelReason: e.cancelReason,
        version: e.version,
        myBooking: b
          ? (() => {
              const pay = myPay.find(x => x.bookingId === b.id);
              return {
                id: b.id,
                seats: b.seats,
                payStatus: b.payStatus,
                confirmed: !!b.confirmedAt,
                amountKop: b.amountKop,
                dueKop: dueKop(b, pay?.paid ?? 0),
                paymentPending: (pay?.pending ?? 0) > 0,
                attendance: b.status === 'attended' || b.status === 'no_show' ? b.status : null,
              };
            })()
          : null,
        myCreditKop: userId ? (credits.get(creditKey(e.orgId, userId)) ?? 0) : 0,
        myWaitlist: w ? (({ id, seats, status, ahead, offerExpiresAt }) => ({ id, seats, status, ahead, offerExpiresAt }))(entryView(w, myWaitAhead.get(w.id) ?? 0)) : null,
      };
    });
  }

  async view(eventId: string, opts: { userId?: string; organizer: boolean }): Promise<EventView> {
    const [e] = await this.db.select().from(events).where(eq(events.id, eventId));
    if (!e || (e.status === 'draft' && !opts.organizer)) throw Errors.notFound('Событие');
    return (await this.views([e], opts.userId))[0];
  }

  async list(orgId: string, q: EventsQueryDto, opts: { userId: string; organizer: boolean }) {
    const now = new Date();
    const base: SQL[] = [eq(events.orgId, orgId)];
    if (!opts.organizer) base.push(sql`${events.status} <> 'draft'`);
    const filters: Record<EventsQueryDto['filter'], SQL | undefined> = {
      all: undefined,
      upcoming: and(gte(endsAt, tsParam(now)), inArray(events.status, ['draft', 'open', 'closed'])),
      open: and(eq(events.status, 'open'), gt(events.bookingClosesAt, now), gt(events.startsAt, now), or(isNull(events.bookingOpensAt), lte(events.bookingOpensAt, now))),
      past: or(lt(endsAt, tsParam(now)), eq(events.status, 'finished')),
      cancelled: eq(events.status, 'cancelled'),
    };
    const where = [...base];
    const f = filters[q.filter];
    if (f) where.push(f);
    if (q.from) where.push(gte(events.startsAt, new Date(q.from)));
    if (q.to) where.push(lt(events.startsAt, new Date(q.to)));
    const rows = await this.db
      .select()
      .from(events)
      .where(and(...where))
      .orderBy(q.filter === 'past' || q.filter === 'cancelled' ? desc(events.startsAt) : asc(events.startsAt))
      .limit(q.limit);
    const count = (k: 'upcoming' | 'open' | 'past' | 'cancelled') => this.db.$count(events, and(...base, filters[k]));
    const [upcoming, open, past, cancelled] = await Promise.all([count('upcoming'), count('open'), count('past'), count('cancelled')]);
    return { items: await this.views(rows, opts.userId), counts: { upcoming, open, past, cancelled } };
  }

  /* ---------- Изменения ---------- */

  async update(eventId: string, actorId: string, dto: UpdateEventDto) {
    return this.db.transaction(async tx => {
      let ev = await lockEvent(tx, eventId);
      if (ev.status === 'cancelled' || ev.status === 'finished') throw Errors.conflict('event_locked', 'Отменённое или прошедшее событие не меняется');
      const org = await this.org(tx, ev.orgId);
      if (dto.priceKop !== undefined && dto.priceKop !== ev.priceKop) assertPayable({ ...DEFAULT_ORG_SETTINGS, ...org.settings }, dto.priceKop);
      if (dto.venueId !== undefined) await this.assertVenue(tx, ev.orgId, dto.venueId);
      // Тренер, который уже стоит в событии, может быть в архиве — его не перепроверяем
      if (dto.coachId !== undefined && dto.coachId !== ev.coachId) await this.assertCoach(tx, ev.orgId, dto.coachId);
      if (dto.capacity !== undefined && dto.capacity < ev.seatsTaken + ev.seatsHeld) {
        throw Errors.conflict('capacity_below_taken', `Уже занято ${ev.seatsTaken + ev.seatsHeld} мест`, { taken: ev.seatsTaken + ev.seatsHeld });
      }
      const local = { date: localDate(ev.startsAt, org.timezone), time: new Intl.DateTimeFormat('en-GB', { timeZone: org.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ev.startsAt) };
      const startsAt = dto.date || dto.time ? zonedToUtc(dto.date ?? local.date, dto.time ?? local.time, org.timezone) : ev.startsAt;
      if ((dto.date || dto.time) && startsAt <= new Date()) throw Errors.invalid('Начало — в прошлом', { field: 'date' });
      const closeBefore = dto.closeBeforeMin ?? Math.round((ev.startsAt.getTime() - ev.bookingClosesAt.getTime()) / MIN);
      const openBefore = dto.openBeforeMin !== undefined ? dto.openBeforeMin : ev.bookingOpensAt ? Math.round((ev.startsAt.getTime() - ev.bookingOpensAt.getTime()) / MIN) : null;
      const changed = Object.keys(dto).filter(k => (dto as unknown as Record<string, unknown>)[k] !== undefined);
      const timeChanged = startsAt.getTime() !== ev.startsAt.getTime();
      [ev] = await tx
        .update(events)
        .set({
          title: dto.title,
          venueId: dto.venueId,
          coachId: dto.coachId,
          note: dto.note,
          durationMin: dto.durationMin,
          capacity: dto.capacity,
          priceKop: dto.priceKop,
          maxSeatsPerPlayer: dto.maxSeatsPerPlayer,
          cancelCutoffMin: dto.cancelCutoffMin,
          startsAt,
          bookingClosesAt: new Date(startsAt.getTime() - closeBefore * MIN),
          bookingOpensAt: openBefore ? new Date(startsAt.getTime() - openBefore * MIN) : null,
          // Перенос — напоминания заново
          ...(timeChanged ? { reminder24hAt: null, reminder2hAt: null } : {}),
          version: sql`${events.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(events.id, eventId))
        .returning();
      await audit(tx, { orgId: ev.orgId, actorId, action: 'event.update', target: ev.id, data: { fields: changed } });
      const notable = changed.filter(k => ['date', 'time', 'venueId', 'durationMin'].includes(k));
      if (notable.length && ev.status !== 'draft') await emit(tx, 'EventChanged', { eventId: ev.id, fields: notable });
      await allocate(tx, ev);
    });
  }

  async setStatus(eventId: string, actorId: string, to: 'open' | 'closed') {
    return this.db.transaction(async tx => {
      const ev = await lockEvent(tx, eventId);
      const allowed = to === 'open' ? ['draft', 'closed'] : ['open'];
      if (!allowed.includes(ev.status)) throw Errors.conflict('bad_status', `Нельзя: событие в статусе ${ev.status}`);
      if (ev.startsAt <= new Date()) throw Errors.conflict('started', 'Событие уже началось');
      if (ev.status === 'draft') await this.charge(tx, ev.orgId, [ev.id], actorId);
      if (ev.status === 'draft') await emit(tx, 'EventPublished', { eventId: ev.id, seriesId: null });
      const [next] = await tx
        .update(events)
        .set({ status: to, publishedAt: ev.publishedAt ?? (to === 'open' ? new Date() : null), version: sql`${events.version} + 1`, updatedAt: new Date() })
        .where(eq(events.id, eventId))
        .returning();
      await audit(tx, { orgId: ev.orgId, actorId, action: ev.status === 'draft' ? 'event.publish' : to === 'open' ? 'event.reopen' : 'event.close', target: ev.id });
      if (to === 'open') await allocate(tx, next);
    });
  }

  /** Отмена события: записи и очередь снимаются, сессии абонементов и credit (по правилу) возвращаются,
      записавшимся — уведомление. Деньги за оплаченные места (решение по вопросу №3 плана): платежи
      помечаются «вернуть» (refund_due_at); онлайн-оплата сразу возвращается через bePaid, наличные и
      перевод организатор возвращает сам — задача «Вернуть» в кабинете. */
  async cancel(eventId: string, actorId: string, reason: string | null) {
    const online = await this.db.transaction(async tx => {
      const ev = await lockEvent(tx, eventId);
      if (ev.status === 'cancelled') throw Errors.conflict('bad_status', 'Событие уже отменено');
      if (ev.status === 'finished') throw Errors.conflict('bad_status', 'Событие уже прошло');
      const now = new Date();
      const booked = await tx
        .update(bookings)
        .set({ status: 'cancelled', cancelledAt: now, cancelledBy: actorId })
        .where(and(eq(bookings.eventId, eventId), inArray(bookings.status, [...HELD_BOOKING_STATUSES])))
        .returning({ id: bookings.id, userId: bookings.userId, seats: bookings.seats, payStatus: bookings.payStatus, subscriptionId: bookings.subscriptionId });
      // Сессии абонементов — обратно; оплаченные деньгами — возврат решением организатора
      for (const b of booked) if (b.payStatus === 'subscription') await returnSubscription(tx, b, b.seats, actorId);
      const waiting = await tx
        .update(waitlistEntries)
        .set({ status: 'left', updatedAt: now })
        .where(and(eq(waitlistEntries.eventId, eventId), inArray(waitlistEntries.status, ['waiting', 'offered'])))
        .returning({ userId: waitlistEntries.userId });
      await adjustSeats(tx, ev, { taken: -ev.seatsTaken, held: -ev.seatsHeld });
      await tx.update(events).set({ status: 'cancelled', cancelledAt: now, cancelReason: reason, updatedAt: now }).where(eq(events.id, eventId));
      await refundPublish(tx, ev, actorId, now);
      const due = await markRefundDue(tx, booked.map(b => b.id), now);
      await audit(tx, { orgId: ev.orgId, actorId, action: 'event.cancel', target: ev.id, data: { reason, bookings: booked.length, refundDue: due.length } });
      const userIds = [...new Set([...booked, ...waiting].map(x => x.userId))];
      if (ev.status !== 'draft' && userIds.length) await emit(tx, 'EventCancelled', { eventId, by: actorId, reason, userIds });
      return due.filter(isProviderPayment);
    });
    // Онлайн — возврат у провайдера после фиксации отмены; не вышло — платёж остаётся в задачах «Вернуть»
    for (const p of online) {
      try {
        await this.payments.refund(p.id, actorId, 'Событие отменено');
      } catch (e) {
        this.log.warn(`Автовозврат ${p.id} не прошёл: ${(e as Error).message}`);
      }
    }
  }

  /** Планировщик: прошедшие события → finished, очередь — истекла. */
  async finishPast(now = new Date()): Promise<number> {
    return this.db.transaction(async tx => {
      const done = await tx
        .update(events)
        .set({ status: 'finished', seatsHeld: 0, updatedAt: now })
        .where(and(inArray(events.status, ['open', 'closed']), lt(endsAt, tsParam(now))))
        .returning({ id: events.id, seatsTaken: events.seatsTaken });
      if (done.length) {
        await tx
          .update(waitlistEntries)
          .set({ status: 'expired', updatedAt: now })
          .where(and(inArray(waitlistEntries.eventId, done.map(d => d.id)), inArray(waitlistEntries.status, ['waiting', 'offered'])));
      }
      // «Итог тренировки» организаторам — по событиям, где кто-то был записан
      for (const d of done) if (d.seatsTaken > 0) await emit(tx, 'EventFinished', { eventId: d.id });
      return done.length;
    });
  }

  /* ---------- Состав ---------- */

  /** Основной состав для игроков: активные записи по времени записи; имя — «Имя Ф.», без контактов и оплат. */
  async players(eventId: string, userId: string) {
    const rows = await this.db
      .select({ b: bookings, u: users })
      .from(bookings)
      .innerJoin(users, eq(users.id, bookings.userId))
      .where(and(eq(bookings.eventId, eventId), eq(bookings.status, 'active')))
      .orderBy(asc(bookings.createdAt));
    return {
      players: rows.map(({ b, u }) => ({
        userId: u.id,
        name: [u.firstName, u.lastName ? `${u.lastName.slice(0, 1)}.` : null].filter(Boolean).join(' '),
        photoUrl: u.photoUrl,
        seats: b.seats,
        me: u.id === userId,
      })),
    };
  }

  async roster(eventId: string) {
    const name = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(' ');
    const [bs, ws, log] = await Promise.all([
      this.db.select({ b: bookings, u: users }).from(bookings).innerJoin(users, eq(users.id, bookings.userId)).where(eq(bookings.eventId, eventId)).orderBy(asc(bookings.createdAt)),
      this.db
        .select({ w: waitlistEntries, u: users })
        .from(waitlistEntries)
        .innerJoin(users, eq(users.id, waitlistEntries.userId))
        .where(and(eq(waitlistEntries.eventId, eventId), inArray(waitlistEntries.status, ['waiting', 'offered'])))
        .orderBy(asc(waitlistEntries.position)),
      this.db
        .select({ a: auditLog, u: { firstName: users.firstName, lastName: users.lastName } })
        .from(auditLog)
        .leftJoin(users, eq(users.id, auditLog.actorId))
        .where(eq(auditLog.target, eventId))
        .orderBy(asc(auditLog.at)),
    ]);
    return {
      bookings: bs.map(({ b, u }) => ({
        userId: u.id,
        name: name(u),
        tg: u.tgUsername,
        photoUrl: u.photoUrl,
        bookingId: b.id,
        seats: b.seats,
        status: b.status,
        payStatus: b.payStatus,
        source: b.source,
        confirmed: !!b.confirmedAt,
        createdAt: b.createdAt.toISOString(),
      })),
      waitlist: ws.map(({ w, u }, i) => ({
        userId: u.id,
        name: name(u),
        tg: u.tgUsername,
        photoUrl: u.photoUrl,
        entryId: w.id,
        seats: w.seats,
        status: w.status,
        position: i + 1,
        offerExpiresAt: w.offerExpiresAt?.toISOString() ?? null,
      })),
      log: log.map(({ a, u }) => ({ at: a.at.toISOString(), action: a.action, actor: u?.firstName ? name(u as { firstName: string; lastName: string | null }) : null, data: a.data })),
    };
  }
}

/** Платная тренировка — только когда в группе включён хотя бы один способ оплаты: иначе игроку нечем платить.
 *  Бесплатная (цена 0) создаётся без способов. */
function assertPayable(s: OrgSettings, priceKop: number) {
  if (priceKop > 0 && !Object.values(s.paymentMethods).some(Boolean)) {
    throw Errors.conflict('payment_methods_required', 'Сначала необходимо настроить способы оплаты');
  }
}
