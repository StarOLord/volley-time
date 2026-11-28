import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import styles from './Typography.module.css';

export type HeadingSize =
  | 'display-1'
  | 'display-2'
  | 'display-3'
  | 'display-4'
  | 'title-1'
  | 'title-2'
  | 'title-3'
  | '5xl'
  | '4xl'
  | '3xl'
  | '2xl'
  | 'xl';

export type NumeralSize = 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl' | '7xl' | '8xl';

const sizeClass = (size: string) => styles[`fs_${size.replace('-', '_')}`];

export interface HeadingProps extends HTMLAttributes<HTMLElement> {
  /** Тег: h1–h4 по смыслу документа; div — для заголовков внутри иллюстраций. */
  as?: ElementType;
  /** Кегль: display / title — резиновые (слой лендинга); 5xl … xl — шкала макета. */
  size?: HeadingSize;
  /** Шрифт: display — Oswald (лендинг); body — Golos Text (продуктовые экраны: кабинет, вход).
   *  ⚑ body — нет в Brand System, решение продукта (components/typography.md). */
  font?: 'display' | 'body';
  children?: ReactNode;
}

/** Заголовок: 700, верхний регистр. Oswald с плотным интерлиньяжем или Golos Text (font="body"). */
export function Heading({ as: Tag = 'h2', size = '3xl', font = 'display', className, children, ...rest }: HeadingProps) {
  return (
    <Tag className={[styles.heading, font === 'body' && styles.body, sizeClass(size), className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Tag>
  );
}

export interface NumeralProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  size?: NumeralSize;
  /** Насыщенность: 700 — по умолчанию; 600 — число-подпись в плитке меню, легче соседних иконок. */
  weight?: 600 | 700;
  children?: ReactNode;
}

/** Число: Oswald 700, табличные цифры. Все числа интерфейса — этим компонентом. */
export function Numeral({ as: Tag = 'span', size = '2xl', weight = 700, className, children, ...rest }: NumeralProps) {
  return (
    <Tag className={[styles.numeral, sizeClass(size), weight === 600 ? styles.w600 : '', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Tag>
  );
}

export interface CaptionProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  /** mute — на светлой поверхности; onHero — на синей и тёмной; inherit — цвет родителя. */
  tone?: 'mute' | 'onHero' | 'inherit';
  children?: ReactNode;
}

/** Надстрочная подпись: Golos Text 11/600, верхний регистр, разрядка. */
export function Caption({ as: Tag = 'div', tone = 'mute', className, children, ...rest }: CaptionProps) {
  return (
    <Tag className={[styles.caption, styles[tone], className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </Tag>
  );
}
