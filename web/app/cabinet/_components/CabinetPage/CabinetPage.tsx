'use client';

import type { ReactNode } from 'react';
import { IconButton, TopBar } from '@volley/design-system';
import { Notifications } from '../Notifications/Notifications';
import { WhatsNew } from '../WhatsNew/WhatsNew';
import styles from './CabinetPage.module.css';

export interface CabinetPageFrameProps {
  title: ReactNode;
  sub?: ReactNode;
  /** Действия страницы («Новая тренировка», «Пригласить») — справа в строке над содержимым, не в шапке (28.11.2026). */
  actions?: ReactNode;
  /** Слева в той же строке: вкладки, фильтры, переключатель вида. */
  toolbar?: ReactNode;
  /** Вложенная страница: кнопка «назад» слева от заголовка ведёт сюда. */
  back?: { href: string; label: string };
  /** Содержимое на всю высоту окна без прокрутки страницы (десктоп): последний блок растягивается —
   *  таблица с `pageSize="fill"`, календарь. Уже 1024px — обычный поток. */
  fill?: boolean;
  children: ReactNode;
}

/** Раскладка страницы кабинета без данных: шапка (TopBar) + строка действий + содержимое с полями 24×28.
 *  `tools` — кнопки справа в шапке (в кабинете — «Уведомления» и «Что нового»; в демо — заглушки). */
export function CabinetPageFrame({ title, sub, actions, toolbar, back, fill, tools, children }: CabinetPageFrameProps & { tools?: ReactNode }) {
  return (
    <div className={fill ? styles.fill : undefined}>
      <TopBar
        title={title}
        sub={sub}
        actions={tools}
        back={back ? <IconButton icon="chevronL" label={back.label} variant="ghost" size="sm" href={back.href} /> : undefined}
      />
      <div className={styles.content}>
        {actions || toolbar ? (
          <div className={styles.bar}>
            <div className={styles.barLead}>{toolbar}</div>
            {actions ? <div className={styles.barActions}>{actions}</div> : null}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

/** Страница кабинета. В шапке — только заголовок, «Уведомления» и «Что нового»: одни и те же на каждой
 *  странице, поэтому при переходах ничего не сдвигается (28.11.2026). Кнопки действий страницы — в строке
 *  над содержимым (`actions`, слева от них — `toolbar`). */
export function CabinetPage(props: CabinetPageFrameProps) {
  return (
    <CabinetPageFrame
      {...props}
      tools={
        <>
          <Notifications />
          <WhatsNew />
        </>
      }
    />
  );
}
