import type { ReactNode } from 'react';
import { Heading, type HeadingSize } from '@volley/design-system';
import styles from './AuthTitle.module.css';

interface AuthTitleProps {
  title: ReactNode;
  sub?: ReactNode;
  /** 4xl — веб-кабинет; 3xl — Mini App. */
  size?: Extract<HeadingSize, '4xl' | '3xl'>;
  /** Тег заголовка: h1 на странице, div в иллюстрации (доска состояний). */
  as?: 'h1' | 'div';
}

/** Заголовок экрана входа с подзаголовком.
 *  Веб (4xl) — Golos Text, как Heading font="body", но свой тег: на телефоне кегль меньше,
 *  а перебивать кегль Heading классом нельзя (порядок CSS-модулей не гарантирован). Mini App (3xl) — Heading. */
export function AuthTitle({ title, sub, size = '4xl', as = 'h1' }: AuthTitleProps) {
  const web = size === '4xl';
  const Tag = as;
  return (
    <div className={web ? styles.web : styles.mini}>
      {web ? (
        <Tag className={styles.bodyTitle} tabIndex={as === 'h1' ? -1 : undefined}>{title}</Tag>
      ) : (
        <Heading as={as} size={size} className={styles.title} tabIndex={as === 'h1' ? -1 : undefined}>{title}</Heading>
      )}
      {sub ? <p className={styles.sub}>{sub}</p> : null}
    </div>
  );
}
