/* ---------- Формат данных API для экранов ----------
   Деньги в API — копейки (`*Kop`), время — ISO UTC; показываем в часовом поясе организации
   (`timezone` события или организации). Один набор правил для кабинета и Mini App. */

/** 1550 → «15,50 Br». */
export const brKop = (kop: number) => `${(kop / 100).toFixed(2).replace('.', ',')} Br`;
/** 1500 → «15 Br», 1550 → «15,50 Br» — короткая цена без нулевых копеек. */
export const brShort = (kop: number) => (kop % 100 === 0 ? `${kop / 100} Br` : brKop(kop));

/** «15,5» / «15.5» → 1550 коп.; пусто или мусор — NaN. */
export const kopOf = (s: string) => {
  const n = s.trim() === '' ? Number.NaN : Number(s.replace(',', '.').replace(/\s/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : Number.NaN;
};

export const DEFAULT_TZ = 'Europe/Minsk';

const MONTH_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const DOW_UP = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];

/** Части даты в часовом поясе: год, месяц (1–12), день, день недели (0 — вс), «HH:mm». */
export function zoned(iso: string | Date, timeZone = DEFAULT_TZ) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map(x => [x.type, x.value]),
  ) as Record<string, string>;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    weekday: wd,
    time: `${p.hour}:${p.minute}`,
    /** «2026-10-16» — ключ дня. */
    key: `${p.year}-${p.month.padStart(2, '0')}-${p.day.padStart(2, '0')}`,
  };
}

/** «СР». */
export const dowUpper = (weekday: number) => DOW_UP[weekday];
/** «мая». */
export const monthGen = (month: number) => MONTH_GEN[month - 1];

/** «16 окт» / «Сегодня 14:22» / «Вчера 19:31» / «24 мая 17:00» — время записи в ленте и кассе. */
export function whenLabel(iso: string, timeZone = DEFAULT_TZ, now = new Date()) {
  const z = zoned(iso, timeZone);
  const today = zoned(now, timeZone).key;
  const yesterday = zoned(new Date(now.getTime() - 86_400_000), timeZone).key;
  if (z.key === today) return `Сегодня ${z.time}`;
  if (z.key === yesterday) return `Вчера ${z.time}`;
  return `${z.day} ${monthGen(z.month)} ${z.time}`;
}

/** «28 мая». */
export function dayLabel(iso: string, timeZone = DEFAULT_TZ) {
  const z = zoned(iso, timeZone);
  return `${z.day} ${monthGen(z.month)}`;
}

/** «только что», «12 мин», «3 ч», «2 дн» — сколько прошло. */
export function agoLabel(iso: string, now = Date.now()) {
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} ч` : `${Math.floor(h / 24)} дн`;
}

/** Стабильный цвет монограммы по id и инициалы по имени. */
const TONES = ['flame', 'ink', 'amber', 'grass', 'orange'] as const;
export const toneOf = (id: string) => TONES[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];
export const initialsOf = (name: string) => {
  const w = name.split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '') + (w[1]?.[0] ?? w[0]?.[1] ?? '')).toUpperCase();
};
