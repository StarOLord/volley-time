import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { OutboxProcessor } from './outbox.processor';

@Module({ imports: [NotificationsModule], providers: [OutboxProcessor], exports: [OutboxProcessor] })
export class OutboxModule {}
