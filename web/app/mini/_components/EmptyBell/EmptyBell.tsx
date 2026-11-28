'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Card } from '@volley/design-system';
import { ringBell } from './bellSound';
import styles from './EmptyBell.module.css';

/** Пустые «Уведомления» игрока — «Тихо на площадке» (решение 25.11.2026, вариант D из пяти):
 *  колокольчик дремлет на корте, над ним плывут «z». Нажатие (Enter / пробел) — просыпается, качается и звенит
 *  (`ringBell`, Web Audio); каждое следующее нажатие — звонит снова. Как EmptyCourt на пустой главной — игра без действия. */
export function EmptyBell() {
  const [rings, setRings] = useState(0);
  const awake = rings > 0;

  // Высота блока текста: «проснувшийся» текст короче — панель плавно поджимается до него, а не оставляет пустую полосу
  const bodyRef = useRef<HTMLDivElement>(null);
  const fromHeight = useRef<number | null>(null);

  const ring = () => {
    ringBell();
    if (!awake && bodyRef.current) fromHeight.current = bodyRef.current.offsetHeight;
    setRings(n => n + 1);
  };

  useLayoutEffect(() => {
    const el = bodyRef.current;
    const from = fromHeight.current;
    if (!awake || !el || from === null) return;
    fromHeight.current = null;
    el.style.height = 'auto';
    const to = el.offsetHeight;
    el.style.height = `${from}px`;
    void el.offsetHeight; // зафиксировать старую высоту перед переходом
    el.style.height = `${to}px`;
    const done = () => {
      el.style.height = '';
      el.removeEventListener('transitionend', done);
    };
    el.addEventListener('transitionend', done);
  }, [awake]);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      ring();
    }
  };

  return (
    <Card variant="paper" className={styles.panel}>
      <div role="button" tabIndex={0} aria-label="Позвонить в колокольчик" className={styles.scene} onClick={ring} onKeyDown={onKey}>
        <svg viewBox="0 0 280 160" className={styles.sceneSvg} aria-hidden>
          <rect x="2" y="2" width="276" height="156" rx="14" className={styles.floor} />
          <path d="M24 120h232M24 120l20-64h192l20 64" className={styles.lines} />
          <line x1="140" y1="56" x2="140" y2="120" className={styles.lines} />
        </svg>
        <span key={rings} className={[styles.bell, awake ? styles.ring : styles.doze].join(' ')} aria-hidden>
          <svg viewBox="0 0 64 64" className={styles.bellSvg}>
            <path d="M16 44V30a16 16 0 1 1 32 0v14l4 6H12z" className={styles.bellBody} />
            <circle cx="32" cy="54" r="5" className={styles.clapper} />
            {awake ? (
              <>
                <circle cx="25" cy="30" r="2.5" className={styles.eye} />
                <circle cx="39" cy="30" r="2.5" className={styles.eye} />
              </>
            ) : (
              <path d="M22 31q3 3 6 0M36 31q3 3 6 0" className={styles.eyeClosed} />
            )}
          </svg>
        </span>
        {awake ? (
          <span key={`w${rings}`} className={styles.waves} aria-hidden>
            <span />
            <span />
          </span>
        ) : (
          <span className={styles.zzz} aria-hidden>
            <span>z</span>
            <span>z</span>
            <span>z</span>
          </span>
        )}
      </div>
      {/* Смена текста при пробуждении — плавный перекрёстный переход: оба текста стоят в одной ячейке,
          старый растворяется, новый проявляется следом (высота панели не прыгает) */}
      <div ref={bodyRef} className={[styles.body, awake ? styles.isAwake : ''].filter(Boolean).join(' ')}>
        <div className={[styles.layer, styles.asleep].join(' ')} aria-hidden={awake}>
          <h2 className={styles.title}>Тихо на площадке</h2>
          <p className={styles.text}>Новых уведомлений нет. Здесь появятся напоминания о тренировках, оплаты и свободные места.</p>
        </div>
        <div className={[styles.layer, styles.awake].join(' ')} aria-hidden={!awake} aria-live="polite">
          <h2 className={styles.title}>Динь! Я на посту</h2>
          <p className={styles.text}>Как только будет тренировка, оплата или свободное место — позвоню первым.</p>
        </div>
      </div>
    </Card>
  );
}
