/* ============================================================
   Mini App — правила подписей для экранов игрока и справочники.
   Данные — из API: события (_lib/api/events.ts) и всё личное игрока
   (_lib/api/player.ts), лента — _lib/api/feed.ts. В Mini App организатора (/mini/org)
   демо-данные кабинета (useOrgData) остались только у «Отчёта».
   ============================================================ */
import type { ApiEvent } from '../_lib/api/events';
import { plural } from '../cabinet/cabinet.data';
import { perSession, sessionsName, validLabel, type Plan } from '../cabinet/plans/plans.data';

export { byn, plural } from '../cabinet/cabinet.data';
export { sessionsName, validLabel, perSession };

/** Цена по умолчанию в формах организатора Mini App (демо). */
export const PRICE = 15;

/* ---------- События ---------- */

/** «СР» → «Ср». */
export const dowLabel = (dow: string) => dow.charAt(0) + dow.slice(1).toLowerCase();
/** «Ср 28 мая». */
export const dateLabel = (e: Pick<ApiEvent, 'dow' | 'dnum' | 'month'>) => `${dowLabel(e.dow)} ${e.dnum} ${e.month}`;
/** «20:00–22:00». */
export const timeRange = (e: ApiEvent) => `${e.t}–${e.endT}`;
/** «2 ч», «1,5 ч», «45 мин». */
export function duration(e: ApiEvent) {
  const m = e.dto.durationMin;
  if (m < 60) return `${m} мин`;
  return `${String(Math.round((m / 60) * 10) / 10).replace('.', ',')} ч`;
}
/** Зал и адрес. */
export const venueLine = (e: ApiEvent) => (e.dto.venue?.address ? `${e.dto.venue.name}, ${e.dto.venue.address}` : e.venue);
export const isFull = (e: ApiEvent) => e.dto.seatsFree <= 0;

/** «мест» по числу. */
export const seatsWord = (n: number) => plural(n, ['место', 'места', 'мест']);

/** «через 1 д 4 ч», «через 35 мин» — сколько осталось до момента. */
export function untilLabel(iso: string, now = Date.now()) {
  const min = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60_000));
  if (min < 60) return `через ${min} мин`;
  const h = Math.floor(min / 60);
  if (h < 24) return `через ${h} ч${min % 60 ? ` ${min % 60} мин` : ''}`;
  return `через ${Math.floor(h / 24)} д${h % 24 ? ` ${h % 24} ч` : ''}`;
}

/* ---------- Напоминания ---------- */

/** «за 24 ч и за 2 ч», «за 2 ч», «выключены» — подпись строки «Напоминания» в профиле. */
export function remindersLabel(r: { '24h': boolean; '2h': boolean }) {
  const on = [r['24h'] && 'за 24 ч', r['2h'] && 'за 2 ч'].filter(Boolean);
  return on.length ? `${on.join(' и ')} до тренировки` : 'выключены';
}

/* ---------- Абонементы ---------- */

export const sessionsLeftWord = (n: number) => plural(n, ['сессия', 'сессии', 'сессий']);
export const perSessionLabel = (p: Plan) => {
  const v = perSession(p);
  return v === null ? '' : `${v.toFixed(2).replace('.', ',')} Br за сессию`;
};
