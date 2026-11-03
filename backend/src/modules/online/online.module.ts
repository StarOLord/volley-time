import { Module } from '@nestjs/common';
import { MoneyModule } from '../money/money.module';
import { OnlineController } from './online.controller';
import { OnlineService } from './online.service';

@Module({ imports: [MoneyModule], controllers: [OnlineController], providers: [OnlineService], exports: [OnlineService] })
export class OnlineModule {}
