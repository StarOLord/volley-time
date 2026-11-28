'use client';

import { useId } from 'react';
import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './WebShell.module.css';

export interface SideNavItem {
  /** Стабильный ключ пункта. */
  key: string;
  label: string;
  /** Иконка из набора макета, 16px. */
  icon: IconName;
  href: string;
  /** Текущий раздел: блёкло-синяя плашка и aria-current="page". */
  active?: boolean;
  /** Справа от подписи: счётчик, чип. */
  badge?: ReactNode;
}

export interface SideNavSection {
  /** Заголовок секции («Организация», «Платформа»); без него — список без шапки. */
  title?: string;
  items: SideNavItem[];
}

export interface SideNavProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  sections: SideNavSection[];
  /** Компонент ссылки — например, `Link` из next/link. По умолчанию `a`. */
  linkAs?: ElementType;
  'aria-label'?: string;
}

/** Навигация боковой панели кабинета (ссылки .vt-web__nav a и шапки .navhead макета). */
export function SideNav({ sections, linkAs: LinkTag = 'a', className, 'aria-label': ariaLabel = 'Разделы', ...rest }: SideNavProps) {
  const baseId = useId();
  return (
    <nav className={[styles.nav, className].filter(Boolean).join(' ')} aria-label={ariaLabel} {...rest}>
      {sections.map((section, si) => {
        const headId = `${baseId}-h${si}`;
        return (
          <div key={section.title ?? si} className={styles.section}>
            {section.title ? (
              <div id={headId} className={styles.navhead}>
                {section.title}
              </div>
            ) : null}
            <ul className={styles.list} aria-labelledby={section.title ? headId : undefined}>
              {section.items.map(item => (
                <li key={item.key}>
                  <LinkTag
                    href={item.href}
                    className={styles.item}
                    aria-current={item.active ? 'page' : undefined}
                  >
                    <Icon name={item.icon} size={16} />
                    <span className={styles.itemLabel}>{item.label}</span>
                    {item.badge != null ? <span className={styles.itemBadge}>{item.badge}</span> : null}
                  </LinkTag>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
