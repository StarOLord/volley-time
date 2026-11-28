'use client';

import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Card } from '@volley/design-system';
import { punchTicket } from './ticketSound';
import styles from './EmptyTicket.module.css';

const SLOTS = [22, 46, 70, 94].flatMap(cx => [{ cx, cy: 32 }, { cx, cy: 58 }]).sort((a, b) => a.cy - b.cy || a.cx - b.cx);

/** Пустое состояние «билет» (решение 26.11.2026, вариант 1 из 4): билет на 8 тренировок на оранжевой плитке,
 *  как корт в EmptyCourt и колокольчик в EmptyBell. Нажатие (Enter / пробел) — компостер пробивает одну тренировку
 *  со звуком (`ticketSound.ts`); пробиты все восемь — билет снова чистый. `action` — кнопка внутри панели. */
export function EmptyTicket({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  const [punched, setPunched] = useState(0);
  const punch = () => {
    const reset = punched >= SLOTS.length;
    punchTicket(reset);
    setPunched(reset ? 0 : punched + 1);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      punch();
    }
  };

  return (
    <Card variant="paper" className={styles.panel}>
      <div role="button" tabIndex={0} aria-label="Пробить тренировку" className={styles.scene} onClick={punch} onKeyDown={onKey}>
        <svg viewBox="0 0 280 152" className={styles.sceneSvg} aria-hidden>
          <rect x="2" y="2" width="276" height="148" rx="12" className={styles.floor} />
        </svg>
        <span key={punched} className={[styles.ticket, punched ? styles.punch : styles.idle].join(' ')} aria-hidden>
          <svg viewBox="0 0 200 90" className={styles.ticketSvg}>
            <path
              d="M8 0H120a8 8 0 0 0 16 0H192a8 8 0 0 1 8 8V82a8 8 0 0 1-8 8H136a8 8 0 0 0-16 0H8a8 8 0 0 1-8-8V8a8 8 0 0 1 8-8z"
              className={styles.body2}
            />
            <line x1="128" y1="14" x2="128" y2="78" className={styles.perf} />
            {SLOTS.map((s, i) => (
              <circle key={i} cx={s.cx} cy={s.cy} r="7" className={i < punched ? styles.hole : styles.slot} />
            ))}
            <text x="164" y="52" textAnchor="middle" className={styles.label}>
              ×8
            </text>
          </svg>
        </span>
      </div>
      <div className={styles.body}>
        <h2 className={styles.title}>{title}</h2>
        {description ? <p className={styles.text}>{description}</p> : null}
        {action ? <div className={styles.action}>{action}</div> : null}
      </div>
    </Card>
  );
}
