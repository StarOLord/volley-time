import { Chip, Heading, Numeral } from '@volley/design-system';
import { BentoTile } from '../../_components/BentoTile/BentoTile';
import { CountUp } from '../../_components/CountUp/CountUp';
import { IconTile } from '../../_components/IconTile/IconTile';
import { SeatsBar } from '../../_components/SeatsBar/SeatsBar';
import { SectionHead } from '../../_sections/SectionHead';
import styles from '../../Landing.module.css';

export function PlayersFeatures({ groups, cities }: { groups: number; cities: string }) {
  return (
    <section id="features" className={`${styles.section} ${styles.tight}`}>
      <div className={styles.wrap}>
        <SectionHead title={<>Вся игра —<br />в Telegram</>}>
          Найти группу, занять место, оплатить и не забыть про игру. Без отдельного приложения и регистрации.
        </SectionHead>
        <div className={styles.bento}>
          <BentoTile variant="hero" wide index={0}>
            <IconTile icon="search" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Каталог групп</Heading>
            <p className={`${styles.tileText} ${styles.tileTextOnHero}`}>
              Группы по городам с расписанием и ценой. Выберите ту, что подходит по дням и залу, — и
              вступайте прямо со страницы группы.
            </p>
            <div className={styles.vis}>
              <div className={styles.visBase}>
                <Numeral size="7xl"><CountUp to={groups} /></Numeral>
                <Numeral size="3xl" className={styles.onHeroDim}>групп · {cities}</Numeral>
              </div>
            </div>
          </BentoTile>

          <BentoTile variant="warm" index={1}>
            <IconTile icon="calendar" ink="orange" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Запись за два тапа</Heading>
            <p className={styles.tileText}>Свободные места видно сразу. Выбрали игру — и вы в составе.</p>
            <div className={styles.vis}>
              <Numeral size="4xl">12<span className={styles.dim}>/14</span></Numeral>
              <SeatsBar total={14} taken={12} className={styles.visSeats} />
            </div>
          </BentoTile>

          <BentoTile index={2}>
            <IconTile icon="users" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Друзья с собой</Heading>
            <p className={styles.tileText}>Займите места для друзей одной записью — сколько разрешает группа.</p>
            <div className={`${styles.vis} ${styles.visRow}`}>
              <Numeral size="5xl">Вы</Numeral>
              <Chip tone="flame" size="md" pill>+2</Chip>
            </div>
          </BentoTile>

          <BentoTile variant="raised" wide index={3}>
            <IconTile icon="wallet" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Оплата в два касания</Heading>
            <p className={styles.tileText}>
              Через ЕРИП или картой прямо в Mini App. Не нужно искать номер карты организатора и присылать скриншоты.
            </p>
            <div className={styles.vis}>
              <div className={styles.ledgerRow}>
                <IconTile icon="check" size="sm" tone="grass" />
                <span className={styles.ledgerLabel}>Открытая игра · Пт 30 мая</span>
                <Numeral size="2xl">15 Br</Numeral>
              </div>
              <div className={styles.ledgerRow}>
                <IconTile icon="ticket" size="sm" tone="orange" />
                <span className={styles.ledgerLabel}>Абонемент · 8 игр</span>
                <Numeral size="2xl">110 Br</Numeral>
              </div>
            </div>
          </BentoTile>

          <BentoTile index={4}>
            <IconTile icon="clock" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Лист ожидания</Heading>
            <p className={styles.tileText}>
              Мест нет — встаньте в очередь. Кто-то отменил запись — MiniApp предложит место первому.
            </p>
            <div className={`${styles.vis} ${styles.visRow}`}>
              <Numeral size="5xl">№1</Numeral>
              <Chip tone="queue" size="md" pill>в очереди</Chip>
            </div>
          </BentoTile>

          <BentoTile variant="night" index={5}>
            <IconTile icon="bell" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Напоминания</Heading>
            <p className={`${styles.tileText} ${styles.tileTextOnNight}`}>
              MiniApp напомнит об игре за сутки и за два часа, а ещё — когда освободится место.
            </p>
            <div className={styles.vis}>
              <div className={styles.reminder}>
                Сегодня <b>Основа</b> · 20:00<br />
                <span className={styles.onHeroDim}>Школа №24, малый зал</span>
              </div>
            </div>
          </BentoTile>
        </div>
      </div>
    </section>
  );
}
