/* Короткая ссылка группы: транслит названия, при занятости — «-2», «-3»…
   Те же правила, что во фронте (web/app/cabinet/organizations/organizations.data.ts). */

export const SLUG_LIMITS = { min: 3, max: 32 };
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l',
  м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh',
  щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ў: 'u',
};

/** «СпайкКлуб Гомель» → «spaykklub-gomel». */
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

/** Первая свободная ссылка; `taken` — занятые (существующие + зарезервированные). */
export function pickSlug(name: string, taken: (slug: string) => boolean): string | null {
  let base = slugify(name);
  if (!base) return null;
  if (base.length < SLUG_LIMITS.min) base = `${base}-club`;
  let slug = base;
  for (let n = 2; taken(slug); n++) slug = `${base.slice(0, SLUG_LIMITS.max - String(n).length - 1)}-${n}`;
  return slug;
}
