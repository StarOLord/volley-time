import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cityBySlug, cityOf } from '../../_lib/cities';
import { JsonLd, absolute, breadcrumbsLd, faqLd } from '../../_lib/seo';
import { CLUBS_REVALIDATE, fetchCatalogClubs } from '../../clubs/clubs.api';
import { LEVEL_LABEL, type Club } from '../../clubs/clubs.data';
import { cityMeta, cityView } from '../city.data';
import { PlayersLanding } from '../PlayersLanding';
import { PLAYER_FAQ } from '../players.data';

/** Страница города «Волейбол в Гомеле» (pages/players.md → «Страницы городов»): группы каталога в городе, ISR.
 *  Город — из справочника (_lib/cities.ts) или из городов групп каталога; иначе 404.
 *  Пока в городе нет групп, страница закрыта от индексации (MIN_GROUPS_TO_INDEX). */
export const revalidate = CLUBS_REVALIDATE;
export const dynamicParams = true;

type Params = { params: { city: string } };

/** Каталог для страницы города. Недоступный API — ошибка, а не «групп нет»: ISR оставит прошлую версию
 *  страницы, и город не выпадет из индекса из-за минутного сбоя. */
async function catalog(): Promise<Club[]> {
  const clubs = await fetchCatalogClubs();
  if (!clubs) throw new Error('Каталог недоступен');
  return clubs;
}

/** Заранее — города, где уже есть группы; остальные собираются при первом заходе. */
export async function generateStaticParams() {
  const clubs = await fetchCatalogClubs().catch(() => null);
  return [...new Set((clubs ?? []).map(c => cityOf(c.city).slug))].map(city => ({ city }));
}

async function load(slug: string) {
  const clubs = await catalog();
  const city = cityBySlug(slug, clubs.map(c => c.city));
  return city ? { clubs, view: cityView(city, clubs) } : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const data = await load(params.city);
  if (!data) return {};
  const { title, description, indexable } = cityMeta(data.view);
  const url = `/players/${data.view.city.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url },
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

export default async function CityPage({ params }: Params) {
  const data = await load(params.city);
  if (!data) notFound();
  const { view, clubs } = data;
  const path = `/players/${view.city.slug}`;
  return (
    <>
      <JsonLd
        data={[
          breadcrumbsLd([['Volley Time', '/'], ['Игрокам', '/players'], [`Волейбол ${view.city.in}`, path]]),
          {
            '@type': 'ItemList',
            name: `Волейбольные группы ${view.city.of}`,
            itemListElement: view.clubs.map((c, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              item: {
                '@type': 'SportsOrganization',
                name: c.name,
                url: absolute(`/${c.slug}`),
                sport: 'Волейбол',
                description: c.tagline || undefined,
                ...(c.logo ? { logo: c.logo } : {}),
                ...(c.level ? { audience: { '@type': 'Audience', audienceType: `${LEVEL_LABEL[c.level]} уровень` } } : {}),
                address: {
                  '@type': 'PostalAddress',
                  addressLocality: view.city.name,
                  ...(view.city.country ? { addressCountry: view.city.country } : {}),
                },
              },
            })),
          },
          faqLd([...view.faq, ...PLAYER_FAQ]),
        ]}
      />
      <PlayersLanding clubs={clubs} city={view} />
    </>
  );
}
