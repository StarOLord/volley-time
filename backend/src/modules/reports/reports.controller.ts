import { Body, Controller, Get, Post, Query, Res } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { createZodDto } from '../../shared/dto';
import { PERIOD_RE } from '../../shared/period';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import { exportView, ExportsService } from './exports.service';
import { ReportsService } from './reports.service';

const Period = z.string().regex(PERIOD_RE, 'Период: ГГГГ-ММ, ГГГГ-Q1…Q4, ГГГГ, last-3-months или ytd').optional();
const Type = z.enum(['finance', 'attendance', 'subs']);
const Columns = z.array(z.string().max(20)).max(20).default([]).describe('Ключи колонок; пусто — по умолчанию');

class ReportQueryDto extends createZodDto(z.object({ period: Period })) {}
const Cash = { incomeKop: z.number().int(), expenseKop: z.number().int(), netKop: z.number().int() };
class ReportDto extends createZodDto(
  z.object({
    period: z.object({ key: z.string(), label: z.string(), from: z.string(), to: z.string() }),
    currency: z.string(),
    kpi: z.object({
      ...Cash,
      prevNetKop: z.number().int(),
      prevIncomeKop: z.number().int(),
      prevExpenseKop: z.number().int(),
      events: z.number().int(),
      fillPct: z.number().int().nullable(),
      prevFillPct: z.number().int().nullable(),
      expenseCategories: z.number().int(),
      noShows: z.number().int(),
      cancellations: z.number().int(),
    }),
    series: z.array(z.object({ label: z.string(), from: z.string(), to: z.string(), ...Cash })),
    expensesByCategory: z.array(z.object({ category: z.string(), label: z.string(), amountKop: z.number().int(), pct: z.number().int() })),
    topPlayers: z.array(z.object({ userId: z.string().uuid(), name: z.string(), visits: z.number().int() })),
  }),
) {}
class PreviewQueryDto extends createZodDto(
  z.object({
    type: Type,
    period: Period,
    columns: z
      .string()
      .max(300)
      .optional()
      .transform(v => (v ? v.split(',').filter(Boolean) : [])),
  }),
) {}
class PreviewDto extends createZodDto(
  z.object({
    period: z.object({ key: z.string(), label: z.string() }),
    columns: z.array(z.object({ key: z.string(), label: z.string() })),
    rows: z.array(z.array(z.string())),
    total: z.number().int(),
    fileBase: z.string(),
  }),
) {}
class ExportInputDto extends createZodDto(
  z.object({ type: Type, period: Period, format: z.enum(['csv', 'xlsx']).default('xlsx'), encoding: z.enum(['utf8', 'cp1251']).default('utf8'), columns: Columns }),
) {}
const ExportSchema = z.object({
  id: z.string().uuid(),
  type: Type,
  period: z.string(),
  format: z.enum(['csv', 'xlsx']),
  encoding: z.enum(['utf8', 'cp1251']),
  columns: z.array(z.string()),
  status: z.enum(['queued', 'ready', 'failed']),
  fileName: z.string().nullable(),
  rows: z.number().int().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
class ExportDto extends createZodDto(ExportSchema) {}
class ExportsDto extends createZodDto(z.object({ items: z.array(ExportSchema) })) {}

@ApiTags('reports')
@Controller()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly exports: ExportsService,
  ) {}

  /** KPI, касса по неделям / месяцам, расходы по категориям, самые активные. */
  @Get('orgs/:id/reports')
  @OrgRole('organizer')
  @ApiOkResponse({ type: ReportDto })
  report(@CurrentOrg() org: OrgContext, @Query() q: ReportQueryDto) {
    return this.reports.report(org.orgId, q.period) as Promise<ReportDto>;
  }

  /** Предпросмотр выгрузки — первые 10 строк. */
  @Get('orgs/:id/exports/preview')
  @OrgRole('organizer')
  @ApiOkResponse({ type: PreviewDto })
  preview(@CurrentOrg() org: OrgContext, @Query() q: PreviewQueryDto) {
    return this.exports.preview(org.orgId, q) as Promise<PreviewDto>;
  }

  /** Выгрузка: файл соберёт воркер, готовность придёт в ленту. */
  @Post('orgs/:id/exports')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: ExportDto })
  create(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: ExportInputDto) {
    return this.exports.create(org.orgId, u.id, dto) as Promise<ExportDto>;
  }

  @Get('orgs/:id/exports')
  @OrgRole('organizer')
  @ApiOkResponse({ type: ExportsDto })
  list(@CurrentOrg() org: OrgContext) {
    return this.exports.list(org.orgId) as Promise<ExportsDto>;
  }

  @Get('exports/:id')
  @OrgRole('organizer', 'export')
  @ApiOkResponse({ type: ExportDto })
  async get(@CurrentOrg() org: OrgContext) {
    return exportView(await this.exports.get(org.entityId!)) as ExportDto;
  }

  /** Скачать готовый файл (CSV / XLSX). */
  @Get('exports/:id/download')
  @OrgRole('organizer', 'export')
  @ApiProduces('text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  async download(@CurrentOrg() org: OrgContext, @Res() reply: FastifyReply) {
    const f = await this.exports.download(org.entityId!);
    void reply
      .header('Content-Type', f.contentType)
      .header('Content-Disposition', `attachment; filename="${f.fileName}"; filename*=UTF-8''${encodeURIComponent(f.fileName)}`)
      .header('Cache-Control', 'private, no-store')
      .send(f.body);
  }
}
