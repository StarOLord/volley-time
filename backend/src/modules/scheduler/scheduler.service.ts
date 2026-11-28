import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, gte, inArray, isNotNull, isNull, lt, lte, ne, notExists, sql } from 'drizzle-orm';
import { DB, type Db } from '../../db/db';
import { bookings, events, organizations, payments, reportRuns, subscriptions } from '../../db/schema';
import { emit } from '../../shared/outbox';
import { addDays, isoWeekday, localDate, MIN, zonedToUtc } from '../../shared/time';
import { BillingService } from '../billing/billing.service';
import { BookingsService } from '../bookings/bookings.service';
import { EventsService } from '../events/events.service';
import { DEBT_REMIND_MS, DEBT_REMIND_WINDOW_MS, expireSubscriptions, paidForBooking } from '../money/money.ops';
import { PlansService } from '../money/plans.service';
import { OnlineService } from '../online/online.service';

/** Сверка онлайн-платежей с провайдером — не чаще раза в 10 минут. */
const RECONCILE_EVERY_MS = 10 * 60_000;

/* Периодические задачи воркера (BACKEND_PLAN §3): напоминания, окна листа ожидания,
   завершение прошедших событий, серии. Идемпотентны — безопасно запускать часто и в нескольких воркерах. */
@Injectable()
export class SchedulerService {
  private readonly log = new Logger('Scheduler');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly bookings: BookingsService,
    private readonly events: EventsService,
    private readonly plans: PlansService,
    private readonly billing: BillingService,
    private readonly online: OnlineService,
  ) {}

  private lastReconcile = 0;

  async tick(now = new Date()) {
    const expired = await this.bookings.expireOffers(now);
    const reminders = await this.reminders(now);
    const finished = await this.events.finishPast(now);
    const materialized = await this.events.extendSeries(now);
    // Абонементы: «скоро закончится» за 3 дня, истечение по сроку
    const subsExpiring = await this.plans.expiringByDate(now);
    // Напоминания игрокам (27.11.2026): осталась одна тренировка в абонементе; долг за начавшуюся тренировку
    const lastSession = await this.lastSessionReminders(now);
    const debts = await this.debtReminders(now);
    const subsExpired = await this.db.transaction(tx => expireSubscriptions(tx, now));
    // Бесплатный период закончился → обычная модель + бонус (до дописывания серий, чтобы они уже платили)
    const trialsEnded = await this.billing.endTrials(now);
    let reconciled = 0;
    if (now.getTime() - this.lastReconcile >= RECONCILE_EVERY_MS) {
      this.lastReconcile = now.getTime();
      reconciled = await this.online.reconcile(now);
    }
    const weekly = await this.weeklyReports(now);
    const r = { expired, reminders, finished, materialized, subsExpiring, lastSession, debts, subsExpired, trialsEnded, reconciled, weekly };
    if (Object.values(r).some(Boolean)) this.log.log(JSON.stringify(r));
    return r;
  }

  /** Еженедельный отчёт: в понедельник после 9:00 по поясу группы — за прошлую неделю, один раз
      (report_runs). Только группам, у которых на той неделе были события. */
  async weeklyReports(now = new Date()): Promise<number> {
    const orgs = await this.db
      .select({ id: organizations.id, tz: organizations.timezone })
      .from(organizations)
      .where(and(isNull(organizations.archivedAt), isNull(organizations.blockedAt)));
    let sent = 0;
    for (const o of orgs) {
      const today = localDate(now, o.tz);
      const monday = addDays(today, 1 - isoWeekday(today));
      if (now < zonedToUtc(monday, '09:00', o.tz)) continue;
      const prevMonday = addDays(monday, -7);
      const from = zonedToUtc(prevMonday, '00:00', o.tz);
      const to = zonedToUtc(monday, '00:00', o.tz);
      const had = await this.db.$count(events, and(eq(events.orgId, o.id), inArray(events.status, ['open', 'closed', 'finished']), gte(events.startsAt, from), lt(events.startsAt, to)));
      if (!had) continue;
      sent += await this.db.transaction(async tx => {
        const [run] = await tx.insert(reportRuns).values({ orgId: o.id, kind: 'weekly', periodKey: prevMonday }).onConflictDoNothing().returning();
        if (!run) return 0;
        await emit(tx, 'WeeklyReport', { orgId: o.id, weekFrom: from.toISOString(), weekTo: to.toISOString() });
        return 1;
      });
    }
    return sent;
  }

  /** «Осталась одна тренировка»: списание предпоследней сессии ставит sessionsRemindAt = +2 ч. Пришло время —
      отметить (один раз) и, если сессия всё ещё одна, абонемент действует и следующего (в очереди) нет, — опубликовать
      SubscriptionExpiring { reason: 'sessions' }. В бот — если группа не выключила (notify.subLastSession). */
  async lastSessionReminders(now = new Date()): Promise<number> {
    return this.db.transaction(async tx => {
      const due = await tx
        .update(subscriptions)
        .set({ sessionsRemindAt: null, expiringNotifiedAt: sql`case when ${subscriptions.sessionsLeft} = 1 then ${now.toISOString()}::timestamptz else ${subscriptions.expiringNotifiedAt} end` })
        .where(and(isNotNull(subscriptions.sessionsRemindAt), lte(subscriptions.sessionsRemindAt, now)))
        .returning({ id: subscriptions.id, orgId: subscriptions.orgId, userId: subscriptions.userId, status: subscriptions.status, left: subscriptions.sessionsLeft });
      let sent = 0;
      for (const s of due) {
        if (s.status !== 'active' || s.left !== 1) continue;
        const queued = await tx.$count(subscriptions, and(eq(subscriptions.orgId, s.orgId), eq(subscriptions.userId, s.userId), eq(subscriptions.status, 'queued')));
        if (queued) continue;
        await emit(tx, 'SubscriptionExpiring', { subscriptionId: s.id, reason: 'sessions' });
        sent++;
      }
      return sent;
    });
  }

  /** Долг: запись на тренировку, которая началась больше суток назад (но не раньше недели), не оплачена и игрок не
      отметил оплату — напомнить один раз (debtRemindedAt). Отмечаем и при нулевом долге — проверка уже не нужна.
      В бот — если группа не выключила (notify.debtReminder). */
  async debtReminders(now = new Date()): Promise<number> {
    return this.db.transaction(async tx => {
      const candidates = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .innerJoin(events, eq(events.id, bookings.eventId))
        .where(
          and(
            isNull(bookings.debtRemindedAt),
            inArray(bookings.status, ['active', 'attended', 'no_show']),
            eq(bookings.payStatus, 'pending'),
            gt(bookings.amountKop, 0),
            ne(events.status, 'cancelled'),
            lte(events.startsAt, new Date(now.getTime() - DEBT_REMIND_MS)),
            gt(events.startsAt, new Date(now.getTime() - DEBT_REMIND_WINDOW_MS)),
            notExists(tx.select({ id: payments.id }).from(payments).where(and(eq(payments.bookingId, bookings.id), inArray(payments.status, ['pending', 'created'])))),
          ),
        )
        .for('update', { of: bookings, skipLocked: true });
      let sent = 0;
      for (const { id } of candidates) {
        await tx.update(bookings).set({ debtRemindedAt: now }).where(eq(bookings.id, id));
        const [b] = await tx.select({ amountKop: bookings.amountKop }).from(bookings).where(eq(bookings.id, id));
        if (!b || b.amountKop - (await paidForBooking(tx, id)) <= 0) continue;
        await emit(tx, 'DebtReminder', { bookingId: id });
        sent++;
      }
      return sent;
    });
  }

  /** Напоминания: два прохода — за 2 ч и за 1 ч (кому какое — решает раздача по выбору игрока, 25.11.2026).
      Отметить события, которым пора, и опубликовать EventReminder — в одной транзакции: повторный запуск не задвоит
      (reminder2hAt / reminder1hAt уже стоят). Напоминание за 24 ч не отправляется (решение 04.11.2026). */
  async reminders(now = new Date()): Promise<number> {
    return (await this.reminderPass(now, '2h')) + (await this.reminderPass(now, '1h'));
  }

  private reminderPass(now: Date, kind: '2h' | '1h'): Promise<number> {
    const col = kind === '2h' ? events.reminder2hAt : events.reminder1hAt;
    const set = kind === '2h' ? { reminder2hAt: now } : { reminder1hAt: now };
    return this.db.transaction(async tx => {
      const due = await tx
        .update(events)
        .set(set)
        .where(
          and(
            inArray(events.status, ['open', 'closed']),
            isNull(col),
            lte(events.startsAt, new Date(now.getTime() + (kind === '2h' ? 120 : 60) * MIN)),
            gt(events.startsAt, now),
            gt(events.seatsTaken, 0),
          ),
        )
        .returning({ id: events.id });
      for (const { id } of due) await emit(tx, 'EventReminder', { eventId: id, kind });
      return due.length;
    });
  }
}
