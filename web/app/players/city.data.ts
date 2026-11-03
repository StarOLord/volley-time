/* ============================================================
   Страница города (/players/<город>): группы города, вопросы с ответами из данных каталога,
   заголовок и описание для поиска. Описание — pages/players.md → «Страницы городов», pages/seo.md.
   ============================================================ */
import { MIN_GROUPS_TO_INDEX, cityOf, inCity, type City } from '../_lib/cities';
import { br, groupsWord, type Club } from '../clubs/clubs.data';
import type { CityView } from './PlayersLanding';

/** Перечисление: «A, B и C». */
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} и ${xs[xs.length - 1]}` : xs[0] ?? '');
const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];

/** Цены разовой игры в группах города: «от 10 до 15 Br» / «15 Br». null — цен нет. */
function priceRange(clubs: Club[]): { min: number; text: string } | null {
  const prices = clubs.map(c => c.price).filter((p): p is number => p !== null);
  if (!prices.length) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return { min, text: min === max ? br(min) : `от ${br(min).replace(' Br', '')} до ${br(max)}` };
}

/** Вопросы о волейболе в городе — ответы собраны из каталога, без выдуманных фактов. */
function cityFaq(city: City, clubs: Club[]): { q: string; a: string }[] {
  const n = clubs.length;
  const faq: { q: string; a: string }[] = [];
  const names = clubs.slice(0, 5).map(c => `«${c.name}»`);
  const districts = uniq(clubs.map(c => c.district)).slice(0, 6);
  faq.push({
    q: `Где поиграть в волейбол ${city.in}?`,
    a: n
      ? `В каталоге Volley Time ${n} ${groupsWord(n)} ${city.in}: ${list(names)}${n > names.length ? ' и другие' : ''}.` +
        (districts.length ? ` Играют в районах: ${list(districts)}.` : '') +
        ' На странице группы — расписание, зал, цена и свободные места на ближайшие игры.'
      : `Открытых групп ${city.in} в каталоге пока нет. Закрытую группу открывают по ссылке организатора — попросите её у знакомых игроков.`,
  });
  const price = priceRange(clubs);
  if (price) {
    faq.push({
      q: `Сколько стоит игра в волейбол ${city.in}?`,
      a: `Разовая игра в группах ${city.of} — ${price.text}. Цену задаёт организатор, она указана на странице группы. Для игрока сервис бесплатный, а в группах с абонементами игра выходит дешевле.`,
    });
  }
  const novice = clubs.filter(c => c.level === 'novice').length;
  if (novice) {
    faq.push({
      q: `Есть ли ${city.in} группы для начинающих?`,
      a: `Да, ${novice} ${groupsWord(novice)} начального уровня — туда приходят взрослые, которые только начинают играть. Уровень группы указан в её карточке в каталоге.`,
    });
  }
  return faq;
}

/** Данные страницы города. Город ищется в справочнике и среди городов каталога; нет нигде — null (404). */
export function cityView(city: City, clubs: Club[]): CityView {
  const own = clubs.filter(c => inCity(city)(c.city));
  const counts = new Map<string, { city: City; count: number }>();
  clubs.forEach(c => {
    const other = cityOf(c.city);
    if (other.slug === city.slug) return;
    const row = counts.get(other.slug) ?? { city: other, count: 0 };
    row.count += 1;
    counts.set(other.slug, row);
  });
  const others = [...counts.values()]
    .filter(o => o.count >= MIN_GROUPS_TO_INDEX)
    .sort((a, b) => Number(b.city.country === city.country) - Number(a.city.country === city.country) || b.count - a.count || a.city.name.localeCompare(b.city.name, 'ru'));
  return { city, clubs: own, others, faq: cityFaq(city, own) };
}

/** Заголовок и описание для поиска: «Волейбол в Гомеле — группы, расписание, цены». */
export function cityMeta({ city, clubs }: CityView): { title: string; description: string; indexable: boolean } {
  const n = clubs.length;
  const price = priceRange(clubs);
  return {
    title: `Волейбол ${city.in} — группы, расписание и цены · Volley Time`,
    description: n
      ? `Где поиграть в волейбол ${city.in}: ${n} ${groupsWord(n)} для взрослых${price ? `, игра от ${br(price.min)}` : ''}. ` +
        'Расписание, уровень и свободные места — вступайте и записывайтесь через Telegram.'
      : `Любительский волейбол ${city.in}: группы для взрослых с расписанием и ценой, запись и оплата через Telegram.`,
    indexable: n >= MIN_GROUPS_TO_INDEX,
  };
}
