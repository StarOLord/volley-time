'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Card, capacityTone } from '@volley/design-system';
import { cx } from '../../_components/cx';
import { CABINET_ROUTES, eventRoute } from '../routes';
import { useWeek } from './week';
import styles from './Dashboard.module.css';

const DOT: Record<string, string> = { flame: styles.dotFlame, grass: styles.dotGrass, amber: styles.dotAmber, rose: styles.dotRose };
const dotOf = (pct: number) => DOT[capacityTone(pct)];

/** «Неделя»: семь дней с сегодня, под числом — точка заполненности дня (самая полная тренировка; серая — тренировок нет).
 *  Нажатие на день — его тренировки ниже; строка ведёт в карточку события. */
export function WeekPanel() {
  const router = useRouter();
  const week = useWeek();
  const [sel, setSel] = useState<string | null>(null);
  const day = week.days.find(d => d.key === sel) ?? week.days[0];

  return (
    <Card variant="paper" as="section" className={styles.panel} aria-labelledby="dash-week">
      <div className={styles.head}>
        <h2 id="dash-week" className={styles.h}>
          Неделя
        </h2>
        <Button
          variant="ghost"
          size="sm"
          icon="chevronR"
          iconPosition="right"
          href={CABINET_ROUTES.events}
          onClick={e => {
            e.preventDefault();
            router.push(CABINET_ROUTES.events);
          }}
        >
          Календарь
        </Button>
      </div>
      <div className={styles.days} role="group" aria-label="Дни недели">
        {week.days.map(d => {
          const fill = Math.max(0, ...d.events.map(e => e.meter));
          const on = d.key === day.key;
          return (
            <div
              key={d.key}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${d.today ? 'Сегодня, ' : ''}${d.dow}, ${d.day}${d.events.length ? `, тренировок: ${d.events.length}` : ', тренировок нет'}`}
              className={cx(styles.day, on && styles.daySel)}
              onClick={() => setSel(d.key)}
              onKeyDown={e => (e.key === 'Enter' || e.key === ' ' ? (e.preventDefault(), setSel(d.key)) : undefined)}
            >
              <span className={styles.dayDow}>{d.dow}</span>
              <span className={styles.dayNum}>{d.day}</span>
              <span className={cx(styles.dot, d.events.length ? dotOf(fill) : styles.dotNone)} aria-hidden />
            </div>
          );
        })}
      </div>
      {!week.ready ? null : day.events.length ? (
        <ul className={styles.dayList}>
          {day.events.map(e => (
            <li key={e.id}>
              <Link href={eventRoute(e.id)} className={styles.dayRow}>
                <span className={styles.dayTime}>{e.t}</span>
                <span className={styles.grow}>
                  <span className={styles.rowTitle}>{e.m}</span>
                  <span className={styles.rowSub}>{e.venue}</span>
                </span>
                <span className={styles.fill}>
                  <span className={cx(styles.dot, dotOf(e.meter))} aria-hidden />
                  {e.main}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.dayEmpty}>{day.today ? 'Сегодня тренировок нет.' : 'Тренировок нет.'}</p>
      )}
    </Card>
  );
}
