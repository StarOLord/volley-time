import { Button, Card, EmptyState, Heading } from '@volley/design-system';
import { Reveal } from '../../_components/Reveal/Reveal';
import type { City } from '../../_lib/cities';
import { SectionHead } from '../../_sections/SectionHead';
import { ClubCard } from '../../clubs/_components/ClubCard/ClubCard';
import { groupsWord, type Club } from '../../clubs/clubs.data';
import { PLAYER_LINKS } from '../players.data';
import styles from '../../Landing.module.css';
import cs from '../../clubs/Clubs.module.css';
import ps from '../Players.module.css';

interface PlayersCityGroupsProps {
  city: City;
  /** Группы каталога в этом городе. */
  clubs: Club[];
  /** Другие города с группами — перелинковка страниц городов. */
  others: { city: City; count: number }[];
}

/** Страница города: группы каталога в этом городе карточками, пустое состояние, ссылки на другие города. */
export function PlayersCityGroups({ city, clubs, others }: PlayersCityGroupsProps) {
  // Фильтр каталога — по названию, как его записал организатор
  const catalogHref = clubs.length ? PLAYER_LINKS.city(clubs[0].city) : PLAYER_LINKS.catalog;
  return (
    <section id="groups" className={styles.section}>
      <div className={styles.wrap}>
        <SectionHead title={<>Группы<br />{city.in}</>}>
          {clubs.length
            ? `${clubs.length} ${groupsWord(clubs.length)} с расписанием и ценой. Откройте группу, чтобы увидеть ближайшие игры и вступить.`
            : 'Открытых групп в каталоге пока нет. Загляните в каталог других городов или позовите своего организатора.'}
        </SectionHead>

        {clubs.length ? (
          <>
            <div className={cs.grid}>
              {clubs.map((c, i) => (
                <Reveal key={c.slug} index={i % 3}>
                  <ClubCard club={c} />
                </Reveal>
              ))}
            </div>
            <Reveal className={ps.cityMore}>
              <Button variant="ghost" icon="arrowR" href={catalogHref}>Открыть в каталоге</Button>
            </Reveal>
          </>
        ) : (
          <Reveal as={Card} radius="block" className={cs.empty}>
            <EmptyState
              icon="search"
              tone="flame"
              title={`Групп ${city.in} пока нет`}
              description="Закрытые группы в каталоге не показываются — их открывают по ссылке организатора. Ведёте группу сами? Создайте её в Volley Time, и игроки найдут вас здесь."
              actions={
                <>
                  <Button variant="ink" href={PLAYER_LINKS.catalog}>Все группы</Button>
                  <Button variant="ghost" href={PLAYER_LINKS.organizers}>Я организатор</Button>
                </>
              }
            />
          </Reveal>
        )}

        {others.length ? (
          <Reveal as="nav" aria-label="Волейбол в других городах" className={ps.otherCities}>
            <Heading as="h3" size="title-3">Волейбол в других городах</Heading>
            <div className={ps.otherList}>
              {others.map(o => (
                <Button key={o.city.slug} variant="ghost" size="sm" href={PLAYER_LINKS.cityPage(o.city.slug)}>
                  {o.city.name} · {o.count}
                </Button>
              ))}
            </div>
          </Reveal>
        ) : null}
      </div>
    </section>
  );
}
