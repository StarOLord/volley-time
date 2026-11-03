import { Module } from '@nestjs/common';
import { MoneyModule } from '../money/money.module';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({ imports: [MoneyModule], controllers: [EventsController], providers: [EventsService], exports: [EventsService] })
export class EventsModule {}
