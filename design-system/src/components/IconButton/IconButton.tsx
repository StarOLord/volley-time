'use client';

import { forwardRef } from 'react';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './IconButton.module.css';

export type IconButtonVariant = 'ghost' | 'plain';
export type IconButtonSize = 'sm' | 'md';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Иконка из набора макета. */
  icon: IconName;
  /** Что делает кнопка: «Уведомления», «Действия», «Следующая страница».
   *  Обязателен — уходит в aria-label и во всплывающую подсказку (title). */
  label: string;
  /** ghost — тоновая заливка поверхности (--vt-ctl), как Button ghost;
   *  plain — без заливки, приглушённая иконка (три точки в строке таблицы). */
  variant?: IconButtonVariant;
  /** sm — квадрат 32, иконка 16; md — квадрат 40, иконка 18. */
  size?: IconButtonSize;
  /** Точка «есть новое» в правом верхнем углу (колокольчик). */
  badge?: boolean;
  /** Ссылка: кнопка рендерится как <a>. */
  href?: string;
  target?: string;
  rel?: string;
}

const ICON_SIZE: Record<IconButtonSize, number> = { sm: 16, md: 18 };

/** Кнопка только с иконкой. Подпись обязательна: без текста кнопку не понять ни скринридеру,
 *  ни при наведении. Заливка ghost зависит от поверхности — см. Card. */
export const IconButton = forwardRef<HTMLElement, IconButtonProps>(function IconButton(
  { icon, label, variant = 'ghost', size = 'md', badge, href, className, disabled, type = 'button', title, ...rest },
  ref,
) {
  const cls = [styles.btn, styles[size], styles[variant], className].filter(Boolean).join(' ');
  const content = (
    <>
      <Icon name={icon} size={ICON_SIZE[size]} strokeWidth={2} />
      {badge ? <span className={styles.badge} aria-hidden /> : null}
    </>
  );
  // Видимого текста нет: имя кнопки — aria-label; при точке-бейдже добавляем «есть новые».
  const accessibleName = badge ? `${label}, есть новые` : label;

  if (href !== undefined) {
    const anchorProps = rest as unknown as AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a
        ref={ref as Ref<HTMLAnchorElement>}
        className={cls}
        href={disabled ? undefined : href}
        aria-label={accessibleName}
        aria-disabled={disabled || undefined}
        title={title ?? label}
        {...anchorProps}
      >
        {content}
      </a>
    );
  }
  return (
    <button
      ref={ref as Ref<HTMLButtonElement>}
      className={cls}
      type={type}
      disabled={disabled}
      aria-label={accessibleName}
      title={title ?? label}
      {...rest}
    >
      {content}
    </button>
  );
});
