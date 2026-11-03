import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { REPORT_REASONS } from '../../db/schema';
import { createZodDto } from '../../shared/dto';
import { AdminOnly, CurrentUser, type AuthUser } from '../auth/auth.decorators';
import { ModerationService } from './moderation.service';

class ClubReportDto extends createZodDto(
  z.object({
    reason: z.enum(REPORT_REASONS).describe('fake — фейк или не существует; scam — мошенничество; offensive — оскорбительное; other — другое'),
    comment: z.string().trim().max(1000).default(''),
  }),
) {}
class ClubReportCreatedDto extends createZodDto(z.object({ id: z.string().uuid(), status: z.enum(['open', 'resolved', 'dismissed']) })) {}

const ReportItem = z.object({
  id: z.string().uuid(),
  reason: z.enum(REPORT_REASONS),
  comment: z.string(),
  status: z.enum(['open', 'resolved', 'dismissed']),
  decision: z.enum(['hidden', 'blocked', 'dismissed']).nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  org: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    name: z.string(),
    city: z.string(),
    hidden: z.boolean(),
    blocked: z.boolean(),
    openReports: z.number().int(),
  }),
  reporter: z.object({ id: z.string().uuid(), name: z.string(), tg: z.string().nullable() }),
});
class ClubReportsDto extends createZodDto(z.object({ items: z.array(ReportItem) })) {}
class ClubReportsQueryDto extends createZodDto(
  z.object({ status: z.enum(['open', 'resolved', 'dismissed', 'all']).default('open'), limit: z.coerce.number().int().min(1).max(200).default(100) }),
) {}
class ClubReportResolveDto extends createZodDto(
  z.object({
    decision: z.enum(['hidden', 'blocked', 'dismissed']).describe('hidden — скрыть из каталога, blocked — заблокировать группу, dismissed — нарушения нет'),
    reason: z.string().trim().max(300).nullable().default(null),
  }),
) {}
class CatalogVisibilityDto extends createZodDto(z.object({ hidden: z.boolean(), reason: z.string().trim().max(300).nullable().default(null) })) {}

@ApiTags('moderation')
@Controller()
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  /** Пожаловаться на группу (нужен вход). Одна открытая жалоба от человека на группу — повтор 409. */
  @Post('clubs/:slug/reports')
  @ApiCreatedResponse({ type: ClubReportCreatedDto })
  report(@CurrentUser() u: AuthUser, @Param('slug') slug: string, @Body() dto: ClubReportDto): Promise<ClubReportCreatedDto> {
    return this.moderation.report(u.id, slug, dto.reason, dto.comment);
  }
}

@ApiTags('admin')
@AdminOnly()
@Controller('admin')
export class ModerationAdminController {
  constructor(private readonly moderation: ModerationService) {}

  /** Жалобы на группы; по умолчанию — открытые. */
  @Get('reports')
  @ApiOkResponse({ type: ClubReportsDto })
  reports(@Query() q: ClubReportsQueryDto) {
    return this.moderation.list(q.status, q.limit) as Promise<ClubReportsDto>;
  }

  @Post('reports/:id/resolve')
  @HttpCode(204)
  resolve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: ClubReportResolveDto) {
    return this.moderation.resolve(id, u.id, dto.decision, dto.reason);
  }

  /** Скрыть группу из каталога или вернуть. */
  @Post('orgs/:orgId/catalog')
  @HttpCode(204)
  catalog(@Param('orgId', ParseUUIDPipe) orgId: string, @CurrentUser() u: AuthUser, @Body() dto: CatalogVisibilityDto) {
    return this.moderation.catalog(orgId, u.id, dto.hidden, dto.reason);
  }
}
