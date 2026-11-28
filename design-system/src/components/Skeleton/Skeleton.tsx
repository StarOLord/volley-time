'use client';

import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import styles from './Skeleton.module.css';

export type SkeletonShape = 'line' | 'block' | 'circle';
export type SkeletonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface SkeletonProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** line — строка текста (высота кегля, радиус 4); block — плашка: число, кнопка, картинка (радиус 8);
   *  circle — аватар, логотип группы, иконка в кружке. */
  shape?: SkeletonShape;
  /** Высота строки — по кеглю, который она заменяет: xs 10 (капшен), sm 12 (подпись), md 14 (текст),
   *  lg 18 (заголовок строки), xl 24 (заголовок экрана). Только для `line`. */
  size?: SkeletonSize;
  /** Ширина: число — px, строка — любое значение CSS («60%»). По умолчанию — во всю ширину. */
  width?: number | string;
  /** Высота для `block` и диаметр для `circle` (px). */
  height?: number;
}

const LINE_H: Record<SkeletonSize, number> = { xs: 10, sm: 12, md: 14, lg: 18, xl: 24 };

/** Болванка на месте ещё не загруженного контента: полупрозрачная заливка цветом текста поверхности
 *  (читается и на сером холсте, и на белой панели, и на синем герое) и бегущий блик.
 *  Сама по себе скрыта от скринридера — статус «Загрузка» объявляет `SkeletonGroup`. */
export function Skeleton({ shape = 'line', size = 'md', width, height, className, style, ...rest }: SkeletonProps) {
  const h = shape === 'line' ? LINE_H[size] : height ?? (shape === 'circle' ? 40 : 40);
  const w = shape === 'circle' ? h : width;
  const box: CSSProperties = { width: typeof w === 'number' ? `${w}px` : w, height: `${h}px`, ...style };
  return <span aria-hidden className={[styles.sk, styles[shape], className].filter(Boolean).join(' ')} style={box} {...rest} />;
}

export interface SkeletonGroupProps extends HTMLAttributes<HTMLDivElement> {
  /** Что грузится — для скринридера: «Загружаем расписание». */
  label?: string;
  children?: ReactNode;
}

/** Область загрузки: объявляет статус скринридеру (`role="status"`, `aria-busy`) и проявляется
 *  с задержкой 150 мс — быстрый ответ (из кэша, по хорошей сети) не успевает мигнуть болванками. */
export function SkeletonGroup({ label = 'Загрузка', className, children, ...rest }: SkeletonGroupProps) {
  return (
    <div role="status" aria-busy aria-label={label} className={[styles.group, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </div>
  );
}
