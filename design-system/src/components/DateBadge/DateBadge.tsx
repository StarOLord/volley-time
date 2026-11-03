import type { HTMLAttributes } from 'react';
import { Caption, Numeral } from '../Typography/Typography';
import styles from './DateBadge.module.css';

export interface DateBadgeProps extends HTMLAttributes<HTMLDivElement> {
  /** День недели: «СР». */
  dow: string;
  /** Число месяца. */
  day: number;
  /** Полная дата для скринридера: «СР 28 мая». */
  label: string;
}

/** Плашка даты в строке события: день недели и число. Заливка — от поверхности (--vt-ctl). */
export function DateBadge({ dow, day, label, className, ...rest }: DateBadgeProps) {
  return (
    <div className={[styles.badge, className].filter(Boolean).join(' ')} role="img" aria-label={label} {...rest}>
      <Caption as="span" aria-hidden>
        {dow}
      </Caption>
      <Numeral as="div" size="lg" className={styles.day} aria-hidden>
        {day}
      </Numeral>
    </div>
  );
}
