'use client';

import { Card, Icon, Numeral } from '@volley/design-system';
import styles from './SubTile.module.css';

/** empty — абонемента нет (билет «×8», как в EmptyTicket); pending — куплен, ждёт подтверждения оплаты (белый,
 *  пунктиром, часы); current — действует (жёлтый, потраченные пробиты); ended — закончился (серый, всё пробито). */
export type SubTileKind = 'empty' | 'pending' | 'current' | 'ended';

export interface SubTileProps {
  kind: SubTileKind;
  /** Тренировок в абонементе; null — безлимит. */
  total: number | null;
  /** Осталось (для current). */
  left?: number | null;
  /** Следующий из очереди (тренировок в нём; null — безлимит) — белый билет выглядывает из-под текущего. */
  next?: { total: number | null };
  /** Строка под билетом: «до 20 декабря», «ждёт оплаты», «ещё 8 в следующем». */
  foot: string;
  onClick?: () => void;
}

/** Больше 12 дырок на маленький билет не помещается — тогда только число на корешке. */
const MAX_HOLES = 12;

function Ticket({ kind, total, left }: { kind: SubTileKind | 'next'; total: number | null; left: number }) {
  const holes = total !== null && total <= MAX_HOLES ? total : 0;
  const used = kind === 'ended' ? holes : kind === 'current' && total !== null ? total - left : 0;
  const stub =
    kind === 'pending' ? (
      <Icon name="clock" size={16} strokeWidth={2} />
    ) : (
      <Numeral size="lg">{kind === 'empty' ? `×${total ?? 8}` : kind === 'ended' ? 0 : total === null ? '∞' : kind === 'next' ? total : left}</Numeral>
    );
  return (
    <span className={[styles.ticket, styles[kind]].join(' ')} aria-hidden>
      {holes ? (
        <span className={styles.holes}>
          {Array.from({ length: holes }, (_, i) => (
            <span key={i} className={i < used ? styles.punched : ''} />
          ))}
        </span>
      ) : (
        <span className={styles.text}>{total === null ? 'безлимит' : `из ${total}`}</span>
      )}
      <span className={styles.stub}>{stub}</span>
      <span className={[styles.notch, styles.notchTop].join(' ')} />
      <span className={[styles.notch, styles.notchBottom].join(' ')} />
    </span>
  );
}

/** Плитка абонемента на главной игрока (решение 26.11.2026, вариант A): уменьшенная сцена «Моих абонементов» —
 *  оранжевый пол, на нём билет с наклоном, под ним одна строка. Состояние читается по билету (как в SubPass /
 *  EmptyTicket); следующий из очереди — белый билет из-под текущего. Нажатие — «Мои абонементы». */
export function SubTile({ kind, total, left = null, next, foot, onClick }: SubTileProps) {
  const label =
    kind === 'empty'
      ? 'Абонемент: нет, купить'
      : kind === 'pending'
        ? 'Абонемент ждёт подтверждения оплаты'
        : kind === 'ended'
          ? 'Абонемент закончился'
          : `Абонемент: ${total === null ? 'безлимит' : `осталось ${left ?? 0} из ${total}`}, ${foot}`;
  return (
    <Card as="button" type="button" variant="warm" className={styles.tile} onClick={onClick} aria-label={label}>
      <span className={styles.stack}>
        {next ? (
          <span className={styles.behind}>
            <Ticket kind="next" total={next.total} left={next.total ?? 0} />
          </span>
        ) : null}
        <span className={styles.front}>
          <Ticket kind={kind} total={total} left={left ?? 0} />
        </span>
      </span>
      <span className={[styles.foot, next ? styles.footNext : ''].join(' ')}>{foot}</span>
    </Card>
  );
}
