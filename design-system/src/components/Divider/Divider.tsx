'use client';

import { forwardRef } from 'react';
import type { HTMLAttributes } from 'react';
import styles from './Divider.module.css';

export interface DividerProps extends HTMLAttributes<HTMLDivElement> {
  /** Подпись посередине линии: «или» между способами входа. Без подписи — сплошная линия. */
  label?: string;
}

/** Разделитель (.vt-divider макета): горизонтальная линия 1px тона --vt-bone-2.
 *  Отступы вокруг задаёт страница через className. */
export const Divider = forwardRef<HTMLDivElement, DividerProps>(function Divider(
  { label, className, ...rest },
  ref,
) {
  if (label) {
    return (
      <div
        ref={ref}
        role="separator"
        aria-orientation="horizontal"
        aria-label={label}
        className={[styles.labeled, className].filter(Boolean).join(' ')}
        {...rest}
      >
        <span className={styles.line} />
        <span className={styles.label} aria-hidden>{label}</span>
        <span className={styles.line} />
      </div>
    );
  }
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="horizontal"
      className={[styles.divider, className].filter(Boolean).join(' ')}
      {...rest}
    />
  );
});
