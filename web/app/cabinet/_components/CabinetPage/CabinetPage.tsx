'use client';

import type { ReactNode } from 'react';
import { IconButton, TopBar } from '@volley/design-system';
import styles from './CabinetPage.module.css';

interface CabinetPageProps {
  title: ReactNode;
  sub?: ReactNode;
  /** Действия страницы — справа в шапке. */
  actions?: ReactNode;
  /** Вложенная страница: кнопка «назад» слева от заголовка ведёт сюда. */
  back?: { href: string; label: string };
  children: ReactNode;
}

/** Страница кабинета: шапка (TopBar) с действиями страницы + содержимое с полями 24×28.
 *  Поиск, колокольчик и аватар из макета пока убраны: уведомления — пункт сайдбара. */
export function CabinetPage({ title, sub, actions, back, children }: CabinetPageProps) {
  return (
    <>
      <TopBar
        title={title}
        sub={sub}
        actions={actions}
        back={back ? <IconButton icon="chevronL" label={back.label} variant="ghost" size="sm" href={back.href} /> : undefined}
      />
      <div className={styles.content}>{children}</div>
    </>
  );
}
