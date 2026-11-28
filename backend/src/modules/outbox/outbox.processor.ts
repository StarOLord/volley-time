import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db, type Tx } from '../../db/db';
import { bookings, creditPurchases, eventSeries, supportMessages, orgSettingsOf, reminderOf, HELD_BOOKING_STATUSES, events, exportJobs, ledgerEntries, memberships, organizations, outbox, payments, subscriptions, users, venues, type NotificationSettings } from '../../db/schema';
import { formatMoney } from '../../shared/money';
import { formatLocal } from '../../shared/time';
import type { DomainEvents, DomainEventType } from '../../shared/outbox';
import { NotificationsService, type NewNotification } from '../notifications/notifications.service';
import { paidForBooking } from '../money/money.ops';

/** Причины жалоб на группу — для уведомления админам. */
const REPORT_REASON_LABEL: Record<string, string> = { fake: 'фейк', scam: 'мошенничество', offensive: 'оскорбительное', other: 'другое' };

const MAX_ATTEMPTS = 10;

type Handler<T extends DomainEventType> = (tx: Tx, p: DomainEvents[T]) => Promise<NewNotification[]>;

/* Публикация outbox: воркер забирает неопубликованные события (FOR UPDATE SKIP LOCKED — можно
   несколько воркеров), превращает их в уведомления в той же транзакции и после коммита
   ставит доставку в очередь. */
@Injectable()
export class OutboxProcessor {
  private readonly log = new Logger('Outbox');

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly notifications: NotificationsService,
  ) {}

  private readonly handlers: { [T in DomainEventType]: Handler<T> } = {
    MembershipRequested: async (tx, p) => {
      const { org, user, organizerIds } = await this.context(tx, p.orgId, p.userId);
      return organizerIds.map(id => ({
        userId: id,
        orgId: p.orgId,
        audience: 'organizer' as const,
        category: 'members' as const,
        template: 'member.requested',
        params: { org: org.name, player: fullName(user), username: user.tgUsername },
        action: { kind: 'member.request', orgId: p.orgId, userId: p.userId },
        // Заявка — всегда в бот, независимо от настройки организации: на неё нужно ответить
        telegram: true,
      }));
    },
    MembershipApproved: async (tx, p) => {
      const { org } = await this.context(tx, p.orgId, p.userId);
      return [
        {
          userId: p.userId,
          orgId: p.orgId,
          audience: 'player',
          category: 'members',
          template: 'member.approved',
          params: { org: org.name },
          action: { kind: 'open.club', slug: org.slug },
          telegram: true,
        },
      ];
    },
    MembershipDeclined: async (tx, p) => {
      const { org } = await this.context(tx, p.orgId, p.userId);
      return [{ userId: p.userId, orgId: p.orgId, audience: 'player', category: 'members', template: 'member.declined', params: { org: org.name }, telegram: true }];
    },
    MemberJoined: async (tx, p) => {
      const { org, user, organizerIds, telegram, notify } = await this.context(tx, p.orgId, p.userId);
      return organizerIds
        .filter(id => id !== p.userId)
        .map(id => ({
          userId: id,
          orgId: p.orgId,
          audience: 'organizer' as const,
          category: 'members' as const,
          template: 'member.joined',
          params: { org: org.name, player: fullName(user), via: p.via },
          telegram: telegram && notify.memberJoined,
        }));
    },
    // «Игрок записался» организатору не отправляется вовсе — ни в бот, ни в ленту: в большой группе это поток
    // сообщений (решение продукта 04.11.2026). Запись видна в составе события.
    BookingCreated: async () => [],
    // «Игрок отменил запись» организатору не отправляется — как и «записался» (решение продукта 04.11.2026).
    // Игроку, чью запись отменил организатор, — сообщение остаётся.
    BookingCancelled: async (tx, p) => {
      if (p.by === p.userId) return [];
      const c = await this.eventContext(tx, p.eventId);
      const [player] = await tx.select().from(users).where(eq(users.id, p.userId));
      const params = { player: fullName(player), event: c.ev.title, when: c.when };
      return [{ userId: p.userId, orgId: c.org.id, audience: 'player', category: 'bookings', template: 'booking.cancelled_by_organizer', params, telegram: true }];
    },
    WaitlistOffered: async (tx, p) => {
      const c = await this.eventContext(tx, p.eventId);
      const until = new Intl.DateTimeFormat('ru-RU', { timeZone: c.org.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(p.expiresAt));
      return [
        {
          userId: p.userId,
          orgId: c.org.id,
          audience: 'player',
          category: 'bookings',
          template: 'waitlist.offered',
          params: { event: c.ev.title, when: c.when, until, seats: p.seats },
          action: { kind: 'waitlist.offer', entryId: p.entryId },
          telegram: true,
        },
      ];
    },
    WaitlistExpired: async (tx, p) => {
      const c = await this.eventContext(tx, p.eventId);
      return [{ userId: p.userId, orgId: c.org.id, audience: 'player', category: 'bookings', template: 'waitlist.expired', params: { event: c.ev.title }, telegram: true }];
    },
    EventCancelled: async (tx, p) => {
      const c = await this.eventContext(tx, p.eventId);
      return p.userIds.map(id => ({
        userId: id,
        orgId: c.org.id,
        audience: 'player' as const,
        category: 'events' as const,
        template: 'event.cancelled',
        params: { event: c.ev.title, when: c.when, reason: p.reason },
        telegram: true,
      }));
    },
    EventChanged: async (tx, p) => {
      const c = await this.eventContext(tx, p.eventId);
      return c.booked.map(b => ({
        userId: b.userId,
        orgId: c.org.id,
        audience: 'player' as const,
        category: 'events' as const,
        template: 'event.changed',
        params: { event: c.ev.title, when: c.when, venue: c.venue },
        telegram: true,
      }));
    },
    EventPublished: async (tx, p) => {
      const c = await this.eventContext(tx, p.eventId);
      if (c.ev.status !== 'open' && c.ev.status !== 'closed') return [];
      const players = await tx
        .select({ userId: memberships.userId })
        .from(memberships)
        .where(and(eq(memberships.orgId, c.org.id), eq(memberships.status, 'active'), eq(memberships.role, 'player')));
      const [series] = p.seriesId ? await tx.select().from(eventSeries).where(eq(eventSeries.id, p.seriesId)) : [];
      const params = series
        ? { org: c.org.name, event: c.ev.title, when: c.when, venue: c.venue, days: weekdaysLabel(series.rule.weekdays), time: series.rule.time }
        : { org: c.org.name, event: c.ev.title, when: c.when, venue: c.venue };
      return players.map(m => ({
        userId: m.userId,
        orgId: c.org.id,
        audience: 'player' as const,
        category: 'events' as const,
        template: series ? 'series.published' : 'event.published',
        params,
        action: { kind: 'open.club', slug: c.org.slug, eventId: series ? undefined : c.ev.id },
        // Группа может выключить (вкладка «Уведомления» → «Новая тренировка»); лента — всегда
        telegram: c.notify.newEvent,
      }));
    },
    EventReminder: async (tx, p) => {
      const c = await this.eventContext(tx, p.eventId);
      if (c.ev.status !== 'open' && c.ev.status !== 'closed') return [];
      // Кому этот проход: «за 1 ч» — выбравшим час; «за 2 ч» — остальным (и выключившим: им — только лента)
      const ids = [...new Set(c.booked.map(b => b.userId))];
      const prefs = ids.length ? await tx.select({ id: users.id, s: users.notificationSettings }).from(users).where(inArray(users.id, ids)) : [];
      const lead = new Map(prefs.map(u => [u.id, reminderOf(u.s as NotificationSettings).lead]));
      const mine = (userId: string) => (p.kind === '1h' ? lead.get(userId) === '1h' : lead.get(userId) !== '1h');
      return c.booked.filter(b => mine(b.userId)).map(b => ({
        userId: b.userId,
        orgId: c.org.id,
        audience: 'player' as const,
        category: 'events' as const,
        template: 'event.reminder',
        params: { kind: p.kind, event: c.ev.title, when: c.when, venue: c.venue, seats: b.seats },
        action: { kind: 'booking.reminder', bookingId: b.id },
        // Группа может выключить напоминание в бот (вкладка «Уведомления»); игрок — у себя в Mini App
        telegram: c.notify.reminder2h,
      }));
    },
    PaymentPending: async (tx, p) => {
      const c = await this.paymentContext(tx, p.paymentId);
      return c.organizerIds.map(id => ({
        userId: id,
        orgId: c.org.id,
        audience: 'organizer' as const,
        category: 'payments' as const,
        template: 'payment.pending',
        params: { player: c.player, amount: c.amount, what: c.what, method: c.payment.method },
        action: { kind: 'payment.pending', paymentId: c.payment.id },
        // Платёж ждёт решения — всегда в бот
        telegram: true,
      }));
    },
    // Подтверждение оплаты тренировки — только в ленту Mini App, без сообщения в бот: записавшегося игрока не дёргаем
    // (решение продукта 22.10.2026). Абонемент — сообщение остаётся: после него абонемент активен.
    PaymentConfirmed: async (tx, p) => this.playerPayment(tx, p.paymentId, 'payment.confirmed', c => c.payment.purpose !== 'booking'),
    // Онлайн-оплата не прошла (bePaid) — другой текст, чем «организатор не подтвердил»
    PaymentRejected: async (tx, p) => this.playerPayment(tx, p.paymentId, (c: { payment: { method: string; providerRef: string | null } }) => (c.payment.method === 'card' || (c.payment.method === 'erip' && c.payment.providerRef) ? 'payment.failed' : 'payment.rejected')),
    PaymentRefunded: async (tx, p) => this.playerPayment(tx, p.paymentId, 'payment.refunded'),
    SubscriptionExpiring: async (tx, p) => {
      const c = await this.subscriptionContext(tx, p.subscriptionId);
      if (c.sub.status !== 'active') return [];
      const until = c.sub.expiresAt ? new Intl.DateTimeFormat('ru-RU', { timeZone: c.org.timezone, day: 'numeric', month: 'long' }).format(c.sub.expiresAt) : '';
      return [
        {
          userId: c.sub.userId,
          orgId: c.org.id,
          audience: 'player',
          category: 'subscriptions',
          template: 'subscription.expiring',
          params: { reason: p.reason, name: c.sub.name, org: c.org.name, until, left: c.sub.sessionsLeft },
          action: { kind: 'open.club', slug: c.org.slug },
          // «Осталась одна тренировка» группа может выключить (вкладка «Уведомления»); по сроку — всегда
          telegram: p.reason === 'sessions' ? c.notify.subLastSession : true,
        },
      ];
    },
    DebtReminder: async (tx, p) => {
      const [b] = await tx.select({ booking: bookings, ev: events }).from(bookings).innerJoin(events, eq(events.id, bookings.eventId)).where(eq(bookings.id, p.bookingId));
      if (!b) return [];
      const due = b.booking.amountKop - (await paidForBooking(tx, b.booking.id));
      if (due <= 0 || b.booking.payStatus !== 'pending') return [];
      const c = await this.orgContext(tx, b.ev.orgId);
      return [
        {
          userId: b.booking.userId,
          orgId: c.org.id,
          audience: 'player' as const,
          category: 'payments' as const,
          template: 'booking.debt',
          params: { event: b.ev.title, when: formatLocal(b.ev.startsAt, c.org.timezone), org: c.org.name, amount: formatMoney(due, c.org.currency) },
          action: { kind: 'open.club', slug: c.org.slug, eventId: b.ev.id },
          // Группа может выключить напоминание о долге (вкладка «Уведомления»); в ленте остаётся
          telegram: c.notify.debtReminder,
        },
      ];
    },
    SubscriptionActivated: async (tx, p) => {
      const c = await this.subscriptionContext(tx, p.subscriptionId);
      if (c.sub.status !== 'active') return [];
      const until = c.sub.expiresAt ? new Intl.DateTimeFormat('ru-RU', { timeZone: c.org.timezone, day: 'numeric', month: 'long' }).format(c.sub.expiresAt) : '';
      return [
        {
          userId: c.sub.userId,
          orgId: c.org.id,
          audience: 'player',
          category: 'subscriptions',
          template: 'subscription.activated',
          params: { name: c.sub.name, org: c.org.name, until, left: c.sub.sessionsLeft },
          action: { kind: 'open.club', slug: c.org.slug },
          telegram: true,
        },
      ];
    },
    SubscriptionExpired: async (tx, p) => {
      const c = await this.subscriptionContext(tx, p.subscriptionId);
      return [{ userId: c.sub.userId, orgId: c.org.id, audience: 'player', category: 'subscriptions', template: 'subscription.expired', params: { name: c.sub.name, org: c.org.name }, telegram: true }];
    },
    CreditsLow: async (tx, p) => {
      // Биллинг выключен — credits не продаём, напоминать пополнить нечего
      if (!this.config.BILLING_ENABLED) return [];
      const c = await this.orgContext(tx, p.orgId);
      return this.toStaff(c, 'credits.low', { org: c.org.name, balance: p.balance }, c.telegram);
    },
    SeriesDrafted: async (tx, p) => {
      const c = await this.orgContext(tx, p.orgId);
      return this.toStaff(c, 'series.drafted', { org: c.org.name, count: p.count }, true);
    },
    TrialRequested: async (tx, p) => {
      const c = await this.orgContext(tx, p.orgId);
      return (await this.adminIds(tx)).map(id => ({
        userId: id,
        orgId: c.org.id,
        audience: 'organizer' as const,
        category: 'billing' as const,
        template: 'trial.requested',
        params: { org: c.org.name, city: c.org.city },
        action: { kind: 'admin.trial', orgId: c.org.id },
        telegram: true,
      }));
    },
    ClubReported: async (tx, p) => {
      const c = await this.orgContext(tx, p.orgId);
      return (await this.adminIds(tx)).map(id => ({
        userId: id,
        orgId: c.org.id,
        audience: 'organizer' as const,
        category: 'members' as const,
        template: 'club.reported',
        params: { org: c.org.name, city: c.org.city, reason: REPORT_REASON_LABEL[p.reason] ?? p.reason },
        telegram: true,
      }));
    },
    SupportWaiting: async (tx, p) => {
      const [u] = await tx.select().from(users).where(eq(users.id, p.userId));
      const [m] = await tx
        .select({ text: supportMessages.text, attachment: supportMessages.attachment })
        .from(supportMessages)
        .where(and(eq(supportMessages.threadId, p.threadId), eq(supportMessages.kind, 'user')))
        .orderBy(desc(supportMessages.createdAt))
        .limit(1);
      if (!u) return [];
      const preview = (m?.text || (m?.attachment ? '📎 вложение' : '')).slice(0, 200);
      // Админ, написавший сам себе, уведомление не получает
      return (await this.adminIds(tx))
        .filter(id => id !== p.userId)
        .map(id => ({
          userId: id,
          orgId: null,
          audience: 'organizer' as const,
          category: 'members' as const,
          template: 'support.waiting',
          params: { name: fullName(u), username: u.tgUsername, preview },
          action: { kind: 'admin.support', threadId: p.threadId },
          telegram: true,
        }));
    },
    TrialApproved: async (tx, p) => {
      const c = await this.orgContext(tx, p.orgId);
      const until = new Intl.DateTimeFormat('ru-RU', { timeZone: c.org.timezone, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(p.until)).replace(/\s*г\.$/, '');
      return this.toStaff(c, 'trial.approved', { org: c.org.name, until }, true);
    },
    TrialDeclined: async (tx, p) => {
      const c = await this.orgContext(tx, p.orgId);
      return this.toStaff(c, 'trial.declined', { org: c.org.name }, true);
    },
    TrialEnded: async (tx, p) => {
      const c = await this.orgContext(tx, p.orgId);
      return this.toStaff(c, 'trial.ended', { org: c.org.name, bonus: p.bonus }, true);
    },
    CreditsPurchaseRequested: async (tx, p) => {
      const [pur] = await tx.select().from(creditPurchases).where(eq(creditPurchases.id, p.purchaseId));
      const c = await this.orgContext(tx, pur.orgId);
      return (await this.adminIds(tx)).map(id => ({
        userId: id,
        orgId: c.org.id,
        audience: 'organizer' as const,
        category: 'billing' as const,
        template: 'credits.purchase_requested',
        params: { org: c.org.name, invoice: pur.invoiceNumber, credits: pur.credits, amount: formatMoney(pur.priceKop, pur.currency) },
        action: { kind: 'admin.purchase', purchaseId: pur.id },
        telegram: true,
      }));
    },
    CreditsPurchased: async (tx, p) => {
      const [pur] = await tx.select().from(creditPurchases).where(eq(creditPurchases.id, p.purchaseId));
      const c = await this.orgContext(tx, pur.orgId);
      return this.toStaff(c, 'credits.purchased', { org: c.org.name, invoice: pur.invoiceNumber, credits: pur.credits }, true);
    },
    ExportReady: async (tx, p) => {
      const [j] = await tx.select().from(exportJobs).where(eq(exportJobs.id, p.exportId));
      return [
        {
          userId: j.requestedBy,
          orgId: j.orgId,
          audience: 'organizer',
          category: 'reports',
          template: 'export.ready',
          params: { file: j.fileName, rows: j.rows },
          action: { kind: 'export.download', exportId: j.id },
          telegram: true,
        },
      ];
    },
    EventFinished: async (tx, p) => {
      const c = await this.eventContext(tx, p.eventId);
      const [r] = await tx
        .select({
          taken: sql<number>`coalesce(sum(${bookings.seats}), 0)::int`,
          paid: sql<number>`coalesce(sum(${bookings.seats}) filter (where ${bookings.payStatus} in ('paid', 'subscription')), 0)::int`,
          unpaid: sql<number>`coalesce(sum(${bookings.seats}) filter (where ${bookings.payStatus} = 'pending'), 0)::int`,
          debt: sql<number>`coalesce(sum(${bookings.amountKop}) filter (where ${bookings.payStatus} = 'pending'), 0)::int`,
        })
        .from(bookings)
        .where(and(eq(bookings.eventId, p.eventId), inArray(bookings.status, ['active', 'attended', 'no_show'])));
      return c.organizerIds.map(id => ({
        userId: id,
        orgId: c.org.id,
        audience: 'organizer' as const,
        category: 'reports' as const,
        template: 'event.summary',
        params: { event: c.ev.title, when: c.when, taken: r.taken, capacity: c.ev.capacity, paid: r.paid, unpaid: r.unpaid, debt: formatMoney(r.debt, c.org.currency) },
        action: { kind: 'event.open', eventId: c.ev.id },
        telegram: c.telegram && c.notify.eventSummary,
      }));
    },
    WeeklyReport: async (tx, p) => {
      const c = await this.orgContext(tx, p.orgId);
      const from = new Date(p.weekFrom);
      const to = new Date(p.weekTo);
      const [ev] = await tx
        .select({
          events: sql<number>`count(*)::int`,
          capacity: sql<number>`coalesce(sum(${events.capacity}), 0)::int`,
          taken: sql<number>`coalesce(sum(${events.seatsTaken}), 0)::int`,
        })
        .from(events)
        .where(and(eq(events.orgId, p.orgId), inArray(events.status, ['open', 'closed', 'finished']), gte(events.startsAt, from), lt(events.startsAt, to)));
      const [bk] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(bookings)
        .innerJoin(events, eq(events.id, bookings.eventId))
        .where(and(eq(events.orgId, p.orgId), inArray(bookings.status, ['active', 'attended', 'no_show']), gte(events.startsAt, from), lt(events.startsAt, to)));
      const [cash] = await tx
        .select({
          income: sql<number>`coalesce(sum(${ledgerEntries.amountKop}) filter (where ${ledgerEntries.kind} = 'income'), 0)::int`,
          expense: sql<number>`coalesce(sum(${ledgerEntries.amountKop}) filter (where ${ledgerEntries.kind} = 'expense'), 0)::int`,
        })
        .from(ledgerEntries)
        .where(and(eq(ledgerEntries.orgId, p.orgId), gte(ledgerEntries.occurredAt, from), lt(ledgerEntries.occurredAt, to)));
      const fmt = (d: Date) => new Intl.DateTimeFormat('ru-RU', { timeZone: c.org.timezone, day: 'numeric', month: 'short' }).format(d).replace('.', '');
      const net = cash.income - cash.expense;
      return this.toStaff(
        c,
        'report.weekly',
        {
          org: c.org.name,
          range: `${fmt(from)} – ${fmt(new Date(to.getTime() - 1))}`,
          events: ev.events,
          bookings: bk.n,
          fill: ev.capacity ? Math.round((ev.taken / ev.capacity) * 100) : 0,
          income: formatMoney(cash.income, c.org.currency),
          expense: formatMoney(cash.expense, c.org.currency),
          net: formatMoney(net, c.org.currency),
        },
        c.telegram && c.notify.weeklyReport,
      ).map(n => ({ ...n, category: 'reports' as const }));
    },
  };

  /** Владелец и организаторы группы. */
  private toStaff(c: { org: { id: string }; organizerIds: string[] }, template: string, params: Record<string, string | number>, telegram: boolean): NewNotification[] {
    return c.organizerIds.map(id => ({ userId: id, orgId: c.org.id, audience: 'organizer' as const, category: 'billing' as const, template, params, telegram }));
  }

  private async adminIds(tx: Tx) {
    return (await tx.select({ id: users.id }).from(users).where(and(eq(users.isAdmin, true), sql`${users.blockedAt} is null`))).map(r => r.id);
  }

  private async playerPayment(
    tx: Tx,
    paymentId: string,
    template: string | ((c: { payment: { method: string; providerRef: string | null } }) => string),
    telegram: (c: { payment: { purpose: string } }) => boolean = () => true,
  ): Promise<NewNotification[]> {
    const c = await this.paymentContext(tx, paymentId);
    return [
      {
        userId: c.payment.userId,
        orgId: c.org.id,
        audience: 'player',
        category: 'payments',
        template: typeof template === 'function' ? template(c) : template,
        params: { amount: c.amount, what: c.what, purpose: c.payment.purpose, reason: c.payment.rejectReason, method: c.payment.method, queued: c.subStatus === 'queued' ? 1 : 0 },
        telegram: telegram(c),
      },
    ];
  }

  private async paymentContext(tx: Tx, paymentId: string) {
    const [row] = await tx
      .select({ payment: payments, player: { firstName: users.firstName, lastName: users.lastName }, ev: { title: events.title, startsAt: events.startsAt }, sub: subscriptions.name, subStatus: subscriptions.status })
      .from(payments)
      .innerJoin(users, eq(users.id, payments.userId))
      .leftJoin(bookings, eq(bookings.id, payments.bookingId))
      .leftJoin(events, eq(events.id, bookings.eventId))
      .leftJoin(subscriptions, eq(subscriptions.id, payments.subscriptionId))
      .where(eq(payments.id, paymentId));
    if (!row) throw new Error(`payment ${paymentId} not found`);
    const base = await this.orgContext(tx, row.payment.orgId);
    const what = row.ev?.title ? `${row.ev.title}, ${formatLocal(row.ev.startsAt!, base.org.timezone)}` : row.sub ? `абонемент «${row.sub}»` : 'оплата';
    return { ...base, payment: row.payment, player: fullName(row.player), what, subStatus: row.subStatus, amount: formatMoney(row.payment.amountKop, base.org.currency) };
  }

  private async subscriptionContext(tx: Tx, subscriptionId: string) {
    const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.id, subscriptionId));
    if (!sub) throw new Error(`subscription ${subscriptionId} not found`);
    return { sub, ...(await this.orgContext(tx, sub.orgId)) };
  }

  private async eventContext(tx: Tx, eventId: string) {
    const [row] = await tx
      .select({ ev: events, venue: venues.name })
      .from(events)
      .leftJoin(venues, eq(venues.id, events.venueId))
      .where(eq(events.id, eventId));
    if (!row) throw new Error(`event ${eventId} not found`);
    const base = await this.orgContext(tx, row.ev.orgId);
    const booked = await tx
      .select({ id: bookings.id, userId: bookings.userId, seats: bookings.seats })
      .from(bookings)
      .where(and(eq(bookings.eventId, eventId), inArray(bookings.status, [...HELD_BOOKING_STATUSES])));
    return { ...base, ev: row.ev, venue: row.venue, booked, when: formatLocal(row.ev.startsAt, base.org.timezone) };
  }

  /** Один проход: до `batch` событий. Возвращает число обработанных. */
  async tick(batch = 50): Promise<number> {
    const toSend: string[] = [];
    const done = await this.db.transaction(async tx => {
      const rows = await tx
        .select()
        .from(outbox)
        .where(and(isNull(outbox.publishedAt), lt(outbox.attempts, MAX_ATTEMPTS)))
        .orderBy(asc(outbox.createdAt))
        .limit(batch)
        .for('update', { skipLocked: true });
      for (const row of rows) {
        try {
          // Ошибка одного события не откатывает остальные
          await tx.transaction(async sp => {
            const handler = this.handlers[row.type as DomainEventType] as Handler<DomainEventType> | undefined;
            const items = handler ? await handler(sp, row.payload as never) : [];
            toSend.push(...(await this.notifications.create(sp, items)));
            await sp.update(outbox).set({ publishedAt: new Date(), attempts: sql`${outbox.attempts} + 1` }).where(eq(outbox.id, row.id));
          });
        } catch (e) {
          this.log.error(`event ${row.type} ${row.id} failed: ${String(e)}`);
          await tx.update(outbox).set({ attempts: sql`${outbox.attempts} + 1`, lastError: String(e).slice(0, 1000) }).where(eq(outbox.id, row.id));
        }
      }
      return rows.length;
    });
    if (toSend.length) await this.notifications.enqueue(toSend);
    return done;
  }

  private async context(tx: Tx, orgId: string, userId: string) {
    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user) throw new Error(`user ${userId} not found`);
    return { user, ...(await this.orgContext(tx, orgId)) };
  }

  private async orgContext(tx: Tx, orgId: string) {
    const [org] = await tx.select().from(organizations).where(eq(organizations.id, orgId));
    if (!org) throw new Error(`org ${orgId} not found`);
    const staff = await tx
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(and(eq(memberships.orgId, orgId), eq(memberships.status, 'active'), sql`${memberships.role} in ('owner', 'organizer')`));
    const settings = orgSettingsOf(org.settings);
    return { org, organizerIds: staff.map(s => s.userId), telegram: settings.notifyOrganizers.telegram, notify: settings.notify };
  }
}

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(' ');

const WEEKDAY_SHORT = ['', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
/** ISO-дни недели → «по пн и ср» / «по пн, ср и пт». */
const weekdaysLabel = (days: number[]) => {
  const w = days.map(d => WEEKDAY_SHORT[d]);
  return `по ${w.length > 1 ? `${w.slice(0, -1).join(', ')} и ${w[w.length - 1]}` : w[0]}`;
};
