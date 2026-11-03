import 'reflect-metadata';
import { Logger as NestLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Worker } from 'bullmq';
import { Logger } from 'nestjs-pino';
import { WorkerModule } from './app.module';
import { CONFIG, loadConfig, type AppConfig } from './config/config';
import { NotificationsService } from './modules/notifications/notifications.service';
import { OutboxProcessor } from './modules/outbox/outbox.processor';
import { ExportsService } from './modules/reports/exports.service';
import { SchedulerService } from './modules/scheduler/scheduler.service';
import { QUEUES, redisConnection } from './modules/queue/queue.service';
import { initSentry } from './shared/sentry';

/* Воркер: тот же код, другой entrypoint — обработчики очередей и периодические задачи.
   Бизнес-логику вызывает через сервисы модулей. */
async function main() {
  const config = loadConfig();
  initSentry(config, 'worker');
  const app = await NestFactory.createApplicationContext(WorkerModule.forRoot(config), { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  const log = new NestLogger('Worker');
  const cfg = app.get<AppConfig>(CONFIG);

  const notifications = app.get(NotificationsService);
  const sender = new Worker(QUEUES.notificationsSend, async job => notifications.deliver(job.data.notificationId), {
    connection: redisConnection(cfg.REDIS_URL),
    concurrency: 5,
    // Лимит Telegram ~30 msg/s на бота — держим запас
    limiter: { max: 25, duration: 1000 },
  });
  sender.on('failed', (job, err) => log.warn(`notifications-send ${job?.id} failed: ${err.message}`));

  // Выгрузки отчётов (CSV / XLSX) — по одной, файлы бывают большими
  const exports = app.get(ExportsService);
  const exporter = new Worker(QUEUES.exportsBuild, async job => exports.build(job.data.exportId), { connection: redisConnection(cfg.REDIS_URL), concurrency: 1 });
  exporter.on('failed', (job, err) => log.warn(`exports-build ${job?.id} failed: ${err.message}`));

  // Outbox: опрос раз в секунду; есть ещё — сразу следующий проход
  const outbox = app.get(OutboxProcessor);
  let stopped = false;
  const loop = async () => {
    while (!stopped) {
      try {
        const n = await outbox.tick();
        if (n === 0) await new Promise(r => setTimeout(r, 1000));
      } catch (e) {
        log.error(`outbox tick: ${String(e)}`);
        await new Promise(r => setTimeout(r, 5000));
      }
    }
  };
  void loop();

  // Планировщик: напоминания, окна листа ожидания (30 мин), завершение событий, серии — раз в 30 с
  const scheduler = app.get(SchedulerService);
  const schedule = async () => {
    try {
      await scheduler.tick();
    } catch (e) {
      log.error(`scheduler: ${String(e)}`);
    }
  };
  const timer = setInterval(() => void schedule(), 30_000);
  void schedule();

  const shutdown = async () => {
    stopped = true;
    clearInterval(timer);
    await sender.close();
    await exporter.close();
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  log.log('worker started');
}

void main();
