'use client';

import type { ReactNode } from 'react';
import { Card, Chip, Icon, Numeral } from '@volley/design-system';
import styles from './ScheduleCard.module.css';

/** Участие игрока: open — не записан; booked — записан; waitlist — в очереди;
 *  past — прошла без записи; attended / no_show — прошла, отметка организатора о посещении. */
export type ScheduleCardStatus = 'open' | 'booked' | 'waitlist' | 'past' | 'attended' | 'no_show';

export interface ScheduleCardData {
  /** «20:00». */
  time: string;
  /** «21:30». */
  end: string;
  durationMin: number;
  title: string;
  /** Тренер; null — «Без тренера» (блок остаётся, сетка не разъезжается). */
  coach: string | null;
  venue: string;
  address: string;
  taken: number;
  capacity: number;
  /** Заметка организатора; null — плашки нет. */
  note: string | null;
}

const durLabel = (min: number) => (min % 60 === 0 ? `${min / 60} ч` : `${min} мин`);

/** Бейдж справа: не записан — серый «12 / 16», записан — «Вы идёте», очередь — «В очереди»,
 *  прошедшая — «Были» / «Не пришли» / «Прошла». */
function Badge({ status, taken, capacity }: { status: ScheduleCardStatus; taken: number; capacity: number }) {
  switch (status) {
    case 'booked':
      return <Chip tone="mine" size="sm" pill>Вы идёте</Chip>;
    case 'waitlist':
      return <Chip tone="queue" size="sm" pill>В очереди</Chip>;
    case 'attended':
      return <Chip tone="grass" size="sm" pill>Были</Chip>;
    case 'no_show':
      return <Chip tone="rose" size="sm" pill>Не пришли</Chip>;
    case 'past':
      return <Chip tone="neutral" size="sm" pill>Прошла</Chip>;
    default:
      return (
        <Chip tone="neutral" size="sm" pill className={styles.count}>
          {taken} / {capacity}
        </Chip>
      );
  }
}

function Fact({ icon, label, children }: { icon: 'clock' | 'user' | 'pin' | 'users'; label: string; children: ReactNode }) {
  return (
    <span className={styles.fact}>
      <Icon name={icon} size={14} className={styles.factIcon} />
      <span className={styles.factText}>
        <span className={styles.factLabel}>{label}</span>
        <span className={styles.factValue}>{children}</span>
      </span>
    </span>
  );
}

/** Карточка события в расписании игрока (решение 25.11.2026).
 *  Шапка: время, справа от него название (длинное — до двух строк, дальше «…»), бейдж участия; под разделителем —
 *  всегда четыре факта сеткой 2×2: длительность, тренер, зал с адресом, «записано N из M» (все места заняты —
 *  жёлтым); заметка организатора — серой плашкой. Кнопок и рамки нет: вся карточка ведёт в событие. */
export function ScheduleCard({ event: e, status, onClick }: { event: ScheduleCardData; status: ScheduleCardStatus; onClick?: () => void }) {
  const full = e.taken >= e.capacity;
  const past = status === 'past' || status === 'attended' || status === 'no_show';
  return (
    <Card as="button" type="button" variant="paper" className={[styles.card, past ? styles.past : ''].join(' ')} onClick={onClick}>
      <span className={styles.head}>
        <Numeral as="span" size="2xl" className={styles.time}>
          {e.time}
        </Numeral>
        <span className={styles.title}>{e.title}</span>
        <span className={styles.badge}>
          <Badge status={status} taken={e.taken} capacity={e.capacity} />
        </span>
      </span>
      <span className={styles.facts}>
        <Fact icon="clock" label="Длительность">
          {durLabel(e.durationMin)}, до {e.end}
        </Fact>
        <Fact icon="user" label="Тренер">
          {e.coach ?? <span className={styles.none}>Без тренера</span>}
        </Fact>
        <Fact icon="pin" label={e.venue}>
          {e.address || '—'}
        </Fact>
        <Fact icon="users" label="Места">
          <span className={full ? styles.full : undefined}>
            записано {e.taken} из {e.capacity}
          </span>
        </Fact>
      </span>
      {e.note ? (
        <span className={styles.note}>
          <Icon name="chat" size={14} className={styles.noteIcon} />
          <span>{e.note}</span>
        </span>
      ) : null}
    </Card>
  );
}
