/* ============================================================
   Создание организации из кабинета (POST /api/v1/orgs).
   Короткую ссылку и часовой пояс задаёт система, человек их не вводит:
   ссылку — бэкенд (транслит, при занятости «-2», «-3»), пояс — устройство.
   Здесь — поля формы, проверка до запроса и предпросмотр ссылки (те же правила транслита,
   что в backend/src/shared/slug.ts; занятость знает только бэкенд).
   ============================================================ */

/** Поля, которые заполняет человек. Короткую ссылку и часовой пояс задаёт система. */
export interface NewOrganization {
  name: string;
  city: string;
  description: string;
}

export const NEW_ORG_DEFAULTS: NewOrganization = { name: '', city: '', description: '' };

export const SLUG_LIMITS = { min: 3, max: 32 };
export const NAME_MAX = 60;

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ў: 'u',
};

/** «СпайкКлуб Гомель» → «spaykklub-gomel»: латиница, цифры, дефис. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .split('')
    .map(ch => TRANSLIT[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_LIMITS.max)
    .replace(/-+$/g, '');
}

/** Предпросмотр ссылки до создания. Итоговую (с «-2», если занята) возвращает POST /orgs. */
export function previewSlug(name: string): string {
  const base = slugify(name);
  return base && base.length < SLUG_LIMITS.min ? `${base}-club` : base;
}

/** Часовой пояс — автоматически, по устройству; не удалось определить — Минск. */
export function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Minsk';
  } catch {
    return 'Europe/Minsk';
  }
}

/** «Europe/Minsk (UTC+3)». */
export function timezoneLabel(tz: string): string {
  try {
    const off = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(new Date())
      .find(p => p.type === 'timeZoneName')?.value;
    return off ? `${tz} (${off.replace('GMT', 'UTC')})` : tz;
  } catch {
    return tz;
  }
}

export type NewOrgErrors = Partial<Record<'name' | 'city', string>>;

export function validateNewOrg(o: NewOrganization): NewOrgErrors {
  const e: NewOrgErrors = {};
  const name = o.name.trim();
  if (!name) e.name = 'Введите название — его увидят игроки в боте и Mini App';
  else if (name.length > NAME_MAX) e.name = `Не длиннее ${NAME_MAX} символов`;
  else if (!slugify(name)) e.name = 'Добавьте в название хотя бы одну букву или цифру — из них соберётся ссылка';
  if (!o.city.trim()) e.city = 'Укажите город — по нему игроки найдут группу';
  return e;
}
