'use client';

import { useId, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';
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
  /** Текст кнопки подтверждения — глагол действия: «Отменить событие», «Удалить».
   *  Не нужен, если кнопки свои (`actions`). */
  confirmLabel?: ReactNode;
  /** Текст кнопки отмены. */
  cancelLabel?: ReactNode;
  /** Подтверждение. После него алерт закрывается сам (вызывается onClose).
   *  Вернуть `false` — окно останется открытым (форма в окне не прошла проверку). */
  onConfirm?: () => void | boolean;
  /** Опасное действие: красная кнопка подтверждения, фокус при открытии — на «Отмене».
   *  Без него подтверждение — синее (primary). */
  danger?: boolean;
  /** Дополнительное содержимое между текстом и кнопками (например, поле причины). */
  children?: ReactNode;
  /** Ширина панели: sm — 360 (вопрос, короткая форма), md — 480 (выбор из вариантов в окне),
   *  lg — 640 (карточка объекта: игрок со сводкой и списками). */
  size?: 'sm' | 'md' | 'lg';
  /** Слева от заголовка и описания: аватар или иконка объекта (карточка игрока). */
  lead?: ReactNode;
  /** Свои кнопки внизу вместо пары «Отмена / подтверждение» — окно-инструмент без одного главного
   *  действия («Пригласить игрока»: «Скопировать ссылку», «Отправить в Telegram»). Закрывать окно
   *  кнопки должны сами (`onClose`); обычно вместе с `closeButton`. */
  actions?: ReactNode;
  /** Крестик «Закрыть» в правом верхнем углу. Для окна с `actions`, где нет «Отмены». */
  closeButton?: boolean;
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

function DialogLayer({ onClose, title, description, confirmLabel, cancelLabel = 'Отмена', onConfirm, danger, children, size = 'sm', actions, closeButton, lead }: DialogProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLElement>(null);
  const confirmRef = useRef<HTMLElement>(null);

  // Свои кнопки — фокус на первой доступной из них (не в поле: readonly-ссылка прокрутилась бы к концу)
  const actionsRef = useRef<HTMLDivElement>(null);
  const focusFirstAction = {
    get current() {
      return actionsRef.current?.querySelector<HTMLElement>('button:not(:disabled), a[href]') ?? null;
    },
  } as RefObject<HTMLElement>; // геттер: кнопки уже в DOM, когда useModal читает ref
  useModal({ panelRef, initialFocusRef: actions ? focusFirstAction : danger ? cancelRef : confirmRef, onClose });

  const confirm = () => {
    if (onConfirm?.() === false) return; // форма в окне не прошла проверку — остаёмся
    onClose();
  };

  return (
    <div className={styles.layer}>
      <div className={styles.scrim} onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        className={[styles.panel, size !== 'sm' ? styles[size] : '', closeButton ? styles.closable : ''].filter(Boolean).join(' ')}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
      >
        <div className={lead ? styles.headLead : undefined}>
          {lead ? <div className={styles.lead}>{lead}</div> : null}
          <div className={styles.headText}>
            <h2 id={titleId} className={styles.title}>{title}</h2>
            {description ? <div id={descId} className={styles.description}>{description}</div> : null}
          </div>
        </div>
        {children ? <div className={styles.body}>{children}</div> : null}
        {actions ? (
          <div ref={actionsRef} className={[styles.actions, styles.own].join(' ')}>{actions}</div>
        ) : (
          <div className={[styles.actions, styles.own].join(' ')}>
            <Button ref={cancelRef} variant="ghost" onClick={onClose}>{cancelLabel}</Button>
            <Button ref={confirmRef} variant={danger ? 'danger' : 'primary'} onClick={confirm}>{confirmLabel}</Button>
          </div>
        )}
        {/* Обёртка держит место крестика: позиционировать сам IconButton классом нельзя — порядок CSS-модулей не гарантирован */}
        {closeButton ? (
          <span className={styles.close}>
            <IconButton icon="close" label="Закрыть" variant="plain" size="sm" onClick={onClose} />
          </span>
        ) : null}
      </div>
    </div>
  );
}
