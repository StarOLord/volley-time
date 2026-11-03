import { Caption, Card, Heading, Icon } from '@volley/design-system';
import { Reveal } from '../../_components/Reveal/Reveal';
import { SectionHead } from '../../_sections/SectionHead';
import { JOIN_MODES } from '../players.data';
import styles from '../../Landing.module.css';

/** Два режима вступления — как их задаёт организатор в настройках группы. */
export function PlayersJoinModes() {
  return (
    <section className={styles.section}>
      <div className={styles.wrap}>
        <SectionHead title={<>Открытые<br />и закрытые группы</>}>
          Как пускать новых игроков, решает организатор. На странице группы это видно до вступления.
        </SectionHead>
        <div className={styles.pair}>
          {JOIN_MODES.map((m, i) => {
            const night = m.id === 'approval';
            return (
              <Reveal key={m.id} as={Card} index={i} variant={night ? 'night' : 'warm'} radius="block" className={styles.audTile}>
                <Caption tone={night ? 'onHero' : 'mute'}>{m.caption}</Caption>
                <Heading as="h3" size="title-1" className={styles.audTitle}>
                  {m.title[0]}<br />{m.title[1]}
                </Heading>
                <ul className={styles.points}>
                  {m.points.map(p => (
                    <li key={p}>
                      <Icon name="check" size={20} strokeWidth={2.4} className={`${styles.pointIcon} ${night ? styles.onNight : styles.onWarm}`} />
                      {p}
                    </li>
                  ))}
                </ul>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
