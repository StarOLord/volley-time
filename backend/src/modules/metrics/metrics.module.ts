import { Controller, Get, Headers, Inject, Module, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import type { FastifyReply } from 'fastify';
import { Gauge } from 'prom-client';
import { timingSafeEqual } from 'node:crypto';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { events, notificationDeliveries, outbox, payments } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { Public } from '../auth/auth.decorators';
import { QUEUES, QueueService } from '../queue/queue.service';
import { registry } from './metrics';

const gauge = (name: string, help: string) => new Gauge({ name, help, registers: [registry] });

/* Бизнес-метрики для алертов (backend/infra/alerts.yml): хвост outbox, очередь уведомлений,
   упавшие доставки, онлайн-платежи без результата, пропущенные напоминания. */
const g = {
  outboxBacklog: gauge('volley_outbox_backlog', 'Неопубликованные доменные события'),
  outboxOldestSec: gauge('volley_outbox_oldest_seconds', 'Возраст самого старого неопубликованного события'),
  outboxStuck: gauge('volley_outbox_failed', 'События, упавшие 10 раз (не будут повторены)'),
  notifyWaiting: gauge('volley_notifications_queue_waiting', 'Задачи доставки в бот, ждущие отправки'),
  deliveriesFailed: gauge('volley_notification_deliveries_failed_1h', 'Упавшие доставки в бот за час'),
  paymentsStale: gauge('volley_online_payments_stale', 'Онлайн-платежи без результата дольше 1 часа'),
  remindersMissed: gauge('volley_reminders_missed', 'События через < 1 ч с записями, но без напоминания за 2 ч'),
};

@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly queues: QueueService,
  ) {}

  @Public()
  @Get()
  async metrics(@Headers('authorization') auth: string | undefined, @Res() reply: FastifyReply) {
    if (this.config.METRICS_TOKEN) {
      const a = Buffer.from(auth ?? '');
      const b = Buffer.from(`Bearer ${this.config.METRICS_TOKEN}`);
      if (a.length !== b.length || !timingSafeEqual(a, b)) throw Errors.unauthorized();
    }
    const now = new Date();
    const [ob] = await this.db
      .select({
        n: sql<number>`count(*) filter (where ${outbox.attempts} < 10)::int`,
        failed: sql<number>`count(*) filter (where ${outbox.attempts} >= 10)::int`,
        oldest: sql<number>`coalesce(extract(epoch from now() - min(${outbox.createdAt}) filter (where ${outbox.attempts} < 10)), 0)::int`,
      })
      .from(outbox)
      .where(isNull(outbox.publishedAt));
    g.outboxBacklog.set(ob.n);
    g.outboxStuck.set(ob.failed);
    g.outboxOldestSec.set(ob.oldest);
    g.deliveriesFailed.set(await this.db.$count(notificationDeliveries, and(eq(notificationDeliveries.status, 'failed'), gt(notificationDeliveries.createdAt, new Date(now.getTime() - 3600_000)))));
    g.paymentsStale.set(await this.db.$count(payments, and(eq(payments.status, 'created'), lte(payments.createdAt, new Date(now.getTime() - 3600_000)), sql`${payments.method} in ('card', 'erip')`)));
    g.remindersMissed.set(
      await this.db.$count(
        events,
        and(sql`${events.status} in ('open', 'closed')`, gt(events.seatsTaken, 0), isNull(events.reminder2hAt), gt(events.startsAt, now), lte(events.startsAt, new Date(now.getTime() + 3600_000))),
      ),
    );
    g.notifyWaiting.set(await this.queues.queue(QUEUES.notificationsSend).getWaitingCount().catch(() => -1));
    void reply.header('Content-Type', registry.contentType).send(await registry.metrics());
  }
}

@Module({ controllers: [MetricsController] })
export class MetricsModule {}
