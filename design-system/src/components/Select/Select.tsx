'use client';

import { forwardRef, useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { Icon, type IconName } from '../../icons';
import { mergeRefs, useAnchoredPosition, useOutsideClose } from '../../internal/popover';
import styles from './Select.module.css';

export interface SelectOption {
  value: string;
  label: string;
  /** Вторая строка мелким: цена зала, роль, пояснение. */
  sub?: string;
}

export type SelectSize = 'md' | 'sm';

/** Действие последним пунктом списка: «Добавить зал». Не значение — выбор вызывает onSelect. */
export interface SelectAction {
  label: string;
  icon?: IconName;
  onSelect: () => void;
}

export interface SelectProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'value' | 'defaultValue' | 'onChange' | 'children' | 'type'> {
  options: SelectOption[];
  /** Выбранное значение (контролируемый компонент). */
  value?: string;
  onChange?: (value: string) => void;
  /** Подпись над полем (.vt-label). Без подписи — обязателен aria-label. */
  label?: string;
  /** Иконка слева от значения: pin — зал, calendar — период. */
  icon?: IconName;
  /** Текст, пока ничего не выбрано. */
  placeholder?: string;
  /** md — метрики Field (10 × 12, 14px); sm — компактный для фильтров (8 × 12, 13px). */
  size?: SelectSize;
  /** Ошибка: текст под полем — как у Field. */
  error?: ReactNode;
  /** Имя для отправки формы: значение уходит скрытым <input>. */
  name?: string;
  /** Действие внизу списка после разделителя («+ Добавить зал»): доступно стрелками и Enter.
   *  ⚑ Нет в Brand System — добавлено для формы события (components/select.md). */
  action?: SelectAction;
}

const TYPEAHEAD_RESET_MS = 500;

/** Выпадающий список (VtSelect макета): поле-кнопка и якорный список вариантов.
 *  Паттерн WAI-ARIA «collapsible listbox»: кнопка с aria-haspopup="listbox",
 *  фокус уходит в список, активный вариант — aria-activedescendant. */
export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  {
    options,
    value,
    onChange,
    label,
    icon,
    placeholder = 'Выберите',
    size = 'md',
    error,
    name,
    action,
    disabled,
    id,
    className,
    onKeyDown,
    onClick,
    onKeyUp,
    'aria-label': ariaLabel,
    'aria-describedby': describedBy,
    ...rest
  },
  ref,
) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const labelId = `${autoId}-label`;
  const listId = `${autoId}-list`;
  const errorId = `${autoId}-error`;
  const optionId = (i: number) => `${autoId}-opt-${i}`;

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typeahead = useRef({ buf: '', at: 0 });
  // Выбор пробелом возвращает фокус на кнопку до отпускания клавиши —
  // гасим keyup, иначе браузер «нажмёт» кнопку и список откроется снова.
  const swallowSpaceUp = useRef(false);

  const selectedIndex = options.findIndex(o => o.value === value);
  const current = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const invalid = Boolean(error);
  // Список — порталом в body по координатам поля (как у Menu): в окне (Dialog) и в контейнерах
  // с overflow он не обрезается и не растягивает их прокрутку (26.11.2026)
  const { placement, style: listStyle } = useAnchoredPosition(open, anchorRef, listRef, 'left', true);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const closeSilently = useCallback(() => close(false), [close]);
  useOutsideClose(open, rootRef, closeSilently, listRef);

  /** Пунктов в списке: варианты + действие (последним). */
  const itemCount = options.length + (action ? 1 : 0);
  const actionIndex = action ? options.length : -1;

  const openAt = (index: number) => {
    if (disabled || itemCount === 0) return;
    setActive(Math.max(0, Math.min(index, itemCount - 1)));
    setOpen(true);
  };

  // Фокус — в список при открытии; активный вариант виден в прокрутке.
  useEffect(() => {
    if (open) listRef.current?.focus();
  }, [open]);
  useEffect(() => {
    if (!open || active < 0) return;
    document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const choose = (index: number) => {
    if (index === actionIndex && action) {
      close(false);
      action.onSelect();
      return;
    }
    const opt = options[index];
    if (opt) onChange?.(opt.value);
    close(true);
  };

  /** Поиск по первым буквам: повтор одной буквы листает варианты на эту букву. */
  const findByTypeahead = (char: string, from: number) => {
    const now = Date.now();
    const t = typeahead.current;
    t.buf = now - t.at > TYPEAHEAD_RESET_MS ? char : t.buf + char;
    t.at = now;
    const repeated = t.buf.length > 1 && [...t.buf].every(c => c === t.buf[0]);
    const query = (repeated ? t.buf[0] : t.buf).toLocaleLowerCase();
    const start = repeated || t.buf.length === 1 ? from + 1 : from;
    for (let k = 0; k < options.length; k++) {
      const i = (start + k + options.length) % options.length;
      if (options[i].label.toLocaleLowerCase().startsWith(query)) return i;
    }
    return -1;
  };
  const isPrintable = (e: KeyboardEvent) => e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || disabled) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (selectedIndex >= 0) openAt(selectedIndex);
      else openAt(e.key === 'ArrowDown' ? 0 : itemCount - 1);
    } else if (isPrintable(e)) {
      const i = findByTypeahead(e.key, selectedIndex);
      if (i >= 0) {
        e.preventDefault();
        openAt(i);
      }
    }
  };

  const onListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = itemCount - 1;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive(a => Math.min(a + 1, last));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActive(a => Math.max(a - 1, 0));
        break;
      case 'Home':
        e.preventDefault();
        setActive(0);
        break;
      case 'End':
        e.preventDefault();
        setActive(last);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        swallowSpaceUp.current = e.key === ' ';
        if (active >= 0) choose(active);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
      default:
        if (isPrintable(e)) {
          const i = findByTypeahead(e.key, active);
          if (i >= 0) {
            e.preventDefault();
            setActive(i);
          }
        }
    }
  };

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
          className={[styles.trigger, styles[size], invalid ? styles.invalid : '', open ? styles.open : '']
            .filter(Boolean)
            .join(' ')}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-label={ariaLabel}
          aria-labelledby={label && !ariaLabel ? `${labelId} ${triggerId}` : undefined}
          aria-describedby={[describedBy, invalid ? errorId : ''].filter(Boolean).join(' ') || undefined}
          onClick={e => {
            onClick?.(e);
            if (e.defaultPrevented) return;
            if (open) close(false);
            else openAt(selectedIndex >= 0 ? selectedIndex : 0);
          }}
          onKeyDown={onTriggerKeyDown}
          onKeyUp={e => {
            if (e.key === ' ' && swallowSpaceUp.current) e.preventDefault();
            swallowSpaceUp.current = false;
            onKeyUp?.(e);
          }}
          {...rest}
        >
          {icon ? <Icon name={icon} size={14} strokeWidth={2} className={styles.icon} /> : null}
          <span className={[styles.value, current ? '' : styles.placeholder].filter(Boolean).join(' ')}>
            {current ? current.label : placeholder}
          </span>
          <Icon name="chevronD" size={14} strokeWidth={2} className={styles.chevron} />
        </button>
        {open ? createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={label ? labelId : undefined}
            aria-label={!label ? ariaLabel : undefined}
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
            className={[styles.list, placement === 'top' ? styles.top : ''].filter(Boolean).join(' ')}
            style={listStyle}
            onKeyDown={onListKeyDown}
            onBlur={e => {
              const to = e.relatedTarget as Node | null;
              if (!rootRef.current?.contains(to) && !listRef.current?.contains(to)) close(false);
            }}
          >
            {options.map((o, i) => {
              const selected = i === selectedIndex;
              return (
                <div
                  key={o.value}
                  id={optionId(i)}
                  role="option"
                  aria-selected={selected}
                  className={[styles.option, selected ? styles.selected : '', i === active ? styles.active : '']
                    .filter(Boolean)
                    .join(' ')}
                  onMouseMove={() => active !== i && setActive(i)}
                  // Не уводить фокус из списка до выбора (иначе сработает onBlur)
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => choose(i)}
                >
                  <span className={styles.text}>
                    <span className={styles.optLabel}>{o.label}</span>
                    {o.sub ? <span className={styles.sub}>{o.sub}</span> : null}
                  </span>
                  {selected ? <Icon name="check" size={14} strokeWidth={2.4} className={styles.check} /> : null}
                </div>
              );
            })}
            {action ? (
              <>
                {options.length ? <div role="presentation" className={styles.sep} /> : null}
                <div
                  id={optionId(actionIndex)}
                  role="option"
                  aria-selected={false}
                  className={[styles.option, styles.action, active === actionIndex ? styles.active : ''].filter(Boolean).join(' ')}
                  onMouseMove={() => active !== actionIndex && setActive(actionIndex)}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => choose(actionIndex)}
                >
                  <Icon name={action.icon ?? 'plus'} size={14} strokeWidth={2} />
                  <span className={styles.text}>{action.label}</span>
                </div>
              </>
            ) : null}
          </div>,
          document.body,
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
