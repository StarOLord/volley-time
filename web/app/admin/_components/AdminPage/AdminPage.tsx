'use client';

import type { ReactNode } from 'react';
import { IconButton, TopBar } from '@volley/design-system';
import styles from './AdminPage.module.css';

/** Страница админки: шапка (TopBar) с действиями + содержимое с полями — как в кабинете.
 *  back — «назад» к списку на вложенной странице (переписка обращения). */
export function AdminPage({
  title,
  sub,
  actions,
  back,
  className,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <TopBar
        title={title}
        sub={sub}
        actions={actions}
        back={back ? <IconButton icon="chevronL" label={back.label} variant="ghost" size="sm" href={back.href} /> : undefined}
      />
      <div className={[styles.content, className].filter(Boolean).join(' ')}>{children}</div>
    </>
  );
}
