import type { HTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './EmptyState.module.css';

export type EmptyStateTone = 'cool' | 'flame' | 'grass' | 'amber' | 'rose' | 'orange' | 'bone';
export type EmptyStateSize = 'sm' | 'md';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Что здесь появится: «Событий пока нет». */
  title: ReactNode;
  /** Что сделать, чтобы появилось, — одна-две фразы. */
  description?: ReactNode;
  /** Иконка раздела в тоновой плитке; без неё — только текст. */
  icon?: IconName;
  /** Тон плитки иконки. */
  tone?: EmptyStateTone;
  /** Кнопки первого шага (Button sm), в ряд с переносом. */
  actions?: ReactNode;
  /** sm — внутри панели (плитка 38, заголовок 14); md — вместо раздела страницы (48, 18). */
  size?: EmptyStateSize;
  /** Уровень заголовка в структуре страницы. */
  titleAs?: 'h2' | 'h3' | 'p';
}

/** Пустое состояние Volley Time: раздел или панель без данных — что здесь будет и первый шаг.
 *  Без поверхности: страница кладёт его в Card / панель. */
export function EmptyState({
  title,
  description,
  icon,
  tone = 'cool',
  actions,
  size = 'md',
  titleAs: Title = 'h2',
  className,
  ...rest
}: EmptyStateProps) {
  return (
    <div className={[styles.empty, styles[size], className].filter(Boolean).join(' ')} {...rest}>
      {icon ? (
        <span className={[styles.tile, styles[tone]].join(' ')} aria-hidden>
          <Icon name={icon} size={size === 'sm' ? 18 : 24} strokeWidth={1.8} />
        </span>
      ) : null}
      <Title className={styles.title}>{title}</Title>
      {description ? <p className={styles.description}>{description}</p> : null}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
