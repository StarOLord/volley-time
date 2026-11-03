import { Caption, Card, Chip, Heading, Numeral } from '@volley/design-system';
import { CountUp } from '../_components/CountUp/CountUp';
import { Reveal } from '../_components/Reveal/Reveal';
import { SeatsBar } from '../_components/SeatsBar/SeatsBar';
import { CHAT } from '../landing.data';
import styles from '../Landing.module.css';
import { SectionHead } from './SectionHead';

export function BeforeAfter() {
  return (
    <section className={styles.section}>
      <div className={styles.wrap}>
        <SectionHead title={<>Хватит собирать<br />состав в чате</>}>
          Плюсики, пересчёт, «кто вместо меня» и напоминания про деньги отнимают у организатора часы каждую неделю.
        </SectionHead>
        <div className={styles.pair}>
          <Reveal as={Card} index={0} radius="block" className={styles.pairTile}>
            <Caption className={styles.pairCap}>Было</Caption>
            <Heading as="h3" size="title-2">Чат на 300 сообщений</Heading>
            <div className={styles.pairBody}>
              {CHAT.map((m, i) => (
                <div key={i} className={`${styles.bubble} ${m.mine ? styles.bubbleMine : ''}`}>
                  {m.author ? <small className={styles.bubbleAuthor}>{m.author}</small> : null}
                  {m.text}
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal as={Card} index={1} variant="hero" radius="block" className={styles.pairTile}>
            <Caption tone="onHero" className={styles.pairCap}>Стало</Caption>
            <Heading as="h3" size="title-2">Одна карточка события</Heading>
            <div className={styles.pairBody}>
              <Card variant="raised" float className={styles.eventCard}>
                <div className={styles.eventHead}>
                  <div>
                    <Caption>Ср · 28 мая · 20:00</Caption>
                    <Heading as="div" size="3xl" className={styles.eventTitle}>Основа</Heading>
                  </div>
                  <Numeral size="5xl">
                    <CountUp to={12} />
                    <span className={styles.dim}>/14</span>
                  </Numeral>
                </div>
                <SeatsBar total={14} taken={12} className={styles.eventSeats} />
                <div className={styles.eventChips}>
                  <Chip tone="grass" size="md" pill>9 оплатили</Chip>
                  <Chip tone="amber" size="md" pill>3 ждут оплаты</Chip>
                  <Chip tone="state" size="md" pill>2 в листе ожидания</Chip>
                </div>
              </Card>
              <p className={styles.pairText}>
                Отмена записи сразу отдаёт место первому из очереди.<br />MiniApp сам напомнит о тренировке и оплате.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
