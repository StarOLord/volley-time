import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BookingsModule } from '../bookings/bookings.module';
import { MembersModule } from '../members/members.module';
import { MoneyModule } from '../money/money.module';
import { SupportModule } from '../support/support.module';
import { BotService } from './bot.service';
import { SupportBotService } from './support-bot.service';

@Module({ imports: [AuthModule, MembersModule, BookingsModule, MoneyModule, SupportModule], providers: [BotService, SupportBotService], exports: [BotService, SupportBotService] })
export class BotModule {}
