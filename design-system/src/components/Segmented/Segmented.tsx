'use client';

import { forwardRef, useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ForwardedRef, HTMLAttributes, KeyboardEvent, ReactElement, ReactNode, Ref } from 'react';
import { SPRING_DURATION, reducedMotion, springEasing } from '../../internal/spring';
import styles from './Segmented.module.css';

export interface SegmentedOption<V extends string = string> {
  value: V;
  label: ReactNode;
  /** Счётчик справа от подписи (бейдж-пилюля). */
  count?: number;
  /** amber — счётчик требует внимания («Заявки 2»), как `countTone` у ChipButton. Нулевой — всегда нейтральный. */
  countTone?: 'default' | 'amber';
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
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  // Где плашка стоит сейчас — откуда начинать следующий переезд
  const placed = useRef<{ x: number; w: number } | null>(null);
  // Плашка измерена и стоит под активным сегментом — до этого фон рисует сам сегмент (SSR, первый кадр)
  const [ready, setReady] = useState(false);
  const activeIndex = options.findIndex(o => o.value === value);
  const focusIndex = activeIndex >= 0 ? activeIndex : 0;

  /* Плашка активного сегмента переезжает пружиной, как капсула TabBar (общая кривая internal/spring).
     Сегменты бывают разной ширины — плашка меряет активный и тянется по ширине вместе с переездом. */
  const place = useCallback(
    (animated: boolean) => {
      const thumb = thumbRef.current;
      const el = items.current[activeIndex];
      if (!thumb) return;
      if (!el) {
        placed.current = null;
        setReady(false);
        return;
      }
      const to = { x: el.offsetLeft, w: el.offsetWidth };
      const from = placed.current;
      thumb.style.transform = `translateX(${to.x}px)`;
      thumb.style.width = `${to.w}px`;
      placed.current = to;
      setReady(true);
      if (animated && from && (from.x !== to.x || from.w !== to.w) && !reducedMotion()) {
        thumb.getAnimations().forEach(a => a.cancel());
        thumb.animate(
          [
            { transform: `translateX(${from.x}px)`, width: `${from.w}px` },
            { transform: `translateX(${to.x}px)`, width: `${to.w}px` },
          ],
          { duration: SPRING_DURATION, easing: springEasing() },
        );
      }
    },
    [activeIndex],
  );

  useLayoutEffect(() => place(true), [place]);

  // Ширина дорожки или подписи изменилась (fullWidth, счётчик догрузился) — встать на место без анимации
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(track);
    items.current.forEach(el => el && ro.observe(el));
    return () => ro.disconnect();
  }, [place, options.length]);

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
      ref={el => {
        trackRef.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      role="radiogroup"
      className={[styles.track, fullWidth ? styles.full : '', ready ? styles.ready : '', className].filter(Boolean).join(' ')}
      {...rest}
    >
      <span ref={thumbRef} className={styles.thumb} aria-hidden />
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
            {o.count !== undefined ? (
              <span className={[styles.count, o.countTone === 'amber' && o.count > 0 ? styles.amber : ''].filter(Boolean).join(' ')}>{o.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Сегменты Volley Time (Segmented из «Формы и контролы» Brand System):
 *  переключение вида или раздела внутри экрана — «Список / Календарь», «Планы / Активные».
 *  Белая плашка выбранного сегмента переезжает пружиной, как капсула TabBar. */
export const Segmented = forwardRef(SegmentedInner) as <V extends string = string>(
  props: SegmentedProps<V> & { ref?: Ref<HTMLDivElement> },
) => ReactElement;
