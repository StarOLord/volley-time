import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { LedgerService } from './ledger.service';
import { LedgerController, PaymentsController, PlansController } from './money.controller';
import { PaymentsService } from './payments.service';
import { PlansService } from './plans.service';

@Module({
  imports: [StorageModule],
  controllers: [PaymentsController, PlansController, LedgerController],
  providers: [PaymentsService, PlansService, LedgerService],
  exports: [PaymentsService, PlansService, LedgerService],
})
export class MoneyModule {}
