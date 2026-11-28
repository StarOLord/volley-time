/* ============================================================
   Mini App — правила подписей для экранов игрока и справочники.
   Данные — из API: события (_lib/api/events.ts) и всё личное игрока
   (_lib/api/player.ts), лента — _lib/api/feed.ts.
   ============================================================ */
import type { ApiEvent } from '../_lib/api/events';
import { monthGen, zoned } from '../_lib/api/format';
import { plural } from '../cabinet/cabinet.data';
import { perSession, sessionsName, validLabel, type Plan } from '../cabinet/plans/plans.data';

export { byn, plural } from '../cabinet/cabinet.data';
export { sessionsName, validLabel, perSession };

/* ---------- События ---------- */

/* Недели расписания (решение 04.11.2026): на главной — текущая неделя, полный список — /mini/schedule по неделям.
   Неделя — пн–вс в часовом поясе группы; ключ — «2026-11-02» (понедельник). */
export const keyDate = (key: string) => new Date(`${key}T00:00:00Z`);
const dateKey = (d: Date) => d.toISOString().slice(0, 10);
export const addDaysKey = (key: string, n: number) => dateKey(new Date(keyDate(key).getTime() + n * 86_400_000));

/** Понедельник недели дня «2026-11-05» → «2026-11-02». */
export const weekOf = (dayKey: string) => addDaysKey(dayKey, -((keyDate(dayKey).getUTCDay() + 6) % 7));

/** Неделя «сегодня» в часовом поясе группы. */
export const thisWeek = (timezone?: string) => weekOf(zoned(new Date(), timezone).key);

/** Диапазон недели: «16–22 ноября» / «30 ноября – 6 декабря». */
export function weekRange(week: string) {
  const a = keyDate(week);
  const b = keyDate(addDaysKey(week, 6));
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}–${b.getUTCDate()} ${monthGen(b.getUTCMonth() + 1)}`
    : `${a.getUTCDate()} ${monthGen(a.getUTCMonth() + 1)} – ${b.getUTCDate()} ${monthGen(b.getUTCMonth() + 1)}`;
}

/** Заголовок недели: «Эта неделя», «Следующая неделя», иначе диапазон «16–22 ноября» / «30 ноября – 6 декабря». */
export function weekTitle(week: string, current: string) {
  if (week === current) return 'Эта неделя';
  if (week === addDaysKey(current, 7)) return 'Следующая неделя';
  return weekRange(week);
}

/** Сколько недель между понедельниками «2026-11-23» и «2026-12-07» → 2. */
export const weeksBetween = (from: string, to: string) => Math.round((keyDate(to).getTime() - keyDate(from).getTime()) / (7 * 86_400_000));

const DOW_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DOW_FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
/** «Пн» по номеру дня недели 0–6 (пн — 0). */
export const dowShort = (i: number) => DOW_SHORT[i];
/** «Среда, 25 ноября» по ключу дня. */
export function dayTitle(key: string) {
  const d = keyDate(key);
  return `${DOW_FULL[(d.getUTCDay() + 6) % 7]}, ${d.getUTCDate()} ${monthGen(d.getUTCMonth() + 1)}`;
}

/** «СР» → «Ср». */
export const dowLabel = (dow: string) => dow.charAt(0) + dow.slice(1).toLowerCase();
/** «Ср 28 мая». */
export const dateLabel = (e: Pick<ApiEvent, 'dow' | 'dnum' | 'month'>) => `${dowLabel(e.dow)}, ${e.dnum} ${e.month}`;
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

/** «За 2 часа» / «За час» / «Выключены» — подпись строки «Напоминания» в профиле. */
export function remindersLabel(r: { on: boolean; lead: '2h' | '1h' }) {
  return !r.on ? 'Выключены' : r.lead === '1h' ? 'За час' : 'За 2 часа';
}

/* ---------- Абонементы ---------- */

export const sessionsLeftWord = (n: number) => plural(n, ['сессия', 'сессии', 'сессий']);
export const perSessionLabel = (p: Plan) => {
  const v = perSession(p);
  return v === null ? '' : `${v.toFixed(2).replace('.', ',')} Br за сессию`;
};

/** Роль в группе — подпись в шторке «Мои группы» и в шапке главной (игрок и организатор — одни слова). */
export const ROLE_LABEL: Record<string, string> = { owner: 'Владелец', organizer: 'Администратор', coach: 'Тренер', player: 'Игрок', guest: 'Игрок' };
export const roleLabel = (role: string) => ROLE_LABEL[role] ?? role;

/** «Владелец · 24 игрока» / «Организатор · игроков пока нет» — подпись группы у организатора. */
export const orgPlayersLabel = (role: string, players: number) =>
  `${roleLabel(role)} · ${players ? `${players} ${plural(players, ['игрок', 'игрока', 'игроков'])}` : 'игроков пока нет'}`;
