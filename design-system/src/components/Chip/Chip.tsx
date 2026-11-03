import type { HTMLAttributes, ReactNode } from 'react';
import styles from './Chip.module.css';

export type ChipTone =
  | 'neutral'
  | 'solid'
  | 'flame'
  | 'orange'
  | 'accent'
  | 'amber'
  | 'grass'
  | 'rose'
  | 'mine'
  | 'queue'
  | 'state';

export type ChipSize = 'sm' | 'md';

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  /** neutral — берёт заливку у поверхности; solid — тёмный; flame / orange / amber / grass / rose — тональные;
   *  accent — сплошной оранжевый (бейдж); mine / queue / state — статусная модель (см. PATTERNS.md). */
  tone?: ChipTone;
  /** sm — 12px (продукт); md — 13px (лендинг). */
  size?: ChipSize;
  /** Форма-пилюля вместо радиуса чипа. */
  pill?: boolean;
  /** Точка-индикатор перед текстом. */
  dot?: boolean;
  children?: ReactNode;
}

/** Чип / тег / статус (.vt-chip макета). */
export function Chip({ tone = 'neutral', size = 'sm', pill, dot, className, children, ...rest }: ChipProps) {
  const cls = [styles.chip, styles[size], styles[tone], pill ? styles.pill : '', dot ? styles.dot : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <span className={cls} {...rest}>
      {children}
    </span>
  );
}
