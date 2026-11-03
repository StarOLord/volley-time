'use client';

import { forwardRef, useId } from 'react';
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { moveInRadioGroup, useRadioGroupItem } from './radioGroup';
import styles from './RadioCard.module.css';

export interface RadioCardProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role' | 'children' | 'value'> {
  /** Выбрана ли карточка. */
  checked: boolean;
  /** Выбор этой карточки (клик, Space / Enter, стрелки внутри radiogroup). */
  onChange?: () => void;
  /** Название варианта. */
  label: ReactNode;
  /** Пояснение под названием. С ним название крупнее (--fs-base). */
  description?: ReactNode;
  /** Короткий числовой пример под пояснением: «15 Br × 12 мест = 180 Br». */
  meta?: ReactNode;
  /** Значение варианта — пишется в value кнопки (для форм и тестов). */
  value?: string;
}

/** Радио-карточка Volley Time (Radio из «Формы и контролы» Brand System): один вариант из нескольких
 *  с пояснением — способ оплаты, модель цены. Группу оборачивает страница: role="radiogroup" + aria-label. */
export const RadioCard = forwardRef<HTMLButtonElement, RadioCardProps>(function RadioCard(
  { checked, onChange, label, description, meta, value, className, onClick, onKeyDown, tabIndex, type = 'button', ...rest },
  ref,
) {
  const uid = useId();
  const setRef = useRadioGroupItem<HTMLButtonElement>(checked, tabIndex === undefined, ref);
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const hasDesc = Boolean(description || meta);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(e);
    if (!e.defaultPrevented) moveInRadioGroup(e);
  };

  return (
    <button
      ref={setRef}
      type={type}
      role="radio"
      aria-checked={checked}
      aria-labelledby={titleId}
      aria-describedby={hasDesc ? descId : undefined}
      value={value}
      tabIndex={tabIndex}
      className={[styles.card, checked ? styles.checked : '', hasDesc ? styles.rich : '', className].filter(Boolean).join(' ')}
      onClick={e => {
        onClick?.(e);
        if (!e.defaultPrevented && !checked) onChange?.();
      }}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      <span className={styles.dot} aria-hidden />
      <span className={styles.text}>
        <span id={titleId} className={styles.title}>
          {label}
        </span>
        {hasDesc ? (
          <span id={descId} className={styles.more}>
            {description ? <span className={styles.desc}>{description}</span> : null}
            {meta ? <span className={styles.meta}>{meta}</span> : null}
          </span>
        ) : null}
      </span>
    </button>
  );
});
