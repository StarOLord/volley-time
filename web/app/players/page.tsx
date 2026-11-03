import type { Metadata } from 'next';
import { MIN_GROUPS_TO_INDEX, cityOf } from '../_lib/cities';
import { JsonLd, absolute, breadcrumbsLd, faqLd } from '../_lib/seo';
import { CLUBS_REVALIDATE, fetchCatalogClubs } from '../clubs/clubs.api';
import { citiesOf } from '../clubs/clubs.data';
import { PlayersLanding } from './PlayersLanding';
import { PLAYER_FAQ } from './players.data';

/** Лендинг для игроков: число групп и городов, ближайшие игры — из каталога (GET /api/v1/clubs, ISR).
 *  Запросы, под которые он собран, — pages/seo.md → «Игроки». */
export const revalidate = CLUBS_REVALIDATE;

const TITLE = 'Волейбол в вашем городе — найти группу и записаться на игру · Volley Time';
const DESCRIPTION =
  'Любительский волейбол для взрослых в Беларуси и России: группы по городам с расписанием, уровнем и ценой. ' +
  'Вступайте, записывайтесь и платите через Telegram — бесплатно для игроков.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/players' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/players' },
};

export default async function PlayersPage() {
  const clubs = (await fetchCatalogClubs()) ?? [];
  // Города с группами — ссылки на страницы городов, как плитки в секции «Города»
  const cities = citiesOf(clubs).filter(c => c.count >= MIN_GROUPS_TO_INDEX);
  return (
    <>
      <JsonLd
        data={[
          breadcrumbsLd([['Volley Time', '/'], ['Игрокам', '/players']]),
          {
            '@type': 'ItemList',
            name: 'Волейбол по городам',
            itemListElement: cities.map((c, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: `Волейбол ${cityOf(c.city).in}`,
              url: absolute(`/players/${cityOf(c.city).slug}`),
            })),
          },
          faqLd(PLAYER_FAQ),
        ]}
      />
      <PlayersLanding clubs={clubs} />
    </>
  );
}
