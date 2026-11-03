'use client';

import { useEffect, useState } from 'react';
import { capacityTone } from '@volley/design-system';
import { cx, prefersReducedMotion } from '../cx';
import { useRevealed } from '../Reveal/Reveal';
import styles from './SeatsBar.module.css';

interface SeatsBarProps {
  /** Всего мест. */
  total: number;
  /** Занято мест. */
  taken: number;
  /** capacity — цвет по правилу заполненности; onHero — белый на синей поверхности. */
  tone?: 'capacity' | 'onHero';
  /** sm — тонкая (карточка события); md — крупная (плитка бенто). */
  size?: 'sm' | 'md';
  /** Задержка перед заполнением, мс. */
  delay?: number;
  className?: string;
}

/** Шкала мест «по одному делению на место»: заполняется слева направо при появлении. */
export function SeatsBar({ total, taken, tone = 'capacity', size = 'sm', delay = 150, className }: SeatsBarProps) {
  const revealed = useRevealed();
  const [filled, setFilled] = useState(taken);

  useEffect(() => {
    if (!revealed || prefersReducedMotion()) return;
    setFilled(0);
    const timers = Array.from({ length: taken }, (_, i) => setTimeout(() => setFilled(i + 1), 60 * i + delay));
    return () => timers.forEach(clearTimeout);
  }, [revealed, taken, delay]);

  const fill = tone === 'onHero' ? styles.onHero : styles[capacityTone((taken / total) * 100)];
  return (
    <div
      className={cx(styles.seats, styles[size], tone === 'onHero' && styles.heroTrack, className)}
      role="img"
      aria-label={`Занято ${taken} из ${total} мест`}
    >
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={cx(styles.cell, i < filled && fill)} />
      ))}
    </div>
  );
}
