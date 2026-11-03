'use client';

import { forwardRef, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { Icon, type IconName } from '../../icons';
import { mergeRefs, useFlipPlacement, useOutsideClose } from '../../internal/popover';
import styles from './DatePicker.module.css';

export type DatePickerSize = 'md' | 'sm';

export interface DatePickerProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value' | 'defaultValue' | 'onChange' | 'children' | 'type'> {
  /** Выбранная дата «ГГГГ-ММ-ДД» (контролируемый компонент); пусто — не выбрана. */
  value?: string;
  onChange?: (value: string) => void;
  /** Подпись над полем — как у Field. Без подписи — обязателен aria-label. */
  label?: string;
  /** Иконка слева от значения (по умолчанию calendar). */
  icon?: IconName;
  /** Текст, пока дата не выбрана. */
  placeholder?: string;
  /** Самая ранняя и самая поздняя доступные даты «ГГГГ-ММ-ДД»; дни вне диапазона недоступны. */
  min?: string;
  max?: string;
  /** md — метрики Field; sm — компактный для фильтров. */
  size?: DatePickerSize;
  /** Ошибка: текст под полем — как у Field. */
  error?: ReactNode;
  /** Имя для отправки формы: значение уходит скрытым <input>. */
  name?: string;
}

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const DOW_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const DOW_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
/** Неделя с понедельника: индексы getDay(). */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** «2026-06-06» → локальная дата; некорректная строка — null. */
export function parseISODay(s: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}
/** Локальная дата → «2026-06-06». */
export const toISODay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const sameDay = (a: Date | null, b: Date | null) => !!a && !!b && toISODay(a) === toISODay(b);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Тот же день через n месяцев; 31 → последний день короткого месяца. */
function addMonths(d: Date, n: number) {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
}
/** «Сб, 6 июня 2026». */
const fmtValue = (d: Date) => `${DOW_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;
/** «суббота, 6 июня 2026» — подпись дня для скринридера. */
const fmtFull = (d: Date) => `${DOW_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()}`;

/** Поле выбора даты Volley Time: поле-кнопка как у Select и календарь месяца во всплывающей панели.
 *  Паттерн WAI-ARIA «date picker dialog»: сетка дней, стрелки по дням и неделям, PageUp / PageDown — месяц,
 *  Enter выбирает, Escape закрывает. Неделя с понедельника. */
export const DatePicker = forwardRef<HTMLButtonElement, DatePickerProps>(function DatePicker(
  {
    value,
    onChange,
    label,
    icon = 'calendar',
    placeholder = 'Выберите дату',
    min,
    max,
    size = 'md',
    error,
    name,
    disabled,
    id,
    className,
    onClick,
    onKeyDown,
    'aria-label': ariaLabel,
    'aria-describedby': describedBy,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const labelId = `${autoId}-label`;
  const titleId = `${autoId}-title`;
  const errorId = `${autoId}-error`;

  const selected = parseISODay(value);
  const minDate = parseISODay(min);
  const maxDate = parseISODay(max);
  const invalid = Boolean(error);

  const [open, setOpen] = useState(false);
  // Активный (фокусный) день сетки; показанный месяц — его месяц
  const [active, setActive] = useState<Date>(() => selected ?? new Date());
  const rootRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const placement = useFlipPlacement(open, anchorRef, panelRef);

  const outOfRange = (d: Date) => (!!minDate && d < minDate) || (!!maxDate && d > maxDate);
  const clamp = (d: Date) => (minDate && d < minDate ? minDate : maxDate && d > maxDate ? maxDate : d);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const closeSilently = useCallback(() => close(false), [close]);
  useOutsideClose(open, rootRef, closeSilently);

  const openPanel = () => {
    if (disabled) return;
    setActive(clamp(selected ?? new Date()));
    setOpen(true);
  };

  // Фокус — на активный день: при открытии и при перемещении по сетке
  const activeKey = toISODay(active);
  useEffect(() => {
    if (!open) return;
    panelRef.current?.querySelector<HTMLButtonElement>(`[data-day="${activeKey}"]`)?.focus();
  }, [open, activeKey]);

  const choose = (d: Date) => {
    if (outOfRange(d)) return;
    onChange?.(toISODay(d));
    close(true);
  };

  const move = (d: Date) => setActive(clamp(d));

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dow = (active.getDay() + 6) % 7; // 0 = пн
    const keys: Record<string, () => Date> = {
      ArrowLeft: () => addDays(active, -1),
      ArrowRight: () => addDays(active, 1),
      ArrowUp: () => addDays(active, -7),
      ArrowDown: () => addDays(active, 7),
      Home: () => addDays(active, -dow),
      End: () => addDays(active, 6 - dow),
      PageUp: () => addMonths(active, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(active, e.shiftKey ? 12 : 1),
    };
    if (keys[e.key]) {
      e.preventDefault();
      move(keys[e.key]());
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(active);
    }
  };

  const onPanelKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  };

  // Сетка месяца: пустые ячейки до первого дня (неделя с понедельника)
  const year = active.getFullYear();
  const month = active.getMonth();
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));

  const today = new Date();
  const prevDisabled = !!minDate && new Date(year, month, 0) < minDate;
  const nextDisabled = !!maxDate && new Date(year, month + 1, 1) > maxDate;

  return (
    <div ref={rootRef} className={[styles.root, className].filter(Boolean).join(' ')}>
      {label ? (
        <span id={labelId} className={styles.label}>
          {label}
        </span>
      ) : null}
      <div ref={anchorRef} className={styles.anchor}>
        <button
          ref={mergeRefs(ref, triggerRef)}
          id={triggerId}
          type="button"
          className={[styles.trigger, styles[size], invalid ? styles.invalid : '', open ? styles.open : ''].filter(Boolean).join(' ')}
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-labelledby={label && !ariaLabel ? `${labelId} ${triggerId}` : undefined}
          aria-describedby={[describedBy, invalid ? errorId : ''].filter(Boolean).join(' ') || undefined}
          onClick={e => {
            onClick?.(e);
            if (e.defaultPrevented) return;
            if (open) close(false);
            else openPanel();
          }}
          onKeyDown={e => {
            onKeyDown?.(e);
            if (e.defaultPrevented) return;
            if (e.key === 'ArrowDown' && !open) {
              e.preventDefault();
              openPanel();
            }
          }}
          {...rest}
        >
          <Icon name={icon} size={14} strokeWidth={2} className={styles.icon} />
          <span className={[styles.value, selected ? '' : styles.placeholder].filter(Boolean).join(' ')}>
            {selected ? fmtValue(selected) : placeholder}
          </span>
          <Icon name="chevronD" size={14} strokeWidth={2} className={styles.chevron} />
        </button>

        {open ? (
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            className={[styles.panel, placement === 'top' ? styles.top : styles.bottom].join(' ')}
            onKeyDown={onPanelKeyDown}
          >
            <div className={styles.head}>
              <button
                type="button"
                className={styles.nav}
                onClick={() => move(addMonths(active, -1))}
                disabled={prevDisabled}
                aria-label="Предыдущий месяц"
              >
                <Icon name="chevronL" size={16} strokeWidth={2} />
              </button>
              <span id={titleId} className={styles.title} aria-live="polite">
                {MONTHS[month]} {year}
              </span>
              <button
                type="button"
                className={styles.nav}
                onClick={() => move(addMonths(active, 1))}
                disabled={nextDisabled}
                aria-label="Следующий месяц"
              >
                <Icon name="chevronR" size={16} strokeWidth={2} />
              </button>
            </div>

            <div role="grid" aria-labelledby={titleId} className={styles.grid} onKeyDown={onGridKeyDown}>
              <div role="row" className={styles.row}>
                {WEEK.map(d => (
                  <span key={d} role="columnheader" aria-label={DOW_FULL[d]} className={styles.dow}>
                    {DOW_SHORT[d]}
                  </span>
                ))}
              </div>
              {weeks.map((week, w) => (
                <div key={w} role="row" className={styles.row}>
                  {week.map((d, i) =>
                    d ? (
                      <span key={i} role="gridcell" aria-selected={sameDay(d, selected)}>
                        <button
                          type="button"
                          data-day={toISODay(d)}
                          tabIndex={sameDay(d, active) ? 0 : -1}
                          disabled={outOfRange(d)}
                          aria-label={fmtFull(d)}
                          aria-current={sameDay(d, today) ? 'date' : undefined}
                          className={[
                            styles.day,
                            sameDay(d, selected) ? styles.selected : '',
                            sameDay(d, today) ? styles.today : '',
                            (i + 1) % 7 === 0 || (i + 2) % 7 === 0 ? styles.weekend : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onClick={() => choose(d)}
                        >
                          {d.getDate()}
                        </button>
                      </span>
                    ) : (
                      <span key={i} role="gridcell" aria-hidden className={styles.blank} />
                    ),
                  )}
                </div>
              ))}
            </div>

            <div className={styles.foot}>
              <button
                type="button"
                className={styles.todayBtn}
                disabled={outOfRange(new Date(today.getFullYear(), today.getMonth(), today.getDate()))}
                onClick={() => choose(new Date(today.getFullYear(), today.getMonth(), today.getDate()))}
              >
                Сегодня
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {name ? <input type="hidden" name={name} value={value ?? ''} /> : null}
      {invalid ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
});
