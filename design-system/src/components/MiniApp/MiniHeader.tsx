'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import { IconButton } from '../IconButton/IconButton';
import styles from './MiniApp.module.css';

export interface MiniHeaderProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Заголовок экрана — h1, одна строка, лишнее — многоточием. */
  title?: ReactNode;
  /** Подзаголовок: дата, контекст («28 мая · 20:00»). */
  sub?: ReactNode;
  /** Вместо заголовка — свой блок слева (переключатель группы на главной). */
  lead?: ReactNode;
  /** «Назад» слева от заголовка: есть обработчик — есть кнопка (переход на родительский экран). */
  onBack?: () => void;
  /** Справа: IconButton, Menu, текстовая кнопка «Создать». */
  actions?: ReactNode;
}

/** Шапка экрана Mini App (MiniHeader прототипа): «назад», заголовок с подзаголовком, действия справа.
 *  Лежит на холсте экрана, без линии снизу. */
export function MiniHeader({ title, sub, lead, onBack, actions, className, ...rest }: MiniHeaderProps) {
  const back = onBack ? <IconButton icon="chevronL" label="Назад" onClick={onBack} /> : null;

  return (
    <header className={[styles.header, className].filter(Boolean).join(' ')} {...rest}>
      <div className={styles.headerMain}>
        {back}
        {lead ?? (
          <div className={styles.headerText}>
            <h1 className={styles.headerTitle}>{title}</h1>
            {sub ? <div className={styles.headerSub}>{sub}</div> : null}
          </div>
        )}
      </div>
      {actions ? <div className={styles.headerActions}>{actions}</div> : null}
    </header>
  );
}
