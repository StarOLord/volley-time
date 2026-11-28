'use client';

import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Card } from '@volley/design-system';
import { hitBall } from './ballSound';
import styles from './EmptyCourt.module.css';

/* Мяч — центр в процентах площадки. Левая половина — x 18–40%, правая — 60–82%; y 30–70%. */
type Spot = { x: number; y: number };
const START: Spot = { x: 28, y: 46 };
const spotOn = (right: boolean): Spot => ({
  x: (right ? 60 : 18) + Math.round(Math.random() * 22),
  y: 30 + Math.round(Math.random() * 40),
});

/** Пустое состояние «площадка»: корт сверху, мяч у линии подачи. Нажатие на площадку — удар (звук, `hitBall`), мяч перелетает
 *  через сетку на другую половину и приземляется со звуком. Главная игрока без будущих тренировок (решение 22.11.2026). */
export function EmptyCourt({ title, description }: { title: ReactNode; description?: ReactNode }) {
  const [spot, setSpot] = useState<Spot>(START);
  const [hops, setHops] = useState(0);

  const hop = () => {
    hitBall();
    setSpot(s => spotOn(s.x < 50));
    setHops(n => n + 1);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      hop();
    }
  };

  return (
    <Card variant="paper" className={styles.panel}>
      <div role="button" tabIndex={0} aria-label="Перебросить мяч через сетку" className={styles.court} onClick={hop} onKeyDown={onKey}>
        <svg viewBox="0 0 280 152" className={styles.courtSvg} aria-hidden>
          <rect x="2" y="2" width="276" height="148" rx="12" className={styles.floor} />
          <rect x="24" y="20" width="232" height="112" rx="2" className={styles.line} />
          <line x1="101" y1="20" x2="101" y2="132" className={styles.line} />
          <line x1="179" y1="20" x2="179" y2="132" className={styles.line} />
          <line x1="140" y1="10" x2="140" y2="142" className={styles.net} />
          <circle cx="140" cy="10" r="3" className={styles.post} />
          <circle cx="140" cy="142" r="3" className={styles.post} />
        </svg>
        <span className={styles.spot} style={{ left: `${spot.x}%`, top: `${spot.y}%` }} aria-hidden>
          <span key={`s${hops}`} className={[styles.shadow, hops ? styles.shadowHop : ''].join(' ')}>
            <span className={styles.shadowIdle} />
          </span>
          <span key={`b${hops}`} className={[styles.lift, hops ? styles.liftHop : ''].join(' ')}>
            <span className={styles.ballIdle}>
              <svg viewBox="0 0 48 48" className={styles.ball}>
                <circle cx="24" cy="24" r="21" className={styles.ballBody} />
                <path d="M24 3c-4 9-4 20 3 27M45 24c-9-3-19 0-25 8M9 38c3-10 11-17 22-19" className={styles.ballSeam} />
                <circle cx="24" cy="24" r="21" className={styles.ballSeam} />
              </svg>
            </span>
          </span>
        </span>
      </div>
      <div className={styles.body}>
        <h2 className={styles.title}>{title}</h2>
        {description ? <p className={styles.text}>{description}</p> : null}
      </div>
    </Card>
  );
}
