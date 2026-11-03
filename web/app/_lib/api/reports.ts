'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Schemas } from '@volley/api-client';
import { api, apiUrl, unwrap } from './client';
import { DEFAULT_TZ, zoned } from './format';

/* ---------- Отчёты и выгрузки (BACKEND_PLAN §5.12) ----------
   GET /orgs/:id/reports?period — KPI с прошлым периодом (`prev*`), касса по неделям / месяцам (`series`),
   расходы по категориям, самые активные. Выгрузка: предпросмотр (первые 10 строк) → POST /orgs/:id/exports →
   файл собирает воркер (queued → ready / failed; список опрашивается, пока есть queued) → скачивание
   GET /exports/:id/download. Период — ключ API: `2026-05`, `2026-Q2`, `2026`, `last-3-months`, `ytd`. */

export type ReportDto = Schemas['ReportDto'];
export type ExportPreview = Schemas['PreviewDto'];
export type ExportJob = Schemas['ExportDto'];
export type ExportType = ExportJob['type'];
export type ExportFormat = ExportJob['format'];
export type ExportEncoding = ExportJob['encoding'];

/* ---------- Периоды ---------- */

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

export interface PeriodOption {
  value: string;
  label: string;
}

const monthKey = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;

/** Подпись периода — как у API (`period.label`), чтобы чип и заголовок не расходились до ответа. */
export function periodLabel(key: string): string {
  if (key === 'last-3-months') return 'Последние 3 месяца';
  if (key === 'ytd') return 'С начала года';
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (m) return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  const q = /^(\d{4})-Q([1-4])$/.exec(key);
  if (q) return `Q${q[2]} ${q[1]}`;
  return /^\d{4}$/.test(key) ? `${key} год` : key;
}

/** Периоды относительно сегодня (пояс группы): быстрые чипы и полный список для выбора. */
export function reportPeriods(now = new Date(), tz = DEFAULT_TZ) {
  const { year: y, month: m } = zoned(now, tz);
  const shift = (n: number) => {
    const t = y * 12 + (m - 1) - n;
    return monthKey(Math.floor(t / 12), (t % 12) + 1);
  };
  const q = Math.ceil(m / 3);
  const prevQ = q === 1 ? `${y - 1}-Q4` : `${y}-Q${q - 1}`;
  const opt = (value: string): PeriodOption => ({ value, label: periodLabel(value) });

  const months = Array.from({ length: 12 }, (_, i) => opt(shift(i)));
  const quarters = Array.from({ length: 4 }, (_, i) => {
    const t = y * 4 + (q - 1) - i;
    return opt(`${Math.floor(t / 4)}-Q${(t % 4) + 1}`);
  });
  return {
    current: shift(0),
    /** Быстрый выбор: этот и прошлый месяц, прошлый квартал, с начала года. */
    quick: [opt(shift(0)), opt(shift(1)), opt(prevQ), opt('ytd')],
    /** Полный список (Select): месяцы, кварталы, длинные периоды. */
    all: [...months, ...quarters, opt('last-3-months'), opt('ytd'), opt(String(y)), opt(String(y - 1))],
    /** Периоды выгрузки. */
    exports: [opt(shift(0)), opt(shift(1)), opt(`${y}-Q${q}`), opt(prevQ), opt('last-3-months'), opt('ytd'), opt(String(y - 1))],
  };
}

/* ---------- Отчёт ---------- */

export function useReport(orgId: string | undefined, period: string) {
  return useQuery({
    queryKey: ['org', orgId, 'report', period],
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/reports', { params: { path: { id: orgId! }, query: { period } } })),
    enabled: !!orgId,
    // Переключение периода — старый отчёт остаётся на экране, пока грузится новый
    placeholderData: keepPreviousData,
  });
}

/* ---------- Выгрузки ---------- */

export const exportsKey = (orgId: string | undefined) => ['org', orgId, 'exports'] as const;

export function useExportPreview(orgId: string | undefined, q: { type: ExportType; period: string; columns: string[] }) {
  const columns = q.columns.join(',');
  return useQuery({
    queryKey: ['org', orgId, 'export-preview', q.type, q.period, columns],
    queryFn: () =>
      unwrap(api.GET('/api/v1/orgs/{id}/exports/preview', { params: { path: { id: orgId! }, query: { type: q.type, period: q.period, columns } } })),
    enabled: !!orgId && q.columns.length > 0,
    placeholderData: keepPreviousData,
  });
}

/** Выгрузки группы; пока какая-то в очереди — опрос раз в 2 с. */
export function useExports(orgId: string | undefined) {
  return useQuery({
    queryKey: exportsKey(orgId),
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/exports', { params: { path: { id: orgId! } } })),
    enabled: !!orgId,
    refetchInterval: q => (q.state.data?.items.some(j => j.status === 'queued') ? 2_000 : false),
  });
}

export function useCreateExport(orgId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { type: ExportType; period: string; format: ExportFormat; encoding: ExportEncoding; columns: string[] }) =>
      unwrap(api.POST('/api/v1/orgs/{id}/exports', { params: { path: { id: orgId! } }, body })),
    onSuccess: job => qc.setQueryData<Schemas['ExportsDto']>(exportsKey(orgId), d => ({ items: [job, ...(d?.items ?? []).filter(j => j.id !== job.id)] })),
    onSettled: () => qc.invalidateQueries({ queryKey: exportsKey(orgId) }),
  });
}

/** Ссылка на файл: кабинет — cookie-сессия на своём origin, браузер скачивает сам (Content-Disposition). */
export const exportDownloadUrl = (exportId: string) => apiUrl(`/api/v1/exports/${exportId}/download`);

/** Скачать файл выгрузки без ухода со страницы. */
export function downloadExport(exportId: string) {
  const a = document.createElement('a');
  a.href = exportDownloadUrl(exportId);
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
