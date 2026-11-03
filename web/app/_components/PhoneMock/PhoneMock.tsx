import type { ReactNode } from 'react';
import { Card } from '@volley/design-system';
import { cx } from '../cx';
import styles from './PhoneMock.module.css';

/** inert: иллюстрация не получает фокус и события (сцена героя скрыта от скринридера). В типах React 18 атрибута нет. */
export const INERT = { inert: '' } as object;

interface PhoneMockProps {
  /** Время в статус-баре. */
  time?: string;
  /** Экран собран целиком — MiniScreen со своей шапкой и таб-баром (настоящая главная Mini App):
      корпус не добавляет полей и таб-бар-заглушку. */
  bare?: boolean;
  className?: string;
  children?: ReactNode;
}

/** Макет телефона с экраном Mini App. Экран свёрстан в натуральную величину
    из компонентов дизайн-системы и уменьшен целиком (transform: scale) —
    поэтому внутри действуют обычные токены и шкалы. Иллюстрация: не интерактивна. */
export function PhoneMock({ time = '19:24', bare = false, className, children }: PhoneMockProps) {
  return (
    <div className={cx(styles.device, className)}>
      <Card variant="paper" radius="stage" className={styles.viewport}>
        <div className={cx(styles.screen, bare && styles.screenBare)} {...INERT}>
          <div className={styles.status}>
            <span>{time}</span>
            <span>●●●</span>
          </div>
          {bare ? (
            <div className={styles.full}>{children}</div>
          ) : (
            <>
              <div className={styles.body}>{children}</div>
              <div className={styles.dock}>
                <i className={cx(styles.tab, styles.tabOn)} />
                <i className={styles.tab} />
                <i className={styles.tab} />
                <i className={styles.tab} />
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
