'use client';

import { cloneElement, isValidElement, useId } from 'react';
import type { ReactElement, ReactNode } from 'react';
import styles from './Tooltip.module.css';

export interface TooltipProps {
  /** Текст подсказки: короткий, одна–две строки («4–10 мая · +39,50 Br»). */
  content: ReactNode;
  /** Один элемент-триггер. Он должен быть фокусируемым (кнопка, ссылка или tabIndex={0}),
   *  иначе подсказку не увидят с клавиатуры. */
  children: ReactElement;
  /** Только раскладка обёртки: место в сетке, растяжение. */
  className?: string;
}

/** Подсказка над элементом: тёмная плашка на наведение и фокус.
 *  ⚑ В Brand System нет — добавлено для графиков кабинета (components/tooltip.md). */
export function Tooltip({ content, children, className }: TooltipProps) {
  const id = useId();
  const trigger = isValidElement<{ 'aria-describedby'?: string }>(children)
    ? cloneElement(children, { 'aria-describedby': id })
    : children;
  return (
    <span className={[styles.wrap, className].filter(Boolean).join(' ')}>
      {trigger}
      <span role="tooltip" id={id} className={styles.tip}>
        {content}
      </span>
    </span>
  );
}
