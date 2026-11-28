'use client';

import { Avatar, Caption, Card, Icon, Meter, type AvatarTone } from '@volley/design-system';
import { useEventPlayers, type ApiEvent } from '../../../../../_lib/api/events';
import { seatsWord } from '../../../../mini.data';
import styles from './EventPlayers.module.css';

const TONES: AvatarTone[] = ['flame', 'grass', 'amber', 'orange', 'neutral', 'ink'];
const initials = (n: string) =>
  n
    .split(' ')
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
/** Цвет монограммы — стабильный по пользователю. */
const toneOf = (id: string) => TONES[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];

/** «Кто идёт» (решение 25.11.2026): полоска заполненности и весь основной состав — не сворачивается.
 *  Место «+1» — строкой «Гость имя». Никого — одна строка «Пока никто не записался · Будьте первым». */
export function EventPlayers({ event: e }: { event: ApiEvent }) {
  const q = useEventPlayers(e.id);
  const d = e.dto;
  const taken = d.seatsTaken;
  const rows = (q.data ?? []).flatMap(p => [
    { key: p.userId, name: p.me ? 'Вы' : p.name, photo: p.photoUrl, tone: toneOf(p.userId), mono: p.me ? 'Я' : initials(p.name), guest: false },
    ...Array.from({ length: Math.max(0, p.seats - 1) }, (_, i) => ({
      key: `${p.userId}-${i}`,
      name: p.me ? 'Ваш гость' : `Гость ${p.name}`,
      photo: null,
      tone: toneOf(p.userId),
      mono: '+1',
      guest: true,
    })),
  ]);

  return (
    <section className={styles.section}>
      <div className={styles.head}>
        <Caption as="h2" tone="mute">
          Кто идёт
        </Caption>
        <span className={styles.count}>
          {taken}/{d.capacity}
        </span>
      </div>
      <Meter value={e.meter} tone="capacity" label="Основной состав" />
      {rows.length ? (
        <div className={styles.grid}>
          {rows.map((r, i) => (
            <Card key={r.key} variant="paper" radius="tile" className={styles.player}>
              <span className={styles.pos}>{i + 1}</span>
              <Avatar size="sm" tone={r.tone} src={r.photo ?? undefined}>
                {r.mono}
              </Avatar>
              <span className={r.guest ? `${styles.name} ${styles.guest}` : styles.name}>{r.name}</span>
            </Card>
          ))}
        </div>
      ) : q.data && !taken ? (
        <Card variant="paper" className={styles.empty}>
          <span className={styles.slot} aria-hidden>
            <Icon name="user" size={16} />
          </span>
          <span className={styles.emptyText}>
            <span className={styles.emptyTitle}>Пока никто не записался</span>
            <span className={styles.emptySub}>
              Будьте первым — {d.capacity} {seatsWord(d.capacity)} свободно
            </span>
          </span>
        </Card>
      ) : null}
      {taken && d.seatsFree > 0 ? (
        <p className={styles.free}>
          <Icon name="users" size={12} />
          Свободно {d.seatsFree} {seatsWord(d.seatsFree)}
          {d.waitlist ? ` · в листе ожидания ${d.waitlist}` : ''}
        </p>
      ) : taken ? (
        <p className={styles.free}>
          <Icon name="users" size={12} />
          Мест нет{d.waitlist ? ` · в листе ожидания ${d.waitlist}` : ''}
        </p>
      ) : null}
    </section>
  );
}
