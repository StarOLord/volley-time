import type { ComponentProps, ReactNode } from 'react';
import { Button, Chip, Heading, Icon } from '@volley/design-system';
import { HeroStage } from '../../_components/HeroStage/HeroStage';
import { Marquee } from '../../_components/Marquee/Marquee';
import { CatalogScreen, ClubScreen } from '../../_components/PhoneMock/screens';
import { Reveal } from '../../_components/Reveal/Reveal';
import { useMagnetic } from '../../_components/useMagnetic';
import { PLAYER_FEEDS, PLAYER_LINKS, PLAYER_MARQUEE } from '../players.data';
import styles from '../../Landing.module.css';
import ps from '../Players.module.css';

const PROMISES = ['Бесплатно для игроков', 'Ничего не нужно устанавливать'];

const LEAD =
  'Волейбольные группы вашего города на одной странице. Смотрите расписание и цену, ' +
  'вступайте, записывайтесь и платите через Telegram — без чатов и плюсиков';

interface PlayersHeroProps {
  /** Бейдж над заголовком: «12 групп · 4 города». null — групп нет, бейдж не показывается. */
  badge: string | null;
  /** Заголовок h1; по умолчанию — «Найдите свою игру». Страница города — «Волейбол в Гомеле». */
  title?: ReactNode;
  /** Кегль заголовка: длинное название города («Санкт-Петербурге») в display-1 не помещается. */
  titleSize?: ComponentProps<typeof Heading>['size'];
  lead?: string;
  /** Куда ведёт «Найти группу»: каталог или, на странице города, список его групп. */
  findHref?: string;
}

export function PlayersHero({ badge, title, titleSize = 'display-1', lead = LEAD, findHref = PLAYER_LINKS.catalog }: PlayersHeroProps) {
  const cta = useMagnetic<HTMLElement>();
  return (
    <div className={styles.hero}>
      <div className={`${styles.wrap} ${styles.heroGrid}`}>
        <div className={styles.heroCopy}>
          {badge ? (
            <Reveal index={0} className={styles.badge}>
              <Chip size="md" pill>
                <Icon name="pin" size={15} strokeWidth={2} className={ps.pinIcon} />
                {badge}
              </Chip>
            </Reveal>
          ) : null}
          <Reveal index={1} className={styles.heroTitle}>
            <Heading as="h1" size={titleSize}>
              {title ?? <>Найдите<br />свою<br /><span className={styles.accent}>игру</span></>}
            </Heading>
          </Reveal>
          <Reveal as="p" index={2} className={styles.lead}>
            {lead}
          </Reveal>
          <Reveal index={3} className={styles.ctas}>
            <Button ref={cta} variant="accent" size="lg" icon="arrowR" href={findHref}>Найти группу</Button>
            <Button variant="ghost" size="lg" href={PLAYER_LINKS.how}>Как вступить</Button>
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
        <HeroStage
          devices={{ kind: 'phones', screens: [<CatalogScreen key="catalog" />, <ClubScreen key="club" />] }}
          feeds={[PLAYER_FEEDS[0], PLAYER_FEEDS[1]]}
        />
      </div>
      <div className={styles.marquee}>
        <Marquee items={PLAYER_MARQUEE} />
      </div>
    </div>
  );
}
