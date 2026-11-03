import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ROLES, SUPPORT_BOTS, SUPPORT_STATUSES } from '../../db/schema';
import { createZodDto } from '../../shared/dto';
import { Errors } from '../../shared/errors';
import { AdminOnly, CurrentUser, type AuthUser } from '../auth/auth.decorators';
import { SupportAdminService } from './support-admin.service';

const Status = z.enum(SUPPORT_STATUSES);
const UserBrief = z.object({ id: z.string().uuid(), name: z.string(), tg: z.string().nullable(), photoUrl: z.string().nullable(), blocked: z.boolean() });
const ThreadBase = {
  id: z.string().uuid(),
  status: Status,
  /** Не решено и последним писал пользователь. */
  waiting: z.boolean(),
  bot: z.enum(SUPPORT_BOTS).describe('Через какого бота идёт переписка: main — основной, support — бот поддержки'),
  source: z.string().nullable().describe('Откуда открыли поддержку последний раз — людьми'),
  createdAt: z.string(),
  lastUserAt: z.string().nullable(),
  lastReplyAt: z.string().nullable(),
};
const Attachment = z.object({
  kind: z.enum(['photo', 'document', 'video', 'audio', 'voice', 'video_note', 'animation', 'sticker']),
  name: z.string().nullable(),
  mime: z.string().nullable(),
  size: z.number().int().nullable(),
});
const SupportMessage = z.object({
  id: z.string().uuid(),
  kind: z.enum(['user', 'agent', 'note']).describe('user — от пользователя, agent — ответ поддержки, note — заметка для своих'),
  text: z.string(),
  attachment: Attachment.nullable(),
  source: z.string().nullable(),
  error: z.string().nullable().describe('Ответ не доставлен — причина'),
  createdAt: z.string(),
  author: z.object({ id: z.string().uuid(), name: z.string() }).nullable(),
});

class SupportThreadsQueryDto extends createZodDto(
  z.object({
    status: z.enum(['open', ...SUPPORT_STATUSES, 'all']).default('open').describe('open — новые и в работе'),
    q: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  }),
) {}
class SupportThreadsDto extends createZodDto(
  z.object({
    items: z.array(
      z.object({
        ...ThreadBase,
        user: UserBrief,
        last: z.object({ kind: z.enum(['user', 'agent', 'note']), text: z.string(), attachment: Attachment.shape.kind.nullable(), createdAt: z.string() }).nullable(),
      }),
    ),
    counts: z.object({ waiting: z.number().int(), new: z.number().int(), inProgress: z.number().int(), resolved: z.number().int() }),
  }),
) {}
class SupportThreadDto extends createZodDto(
  z.object({
    ...ThreadBase,
    resolvedAt: z.string().nullable(),
    user: UserBrief.extend({
      tgId: z.number().int(),
      createdAt: z.string(),
      botBlockedAt: z.string().nullable(),
      blockedAt: z.string().nullable(),
      isAdmin: z.boolean(),
    }),
    groups: z.array(z.object({ orgId: z.string().uuid(), role: z.enum(ROLES), name: z.string(), slug: z.string(), city: z.string(), blocked: z.boolean() })),
    messages: z.array(SupportMessage),
  }),
) {}
class SupportMessageDto extends createZodDto(SupportMessage) {}
class SupportReplyDto extends createZodDto(
  z.object({ text: z.string().trim().min(1).max(4000), note: z.boolean().default(false).describe('Заметка для своих — пользователю не уходит') }),
) {}
class SupportFileQueryDto extends createZodDto(
  z.object({
    name: z.string().trim().min(1).max(200),
    type: z.string().trim().max(100).default('application/octet-stream'),
    caption: z.string().trim().max(1000).default(''),
  }),
) {}
class SupportStatusDto extends createZodDto(z.object({ status: Status })) {}

@ApiTags('admin')
@AdminOnly()
@Controller('admin/support')
export class SupportAdminController {
  constructor(private readonly support: SupportAdminService) {}

  /** Обращения: ждущие ответа — сверху. counts — по всем обращениям, для вкладок и меню. */
  @Get('threads')
  @ApiOkResponse({ type: SupportThreadsDto })
  list(@Query() q: SupportThreadsQueryDto) {
    return this.support.list(q) as Promise<SupportThreadsDto>;
  }

  @Get('threads/:id')
  @ApiOkResponse({ type: SupportThreadDto })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.support.get(id) as Promise<SupportThreadDto>;
  }

  /** Ответ пользователю (уходит от имени бота сразу) или заметка. Не доставлен — 201 с `error`. */
  @Post('threads/:id/messages')
  @ApiCreatedResponse({ type: SupportMessageDto })
  reply(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: SupportReplyDto) {
    return this.support.reply(id, u.id, dto.text, dto.note) as Promise<SupportMessageDto>;
  }

  /** Ответ с файлом: тело — сам файл (application/octet-stream, до 10 МБ), имя и тип — в query. */
  @Post('threads/:id/files')
  @ApiConsumes('application/octet-stream')
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiCreatedResponse({ type: SupportMessageDto })
  replyFile(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Query() q: SupportFileQueryDto, @Req() req: FastifyRequest) {
    if (!Buffer.isBuffer(req.body)) throw Errors.invalid('Тело запроса — файл (application/octet-stream)');
    return this.support.replyFile(id, u.id, { body: req.body, name: q.name, mime: q.type }, q.caption) as Promise<SupportMessageDto>;
  }

  @Post('threads/:id/status')
  @HttpCode(204)
  status(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: SupportStatusDto) {
    return this.support.setStatus(id, u.id, dto.status);
  }

  /** Файл вложения (из Telegram). */
  @Get('messages/:id/file')
  @ApiProduces('application/octet-stream')
  async file(@Param('id', ParseUUIDPipe) id: string, @Res() reply: FastifyReply) {
    const f = await this.support.file(id);
    // Файл прислал пользователь: открывать в браузере — только картинки и медиа, остальное — скачиванием; sandbox — без скриптов
    const inline = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm)|audio\/(mpeg|ogg|mp4)|application\/pdf)$/.test(f.contentType);
    void reply
      .header('Content-Type', inline ? f.contentType : 'application/octet-stream')
      .header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`)
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, max-age=86400')
      .send(f.body);
  }
}
