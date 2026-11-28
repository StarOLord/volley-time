'use client';

import { Button, Caption, Card, Icon, Meter, Numeral } from '@volley/design-system';
import { seatsWord } from '../../mini.data';
import styles from './NextGameHero.module.css';

export interface NextGameHeroData {
  /** «вс, 22 ноября». */
  date: string;
  /** «20:30». */
  time: string;
  title: string;
  venue: string;
  taken: number;
  capacity: number;
}

/** Участие игрока: booked — записан; waitlist — в листе ожидания (`ahead` — сколько человек впереди);
 *  offered — освободилось место, его надо подтвердить; open — не записан. */
export type NextGameStatus = { kind: 'booked' } | { kind: 'waitlist'; ahead: number } | { kind: 'offered' } | { kind: 'open' };

const VARIANT = { booked: 'hero', waitlist: 'amber', offered: 'amber', open: 'paper' } as const;

/** Карточка ближайшей игры на главной игрока (решения 24.11.2026).
 *  Участие видно цветом: записан — синяя (`Card hero`), лист ожидания — жёлтая (`Card amber`), не записан —
 *  белая (`Card paper`). Раскладка одна во всех состояниях, меняются цвета и низ: «Вы идёте», «В очереди · N-й»,
 *  кнопка «Занять место» или «Записаться» (вид кнопки: нажимается вся карточка и ведёт в событие). */
export function NextGameHero({ game, status, onClick }: { game: NextGameHeroData; status: NextGameStatus; onClick?: () => void }) {
  const free = Math.max(0, game.capacity - game.taken);
  const pct = game.capacity ? (game.taken / game.capacity) * 100 : 0;
  const onHero = status.kind === 'booked';
  return (
    <Card as="button" type="button" variant={VARIANT[status.kind]} className={[styles.hero, styles[status.kind]].join(' ')} onClick={onClick}>
      <span className={styles.date}>
        <Caption as="span" tone={onHero ? 'onHero' : status.kind === 'open' ? 'mute' : 'inherit'}>
          {game.date}
        </Caption>
      </span>
      <Numeral as="div" size="6xl" className={styles.time}>
        {game.time}
      </Numeral>
      <span className={styles.title}>{game.title}</span>
      <span className={styles.venue}>{game.venue}</span>

      <span className={styles.seats}>
        <Meter value={pct} onHero={onHero} label="Занято мест" />
        <span className={styles.count}>
          <span className={styles.taken}>
            <Numeral size="md">{game.taken}</Numeral>
            <span className={styles.of}>из {game.capacity}</span>
          </span>
          <span className={styles.free}>{free ? `свободно ${free} ${seatsWord(free)}` : 'мест нет'}</span>
        </span>
      </span>

      {status.kind === 'booked' ? (
        <span className={[styles.bottom, styles.plate].join(' ')}>
          <Icon name="check" size={14} strokeWidth={3} />
          Вы идёте
        </span>
      ) : status.kind === 'waitlist' ? (
        <span className={[styles.bottom, styles.plate].join(' ')}>
          <Icon name="clock" size={14} strokeWidth={2.5} />
          В очереди · {status.ahead + 1}-й
        </span>
      ) : (
        <Button size="sm" fullWidth decorative className={styles.bottom}>
          {status.kind === 'offered' ? 'Занять место' : 'Записаться'}
        </Button>
      )}
    </Card>
  );
}
