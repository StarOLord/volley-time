'use client';

import { forwardRef } from 'react';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, Ref } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './IconButton.module.css';

export type IconButtonVariant = 'primary' | 'ghost' | 'plain' | 'success' | 'danger';
export type IconButtonSize = 'sm' | 'md' | 'lg';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Иконка из набора макета. */
  icon: IconName;
  /** Что делает кнопка: «Уведомления», «Действия», «Следующая страница».
   *  Обязателен — уходит в aria-label и во всплывающую подсказку (title). */
  label: string;
  /** primary — синяя заливка, как Button primary: основное действие страницы иконкой («Пригласить» у поиска);
   *  ghost — тоновая заливка поверхности (--vt-ctl), как Button ghost;
   *  plain — без заливки, приглушённая иконка (три точки в строке таблицы);
   *  success — зелёная заливка (`--vt-grass`): «Принять» заявку; danger — красная (`--vt-rose`): «Отклонить».
   *  Пара success / danger — решение «да / нет» над объектом в строке (26.11.2026). */
  variant?: IconButtonVariant;
  /** sm — квадрат 32, иконка 16; md — квадрат 40, иконка 18; lg — квадрат 48 (радиус --r-tile), иконка 20:
   *  рядом с плашкой высотой 48 (колокольчик у переключателя группы в шапке Mini App). */
  size?: IconButtonSize;
  /** Точка «есть новое» в правом верхнем углу (колокольчик). */
  badge?: boolean;
  /** Где точка: inside — внутри кнопки (по умолчанию); edge — крупнее (8 + обводка 2), центр — на скруглённой
   *  границе правого верхнего угла: кнопка в шапке кабинета, рядом с текстовыми кнопками. */
  badgePlacement?: 'inside' | 'edge';
  /** Ссылка: кнопка рендерится как <a>. */
  href?: string;
  target?: string;
  rel?: string;
}

const ICON_SIZE: Record<IconButtonSize, number> = { sm: 16, md: 18, lg: 20 };

/** Кнопка только с иконкой. Подпись обязательна: без текста кнопку не понять ни скринридеру,
 *  ни при наведении. Заливка ghost зависит от поверхности — см. Card. */
export const IconButton = forwardRef<HTMLElement, IconButtonProps>(function IconButton(
  { icon, label, variant = 'ghost', size = 'md', badge, badgePlacement = 'inside', href, className, disabled, type = 'button', title, ...rest },
  ref,
) {
  const cls = [styles.btn, styles[size], styles[variant], className].filter(Boolean).join(' ');
  const content = (
    <>
      <Icon name={icon} size={ICON_SIZE[size]} strokeWidth={2} />
      {badge ? <span className={[styles.badge, badgePlacement === 'edge' ? styles.badgeEdge : ''].filter(Boolean).join(' ')} aria-hidden /> : null}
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
