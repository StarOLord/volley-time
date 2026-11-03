import { Module } from '@nestjs/common';
import { TelegramModule } from '../telegram/telegram.module';
import { SupportAdminService } from './support-admin.service';
import { SupportAdminController } from './support.controller';
import { SupportService } from './support.service';

/** Поддержка: входящие из бота (SupportService) и раздел админки (SupportAdminController). */
@Module({ imports: [TelegramModule], controllers: [SupportAdminController], providers: [SupportService, SupportAdminService], exports: [SupportService] })
export class SupportModule {}
