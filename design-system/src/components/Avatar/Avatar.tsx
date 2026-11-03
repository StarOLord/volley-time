import type { HTMLAttributes, ReactNode } from 'react';
import styles from './Avatar.module.css';

export type AvatarTone = 'neutral' | 'flame' | 'ink' | 'amber' | 'grass' | 'orange' | 'brand';
export type AvatarSize = 'sm' | 'md' | 'lg';

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement> {
  /** Заливка-монограмма. brand — знак Volley Time на белом (аватар организации). */
  tone?: AvatarTone;
  /** sm 24 · md 32 · lg 44. */
  size?: AvatarSize;
  /** Инициалы (2 буквы) или «+8» для хвоста стопки. */
  children?: ReactNode;
  /** Загруженная картинка (логотип организации, фото): закрывает круг целиком, монограмма не видна.
   *  Нет картинки → монограмма `tone`. Подпись — `aria-label` на аватаре. */
  src?: string;
}

/** Аватар-монограмма (.vt-avi). С `src` — картинка в том же круге. */
export function Avatar({ tone = 'neutral', size = 'md', src, className, children, ...rest }: AvatarProps) {
  const cls = [styles.avi, styles[size], src ? styles.image : styles[tone], className].filter(Boolean).join(' ');
  return (
    <span className={cls} {...rest}>
      {src ? <img src={src} alt="" className={styles.img} /> : tone === 'brand' ? null : children}
    </span>
  );
}

export interface AvatarStackProps extends HTMLAttributes<HTMLSpanElement> {
  children?: ReactNode;
}

/** Стопка аватаров внахлёст (.vt-stack макета). */
export function AvatarStack({ className, children, ...rest }: AvatarStackProps) {
  return (
    <span className={[styles.stack, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </span>
  );
}
