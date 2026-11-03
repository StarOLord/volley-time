import type { ReactNode } from 'react';
import { Card } from '@volley/design-system';
import { cx } from '../cx';
import { INERT } from '../PhoneMock/PhoneMock';
import styles from './LaptopMock.module.css';

interface LaptopMockProps {
  className?: string;
  children?: ReactNode;
}

/** Макет ноутбука с экраном кабинета организатора. Как и PhoneMock, экран свёрстан
    в натуральную величину из компонентов дизайн-системы и уменьшен целиком
    (transform: scale). Иллюстрация: не интерактивна. */
export function LaptopMock({ className, children }: LaptopMockProps) {
  return (
    <div className={cx(styles.device, className)}>
      <div className={styles.lid}>
        <Card variant="paper" radius="card" className={styles.viewport}>
          <div className={styles.screen} {...INERT}>{children}</div>
        </Card>
      </div>
      <div className={styles.base}>
        <span className={styles.notch} />
      </div>
    </div>
  );
}
