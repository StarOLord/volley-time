import { Button, Card, Heading } from '@volley/design-system';
import { ParticleField } from '../../_components/ParticleField/ParticleField';
import { Reveal } from '../../_components/Reveal/Reveal';
import { useMagnetic } from '../../_components/useMagnetic';
import { PLAYER_LINKS } from '../players.data';
import styles from '../../Landing.module.css';

export function PlayersFinal() {
  const cta = useMagnetic<HTMLElement>();
  return (
    <section id="start" className={`${styles.section} ${styles.tight}`}>
      <div className={styles.wrap}>
        <Reveal as={Card} variant="hero" radius="banner" className={styles.final}>
          <div className={styles.finalOrb} />
          <ParticleField density={11000} link={120} max={80} />
          <Heading size="display-2" className={styles.finalTitle}>Ваша игра<br />уже в расписании</Heading>
          <p className={styles.finalText}>
            Выберите город, найдите группу по дням и залу и займите место на ближайшую игру.
          </p>
          <div className={`${styles.ctas} ${styles.finalCtas}`}>
            <Button ref={cta} variant="accent" size="lg" icon="arrowR" href={PLAYER_LINKS.catalog}>Найти группу</Button>
            <Button variant="ghost" size="lg" href={PLAYER_LINKS.organizers}>Я организатор</Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
