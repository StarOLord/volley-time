'use client';

import { Button, Card } from '@volley/design-system';
import styles from './ScheduleTile.module.css';

export interface ScheduleTileDay {
  /** «Пн». */
  name: string;
  date: number;
  today?: boolean;
  past?: boolean;
  /** game — у группы есть игра (пустое кольцо), mine — вы записаны (синяя точка). */
  mark?: 'game' | 'mine';
}

/** Плитка «Расписание» на главной игрока (решение 25.11.2026, вариант B) — справа от «Ближайшей игры».
 *  tall — группа не продаёт абонементы: на две строки бенто, дни столбиком и кнопка «Смотреть все».
 *  compact — под плиткой абонемента: дни строкой (буква дня и отметка), без кнопки.
 *  Нажатие на плитку (и на кнопку) — экран «Расписание». */
export function ScheduleTile({ days, sub, compact, onOpen }: { days: ScheduleTileDay[]; sub: string; compact?: boolean; onOpen: () => void }) {
  const mark = (d: ScheduleTileDay) => [styles.mark, d.mark === 'mine' ? styles.mine : d.mark === 'game' ? styles.game : compact ? styles.none : ''].join(' ');

  if (compact) {
    return (
      <Card as="button" type="button" variant="paper" className={`${styles.tile} ${styles.compact}`} onClick={onOpen}>
        <span className={styles.head}>
          <span className={styles.title}>Расписание</span>
          <span className={styles.sub}>{sub}</span>
        </span>
        <span className={styles.row}>
          {days.map(d => (
            <span key={d.name} className={[styles.rowDay, d.today ? styles.today : ''].join(' ')}>
              <span className={styles.dayName}>{d.name.charAt(0)}</span>
              <span className={mark(d)} />
            </span>
          ))}
        </span>
      </Card>
    );
  }

  return (
    // Вся плитка ведёт в расписание; кнопка внутри — явный вход (у плитки нет role=button: кнопка в кнопке нельзя)
    <Card variant="paper" className={`${styles.tile} ${styles.tall}`} onClick={onOpen}>
      <span className={styles.head}>
        <span className={styles.title}>Расписание</span>
        <span className={styles.sub}>{sub}</span>
      </span>
      <span className={styles.days}>
        {days.map(d => (
          <span key={d.name} className={[styles.day, d.today ? styles.today : '', d.past ? styles.past : ''].join(' ')}>
            <span className={styles.dayName}>{d.name}</span>
            <span className={styles.date}>{d.date}</span>
            <span className={mark(d)} />
          </span>
        ))}
      </span>
      <Button size="sm" variant="ghost" fullWidth onClick={onOpen} className={styles.more}>
        Смотреть все
      </Button>
    </Card>
  );
}
