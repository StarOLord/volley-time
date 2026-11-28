'use client';

import { useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { IconButton } from '../IconButton/IconButton';
import { Portal, useModal } from '../Overlay/modal';
import styles from './Drawer.module.css';

export interface DrawerProps {
  /** Открыта ли панель. Закрытая ничего не рендерит (и на сервере — тоже). */
  open: boolean;
  /** Закрытие: крестик, Escape, клик по подложке. */
  onClose: () => void;
  /** Заголовок панели: «Что нового». */
  title: ReactNode;
  /** Действия в шапке — слева от крестика: «Прочитать всё». Кнопки `Button variant="ghost"` (md — в рост крестика). */
  actions?: ReactNode;
  /** Полоса под заголовком — не прокручивается вместе с содержимым (фильтры, переключатель вида). */
  toolbar?: ReactNode;
  /** Содержимое — прокручивается внутри панели. */
  children: ReactNode;
  /** Подпись крестика (aria-label и подсказка). */
  closeLabel?: string;
}

/** Боковая панель справа поверх экрана: длинное содержимое, которое читают, не уходя со страницы
 *  («Что нового» в кабинете). Модальная: портал, подложка с размытием, ловушка фокуса, Escape закрывает. */
export function Drawer(props: DrawerProps) {
  if (!props.open) return null;
  return (
    <Portal>
      <DrawerLayer {...props} />
    </Portal>
  );
}

function DrawerLayer({ onClose, title, actions, toolbar, children, closeLabel = 'Закрыть' }: DrawerProps) {
  const titleId = `${useId()}-title`;
  const panelRef = useRef<HTMLDivElement>(null);

  // Фокус при открытии — на саму панель: читатель начинает с заголовка, крестик не подсвечен
  useModal({ panelRef, initialFocusRef: panelRef, onClose });

  return (
    <div className={styles.layer}>
      <div className={styles.scrim} onClick={onClose} aria-hidden />
      <div ref={panelRef} className={styles.panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className={styles.head}>
          <h2 id={titleId} className={styles.title}>{title}</h2>
          <div className={styles.headActions}>
            {actions}
            <IconButton icon="close" label={closeLabel} variant="ghost" size="md" onClick={onClose} />
          </div>
        </div>
        {toolbar ? <div className={styles.toolbar}>{toolbar}</div> : null}
        <div className={styles.body}>{children}</div>
      </div>
    </div>
  );
}
