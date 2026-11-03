'use client';

import { forwardRef, useId } from 'react';
import type { HTMLAttributes, ReactNode } from 'react';
import { Button } from '../Button/Button';
import styles from './Stepper.module.css';

export interface StepperProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'role' | 'defaultValue'> {
  value: number;
  onChange: (value: number) => void;
  /** Нижняя граница (по умолчанию 1): «−» на ней недоступна. */
  min?: number;
  /** Верхняя граница: «+» на ней недоступна. Без max — без ограничения. */
  max?: number;
  step?: number;
  /** Видимая подпись слева («Сессий в абонементе»). Без неё обязателен aria-label. */
  label?: ReactNode;
  /** Единица для скринридера после числа: «мест», «сессий». */
  unit?: string;
  /** Неактивен целиком. */
  disabled?: boolean;
}

/** Счётчик Volley Time (Stepper из «Формы и контролы» Brand System): «−», число, «+».
 *  Для небольших целых значений: мест на игрока, сессий в абонементе, основной состав. */
export const Stepper = forwardRef<HTMLDivElement, StepperProps>(function Stepper(
  { value, onChange, min = 1, max, step = 1, label, unit, disabled, className, 'aria-label': ariaLabel, ...rest },
  ref,
) {
  const labelId = useId();
  const canDec = !disabled && value - step >= min;
  const canInc = !disabled && (max === undefined || value + step <= max);
  const clamp = (n: number) => Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, n));

  return (
    <div
      ref={ref}
      role="group"
      aria-label={label ? undefined : ariaLabel}
      aria-labelledby={label ? labelId : undefined}
      className={[styles.root, label ? styles.withLabel : '', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {label ? (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      ) : null}
      <span className={styles.controls}>
        <Button variant="ghost" size="sm" aria-label="Уменьшить" disabled={!canDec} onClick={() => onChange(clamp(value - step))}>
          −
        </Button>
        {/* Число объявляется вежливо при каждом изменении */}
        <output className={styles.value} aria-live="polite" aria-atomic="true">
          {value}
          {unit ? <span className={styles.srOnly}> {unit}</span> : null}
        </output>
        <Button variant="ghost" size="sm" aria-label="Увеличить" disabled={!canInc} onClick={() => onChange(clamp(value + step))}>
          +
        </Button>
      </span>
    </div>
  );
});
