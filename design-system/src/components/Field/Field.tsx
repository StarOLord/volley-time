'use client';

import { forwardRef, useId } from 'react';
import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './Field.module.css';

export type FieldSize = 'md' | 'sm';

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  /** Подпись над полем (.vt-label). Без подписи — обязателен aria-label. */
  label?: string;
  /** Ошибка: текст под полем — что не так и как исправить. Поле в цвете ошибки, aria-invalid. */
  error?: ReactNode;
  /** md — формы (10 × 12, 14px); sm — компактное (8 × 12, 13px): поиск в шапке кабинета, фильтр-период. */
  size?: FieldSize;
  /** Иконка внутри поля слева (search, calendar, pin …), цвет --vt-mute. */
  icon?: IconName;
  /** Неизменяемая приставка слева, слитая с полем: «volleytime.app/». */
  prefix?: string;
  /** Единица внутри поля справа, серым: валюта «BYN». Не редактируется, читается скринридером
   *  вместе с полем. До 4 знаков. ⚑ Нет в Brand System (components/fields.md). */
  suffix?: string;
}

const ICON_SIZE: Record<FieldSize, number> = { md: 16, sm: 14 };

/** Подпись + текст ошибки вокруг контрола — общее для Field и TextArea. */
function FieldFrame({
  label,
  inputId,
  errorId,
  error,
  className,
  readOnly,
  children,
}: {
  label?: string;
  /** Только для чтения: клик по подписи не переводит фокус в поле. */
  readOnly?: boolean;
  inputId: string;
  errorId: string;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={[styles.root, className].filter(Boolean).join(' ')}>
      {label ? (
        <label className={styles.label} htmlFor={inputId} onClick={readOnly ? e => e.preventDefault() : undefined}>
          {label}
        </label>
      ) : null}
      {children}
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Текстовое поле Volley Time (.vt-field + .vt-label макета).
 *  Заливку берёт у поверхности (--vt-ctl), в фокусе — белое с синей обводкой и кольцом. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, error, size = 'md', icon, prefix, suffix, id, className, type = 'text', readOnly, tabIndex, 'aria-describedby': describedBy, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const prefixId = `${inputId}-prefix`;
  const suffixId = `${inputId}-suffix`;
  const invalid = Boolean(error);
  const input = (
    <input
      ref={ref}
      id={inputId}
      type={type}
      className={[
        styles.field,
        styles[size],
        icon ? styles.withIcon : '',
        prefix ? styles.joined : '',
        suffix ? styles.withSuffix : '',
        readOnly ? styles.readOnly : '',
        invalid ? styles.invalid : '',
      ]
        .filter(Boolean)
        .join(' ')}
      readOnly={readOnly}
      // Только для чтения: значение задаёт система — поле не в порядке Tab, не кликается и не выделяется.
      tabIndex={readOnly ? -1 : tabIndex}
      aria-invalid={invalid || undefined}
      aria-describedby={[prefix ? prefixId : '', suffix ? suffixId : '', describedBy, invalid ? errorId : ''].filter(Boolean).join(' ') || undefined}
      {...rest}
    />
  );

  return (
    <FieldFrame label={label} inputId={inputId} errorId={errorId} error={error} className={className} readOnly={readOnly}>
      {icon || prefix || suffix ? (
        <div className={[styles.control, readOnly ? styles.controlReadOnly : ''].filter(Boolean).join(' ')}>
          {prefix ? (
            <span id={prefixId} className={[styles.prefix, styles[size]].join(' ')}>
              {prefix}
            </span>
          ) : null}
          <div className={styles.inputWrap}>
            {icon ? <Icon name={icon} size={ICON_SIZE[size]} className={styles.icon} /> : null}
            {input}
            {suffix ? (
              <span id={suffixId} className={[styles.suffix, styles[size]].join(' ')}>
                {suffix}
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        input
      )}
    </FieldFrame>
  );
});

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Подпись над полем (.vt-label). Без подписи — обязателен aria-label. */
  label?: string;
  /** Ошибка: текст под полем. Поле в цвете ошибки, aria-invalid. */
  error?: ReactNode;
  /** Подсказка под полем (серая); при ошибке её место занимает ошибка. */
  hint?: ReactNode;
  /** Счётчик «12 / 300» справа под полем: длина value из maxLength. Нужны value и maxLength. */
  showCount?: boolean;
}

/** Многострочное поле Volley Time (textarea.vt-field в макете кабинета): описание группы, комментарий к платежу.
 *  Вид, подпись и ошибка — как у Field; высота — rows, растягивается только по вертикали. */
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, error, hint, showCount, id, className, rows = 3, 'aria-describedby': describedBy, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const invalid = Boolean(error);
  const count = showCount && rest.maxLength ? `${String(rest.value ?? '').length} / ${rest.maxLength}` : null;
  // Подсказка и счётчик — одной строкой под полем; ошибка — своей строкой (FieldFrame), вместо подсказки
  const meta = (hint && !invalid) || count;
  return (
    <FieldFrame label={label} inputId={inputId} errorId={errorId} error={error} className={className}>
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        className={[styles.field, styles.md, styles.area, invalid ? styles.invalid : ''].filter(Boolean).join(' ')}
        aria-invalid={invalid || undefined}
        aria-describedby={[describedBy, invalid ? errorId : '', hint && !invalid ? hintId : ''].filter(Boolean).join(' ') || undefined}
        {...rest}
      />
      {meta ? (
        <div className={styles.meta}>
          {hint && !invalid ? (
            <p id={hintId} className={styles.hint}>
              {hint}
            </p>
          ) : (
            <span />
          )}
          {count ? <span className={styles.count}>{count}</span> : null}
        </div>
      ) : null}
    </FieldFrame>
  );
});
