import { Chip, Heading, Numeral } from '@volley/design-system';
import { BentoTile } from '../_components/BentoTile/BentoTile';
import { CountUp } from '../_components/CountUp/CountUp';
import { IconTile } from '../_components/IconTile/IconTile';
import { SeatsBar } from '../_components/SeatsBar/SeatsBar';
import styles from '../Landing.module.css';
import { SectionHead } from './SectionHead';

export function Features() {
  return (
    <section id="features" className={`${styles.section} ${styles.tight}`}>
      <div className={styles.wrap}>
        <SectionHead title={<>Всё для тренировок.<br />Ничего лишнего.</>}>
          Модули включаются в настройках группы: берёте только то, что нужно вашему формату.
        </SectionHead>
        <div className={styles.bento}>
          <BentoTile variant="hero" wide index={0}>
            <IconTile icon="users" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Запись и лист ожидания</Heading>
            <p className={`${styles.tileText} ${styles.tileTextOnHero}`}>
              Места заполняются в реальном времени. Если кто-то отменил запись, первый в очереди получает сообщение и
              30 минут на подтверждение.
            </p>
            <div className={styles.vis}>
              <div className={styles.visBase}>
                <Numeral size="7xl"><CountUp to={12} /></Numeral>
                <Numeral size="3xl" className={styles.onHeroDim}>/ 14 мест</Numeral>
              </div>
              <SeatsBar total={14} taken={12} tone="onHero" size="md" className={styles.visSeats} />
            </div>
          </BentoTile>

          <BentoTile variant="warm" index={1}>
            <IconTile icon="globe" ink="orange" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Своя страница</Heading>
            <p className={styles.tileText}>Вас найдут, даже если у вас нет соцсетей. Делитесь ссылкой, и новые игроки записываются прямо с неё.</p>
            <div className={styles.vis}>
              <Numeral size="4xl">/<span className={styles.orangeInk}>spikeclub</span></Numeral>
            </div>
          </BentoTile>

          <BentoTile index={2}>
            <IconTile icon="user" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Несколько мест</Heading>
            <p className={styles.tileText}>Игрок приводит друзей: до трёх мест одной записью. Лимит задаёте вы.</p>
            <div className={`${styles.vis} ${styles.visRow}`}>
              <Numeral size="5xl">Маша</Numeral>
              <Chip tone="flame" size="md" pill>+2</Chip>
            </div>
          </BentoTile>

          <BentoTile variant="raised" wide index={3}>
            <IconTile icon="chart" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Касса без таблиц</Heading>
            <p className={styles.tileText}>
              Оплата за тренировки попадают в кассу сразу, расходы на зал и мячи вносятся в два клика.
            </p>
            <div className={styles.vis}>
              <div className={styles.ledgerRow}>
                <IconTile icon="arrowD" size="sm" tone="grass" />
                <span className={styles.ledgerLabel}>Артём, Никита · Основа</span>
                <Numeral size="2xl" className={styles.plus}>+30 Br</Numeral>
              </div>
              <div className={styles.ledgerRow}>
                <IconTile icon="arrowU" size="sm" tone="rose" />
                <span className={styles.ledgerLabel}>Аренда · Школа №24</span>
                <Numeral size="2xl" className={styles.minus}>−42 Br</Numeral>
              </div>
            </div>
          </BentoTile>

          <BentoTile index={4}>
            <IconTile icon="ticket" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Абонементы</Heading>
            <p className={styles.tileText}>
              Включаются одним переключателем. Сессия списывается при записи и возвращается при отмене.
            </p>
            <div className={styles.vis}>
              <Numeral size="5xl">5 <span className={styles.ofTotal}>из 8</span></Numeral>
            </div>
          </BentoTile>

          <BentoTile variant="night" index={5}>
            <IconTile icon="chart" className={styles.tileIcon} />
            <Heading as="h3" size="title-3">Аналитика</Heading>
            <p className={`${styles.tileText} ${styles.tileTextOnNight}`}>
              Касса, заполняемость и посещаемость за любой период со сравнением с прошлым.
            </p>
            <div className={styles.vis}>
              {/* Плитка в одну колонку: число и подпись — двумя строками, иначе подпись не влезает */}
              <Numeral as="div" size="7xl"><CountUp to={83} />%</Numeral>
              <Numeral as="div" size="3xl" className={styles.onHeroDim}>заполняемость</Numeral>
            </div>
          </BentoTile>
        </div>
      </div>
    </section>
  );
}
