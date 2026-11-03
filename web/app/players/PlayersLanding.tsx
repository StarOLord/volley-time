'use client';

import { ScrollProgress } from '../_components/ScrollProgress/ScrollProgress';
import { SiteNav } from '../_components/SiteNav/SiteNav';
import type { City } from '../_lib/cities';
import { FaqSection } from '../_sections/FaqSection';
import { SiteFooter } from '../_sections/SiteFooter';
import { CLUBS_ROUTES, citiesOf, citiesWord, groupsWord, type Club } from '../clubs/clubs.data';
import { PlayersBeforeAfter } from './_sections/PlayersBeforeAfter';
import { PlayersCities } from './_sections/PlayersCities';
import { PlayersCityGroups } from './_sections/PlayersCityGroups';
import { PlayersFeatures } from './_sections/PlayersFeatures';
import { PlayersFinal } from './_sections/PlayersFinal';
import { PlayersHero } from './_sections/PlayersHero';
import { PlayersHow } from './_sections/PlayersHow';
import { PlayersJoinModes } from './_sections/PlayersJoinModes';
import { PLAYER_FAQ, PLAYER_FOOTER, PLAYER_LINKS, PLAYER_NAV } from './players.data';
import styles from '../Landing.module.css';

/** Страница города: город, его группы, другие города и вопросы о волейболе в этом городе. */
export interface CityView {
  city: City;
  clubs: Club[];
  others: { city: City; count: number }[];
  faq: { q: string; a: string }[];
}

/** Кегль «Волейбол в …» по самому длинному слову (перенос — по пробелу и дефису; широкие Ж, Ш, Ы, М… — за 1,35):
 *  до 8 букв, как «Волейбол», помещается display-1, до 9,5 — display-2, до 12 — display-3, длиннее — display-4. */
const WIDE = new Set('жшщымюф');
function cityTitleSize(phrase: string) {
  const width = (w: string) => [...w.toLowerCase()].reduce((n, ch) => n + (WIDE.has(ch) ? 1.35 : 1), 0);
  const longest = Math.max(...phrase.split(/[\s-]+/).map(width));
  return longest <= 8 ? 'display-1' : longest <= 9.5 ? 'display-2' : longest <= 12 ? 'display-3' : 'display-4';
}

/** Лендинг для игроков: поиск группы в своём городе и вступление (описание — pages/players.md).
 *  С `city` — страница города «Волейбол в Гомеле» (/players/<город>): вместо плиток городов — группы города.
 *  Группы каталога — с сервера (page.tsx). */
export function PlayersLanding({ clubs, city }: { clubs: Club[]; city?: CityView }) {
  const cityCount = citiesOf(clubs).length;
  const cities = `${cityCount} ${citiesWord(cityCount)}`;
  const nav = city ? PLAYER_NAV.map(l => (l.href === '#cities' ? { href: '#groups', label: 'Группы' } : l)) : PLAYER_NAV;
  return (
    <div className={styles.page}>
      <ScrollProgress />
      <SiteNav links={nav} startHref={PLAYER_LINKS.catalog} startLabel="Найти группу" logoHref={city ? CLUBS_ROUTES.players : '#top'} />
      <main id="top">
        {city ? (
          <PlayersHero
            badge={city.clubs.length ? `${city.clubs.length} ${groupsWord(city.clubs.length)} ${city.city.in}` : null}
            title={<>Волейбол<br /><span className={styles.accent}>{city.city.in}</span></>}
            titleSize={cityTitleSize(city.city.in)}
            lead={`Любительские волейбольные группы ${city.city.of} на одной странице: расписание, уровень и цена. Вступайте, записывайтесь и платите через Telegram — без чатов и плюсиков`}
            findHref="#groups"
          />
        ) : (
          <PlayersHero badge={clubs.length ? `${clubs.length} ${groupsWord(clubs.length)} · ${cities}` : null} />
        )}
        {city ? <PlayersCityGroups city={city.city} clubs={city.clubs} others={city.others} /> : <PlayersCities clubs={clubs} />}
        <PlayersBeforeAfter />
        <PlayersFeatures groups={clubs.length} cities={cities} />
        <PlayersHow />
        <PlayersJoinModes />
        <FaqSection items={city ? [...city.faq, ...PLAYER_FAQ] : PLAYER_FAQ} help={PLAYER_LINKS.help} />
        <PlayersFinal />
      </main>
      <SiteFooter columns={PLAYER_FOOTER} note="Волейбольные группы вашего города: поиск, запись и оплата в Telegram." />
    </div>
  );
}
