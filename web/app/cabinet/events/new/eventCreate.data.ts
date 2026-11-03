/* ============================================================
   Новая тренировка — справочники и значения по умолчанию
   (источник — screens-web-forms.jsx: WebEventCreate).
   ============================================================ */

/** Когда закрывается запись. */
export const CLOSE_BEFORE = ['за 1 ч', 'за 2 ч', 'за 6 ч', 'за 24 ч'] as const;
export type CloseBefore = (typeof CLOSE_BEFORE)[number];

/** Минуты до начала, когда закрывается запись (closeBeforeMin в API). */
export const CLOSE_BEFORE_MIN: Record<CloseBefore, number> = { 'за 1 ч': 60, 'за 2 ч': 120, 'за 6 ч': 360, 'за 24 ч': 1440 };

export const EVENT_DEFAULTS = {
  title: 'Основа',
  from: '20:00',
  to: '22:00',
  capacity: 14,
  closeBefore: 'за 2 ч' as CloseBefore,
  price: '15',
};

/** Локальная дата → «2026-06-06». */
export const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Дата по умолчанию — завтра. */
export const defaultDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return isoDate(d);
};

/** getDay() (0 — вс) → ISO-день недели API (1 — пн … 7 — вс). */
export const isoWeekday = (d: number) => (d === 0 ? 7 : d);

/** «20:00», «22:30» → 150. Конец раньше начала — через полночь. */
export function minutesBetween(from: string, to: string) {
  const m = (t: string) => {
    const [h, mm] = t.split(':').map(Number);
    return h * 60 + mm;
  };
  const d = m(to) - m(from);
  return d > 0 ? d : d + 24 * 60;
}

/** Пределы основного состава. */
export const CAPACITY = { min: 2, max: 40 };

/** Серия сразу создаёт и оплачивает события на 8 недель вперёд; дальше их дописывает планировщик. */
export const SERIES_HORIZON_MS = 56 * 86_400_000;

/** «15,5» / «15.5» → 15.5; пусто или мусор — NaN. */
export const parseMoney = (s: string) => (s.trim() === '' ? Number.NaN : Number(s.replace(',', '.').replace(/\s/g, '')));
