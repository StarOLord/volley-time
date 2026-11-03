import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController, BillingController } from './billing.controller';
import { BillingService } from './billing.service';

@Module({ controllers: [BillingController, AdminController], providers: [BillingService, AdminService], exports: [BillingService, AdminService] })
export class BillingModule {}
