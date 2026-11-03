'use client';

import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { Icon, type IconName } from '../../icons';
import { moveInRadioGroup, useRadioGroupItem } from '../RadioCard/radioGroup';
import styles from './ChipButton.module.css';

export type ChipButtonSize = 'sm' | 'md';
export type ChipButtonCountTone = 'default' | 'amber';

export interface ChipButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Выбрана: тёмная заливка --vt-ink. */
  selected?: boolean;
  /** Счётчик-бейдж справа от подписи. */
  count?: number;
  /** default — тоновый бейдж; amber — требует внимания («Заявки 2»). */
  countTone?: ChipButtonCountTone;
  /** sm — метрики чипа (12px, Brand System «Chip-buttons»); md — метрики Button sm (13px, полосы фильтров кабинета). */
  size?: ChipButtonSize;
  /** Иконка слева от подписи (например, check у выбранной колонки). */
  icon?: IconName;
  children?: ReactNode;
}

const ICON_SIZE: Record<ChipButtonSize, number> = { sm: 12, md: 14 };

/** Чип-кнопка Volley Time: выбор из набора — категория, фильтр, срок отмены.
 *  По умолчанию — переключатель с aria-pressed; с role="radio" — aria-checked (один из группы). */
export const ChipButton = forwardRef<HTMLButtonElement, ChipButtonProps>(function ChipButton(
  { selected = false, count, countTone = 'default', size = 'sm', icon, className, children, type = 'button', role, tabIndex, onKeyDown, ...rest },
  ref,
) {
  const isRadio = role === 'radio';
  /* role="radio" внутри radiogroup: roving tabindex и стрелки — как у RadioCard */
  const setRef = useRadioGroupItem<HTMLButtonElement>(selected, isRadio && tabIndex === undefined, ref);
  const cls = [styles.btn, styles[size], selected ? styles.selected : '', className].filter(Boolean).join(' ');
  const state = isRadio ? { 'aria-checked': selected } : { 'aria-pressed': selected };
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(e);
    if (isRadio && !e.defaultPrevented) moveInRadioGroup(e);
  };
  return (
    <button ref={setRef} type={type} role={role} tabIndex={tabIndex} className={cls} onKeyDown={handleKeyDown} {...state} {...rest}>
      {icon ? <Icon name={icon} size={ICON_SIZE[size]} strokeWidth={2.4} /> : null}
      {children}
      {count !== undefined ? (
        <span className={[styles.count, countTone === 'amber' ? styles.amber : ''].filter(Boolean).join(' ')}>{count}</span>
      ) : null}
    </button>
  );
});
