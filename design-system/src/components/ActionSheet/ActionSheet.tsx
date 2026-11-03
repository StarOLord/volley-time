'use client';

import { useId, useRef } from 'react';
import { Button } from '../Button/Button';
import { Icon, type IconName } from '../../icons';
import { Portal, useModal } from '../Overlay/modal';
import styles from './ActionSheet.module.css';

export interface ActionSheetItem {
  /** Текст строки — глагол действия или название варианта. */
  label: string;
  /** Выбор строки: шторка сначала закрывается, затем вызывается onSelect. */
  onSelect?: () => void;
  /** Иконка слева, 17px. */
  icon?: IconName;
  /** Пояснение справа мелким кеглем: время, количество. */
  sub?: string;
  /** Опасное действие: строка и иконка в --vt-rose. */
  tone?: 'danger';
  /** Текущий выбор: синяя галочка справа. */
  checked?: boolean;
}

/** Строка шторки или разделитель между группами действий. */
export type ActionSheetEntry = ActionSheetItem | 'divider';

export interface ActionSheetProps {
  /** Открыта ли шторка. Закрытая ничего не рендерит (и на сервере — тоже). */
  open: boolean;
  /** Закрытие: «Отмена», Escape, клик по подложке, выбор строки. */
  onClose: () => void;
  /** Заголовок — Oswald капсом. */
  title?: string;
  /** Подзаголовок под заголовком (показывается только вместе с title). */
  sub?: string;
  /** Строки и разделители. */
  items: ActionSheetEntry[];
  /** Доступное имя шторки без заголовка. */
  'aria-label'?: string;
  /** Текст закрывающей кнопки. */
  cancelLabel?: string;
}

/** Шторка действий Volley Time (ActionSheet из app-nav.jsx макета кабинета и Mini App).
 *  Модальная: портал в body, подложка, ловушка фокуса, Escape закрывает. */
export function ActionSheet(props: ActionSheetProps) {
  if (!props.open) return null;
  return (
    <Portal>
      <ActionSheetLayer {...props} />
    </Portal>
  );
}

function ActionSheetLayer({ onClose, title, sub, items, 'aria-label': ariaLabel, cancelLabel = 'Отмена' }: ActionSheetProps) {
  const titleId = `${useId()}-title`;
  const panelRef = useRef<HTMLDivElement>(null);

  useModal({ panelRef, onClose });

  const select = (item: ActionSheetItem) => {
    onClose();
    item.onSelect?.();
  };

  return (
    <div className={styles.layer}>
      <div className={styles.scrim} onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel ?? 'Действия'}
        tabIndex={-1}
      >
        <div className={styles.grab} aria-hidden />
        {title ? (
          <div className={styles.head}>
            <h2 id={titleId} className={styles.title}>{title}</h2>
            {sub ? <p className={styles.sub}>{sub}</p> : null}
          </div>
        ) : null}
        <div className={styles.list}>
          {items.map((it, i) =>
            it === 'divider' ? (
              <div key={i} className={styles.divider} role="separator" />
            ) : (
              <button
                key={i}
                type="button"
                className={[styles.row, it.tone === 'danger' ? styles.danger : ''].filter(Boolean).join(' ')}
                aria-current={it.checked ? 'true' : undefined}
                onClick={() => select(it)}
              >
                {it.icon ? <Icon name={it.icon} size={17} /> : null}
                <span className={styles.label}>{it.label}</span>
                {it.sub ? <span className={styles.rowSub}>{it.sub}</span> : null}
                {it.checked ? <Icon name="check" size={16} strokeWidth={2.4} className={styles.check} /> : null}
              </button>
            ),
          )}
        </div>
        <Button variant="ghost" fullWidth className={styles.cancel} onClick={onClose}>{cancelLabel}</Button>
      </div>
    </div>
  );
}
