import { cx } from '../../../_components/cx';
import styles from './Spinner.module.css';

interface SpinnerProps {
  /** lg — 22 (основной индикатор), sm — 14 (пункт списка). */
  size?: 'sm' | 'lg';
  /** flame — синий акцент; mute — второстепенный. */
  tone?: 'flame' | 'mute';
  /** Подпись для скринридера. Без неё индикатор декоративен. */
  label?: string;
  className?: string;
}

/** Индикатор ожидания: кольцо с разрывом. */
export function Spinner({ size = 'lg', tone = 'flame', label, className }: SpinnerProps) {
  return (
    <span
      className={cx(styles.spinner, styles[size], styles[tone], className)}
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
