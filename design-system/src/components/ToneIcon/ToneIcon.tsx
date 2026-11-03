import type { HTMLAttributes } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './ToneIcon.module.css';

export type ToneIconTone = 'flame' | 'grass' | 'amber' | 'rose' | 'orange' | 'cool' | 'bone' | 'ink';
export type ToneIconSize = 'xs' | 'sm' | 'md';

export interface ToneIconProps extends HTMLAttributes<HTMLSpanElement> {
  icon: IconName;
  /** Тональная пара плитки и иконки (фон --vt-<тон>-soft + иконка --vt-<тон>-ink). */
  tone?: ToneIconTone;
  /** xs — 32 (строка журнала); sm — 38 (уведомление, зал); md — 48 (сбор). */
  size?: ToneIconSize;
}

const ICON_SIZE: Record<ToneIconSize, number> = { xs: 16, sm: 18, md: 24 };

/** Иконка в тоновой плитке: уведомления, иконки сборов, залы, приход и расход кассы. Декоративна. */
export function ToneIcon({ icon, tone = 'bone', size = 'sm', className, ...rest }: ToneIconProps) {
  return (
    <span className={[styles.tile, styles[size], styles[tone], className].filter(Boolean).join(' ')} aria-hidden {...rest}>
      <Icon name={icon} size={ICON_SIZE[size]} strokeWidth={1.8} />
    </span>
  );
}
