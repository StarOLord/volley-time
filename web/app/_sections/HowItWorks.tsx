import { Card, Heading, Numeral } from '@volley/design-system';
import { Reveal } from '../_components/Reveal/Reveal';
import { STEPS } from '../landing.data';
import styles from '../Landing.module.css';
import { SectionHead } from './SectionHead';

export function HowItWorks() {
  return (
    <Card as="section" id="how" radius="band" className={`${styles.section} ${styles.band}`}>
      <div className={styles.wrap}>
        <SectionHead title="Запуск за вечер">Без сайта, без приложения в сторе и без регистрации игроков.</SectionHead>
        <div className={styles.steps}>
          {STEPS.map((s, i) => (
            <Reveal key={s.n} as={Card} index={i} variant="raised" radius="block" className={styles.step}>
              <Numeral size="8xl" className={styles.stepNum}>{s.n}</Numeral>
              <Heading as="h3" size="3xl" className={styles.stepTitle}>{s.title}</Heading>
              <p className={styles.stepText}>
                {s.text}
                {s.code ? <code className={styles.code}>{s.code}</code> : null}
                {s.after}
              </p>
            </Reveal>
          ))}
        </div>
      </div>
    </Card>
  );
}
