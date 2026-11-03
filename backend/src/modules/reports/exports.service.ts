import { Inject, Injectable, Logger } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { and, desc, eq } from 'drizzle-orm';
import iconv from 'iconv-lite';
import { DB, type Db } from '../../db/db';
import { exportJobs } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { emit } from '../../shared/outbox';
import { QUEUES, QueueService } from '../queue/queue.service';
import { StorageService } from '../storage/storage.service';
import { ReportsService, type ExportType } from './reports.service';

type Job = typeof exportJobs.$inferSelect;

export interface ExportRequest {
  type: ExportType;
  period?: string;
  format: 'csv' | 'xlsx';
  encoding: 'utf8' | 'cp1251';
  columns: string[];
}

const CONTENT_TYPE = { csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };

export const exportView = (j: Job) => ({
  id: j.id,
  type: j.type,
  period: j.period,
  format: j.format,
  encoding: j.encoding,
  columns: j.columns,
  status: j.status,
  fileName: j.fileName,
  rows: j.rows,
  error: j.error,
  createdAt: j.createdAt.toISOString(),
  finishedAt: j.finishedAt?.toISOString() ?? null,
});

/** CSV для русского Excel: «;», кавычки по необходимости, UTF-8 с BOM или cp1251. */
export function toCsv(header: string[], rows: string[][], encoding: 'utf8' | 'cp1251'): Buffer {
  const cell = (v: string) => (/[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const text = [header, ...rows].map(r => r.map(cell).join(';')).join('\r\n') + '\r\n';
  return encoding === 'cp1251' ? iconv.encode(text, 'win1251') : Buffer.concat([Buffer.from('﻿'), Buffer.from(text, 'utf8')]);
}

export async function toXlsx(sheet: string, header: string[], rows: string[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet.slice(0, 31));
  ws.addRow(header).font = { bold: true };
  rows.forEach(r => ws.addRow(r));
  ws.columns.forEach(c => (c.width = Math.min(40, Math.max(10, ...(c.values ?? []).map(v => String(v ?? '').length + 2)))));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/* Выгрузки (BACKEND_PLAN §5.12): заявка → задача воркеру → файл в хранилище → ссылка в ленте.
   Файл отдаётся только через API (проверка прав), публичных ссылок нет. */
@Injectable()
export class ExportsService {
  private readonly log = new Logger('Exports');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly reports: ReportsService,
    private readonly storage: StorageService,
    private readonly queues: QueueService,
  ) {}

  /** Предпросмотр — первые строки и общее число. */
  preview(orgId: string, r: Omit<ExportRequest, 'format' | 'encoding'>) {
    return this.reports.rows(orgId, r.type, r.period, r.columns, 10);
  }

  async create(orgId: string, actorId: string, r: ExportRequest, opts: { enqueue?: boolean } = {}) {
    // Проверить колонки и период до постановки в очередь
    await this.reports.rows(orgId, r.type, r.period, r.columns, 1);
    const job = await this.db.transaction(async tx => {
      const [j] = await tx
        .insert(exportJobs)
        .values({ orgId, requestedBy: actorId, type: r.type, period: r.period ?? 'current', format: r.format, encoding: r.encoding, columns: r.columns })
        .returning();
      await audit(tx, { orgId, actorId, action: 'export.create', target: j.id, data: { type: r.type, period: r.period, format: r.format } });
      return j;
    });
    if (opts.enqueue !== false) await this.queues.add(QUEUES.exportsBuild, { exportId: job.id }, { jobId: `e-${job.id}` });
    return exportView(job);
  }

  /** Обработчик очереди: собрать файл, положить в хранилище, уведомить. */
  async build(exportId: string) {
    const [j] = await this.db.select().from(exportJobs).where(eq(exportJobs.id, exportId));
    if (!j || j.status !== 'queued') return;
    try {
      const data = await this.reports.rows(j.orgId, j.type, j.period === 'current' ? undefined : j.period, j.columns);
      const header = data.columns.map(c => c.label);
      const body = j.format === 'xlsx' ? await toXlsx(data.period.label, header, data.rows) : toCsv(header, data.rows, j.encoding);
      const fileName = `${data.fileBase}.${j.format}`;
      const fileKey = `exports/${j.orgId}/${j.id}.${j.format}`;
      await this.storage.put(fileKey, body, CONTENT_TYPE[j.format]);
      await this.db.transaction(async tx => {
        await tx.update(exportJobs).set({ status: 'ready', fileKey, fileName, rows: data.rows.length, finishedAt: new Date() }).where(eq(exportJobs.id, j.id));
        await emit(tx, 'ExportReady', { exportId: j.id });
      });
    } catch (e) {
      this.log.error(`export ${j.id}: ${String(e)}`);
      await this.db.update(exportJobs).set({ status: 'failed', error: String((e as Error).message ?? e).slice(0, 300), finishedAt: new Date() }).where(eq(exportJobs.id, j.id));
    }
  }

  async list(orgId: string) {
    const rows = await this.db.select().from(exportJobs).where(eq(exportJobs.orgId, orgId)).orderBy(desc(exportJobs.createdAt)).limit(50);
    return { items: rows.map(exportView) };
  }

  async get(exportId: string) {
    const [j] = await this.db.select().from(exportJobs).where(eq(exportJobs.id, exportId));
    if (!j) throw Errors.notFound('Выгрузка');
    return j;
  }

  async download(exportId: string) {
    const j = await this.get(exportId);
    if (j.status !== 'ready' || !j.fileKey) throw Errors.conflict('not_ready', 'Файл ещё готовится');
    return { body: await this.storage.get(j.fileKey), fileName: j.fileName!, contentType: CONTENT_TYPE[j.format] };
  }

  /** Для тестов и ручного запуска: собрать все ждущие. */
  async buildQueued(orgId: string) {
    const rows = await this.db.select({ id: exportJobs.id }).from(exportJobs).where(and(eq(exportJobs.orgId, orgId), eq(exportJobs.status, 'queued')));
    for (const r of rows) await this.build(r.id);
  }
}
