import type { HTMLAttributes } from 'react';
import styles from './Logo.module.css';

export interface LogoProps extends HTMLAttributes<HTMLElement> {
  /** Ссылка: логотип рендерится как <a>. */
  href?: string;
  /** Версия для синей и тёмной поверхности: белая галочка, «Time» оранжевым. */
  onDark?: boolean;
  /** Только знак, без слова VolleyTime. */
  markOnly?: boolean;
}

/** Логотип Volley Time: знак «галочка-подача» + слово VolleyTime. */
export function Logo({ href, onDark, markOnly, className, ...rest }: LogoProps) {
  const cls = [styles.logo, onDark ? styles.onDark : '', className].filter(Boolean).join(' ');
  const content = (
    <>
      <i className={styles.mark} aria-hidden />
      {markOnly ? null : (
        <span>
          Volley<b className={styles.accent}>Time</b>
        </span>
      )}
    </>
  );
  const label = markOnly ? { 'aria-label': 'Volley Time' } : {};
  return href !== undefined ? (
    <a className={cls} href={href} {...label} {...rest}>
      {content}
    </a>
  ) : (
    <span className={cls} {...label} {...rest}>
      {content}
    </span>
  );
}
