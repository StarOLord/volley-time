import { Caption, Card, Chip, Heading, Numeral } from '@volley/design-system';
import { OrgAvatar } from '../../../_components/OrgAvatar/OrgAvatar';
import { JOIN_LABEL, br, clubRoute, eventDate, nextEvent, seatsLeft, seatsWord, type Club } from '../../clubs.data';
import styles from './ClubCard.module.css';

/** Карточка группы в каталоге: кто, где, как вступить и ближайшая игра. Вся карточка — ссылка на страницу группы. */
export function ClubCard({ club }: { club: Club }) {
  const next = nextEvent(club);
  const left = next ? seatsLeft(next) : 0;
  return (
    <a href={clubRoute(club.slug)} className={styles.link}>
    <Card radius="block" className={styles.card}>
      <div className={styles.head}>
        <OrgAvatar org={{ id: club.slug, name: club.name, logo: club.logo }} size="lg" label={false} />
        <div className={styles.titles}>
          <Heading as="h3" size="2xl" className={styles.name}>{club.name}</Heading>
          <Caption as="span">{club.district ? `${club.city} · ${club.district}` : club.city}</Caption>
        </div>
      </div>

      <p className={styles.tagline}>{club.tagline}</p>

      <div className={styles.chips}>
        <Chip tone={club.privacy.joinMode === 'open' ? 'grass' : 'amber'} size="md" pill dot>
          {JOIN_LABEL[club.privacy.joinMode]}
        </Chip>
        {club.perWeek ? <Chip size="md" pill>{club.days}</Chip> : null}
      </div>

      <div className={styles.foot}>
        <div className={styles.next}>
          {next ? (
            <>
              <span className={styles.nextDate}>{eventDate(next)} · {next.time}</span>
              <span className={left ? styles.seats : styles.full}>
                {left ? `${left} ${seatsWord(left)} свободно` : `мест нет · лист ожидания`}
              </span>
            </>
          ) : (
            <>
              <span className={styles.nextDate}>Игр пока нет</span>
              <span className={styles.seats}>расписание появится в Mini App</span>
            </>
          )}
        </div>
        {club.price !== null ? <Numeral size="3xl" className={styles.price}>{br(club.price)}</Numeral> : null}
      </div>
    </Card>
    </a>
  );
}
