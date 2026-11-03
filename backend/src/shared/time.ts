import { sql } from 'drizzle-orm';

/* Время: в БД — UTC; срок отмены, серии, напоминания и «сегодня/завтра» — в поясе организации
   (BACKEND_PLAN §6). Без библиотек: смещение пояса — через Intl. */

const pad = (n: number) => String(n).padStart(2, '0');

function parts(date: Date, tz: string) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
  }).formatToParts(date);
  const get = (t: string) => p.find(x => x.type === t)!.value;
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    second: Number(get('second')),
    weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday')) + 1,
  };
}

/** Смещение пояса в момент `date`, мс (Минск: +3 ч). */
export function tzOffsetMs(date: Date, tz: string): number {
  const p = parts(date, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000;
}

/** Местные дата и время в поясе → момент UTC. «2026-06-03», «20:00», Europe/Minsk → 17:00Z. */
export function zonedToUtc(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let utc = guess - tzOffsetMs(new Date(guess), tz);
  // Переход на летнее время: смещение в найденный момент может отличаться
  const second = guess - tzOffsetMs(new Date(utc), tz);
  if (second !== utc) utc = second;
  return new Date(utc);
}

/** Местная дата «YYYY-MM-DD» момента в поясе. */
export function localDate(date: Date, tz: string): string {
  const p = parts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** ISO-день недели местной даты «YYYY-MM-DD» (1 — пн). */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** «ср, 3 июня, 20:00» — для уведомлений. */
export function formatLocal(date: Date, tz: string): string {
  const day = new Intl.DateTimeFormat('ru-RU', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'long' }).format(date);
  const time = new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  return `${day}, ${time}`;
}

export const MIN = 60_000;

/** Момент как параметр SQL для сравнения с вычисляемым выражением (drizzle не знает его тип). */
export const tsParam = (d: Date) => sql`${d.toISOString()}::timestamptz`;
