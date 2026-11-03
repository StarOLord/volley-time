import { Button, Chip, Heading, Icon } from '@volley/design-system';
import { HeroStage } from '../_components/HeroStage/HeroStage';
import { CabinetHomeScreen, PlayerHomeScreen } from '../_components/PhoneMock/screens';
import { Marquee } from '../_components/Marquee/Marquee';
import { Reveal } from '../_components/Reveal/Reveal';
import { useMagnetic } from '../_components/useMagnetic';
import { LINKS, MARQUEE } from '../landing.data';
import styles from '../Landing.module.css';

const PROMISES = ['5 событий в подарок', 'Игрокам ничего не нужно устанавливать'];

export function Hero() {
  const cta = useMagnetic<HTMLElement>();
  return (
    <div className={styles.hero}>
      <div className={`${styles.wrap} ${styles.heroGrid}`}>
        <div className={styles.heroCopy}>
          <Reveal index={0} className={styles.badge}>
            <Chip size="md" pill>
              <Icon name="tg" size={15} strokeWidth={2} className={styles.badgeIcon} />
              Mini App для волейбольных групп
            </Chip>
          </Reveal>
          <Reveal index={1} className={styles.heroTitle}>
            <Heading as="h1" size="display-1">
              Игра<br />без чата<br /><span className={styles.accent}>и таблиц</span>
            </Heading>
          </Reveal>
          <Reveal as="p" index={2} className={styles.lead}>
            Вы публикуете тренировку, игроки записываются в Telegram за два тапа. Лист ожидания, оплаты, абонементы и
            касса ведутся без таблиц и переписки в чате.
          </Reveal>
          <Reveal index={3} className={styles.ctas}>
            <Button ref={cta} variant="accent" size="lg" icon="arrowR" href={LINKS.start}>Создать группу бесплатно</Button>
            <Button variant="ghost" size="lg" href={LINKS.how}>Как это работает</Button>
          </Reveal>
          <Reveal index={4} className={styles.heroNote}>
            {PROMISES.map(text => (
              <span key={text}>
                <Icon name="check" size={16} strokeWidth={2.4} className={styles.checkGrass} />
                {text}
              </span>
            ))}
          </Reveal>
        </div>
        <HeroStage devices={{ kind: 'desk', phone: <PlayerHomeScreen />, laptop: <CabinetHomeScreen /> }} />
      </div>
      <div className={styles.marquee}>
        <Marquee items={MARQUEE} />
      </div>
    </div>
  );
}
