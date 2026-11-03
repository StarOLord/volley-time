import type { HTMLAttributes } from 'react';
import styles from './Meter.module.css';

export type MeterTone = 'flame' | 'grass' | 'amber' | 'rose';

/** Единый цвет-код заполненности: ≥100 — flame (фирменный синий: «собрали», не тревога), >70 — amber, иначе grass.
 *  ⚑ В макете ≥100 — rose; заменено решением продукта: красный пугает (components/meter.md). */
export function capacityTone(pct: number): MeterTone {
  return pct >= 100 ? 'flame' : pct > 70 ? 'amber' : 'grass';
}

export interface MeterProps extends HTMLAttributes<HTMLDivElement> {
  /** Заполнение, 0–100. */
  value: number;
  /** Цвет шкалы. capacity — по правилу заполненности (capacityTone). */
  tone?: MeterTone | 'capacity';
  /** Подпись для скринридера («Основной состав»). */
  label?: string;
  /** На синей поверхности (Card hero): дорожка — белая линия, цвета — on-hero; flame → оранжевый. */
  onHero?: boolean;
}

/** Шкала заполненности (.vt-meter макета). */
export function Meter({ value, tone = 'flame', label, onHero, className, ...rest }: MeterProps) {
  const pct = Math.max(0, Math.min(100, value));
  const resolved = tone === 'capacity' ? capacityTone(pct) : tone;
  return (
    <div
      className={[styles.meter, onHero ? styles.onHero : '', className].filter(Boolean).join(' ')}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
      {...rest}
    >
      <i className={[styles.bar, styles[resolved]].join(' ')} style={{ width: `${pct}%` }} />
    </div>
  );
}
