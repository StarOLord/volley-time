/* Адрес страницы города /players/<slug> — для пинга IndexNow. Справочник городов (падежи, страны) живёт во фронте
   (web/app/_lib/cities.ts, cityOf); здесь — только slug: почти всегда это транслит названия, а расходятся
   с транслитом лишь slug из справочника, записанные иначе («Бобруйск» → bobruisk), и другие написания
   («СПб», «Homel»). Их и держит EXCEPTIONS. Расхождение со справочником ловит city-slug.spec.ts. */
import { slugify } from './slug';

/** Те же правила сравнения, что cityKey во фронте: без регистра, «ё», «г.» и лишних пробелов. */
const cityKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/^(г\.|город)\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Название (cityKey) → slug справочника, где он не совпадает с транслитом. */
const EXCEPTIONS: Record<string, string> = {
  бобруйск: 'bobruisk',
  homel: 'gomel',
  hrodna: 'grodno',
  'нижний новгород': 'nizhny-novgorod',
  хабаровск: 'khabarovsk',
  махачкала: 'makhachkala',
  астрахань: 'astrakhan',
  архангельск: 'arkhangelsk',
  'великий новгород': 'veliky-novgorod',
  балашиха: 'balashikha',
  химки: 'khimki',
  мытищи: 'mytishchi',
  'нижний тагил': 'nizhny-tagil',
  волжский: 'volzhsky',
  петербург: 'sankt-peterburg',
  спб: 'sankt-peterburg',
  питер: 'sankt-peterburg',
  ростов: 'rostov-na-donu',
};

/** Город группы (свободный текст организатора) → slug страницы города, как cityOf(...).slug во фронте. */
export function citySlug(city: string): string {
  const key = cityKey(city);
  return EXCEPTIONS[key] ?? slugify(city.trim().replace(/^(г\.|город)\s*/i, ''));
}
