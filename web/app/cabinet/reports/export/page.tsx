'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button, Card, Chip, ChipButton, EmptyState, Icon, RadioCard, Stat, Table, useToast, type TableColumn } from '@volley/design-system';
import { errorText, fieldErrors } from '../../../_lib/api/client';
import { whenLabel } from '../../../_lib/api/format';
import {
  downloadExport,
  exportDownloadUrl,
  periodLabel,
  reportPeriods,
  useCreateExport,
  useExportPreview,
  useExports,
  type ExportEncoding,
  type ExportFormat,
  type ExportJob,
  type ExportType,
} from '../../../_lib/api/reports';
import { CabinetPage } from '../../_components/CabinetPage/CabinetPage';
import { useGroupSettings } from '../../cabinet.settings';
import { useCurrentOrgId } from '../../org.store';
import { CABINET_ROUTES } from '../../routes';
import { ENCODING_OPTIONS, FORMAT_OPTIONS, isReportType, REPORT_TYPE_KEYS, REPORT_TYPES } from '../reports.data';
import styles from './ReportsExport.module.css';

const defaultsOf = (type: ExportType) => Object.fromEntries(REPORT_TYPES[type].fields.map(f => [f.key, f.on]));

/** Числовое значение ячейки (суммы, даты, счётчики) — цифровым шрифтом; минус — красным. */
const isNumeric = (v: string) => /^[−\-\d]/.test(v);
const isNegative = (v: string) => /^[−-]\d/.test(v);

const FORMAT_LABEL: Record<ExportFormat, string> = { csv: 'CSV', xlsx: 'Excel' };
const ENCODING_LABEL: Record<ExportEncoding, string> = { utf8: 'UTF-8', cp1251: 'Windows-1251' };

interface PreviewRow {
  id: string;
  cells: string[];
}

/** Экспорт отчёта: тип, период, формат, кодировка и колонки → предпросмотр (GET /orgs/:id/exports/preview, первые 10 строк)
 *  → «Сформировать» (POST /orgs/:id/exports). Файл собирает воркер: список выгрузок опрашивается, пока есть «в очереди»;
 *  готовый файл только что заказанной выгрузки скачивается сам, остальные — кнопкой (GET /exports/:id/download).
 *  ?type=finance|attendance|subs&period=… — открыть сразу нужный отчёт. */
function ReportsExport() {
  const query = useSearchParams();
  const searchParams = { type: query.get('type') ?? undefined, period: query.get('period') ?? undefined };
  const toast = useToast();
  const orgId = useCurrentOrgId();
  const [{ subsOn }] = useGroupSettings();
  const periods = reportPeriods();
  const types = REPORT_TYPE_KEYS.filter(k => !REPORT_TYPES[k].needsSubs || subsOn);
  const initial = isReportType(searchParams.type) && types.includes(searchParams.type) ? searchParams.type : 'finance';
  const periodOptions = searchParams.period && !periods.exports.some(p => p.value === searchParams.period)
    ? [{ value: searchParams.period, label: periodLabel(searchParams.period) }, ...periods.exports]
    : periods.exports;

  const [type, setTypeState] = useState<ExportType>(initial);
  const [period, setPeriod] = useState(searchParams.period ?? periods.current);
  const [fmt, setFmt] = useState<ExportFormat>('csv');
  const [enc, setEnc] = useState<ExportEncoding>('utf8');
  const [on, setOn] = useState<Record<string, boolean>>(() => defaultsOf(initial));

  const T = REPORT_TYPES[type];
  const setType = (t: ExportType) => {
    setTypeState(t);
    setOn(defaultsOf(t));
  };
  const cols = T.fields.filter(f => on[f.key]).map(f => f.key);

  const preview = useExportPreview(orgId, { type, period, columns: cols });
  const list = useExports(orgId);
  const create = useCreateExport(orgId);
  const p = cols.length ? preview.data : undefined;

  /* Только что заказанная выгрузка: готова — скачать, ошибка — тост. */
  const waiting = useRef<string | null>(null);
  const jobs = list.data?.items ?? [];
  useEffect(() => {
    const id = waiting.current;
    const job = id ? jobs.find(j => j.id === id) : undefined;
    if (!job || job.status === 'queued') return;
    waiting.current = null;
    if (job.status === 'ready') {
      downloadExport(job.id);
      toast(`Скачан ${job.fileName} · ${job.rows ?? 0} строк`);
    } else toast(`Выгрузка не удалась${job.error ? `: ${job.error}` : ''}`, { tone: 'danger' });
  }, [jobs, toast]);

  const submit = () => {
    if (cols.length === 0) {
      toast('Выберите хотя бы одну колонку', { tone: 'danger' });
      return;
    }
    create.mutate(
      { type, period, format: fmt, encoding: fmt === 'csv' ? enc : 'utf8', columns: cols },
      {
        onSuccess: job => {
          waiting.current = job.id;
          toast('Выгрузка формируется — файл скачается, как только будет готов');
        },
        onError: e => toast(fieldErrors(e).columns ?? errorText(e), { tone: 'danger' }),
      },
    );
  };

  const columns: TableColumn<PreviewRow>[] = (p?.columns ?? []).map((c, i) => ({
    key: c.key,
    header: c.label,
    width: 'minmax(96px, 1fr)',
    render: r => {
      const v = r.cells[i] ?? '';
      const cls = [styles.cell, isNumeric(v) ? styles.cellNum : '', c.key === 'amount' || c.key === 'paid' ? styles.cellStrong : '', isNegative(v) ? styles.cellNeg : ''];
      return (
        <span className={cls.filter(Boolean).join(' ')} title={v}>
          {v}
        </span>
      );
    },
  }));
  const previewRows = (p?.rows ?? []).map((cells, i) => ({ id: `${type}-${i}`, cells }));

  const jobColumns: TableColumn<ExportJob>[] = [
    {
      key: 'file',
      header: 'Файл',
      width: 'minmax(180px, 2fr)',
      render: j => (
        <span className={styles.file}>
          <span className={styles.fileName} title={j.fileName ?? undefined}>
            {j.fileName ?? `${REPORT_TYPES[j.type].title} · ${periodLabel(j.period)}`}
          </span>
          <span className={styles.meta}>
            {REPORT_TYPES[j.type].title} · {FORMAT_LABEL[j.format]}
            {j.format === 'csv' ? ` · ${ENCODING_LABEL[j.encoding]}` : ''}
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: '',
      width: '128px',
      render: j =>
        j.status === 'ready' ? (
          <Button variant="ghost" size="sm" icon="arrowD" href={exportDownloadUrl(j.id)}>
            Скачать
          </Button>
        ) : j.status === 'queued' ? (
          <Chip size="sm" tone="amber">
            Готовится…
          </Chip>
        ) : (
          <Chip size="sm" tone="rose" title={j.error ?? undefined}>
            Ошибка
          </Chip>
        ),
    },
    { key: 'rows', header: 'Строк', width: '72px', align: 'right', render: j => <span className={`${styles.cell} ${styles.cellNum}`}>{j.rows ?? '—'}</span> },
    { key: 'created', header: 'Создана', width: 'minmax(110px, 1fr)', render: j => <span className={styles.cell}>{whenLabel(j.createdAt)}</span> },
  ];

  return (
    <CabinetPage
      title="Экспорт отчёта"
      sub="Период, поля и формат выгрузки"
      actions={
        <>
          <Button variant="ghost" size="sm" href={CABINET_ROUTES.reports}>
            К отчётам
          </Button>
          <Button size="sm" icon="arrowD" onClick={submit} disabled={cols.length === 0 || create.isPending || !orgId}>
            Скачать {FORMAT_LABEL[fmt]}
          </Button>
        </>
      }
    >
      <div className={styles.grid}>
        <div className={styles.settings}>
          <Card variant="paper" className={styles.panel}>
            <span id="exp-type" className={styles.label}>
              Отчёт
            </span>
            <div role="radiogroup" aria-labelledby="exp-type" className={styles.stack}>
              {types.map(k => (
                <RadioCard
                  key={k}
                  value={k}
                  checked={type === k}
                  onChange={() => setType(k)}
                  label={
                    <span className={styles.typeLabel}>
                      <Icon name={REPORT_TYPES[k].icon} size={18} />
                      {REPORT_TYPES[k].title}
                    </span>
                  }
                />
              ))}
            </div>

            <span id="exp-period" className={`${styles.label} ${styles.labelGap}`}>
              Период
            </span>
            <div role="radiogroup" aria-labelledby="exp-period" className={styles.chips}>
              {periodOptions.map(o => (
                <ChipButton key={o.value} size="md" role="radio" selected={period === o.value} onClick={() => setPeriod(o.value)}>
                  {o.label}
                </ChipButton>
              ))}
            </div>
            {type === 'subs' ? <p className={styles.hint}>Абонементы, купленные за период.</p> : null}

            <span id="exp-format" className={`${styles.label} ${styles.labelGap}`}>
              Формат
            </span>
            <div role="radiogroup" aria-labelledby="exp-format" className={styles.chips}>
              {FORMAT_OPTIONS.map(o => (
                <ChipButton key={o.value} size="md" role="radio" selected={fmt === o.value} onClick={() => setFmt(o.value)}>
                  {o.label}
                </ChipButton>
              ))}
            </div>

            {fmt === 'csv' ? (
              <>
                <span id="exp-enc" className={`${styles.label} ${styles.labelGapSm}`}>
                  Кодировка
                </span>
                <div role="radiogroup" aria-labelledby="exp-enc" className={styles.chips}>
                  {ENCODING_OPTIONS.map(o => (
                    <ChipButton key={o.value} size="md" role="radio" selected={enc === o.value} onClick={() => setEnc(o.value)}>
                      {o.label}
                    </ChipButton>
                  ))}
                </div>
                <p className={styles.hint}>{ENCODING_OPTIONS.find(o => o.value === enc)?.hint}</p>
              </>
            ) : null}
          </Card>

          <Card variant="paper" className={styles.panel}>
            <div className={styles.colsHead}>
              <span id="exp-cols" className={styles.labelFlat}>
                Колонки
              </span>
              <span className={styles.meta}>
                {cols.length} из {T.fields.length}
              </span>
            </div>
            <div role="group" aria-labelledby="exp-cols" className={styles.colChips}>
              {T.fields.map(f => (
                <ChipButton key={f.key} selected={!!on[f.key]} icon={on[f.key] ? 'check' : undefined} onClick={() => setOn(s => ({ ...s, [f.key]: !s[f.key] }))}>
                  {f.label}
                </ChipButton>
              ))}
            </div>
          </Card>
        </div>

        <div className={styles.result}>
          <div className={styles.stats}>
            <Stat variant="hero" size="lg" label={T.title} value={p ? p.total : '—'} delta={`строк за «${periodLabel(period).toLowerCase()}»`} />
            <Stat variant="paper" size="lg" label="Колонки" value={cols.length} />
            <Stat variant="warm" size="lg" label="Формат" value={FORMAT_LABEL[fmt]} delta={fmt === 'csv' ? ENCODING_LABEL[enc] : 'лист .xlsx'} />
          </div>

          <section aria-labelledby="exp-preview" className={styles.preview}>
            <div className={styles.previewHead}>
              <h2 id="exp-preview" className={styles.h}>
                Предпросмотр
              </h2>
              {p ? (
                <span className={styles.meta}>
                  первые {p.rows.length} из {p.total}
                </span>
              ) : null}
            </div>
            {cols.length === 0 ? (
              <Card variant="paper" className={styles.empty}>
                <p className={styles.emptyText}>Выберите хотя бы одну колонку</p>
              </Card>
            ) : preview.error && !p ? (
              <Card variant="paper" className={styles.empty}>
                <EmptyState size="sm" tone="rose" icon="chart" title="Не удалось построить предпросмотр" description={errorText(preview.error)} />
              </Card>
            ) : p && p.rows.length === 0 ? (
              <Card variant="paper" className={styles.empty}>
                <p className={styles.emptyText}>За «{p.period.label.toLowerCase()}» строк нет — файл будет только с заголовками</p>
              </Card>
            ) : (
              <Table variant="paper" aria-label={`Предпросмотр: ${T.title}`} columns={columns} rows={previewRows} rowKey={r => r.id} minWidth={cols.length * 96} />
            )}
          </section>

          <p className={styles.note}>
            <span className={styles.noteIcon}>
              <Icon name="bell" size={14} />
            </span>
            Файл формируется по данным на момент заказа. Когда он будет готов, ссылка придёт и в уведомления.
          </p>

          <section aria-labelledby="exp-jobs" className={styles.preview}>
            <div className={styles.previewHead}>
              <h2 id="exp-jobs" className={styles.h}>
                Выгрузки
              </h2>
            </div>
            {jobs.length === 0 ? (
              <Card variant="paper" className={styles.empty}>
                <p className={styles.emptyText}>{list.isLoading ? 'Загрузка…' : 'Пока ничего не выгружали'}</p>
              </Card>
            ) : (
              <Table variant="paper" aria-label="Выгрузки" columns={jobColumns} rows={jobs} rowKey={j => j.id} minWidth={520} />
            )}
          </section>
        </div>
      </div>
    </CabinetPage>
  );
}

/** ?type и ?period читаются на клиенте: страница статическая. */
export default function ReportsExportPage() {
  return (
    <Suspense fallback={null}>
      <ReportsExport />
    </Suspense>
  );
}
