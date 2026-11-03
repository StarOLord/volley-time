'use client';

import type { ElementType, HTMLAttributes } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './MiniApp.module.css';

export interface TabBarItem {
  /** Стабильный ключ вкладки. */
  key: string;
  /** Подпись под иконкой — одно короткое слово. */
  label: string;
  /** Иконка из набора, 20px. */
  icon: IconName;
  /** Раздел: вкладка — ссылка… */
  href?: string;
  /** …или кнопка (меню, шторка). Без href и onSelect вкладка не рендерится. */
  onSelect?: () => void;
  /** Текущий раздел: светлая вкладка и aria-current="page". */
  active?: boolean;
  /** Точка «есть новое». */
  badge?: boolean;
}

export interface TabBarProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** 3–5 вкладок. */
  items: TabBarItem[];
  /** Компонент ссылки — например, Link из next/link. По умолчанию a. */
  linkAs?: ElementType;
  'aria-label'?: string;
}

/** Таб-бар Mini App: тёмная парящая панель разделов внизу экрана (--vt-dock). */
export function TabBar({ items, linkAs: LinkTag = 'a', className, 'aria-label': ariaLabel = 'Разделы', ...rest }: TabBarProps) {
  return (
    <nav className={[styles.tabbar, className].filter(Boolean).join(' ')} aria-label={ariaLabel} {...rest}>
      <ul className={styles.tabs}>
        {items.map(item => {
          const content = (
            <>
              <span className={styles.tabIcon}>
                <Icon name={item.icon} size={20} />
                {item.badge ? <span className={styles.tabBadge} aria-hidden /> : null}
              </span>
              <span className={styles.tabLabel}>{item.label}</span>
            </>
          );
          return (
            <li key={item.key} className={styles.tabCell}>
              {item.href !== undefined ? (
                <LinkTag href={item.href} className={styles.tab} aria-current={item.active ? 'page' : undefined}>
                  {content}
                </LinkTag>
              ) : (
                <button type="button" className={styles.tab} onClick={item.onSelect} aria-haspopup={item.onSelect ? 'dialog' : undefined}>
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
