'use client';

import { useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from '../Button/Button';
import { Portal, useModal } from '../Overlay/modal';
import styles from './Dialog.module.css';

export interface DialogProps {
  /** Открыт ли алерт. Закрытый ничего не рендерит (и на сервере — тоже). */
  open: boolean;
  /** Закрытие: «Отмена», Escape, клик по подложке, а также после подтверждения. */
  onClose: () => void;
  /** Заголовок-вопрос: «Отменить событие?». */
  title: ReactNode;
  /** Последствия действия — одна-две фразы под заголовком. */
  description?: ReactNode;
  /** Текст кнопки подтверждения — глагол действия: «Отменить событие», «Удалить». */
  confirmLabel: ReactNode;
  /** Текст кнопки отмены. */
  cancelLabel?: ReactNode;
  /** Подтверждение. После него алерт закрывается сам (вызывается onClose).
   *  Вернуть `false` — окно останется открытым (форма в окне не прошла проверку). */
  onConfirm?: () => void | boolean;
  /** Опасное действие: красная кнопка подтверждения, фокус при открытии — на «Отмене». */
  danger?: boolean;
  /** Дополнительное содержимое между текстом и кнопками (например, поле причины). */
  children?: ReactNode;
  /** Ширина панели: sm — 360 (вопрос, короткая форма), md — 480 (выбор из вариантов в окне). */
  size?: 'sm' | 'md';
}

/** Алерт-подтверждение Volley Time (AlertModal макета кабинета, app-nav.jsx).
 *  Модальный: портал в body, подложка, ловушка фокуса, Escape закрывает. */
export function Dialog(props: DialogProps) {
  if (!props.open) return null;
  return (
    <Portal>
      <DialogLayer {...props} />
    </Portal>
  );
}

function DialogLayer({ onClose, title, description, confirmLabel, cancelLabel = 'Отмена', onConfirm, danger, children, size = 'sm' }: DialogProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLElement>(null);
  const confirmRef = useRef<HTMLElement>(null);

  useModal({ panelRef, initialFocusRef: danger ? cancelRef : confirmRef, onClose });

  const confirm = () => {
    if (onConfirm?.() === false) return; // форма в окне не прошла проверку — остаёмся
    onClose();
  };

  return (
    <div className={styles.layer}>
      <div className={styles.scrim} onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        className={[styles.panel, size === 'md' ? styles.md : ''].filter(Boolean).join(' ')}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <h2 id={titleId} className={styles.title}>{title}</h2>
        {description ? <p id={descId} className={styles.description}>{description}</p> : null}
        {children ? <div className={styles.body}>{children}</div> : null}
        <div className={styles.actions}>
          <Button ref={cancelRef} variant="ghost" size="sm" onClick={onClose}>{cancelLabel}</Button>
          <Button ref={confirmRef} variant={danger ? 'danger' : 'ink'} size="sm" onClick={confirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}
