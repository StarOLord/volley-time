import { Button, Card, Field, Heading, Icon, Numeral } from '@volley/design-system';
import { Reveal } from '../../_components/Reveal/Reveal';
import { cityOf } from '../../_lib/cities';
import { SectionHead } from '../../_sections/SectionHead';
import { citiesOf, eventDate, groupsWord, nextEvent, type Club } from '../../clubs/clubs.data';
import { PLAYER_LINKS } from '../players.data';
import styles from '../../Landing.module.css';
import ps from '../Players.module.css';

/** Города каталога: поиск по названию и плитка на каждый город со ссылкой на страницу города («Волейбол в Гомеле»). */
export function PlayersCities({ clubs }: { clubs: Club[] }) {
  const cities = citiesOf(clubs);
  return (
    <section id="cities" className={styles.section}>
      <div className={styles.wrap}>
        <SectionHead title={<>Группы<br />в вашем городе</>}>
          В каталоге только открытые группы с расписанием и ценой.
        </SectionHead>

        <Reveal as="form" action={PLAYER_LINKS.catalog} method="get" role="search" className={ps.search}>
          <Field
            name="q"
            icon="search"
            placeholder="Название группы, район или зал"
            aria-label="Поиск группы"
            className={ps.searchField}
          />
          <Button type="submit" variant="ink">Найти</Button>
        </Reveal>

        <div className={ps.cities}>
          {cities.map(({ city, count }, i) => {
            const soonest = clubs
              .filter(c => c.city === city)
              .map(nextEvent)
              .find(Boolean);
            return (
              <Reveal key={city} index={i}>
                <a href={PLAYER_LINKS.cityPage(cityOf(city).slug)} className={ps.cityLink}>
                <Card radius="block" className={ps.city}>
                  <Heading as="h3" size="title-3">{city}</Heading>
                  <div className={ps.cityCount}>
                    <Numeral size="5xl">{count}</Numeral>
                    <span className={ps.cityWord}>{groupsWord(count)}</span>
                  </div>
                  <span className={ps.cityNext}>
                    {soonest ? `Ближайшая игра: ${eventDate(soonest)}` : 'Расписание готовится'}
                    <Icon name="arrowR" size={18} className={ps.cityArrow} />
                  </span>
                </Card>
                </a>
              </Reveal>
            );
          })}
          <Reveal index={cities.length}>
            <a href={PLAYER_LINKS.catalog} className={ps.cityLink}>
            <Card variant="hero" radius="block" className={ps.city}>
              <Heading as="h3" size="title-3">Все группы</Heading>
              <div className={ps.cityCount}>
                <Numeral size="5xl">{clubs.length}</Numeral>
                <span className={ps.cityWordOnHero}>{groupsWord(clubs.length)}</span>
              </div>
              <span className={ps.cityNextOnHero}>
                Открыть каталог
                <Icon name="arrowR" size={18} className={ps.cityArrow} />
              </span>
            </Card>
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
