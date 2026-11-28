import type { ReactNode } from 'react';
import { Caption } from '@volley/design-system';
import styles from './Section.module.css';

/** Секция экрана: капшен-заголовок (и действие справа), под ним — содержимое. Секция отстоит на 20 от предыдущего блока, капшен — на 8 от содержимого. */
export function Section({ title, aside, children, className }: { title: ReactNode; aside?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={[styles.section, className].filter(Boolean).join(' ')}>
      <div className={aside ? `${styles.head} ${styles.headAside}` : styles.head}>
        <Caption as="h2" tone="mute">
          {title}
        </Caption>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
      </div>
      {children}
    </section>
  );
}
