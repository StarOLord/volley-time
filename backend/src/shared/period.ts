import { addDays, localDate, zonedToUtc } from './time';

/* Периоды отчётов и выгрузок (в поясе организации):
   «2026-05» — месяц, «2026-Q2» — квартал, «2026» — год, «last-3-months» — три месяца по текущий,
   «ytd» — с начала года. Конец — исключительно; для текущего периода — «сейчас» не обрезается. */

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];

export interface Period {
  key: string;
  label: string;
  from: Date;
  to: Date;
  /** Местные границы, YYYY-MM-DD (to — исключительно). */
  fromDate: string;
  toDate: string;
  /** Тот же по длине предыдущий период — для сравнения. */
  prev: { from: Date; to: Date };
  /** Шаг графика: недели для месяца, месяцы для длинных периодов. */
  bucket: 'week' | 'month';
}

export const PERIOD_RE = /^(\d{4}-(0[1-9]|1[0-2])|\d{4}-Q[1-4]|\d{4}|last-3-months|ytd)$/;

const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-01`;
function shiftMonth(date: string, n: number) {
  const [y, m] = date.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return ym(Math.floor(t / 12), (t % 12) + 1);
}

export function parsePeriod(spec: string | undefined, tz: string, now = new Date()): Period {
  const today = localDate(now, tz);
  const [cy, cm] = today.split('-').map(Number);
  const s = spec ?? today.slice(0, 7);
  let fromDate: string;
  let toDate: string;
  let label: string;
  let months: number;
  if (/^\d{4}-\d{2}$/.test(s)) {
    fromDate = `${s}-01`;
    toDate = shiftMonth(fromDate, 1);
    months = 1;
    const [y, m] = s.split('-').map(Number);
    label = `${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)} ${y}`;
  } else if (/^\d{4}-Q[1-4]$/.test(s)) {
    const [y, q] = [Number(s.slice(0, 4)), Number(s.slice(6))];
    fromDate = ym(y, (q - 1) * 3 + 1);
    toDate = shiftMonth(fromDate, 3);
    months = 3;
    label = `Q${q} ${y}`;
  } else if (/^\d{4}$/.test(s)) {
    fromDate = `${s}-01-01`;
    toDate = `${Number(s) + 1}-01-01`;
    months = 12;
    label = `${s} год`;
  } else if (s === 'last-3-months') {
    fromDate = shiftMonth(ym(cy, cm), -2);
    toDate = addDays(today, 1);
    months = 3;
    label = 'Последние 3 месяца';
  } else {
    fromDate = `${cy}-01-01`;
    toDate = addDays(today, 1);
    months = cm;
    label = 'С начала года';
  }
  const from = zonedToUtc(fromDate, '00:00', tz);
  const to = zonedToUtc(toDate, '00:00', tz);
  const prevFrom = zonedToUtc(shiftMonth(fromDate, -months), '00:00', tz);
  return { key: s, label, from, to, fromDate, toDate, prev: { from: prevFrom, to: from }, bucket: months > 1 ? 'month' : 'week' };
}

/** Корзины графика: недели (пн–вс, обрезанные периодом) или месяцы. */
export function buckets(p: Period, tz: string): { label: string; fromDate: string; toDate: string; from: Date; to: Date }[] {
  const out = [];
  if (p.bucket === 'month') {
    for (let d = p.fromDate.slice(0, 7) + '-01'; d < p.toDate; d = shiftMonth(d, 1)) {
      const end = shiftMonth(d, 1) < p.toDate ? shiftMonth(d, 1) : p.toDate;
      const m = Number(d.slice(5, 7));
      out.push({ label: MONTHS[m - 1].slice(0, 3), fromDate: d, toDate: end, from: zonedToUtc(d, '00:00', tz), to: zonedToUtc(end, '00:00', tz) });
    }
    return out;
  }
  let i = 1;
  for (let d = p.fromDate; d < p.toDate; i++) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay() || 7;
    const next = addDays(d, 8 - wd);
    const end = next < p.toDate ? next : p.toDate;
    out.push({ label: `Н${i}`, fromDate: d, toDate: end, from: zonedToUtc(d, '00:00', tz), to: zonedToUtc(end, '00:00', tz) });
    d = end;
  }
  return out;
}
