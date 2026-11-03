import { Button, Caption, Card, Chip, Heading, Numeral } from '@volley/design-system';
import { CountUp } from '../../_components/CountUp/CountUp';
import { Reveal } from '../../_components/Reveal/Reveal';
import { SeatsBar } from '../../_components/SeatsBar/SeatsBar';
import { SectionHead } from '../../_sections/SectionHead';
import { PLAYER_CHAT } from '../players.data';
import styles from '../../Landing.module.css';

export function PlayersBeforeAfter() {
  return (
    <section className={`${styles.section} ${styles.tight}`}>
      <div className={styles.wrap}>
        <SectionHead title={<>Хватит искать<br />игру по чатам</>}>
          Кто играет, где, по каким дням и сколько стоит — раньше это знали только «свои». Теперь всё видно до первой игры.
        </SectionHead>
        <div className={styles.pair}>
          <Reveal as={Card} index={0} radius="block" className={styles.pairTile}>
            <Caption className={styles.pairCap}>Было</Caption>
            <Heading as="h3" size="title-2">Ссылка от знакомого знакомых</Heading>
            <div className={styles.pairBody}>
              {PLAYER_CHAT.map((m, i) => (
                <div key={i} className={`${styles.bubble} ${m.mine ? styles.bubbleMine : ''}`}>
                  {m.author ? <small className={styles.bubbleAuthor}>{m.author}</small> : null}
                  {m.text}
                </div>
              ))}
            </div>
          </Reveal>

          <Reveal as={Card} index={1} variant="hero" radius="block" className={styles.pairTile}>
            <Caption tone="onHero" className={styles.pairCap}>Стало</Caption>
            <Heading as="h3" size="title-2">Страница группы</Heading>
            <div className={styles.pairBody}>
              <Card variant="raised" float className={styles.eventCard}>
                <div className={styles.eventHead}>
                  <div>
                    <Caption>Сб · 31 мая · 12:00</Caption>
                    <Heading as="div" size="3xl" className={styles.eventTitle}>Субботний микст</Heading>
                  </div>
                  <Numeral size="5xl">
                    <CountUp to={10} />
                    <span className={styles.dim}>/18</span>
                  </Numeral>
                </div>
                <SeatsBar total={18} taken={10} className={styles.eventSeats} />
                <div className={styles.eventChips}>
                  <Chip tone="grass" size="md" pill>Свободный вход</Chip>
                  <Chip size="md" pill>14 Br</Chip>
                </div>
                <Button variant="accent" fullWidth decorative className={styles.eventSeats}>Вступить и записаться</Button>
              </Card>
              <p className={styles.pairText}>
                Расписание, цены и правила отмены — на одной странице, запись через Telegram.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
