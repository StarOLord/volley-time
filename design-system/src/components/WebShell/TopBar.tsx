import type { HTMLAttributes, ReactNode } from 'react';
import { Heading } from '../Typography/Typography';
import styles from './WebShell.module.css';

export interface TopBarProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Заголовок экрана («Обзор · май 2026») — h1 страницы. */
  title: ReactNode;
  /** Подзаголовок в одну строку, лишнее — многоточием. */
  sub?: ReactNode;
  /** Справа: кнопки действий, поиск, уведомления, аватар. */
  actions?: ReactNode;
  /** Слева от заголовка: кнопка «назад» к списку (IconButton chevronL) на вложенной странице.
   *  ⚑ В макете кабинета нет — решение продукта (components/web-shell.md). */
  back?: ReactNode;
}

/** Липкая шапка основной колонки кабинета (.vt-web__topbar макета кабинета). */
export function TopBar({ title, sub, actions, back, className, ...rest }: TopBarProps) {
  return (
    <header className={[styles.topbar, className].filter(Boolean).join(' ')} {...rest}>
      <div className={styles.titles}>
        {back ? <div className={styles.back}>{back}</div> : null}
        <div className={styles.titleText}>
          <Heading as="h1" size="xl" font="body" className={styles.title}>
            {title}
          </Heading>
          {sub ? <div className={styles.sub}>{sub}</div> : null}
        </div>
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}
