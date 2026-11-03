'use client';

import { forwardRef, useRef } from 'react';
import type { ForwardedRef, HTMLAttributes, KeyboardEvent, ReactElement, ReactNode, Ref } from 'react';
import styles from './Segmented.module.css';

export interface SegmentedOption<V extends string = string> {
  value: V;
  label: ReactNode;
  /** Счётчик справа от подписи (бейдж-пилюля). */
  count?: number;
}

export interface SegmentedProps<V extends string = string>
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'role' | 'defaultValue'> {
  options: SegmentedOption<V>[];
  /** Выбранное значение. */
  value: V;
  onChange: (value: V) => void;
  /** Имя группы для скринридера — обязательно (видимой подписи у сегментов нет). */
  'aria-label': string;
  /** На всю ширину контейнера: сегменты делят её поровну. */
  fullWidth?: boolean;
}

const NEXT_KEYS = ['ArrowRight', 'ArrowDown'];
const PREV_KEYS = ['ArrowLeft', 'ArrowUp'];

function SegmentedInner<V extends string>(
  { options, value, onChange, fullWidth, className, ...rest }: SegmentedProps<V>,
  ref: ForwardedRef<HTMLDivElement>,
) {
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = options.findIndex(o => o.value === value);
  const focusIndex = activeIndex >= 0 ? activeIndex : 0;

  /* Радиогруппа: стрелки и Home / End переносят фокус и сразу выбирают (выбор следует за фокусом). */
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (NEXT_KEYS.includes(e.key)) next = (i + 1) % options.length;
    else if (PREV_KEYS.includes(e.key)) next = (i - 1 + options.length) % options.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = options.length - 1;
    if (next < 0) return;
    e.preventDefault();
    items.current[next]?.focus();
    onChange(options[next].value);
  };

  return (
    <div
      ref={ref}
      role="radiogroup"
      className={[styles.track, fullWidth ? styles.full : '', className].filter(Boolean).join(' ')}
      {...rest}
    >
      {options.map((o, i) => {
        const active = i === activeIndex;
        return (
          <button
            key={o.value}
            ref={el => {
              items.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={i === focusIndex ? 0 : -1}
            className={[styles.item, active ? styles.active : ''].filter(Boolean).join(' ')}
            onClick={() => onChange(o.value)}
            onKeyDown={e => onKeyDown(e, i)}
          >
            {o.label}
            {o.count !== undefined ? <span className={styles.count}>{o.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** Сегменты Volley Time (Segmented из «Формы и контролы» Brand System):
 *  переключение вида или раздела внутри экрана — «Список / Календарь», «Планы / Активные». */
export const Segmented = forwardRef(SegmentedInner) as <V extends string = string>(
  props: SegmentedProps<V> & { ref?: Ref<HTMLDivElement> },
) => ReactElement;
