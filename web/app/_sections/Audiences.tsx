import { Caption, Card, Heading, Icon } from '@volley/design-system';
import { Reveal } from '../_components/Reveal/Reveal';
import { AUDIENCES } from '../landing.data';
import styles from '../Landing.module.css';

export function Audiences() {
  return (
    <section className={styles.section}>
      <div className={styles.wrap}>
        <div className={styles.pair}>
          {AUDIENCES.map((a, i) => {
            const night = a.id === 'organizer';
            return (
              <Reveal key={a.id} as={Card} index={i} variant={night ? 'night' : 'warm'} radius="block" className={styles.audTile}>
                <Caption tone={night ? 'onHero' : 'mute'}>{a.caption}</Caption>
                <Heading as="h3" size="title-1" className={styles.audTitle}>
                  {a.title[0]}<br />{a.title[1]}
                </Heading>
                <ul className={styles.points}>
                  {a.points.map(p => (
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
