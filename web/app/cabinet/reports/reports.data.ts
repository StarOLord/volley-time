/* ============================================================
   Отчёты и экспорт — вид данных API для экранов кабинета и Mini App.
   Цифры — GET /orgs/:id/reports (_lib/api/reports.ts); здесь подписи, KPI и
   описания выгрузок. Колонки выгрузок повторяют EXPORT_COLUMNS бэкенда
   (reports.service.ts): предпросмотр отдаёт только выбранные, а чипам нужен весь список.
   ============================================================ */
import type { IconName, StatTone } from '@volley/design-system';
import { brKop } from '../../_lib/api/format';
import { plural } from '../cabinet.data';
import type { ExportEncoding, ExportFormat, ExportType, ReportDto } from '../../_lib/api/reports';

/* ---------- Отчёт ---------- */

export interface ReportKpi {
  label: string;
  value: string;
  delta: string;
  tone?: StatTone;
}

/** «+248,50 Br» / «−70,00 Br» — сумма со знаком. */
export const signedBr = (kop: number) => `${kop < 0 ? '−' : '+'}${brKop(Math.abs(kop))}`;

/** Изменение к прошлому периоду: «+12% к прошлому периоду»; прошлого нет — null. */
function pctChange(cur: number, prev: number): string | null {
  if (!prev) return null;
  const d = Math.round(((cur - prev) / Math.abs(prev)) * 100);
  return `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}% к прошлому периоду`;
}

/** KPI отчёта: чистая касса, поступления, расходы, заполняемость — со сравнением с прошлым периодом. */
export function reportKpis(r: ReportDto): ReportKpi[] {
  const k = r.kpi;
  const netDiff = k.netKop - k.prevNetKop;
  const fillDiff = k.fillPct !== null && k.prevFillPct !== null ? k.fillPct - k.prevFillPct : null;
  return [
    {
      label: 'Чистая касса',
      value: signedBr(k.netKop),
      delta: k.prevNetKop || k.netKop ? `${signedBr(netDiff)} к прошлому периоду` : 'движений пока нет',
      tone: k.netKop > 0 ? 'grass' : k.netKop < 0 ? 'rose' : undefined,
    },
    {
      label: 'Поступления',
      value: `+${brKop(k.incomeKop)}`,
      delta: pctChange(k.incomeKop, k.prevIncomeKop) ?? `${k.events} ${plural(k.events, ['событие', 'события', 'событий'])}`,
    },
    {
      label: 'Расходы',
      value: k.expenseKop ? `−${brKop(k.expenseKop)}` : brKop(0),
      delta: k.expenseCategories ? `${k.expenseCategories} ${plural(k.expenseCategories, ['категория', 'категории', 'категорий'])}` : 'расходов нет',
      tone: k.expenseKop ? 'rose' : undefined,
    },
    {
      label: 'Заполняемость',
      value: k.fillPct === null ? '—' : `${k.fillPct}%`,
      delta:
        k.fillPct === null
          ? 'событий пока нет'
          : fillDiff !== null
            ? `${fillDiff > 0 ? '+' : fillDiff < 0 ? '−' : '±'}${Math.abs(fillDiff)} п.п. к прошлому периоду`
            : `${k.events} ${plural(k.events, ['событие', 'события', 'событий'])}`,
    },
  ];
}

/** Заголовок графика: недели для месяца, месяцы для длинных периодов (шаг выбирает API). */
export const seriesTitle = (r: ReportDto) => (r.series.length && /^Н\d/.test(r.series[0].label) ? 'Касса по неделям' : 'Касса по месяцам');
export const hasCash = (r: ReportDto) => r.series.some(s => s.incomeKop || s.expenseKop);

/* ---------- Типы выгрузок ---------- */

/** Колонка выгрузки: ключ API, подпись, включена по умолчанию. */
export interface ReportField {
  key: string;
  label: string;
  on: boolean;
}

export interface ReportTypeDef {
  title: string;
  /** Описание карточки «Готовые отчёты». */
  desc: string;
  icon: IconName;
  fields: ReportField[];
  /** Отчёт об абонементах виден только при включённых абонементах. */
  needsSubs?: boolean;
}

const f = (key: string, label: string, on = true): ReportField => ({ key, label, on });

export const REPORT_TYPES: Record<ExportType, ReportTypeDef> = {
  finance: {
    title: 'Финансовый отчёт',
    desc: 'Касса, поступления, расходы по категориям',
    icon: 'wallet',
    fields: [f('date', 'Дата'), f('kind', 'Тип'), f('cat', 'Категория'), f('desc', 'Описание'), f('player', 'Игрок'), f('method', 'Способ'), f('amount', 'Сумма'), f('by', 'Кто внёс', false)],
  },
  attendance: {
    title: 'Посещаемость',
    desc: 'Кто сколько ходил, неявки, отмены',
    icon: 'users',
    fields: [f('player', 'Игрок'), f('visits', 'Тренировок'), f('seats', 'Мест всего'), f('noshow', 'Неявки'), f('cancel', 'Отмены'), f('last', 'Последний визит')],
  },
  subs: {
    title: 'Абонементы',
    desc: 'Продажи, остатки, истечения',
    icon: 'ticket',
    fields: [f('player', 'Игрок'), f('plan', 'План'), f('bought', 'Куплен'), f('left', 'Осталось'), f('until', 'До'), f('paid', 'Оплачено')],
    needsSubs: true,
  },
};

export const REPORT_TYPE_KEYS = Object.keys(REPORT_TYPES) as ExportType[];
export const isReportType = (v: unknown): v is ExportType => typeof v === 'string' && v in REPORT_TYPES;

/* ---------- Экспорт ---------- */

export const FORMAT_OPTIONS: { value: ExportFormat; label: string }[] = [
  { value: 'csv', label: 'CSV' },
  { value: 'xlsx', label: 'Excel' },
];

export const ENCODING_OPTIONS: { value: ExportEncoding; label: string; hint: string }[] = [
  { value: 'utf8', label: 'UTF-8', hint: 'Подходит для Google Sheets и новых версий Excel.' },
  { value: 'cp1251', label: 'Windows-1251', hint: 'Для старого Excel — кириллица откроется без кракозябр.' },
];

/** Адрес экспорта с выбранным типом отчёта и периодом. */
export const exportHref = (base: string, type: ExportType, period?: string) => `${base}?type=${type}${period ? `&period=${encodeURIComponent(period)}` : ''}`;
