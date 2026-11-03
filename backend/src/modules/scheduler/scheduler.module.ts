import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { BookingsModule } from '../bookings/bookings.module';
import { EventsModule } from '../events/events.module';
import { MoneyModule } from '../money/money.module';
import { OnlineModule } from '../online/online.module';
import { SchedulerService } from './scheduler.service';

@Module({ imports: [BookingsModule, EventsModule, MoneyModule, BillingModule, OnlineModule], providers: [SchedulerService], exports: [SchedulerService] })
export class SchedulerModule {}
