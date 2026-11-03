'use client';

import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, ElementType, HTMLAttributes, ReactNode } from 'react';
import styles from './Card.module.css';

export type CardVariant = 'tone' | 'raised' | 'hero' | 'warm' | 'cool' | 'night' | 'paper';
export type CardRadius = 'btn' | 'tile' | 'card' | 'block' | 'stage' | 'banner' | 'band';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  /** tone — серая плитка (по умолчанию); raised — белая с тенью; hero — синий акцент (один на экран);
   *  warm / cool — тональные; night — постоянно тёмная (слой лендинга);
   *  paper — холст внутри другой поверхности (возвращает контролам вид «как на фоне страницы»). */
  variant?: CardVariant;
  /** Радиус: card 20 — по умолчанию; tile 18, btn 14 — мелкие; block 28 … band 40 — слой лендинга. */
  radius?: CardRadius;
  /** Парящая поверхность: тень --vt-shadow-float вместо тени варианта. */
  float?: boolean;
  /** Обводка 1px: ink — выделенный вариант среди равных («Популярный» пакет / план);
   *  danger — блок необратимых действий («Опасная зона»). Слой кабинета. */
  outline?: 'ink' | 'danger';
  /** Тег-обёртка (div по умолчанию). */
  as?: ElementType;
  /** Тип кнопки — для as="button" (плитка-кнопка): «button», чтобы не отправлять форму. */
  type?: ButtonHTMLAttributes<HTMLButtonElement>['type'];
  children?: ReactNode;
}

/** Поверхность Volley Time (.vt-card макета): без обводок, разделение тоном и тенью.
 *  Переопределяет --vt-ctl*, поэтому контролы внутри сами получают нужную заливку. */
export const Card = forwardRef<HTMLElement, CardProps>(function Card(
  { variant = 'tone', radius = 'card', float, outline, as: Tag = 'div', className, children, ...rest },
  ref,
) {
  const cls = [styles.card, styles[variant], styles[`r_${radius}`], float ? styles.float : '', outline === 'ink' ? styles.outlineInk : outline === 'danger' ? styles.outlineDanger : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <Tag ref={ref} className={cls} {...rest}>
      {children}
    </Tag>
  );
});
