import type { ReactNode } from 'react';
import { Heading } from '@volley/design-system';
import { Reveal } from '../_components/Reveal/Reveal';
import styles from '../Landing.module.css';

/** Шапка секции: крупный заголовок слева, пояснение справа (если есть). */
export function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <Reveal className={styles.secHead}>
      <Heading size="display-3">{title}</Heading>
      {children ? <p className={styles.secNote}>{children}</p> : null}
    </Reveal>
  );
}
