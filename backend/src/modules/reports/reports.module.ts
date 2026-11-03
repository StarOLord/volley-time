import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { ExportsService } from './exports.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({ imports: [StorageModule], controllers: [ReportsController], providers: [ReportsService, ExportsService], exports: [ReportsService, ExportsService] })
export class ReportsModule {}
