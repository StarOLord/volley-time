'use client';

import type { ReactNode } from 'react';
import { IconButton, TopBar } from '@volley/design-system';
import styles from './AdminPage.module.css';

/** Страница админки: шапка (TopBar) + содержимое с полями — как в кабинете.
 *  back — «назад» к списку на вложенной странице (переписка обращения).
 *  fill — содержимое на высоту окна без прокрутки (десктоп): последний блок (таблица с `pageSize="fill"`) растягивается. */
export function AdminPage({
  title,
  sub,
  actions,
  back,
  fill,
  className,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  fill?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={fill ? styles.fill : undefined}>
      <TopBar
        title={title}
        sub={sub}
        actions={actions}
        back={back ? <IconButton icon="chevronL" label={back.label} variant="ghost" size="sm" href={back.href} /> : undefined}
      />
      <div className={[styles.content, className].filter(Boolean).join(' ')}>{children}</div>
    </div>
  );
}
