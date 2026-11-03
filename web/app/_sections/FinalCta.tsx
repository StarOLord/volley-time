import { Button, Card, Heading } from '@volley/design-system';
import { ParticleField } from '../_components/ParticleField/ParticleField';
import { Reveal } from '../_components/Reveal/Reveal';
import { useMagnetic } from '../_components/useMagnetic';
import { LINKS } from '../landing.data';
import styles from '../Landing.module.css';

export function FinalCta() {
  const cta = useMagnetic<HTMLElement>();
  return (
    <section id="start" className={`${styles.section} ${styles.tight}`}>
      <div className={styles.wrap}>
        <Reveal as={Card} variant="hero" radius="banner" className={styles.final}>
          <div className={styles.finalOrb} />
          <ParticleField density={11000} link={120} max={80} />
          <Heading size="display-2" className={styles.finalTitle}>Соберите состав<br />на эту пятницу</Heading>
          <p className={styles.finalText}>
            Создайте группу в кабинете организатора и опубликуйте первую тренировку сегодня. Первые 5 событий бесплатно.
          </p>
          <div className={`${styles.ctas} ${styles.finalCtas}`}>
            <Button ref={cta} variant="accent" size="lg" icon="arrowR" href={LINKS.start}>Создать группу бесплатно</Button>
            <Button variant="ghost" size="lg" href={LINKS.publicClub}>Пример страницы группы</Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
