import { Body, Controller, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { createZodDto } from '../../shared/dto';
import { z } from 'zod';
import { CurrentUser, type AuthUser } from '../auth/auth.decorators';
import { NotificationsService } from './notifications.service';
import { CATEGORIES } from './templates';

class FeedQueryDto extends createZodDto(
  z.object({
    audience: z.enum(['player', 'organizer']).optional(),
    cat: z.string().max(40).optional(),
    orgId: z.string().uuid().optional(),
    before: z.string().datetime().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  }),
) {}

class FeedDto extends createZodDto(
  z.object({
    items: z.array(
      z.object({
        id: z.string().uuid(),
        orgId: z.string().uuid().nullable(),
        audience: z.enum(['player', 'organizer']),
        category: z.string(),
        template: z.string(),
        params: z.record(z.string(), z.unknown()),
        title: z.string(),
        action: z.record(z.string(), z.unknown()).nullable(),
        read: z.boolean(),
        createdAt: z.string(),
      }),
    ),
    unread: z.number().int(),
    nextBefore: z.string().nullable(),
  }),
) {}

class MarkReadDto extends createZodDto(z.object({ ids: z.array(z.string().uuid()).max(500).optional().describe('Нет — прочитать все') })) {}

const Telegram = z.record(z.enum(CATEGORIES), z.boolean()).describe('Категория → слать ли в бот');
const Reminders = z
  .object({ on: z.boolean().describe('Слать ли напоминание в бот'), lead: z.enum(['2h', '1h']).describe('За сколько до начала: 2 ч или 1 ч') })
  .describe('Напоминание о записи в бот (по умолчанию — включено, за 2 ч)');
class SettingsDto extends createZodDto(z.object({ telegram: Telegram, reminders: Reminders, botBlocked: z.boolean() })) {}
class UpdateSettingsDto extends createZodDto(z.object({ telegram: Telegram.optional(), reminders: Reminders.partial().optional() })) {}

@ApiTags('notifications')
@Controller('me')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  @ApiOkResponse({ type: FeedDto })
  feed(@CurrentUser() u: AuthUser, @Query() q: FeedQueryDto) {
    return this.notifications.feed(u.id, q) as Promise<FeedDto>;
  }

  @Post('notifications/read')
  @HttpCode(204)
  read(@CurrentUser() u: AuthUser, @Body() dto: MarkReadDto) {
    return this.notifications.markRead(u.id, dto.ids);
  }

  @Get('notification-settings')
  @ApiOkResponse({ type: SettingsDto })
  settings(@CurrentUser() u: AuthUser) {
    return this.notifications.settings(u.id) as Promise<SettingsDto>;
  }

  @Patch('notification-settings')
  @ApiOkResponse({ type: SettingsDto })
  update(@CurrentUser() u: AuthUser, @Body() dto: UpdateSettingsDto) {
    return this.notifications.updateSettings(u.id, { telegram: dto.telegram as Record<string, boolean> | undefined, reminders: dto.reminders }) as Promise<SettingsDto>;
  }
}
