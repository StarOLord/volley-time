'use client';

import { cloneElement, forwardRef, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactElement, ReactNode, Ref, SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from '../../icons';
import { mergeRefs, useAnchoredPosition, useOutsideClose } from '../../internal/popover';
import { IconButton } from '../IconButton/IconButton';
import { Divider } from '../Divider/Divider';
import styles from './Menu.module.css';

export interface MenuItem {
  label: string;
  onSelect?: () => void;
  /** Иконка слева, 14px. */
  icon?: IconName;
  /** Вместо иконки: свой элемент слева — аватар организации (`Avatar size="sm"`). */
  lead?: ReactNode;
  /** danger — разрушительное действие («Удалить», «Отменить событие»): красный текст и иконка. */
  tone?: 'danger';
  /** Вторая строка мелким: роль, пояснение. */
  sub?: string;
  /** Отметка выбранного (текущая организация): галочка справа, роль menuitemcheckbox. */
  checked?: boolean;
  /** Подсказка клавиатурного сокращения справа: «⌘D». */
  shortcut?: string;
  disabled?: boolean;
}

export type MenuEntry = MenuItem | 'divider';

export interface MenuProps {
  items: MenuEntry[];
  /** К какому краю триггера прижата панель. */
  align?: 'left' | 'right';
  /** Доступное имя стандартного триггера (три точки). */
  label?: string;
  /** Свой триггер (кнопка, переключатель организации). Получит onClick, aria-* и ref. */
  trigger?: ReactElement;
  /** Раскладка обёртки (внешние отступы, позиционирование). */
  className?: string;
}

type TriggerProps = {
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
};

/** Клавиши, которые меню обрабатывает само: не отдаём их строке таблицы. */
const OWN_KEYS = new Set(['Enter', ' ', 'Escape', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

/** Меню действий (Popover + ActionMore макета кабинета): кнопка «три точки» и якорный список.
 *  Паттерн WAI-ARIA «menu button». Клики и клавиши внутри не всплывают —
 *  меню живёт в кликабельных строках таблиц. */
export const Menu = forwardRef<HTMLElement, MenuProps>(function Menu(
  { items, align = 'right', label = 'Действия', trigger, className },
  ref,
) {
  const autoId = useId();
  const triggerId = `${autoId}-trigger`;
  const menuId = `${autoId}-menu`;

  const [open, setOpen] = useState(false);
  /** С какого пункта начать при открытии: первый или последний доступный. */
  const [focusEdge, setFocusEdge] = useState<'first' | 'last'>('first');
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { placement, style: menuStyle } = useAnchoredPosition(open, rootRef, menuRef, align);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const closeSilently = useCallback(() => close(false), [close]);
  useOutsideClose(open, rootRef, closeSilently, menuRef);

  const enabledItems = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[data-menu-item]:not([aria-disabled="true"])') ?? []);

  useEffect(() => {
    if (!open) return;
    const list = enabledItems();
    (focusEdge === 'last' ? list[list.length - 1] : list[0])?.focus();
  }, [open, focusEdge]);

  const toggle = (edge: 'first' | 'last' = 'first') => {
    if (open) {
      close(false);
      return;
    }
    setFocusEdge(edge);
    setOpen(true);
  };

  const triggerProps = (trigger?.props ?? {}) as TriggerProps;
  const onTriggerClick = (e: MouseEvent<HTMLElement>) => {
    triggerProps.onClick?.(e);
    if (e.defaultPrevented) return;
    toggle('first');
  };
  const onTriggerKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    triggerProps.onKeyDown?.(e);
    if (e.defaultPrevented) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusEdge(e.key === 'ArrowUp' ? 'last' : 'first');
      setOpen(true);
    }
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = enabledItems();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const move = (to: number) => {
      e.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    switch (e.key) {
      case 'ArrowDown':
        move(i + 1);
        break;
      case 'ArrowUp':
        move(i < 0 ? list.length - 1 : i - 1);
        break;
      case 'Home':
        move(0);
        break;
      case 'End':
        move(list.length - 1);
        break;
      case 'Escape':
        e.preventDefault();
        close(true);
        break;
      case 'Tab':
        close(false);
        break;
      default:
        // Поиск по первой букве пункта
        if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const ch = e.key.toLocaleLowerCase();
          for (let k = 1; k <= list.length; k++) {
            const el = list[(i + k) % list.length];
            if (el?.dataset.label?.toLocaleLowerCase().startsWith(ch)) {
              move(list.indexOf(el));
              break;
            }
          }
        }
    }
  };

  const select = (item: MenuItem) => {
    if (item.disabled) return;
    close(true);
    item.onSelect?.();
  };

  const stop = (e: SyntheticEvent) => e.stopPropagation();
  const stopOwnKeys = (e: KeyboardEvent) => {
    if (OWN_KEYS.has(e.key)) e.stopPropagation();
  };

  const ariaTrigger = {
    id: trigger?.props.id ?? triggerId,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    onClick: onTriggerClick,
    onKeyDown: onTriggerKeyDown,
  };
  const triggerNode = trigger ? (
    cloneElement(trigger as ReactElement<Record<string, unknown>>, {
      ...ariaTrigger,
      ref: mergeRefs(triggerRef, ref, (trigger as unknown as { ref?: Ref<HTMLElement> }).ref),
    })
  ) : (
    <IconButton
      ref={mergeRefs(triggerRef, ref)}
      icon="more"
      label={label}
      variant="plain"
      size="sm"
      {...ariaTrigger}
    />
  );
  const labelledBy = ariaTrigger.id as string;

  return (
    <div
      ref={rootRef}
      className={[styles.root, className].filter(Boolean).join(' ')}
      onClick={stop}
      onKeyDown={stopOwnKeys}
    >
      {triggerNode}
      {open ? createPortal(
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-labelledby={labelledBy}
          className={[styles.menu, placement === 'top' ? styles.top : ''].filter(Boolean).join(' ')}
          style={menuStyle}
          onKeyDown={onMenuKeyDown}
          onBlur={e => {
            const to = e.relatedTarget as Node | null;
            if (!rootRef.current?.contains(to) && !menuRef.current?.contains(to)) close(false);
          }}
        >
          {items.map((it, i) =>
            it === 'divider' ? (
              <Divider key={`d${i}`} className={styles.divider} />
            ) : (
              <button
                key={`${i}-${it.label}`}
                type="button"
                role={it.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
                aria-checked={it.checked !== undefined ? it.checked : undefined}
                aria-disabled={it.disabled || undefined}
                tabIndex={-1}
                data-menu-item=""
                data-label={it.label}
                className={[styles.item, it.tone === 'danger' ? styles.danger : ''].filter(Boolean).join(' ')}
                onClick={() => select(it)}
                onMouseMove={e => {
                  if (!it.disabled && document.activeElement !== e.currentTarget) e.currentTarget.focus();
                }}
              >
                {it.lead ? <span className={styles.lead} aria-hidden>{it.lead}</span> : it.icon ? <Icon name={it.icon} size={14} strokeWidth={2} /> : null}
                <span className={styles.text}>
                  <span className={styles.itemLabel}>{it.label}</span>
                  {it.sub ? <span className={styles.sub}>{it.sub}</span> : null}
                </span>
                {it.shortcut ? <span className={styles.shortcut} aria-hidden>{it.shortcut}</span> : null}
                {it.checked ? <Icon name="check" size={14} strokeWidth={2.4} className={styles.check} /> : null}
              </button>
            ),
          )}
        </div>,
        document.body,
      ) : null}
    </div>
  );
});
