import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ZodValidationPipe } from 'nestjs-zod';
import { randomUUID } from 'node:crypto';
import { CONFIG, loadConfig, type AppConfig } from './config/config';
import { DbModule } from './db/db.module';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { BotModule } from './modules/bot/bot.module';
import { EventsModule } from './modules/events/events.module';
import { SchedulerModule } from './modules/scheduler/scheduler.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { HealthModule } from './modules/health/health.module';
import { MembersModule } from './modules/members/members.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { MoneyModule } from './modules/money/money.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OnlineCoreModule } from './modules/online/gateway.service';
import { OnlineModule } from './modules/online/online.module';
import { OrgsModule } from './modules/orgs/orgs.module';
import { OutboxModule } from './modules/outbox/outbox.module';
import { QueueModule } from './modules/queue/queue.service';
import { ReportsModule } from './modules/reports/reports.module';
import { SupportModule } from './modules/support/support.module';
import { VenuesModule } from './modules/venues/venues.module';
import { CoachesModule } from './modules/coaches/coaches.module';
import { ChangelogModule } from './modules/changelog/changelog.module';
import { ErrorFilter } from './shared/errors';
import { IdempotencyInterceptor } from './shared/idempotency';

@Global()
@Module({})
class ConfigModule {
  static forRoot(config: AppConfig): DynamicModule {
    return { module: ConfigModule, providers: [{ provide: CONFIG, useValue: config }], exports: [CONFIG] };
  }
}

/** Общее ядро для api, worker и bot: конфиг, логи, БД, очереди. */
export function coreImports(config: AppConfig) {
  return [
    ConfigModule.forRoot(config),
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.LOG_LEVEL,
        // Correlation id: из заголовка или новый; уходит в логи и дальше в задачи очереди
        genReqId: req => (req.headers['x-request-id'] as string) || randomUUID(),
        redact: ['req.headers.authorization', 'req.headers.cookie'],
        transport: config.isProd || config.NODE_ENV === 'test' ? undefined : { target: 'pino-pretty', options: { singleLine: true } },
        autoLogging: config.NODE_ENV !== 'test',
      },
    }),
    DbModule,
    QueueModule,
    OnlineCoreModule,
  ];
}

@Module({})
export class ApiModule {
  static forRoot(config: AppConfig = loadConfig()): DynamicModule {
    return {
      module: ApiModule,
      imports: [
        ...coreImports(config),
        AuthModule,
        OrgsModule,
        MembersModule,
        CatalogModule,
        VenuesModule,
        CoachesModule,
        EventsModule,
        BookingsModule,
        MoneyModule,
        BillingModule,
        OnlineModule,
        ReportsModule,
        ModerationModule,
        SupportModule,
        NotificationsModule,
        ChangelogModule,
        HealthModule,
        MetricsModule,
      ],
      providers: [
        { provide: APP_PIPE, useClass: ZodValidationPipe },
        { provide: APP_FILTER, useClass: ErrorFilter },
        { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
      ],
    };
  }
}

@Module({})
export class WorkerModule {
  static forRoot(config: AppConfig = loadConfig()): DynamicModule {
    return { module: WorkerModule, imports: [...coreImports(config), NotificationsModule, OutboxModule, SchedulerModule, ReportsModule] };
  }
}

@Module({})
export class BotAppModule {
  static forRoot(config: AppConfig = loadConfig()): DynamicModule {
    return { module: BotAppModule, imports: [...coreImports(config), BotModule] };
  }
}
