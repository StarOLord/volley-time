import { Card, Heading, Numeral } from '@volley/design-system';
import { Reveal } from '../../_components/Reveal/Reveal';
import { SectionHead } from '../../_sections/SectionHead';
import { PLAYER_STEPS } from '../players.data';
import styles from '../../Landing.module.css';

export function PlayersHow() {
  return (
    <Card as="section" id="how" radius="band" className={`${styles.section} ${styles.band}`}>
      <div className={styles.wrap}>
        <SectionHead title="Как вступить в группу" />
        <div className={styles.steps}>
          {PLAYER_STEPS.map((s, i) => (
            <Reveal key={s.n} as={Card} index={i} variant="raised" radius="block" className={styles.step}>
              <Numeral size="8xl" className={styles.stepNum}>{s.n}</Numeral>
              <Heading as="h3" size="3xl" className={styles.stepTitle}>{s.title}</Heading>
              <p className={styles.stepText}>{s.text}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </Card>
  );
}
