import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, gt, gte, inArray, isNull, lt, lte } from 'drizzle-orm';
import { DB, type Db } from '../../db/db';
import { events, organizations, reportRuns } from '../../db/schema';
import { emit } from '../../shared/outbox';
import { addDays, isoWeekday, localDate, MIN, zonedToUtc } from '../../shared/time';
import { BillingService } from '../billing/billing.service';
import { BookingsService } from '../bookings/bookings.service';
import { EventsService } from '../events/events.service';
import { expireSubscriptions } from '../money/money.ops';
import { PlansService } from '../money/plans.service';
import { OnlineService } from '../online/online.service';

/** Сверка онлайн-платежей с провайдером — не чаще раза в 10 минут. */
const RECONCILE_EVERY_MS = 10 * 60_000;

/** Не слать «за 24 ч», если до начала уже меньше этого — придёт «за 2 ч». */
const REMINDER_24H_MIN_LEFT = 3 * 60;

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
    const reminders = (await this.reminders('24h', now)) + (await this.reminders('2h', now));
    const finished = await this.events.finishPast(now);
    const materialized = await this.events.extendSeries(now);
    // Абонементы: «скоро закончится» за 3 дня, истечение по сроку
    const subsExpiring = await this.plans.expiringByDate(now);
    const subsExpired = await this.db.transaction(tx => expireSubscriptions(tx, now));
    // Бесплатный период закончился → обычная модель + бонус (до дописывания серий, чтобы они уже платили)
    const trialsEnded = await this.billing.endTrials(now);
    let reconciled = 0;
    if (now.getTime() - this.lastReconcile >= RECONCILE_EVERY_MS) {
      this.lastReconcile = now.getTime();
      reconciled = await this.online.reconcile(now);
    }
    const weekly = await this.weeklyReports(now);
    const r = { expired, reminders, finished, materialized, subsExpiring, subsExpired, trialsEnded, reconciled, weekly };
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

  /** Отметить события, которым пора напоминание, и опубликовать EventReminder — в одной транзакции:
      повторный запуск не задвоит (reminderXAt уже стоит). */
  async reminders(kind: '24h' | '2h', now = new Date()): Promise<number> {
    const col = kind === '24h' ? events.reminder24hAt : events.reminder2hAt;
    const ahead = kind === '24h' ? 24 * 60 : 2 * 60;
    const minLeft = kind === '24h' ? REMINDER_24H_MIN_LEFT : 0;
    return this.db.transaction(async tx => {
      const due = await tx
        .update(events)
        .set(kind === '24h' ? { reminder24hAt: now } : { reminder2hAt: now })
        .where(
          and(
            inArray(events.status, ['open', 'closed']),
            isNull(col),
            lte(events.startsAt, new Date(now.getTime() + ahead * MIN)),
            gt(events.startsAt, new Date(now.getTime() + minLeft * MIN)),
            gt(events.seatsTaken, 0),
          ),
        )
        .returning({ id: events.id });
      for (const { id } of due) await emit(tx, 'EventReminder', { eventId: id, kind });
      return due.length;
    });
  }
}
