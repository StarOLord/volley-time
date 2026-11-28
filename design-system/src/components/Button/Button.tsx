'use client';

import { forwardRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'accent' | 'ink' | 'ghost' | 'telegram' | 'danger' | 'danger-ghost' | 'link' | 'white';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary — синяя (действие в продукте); accent — оранжевая (главная CTA на герое и лендинге);
   *  ink — тёмная (подтверждение); ghost — тоновая, берёт заливку у поверхности (--vt-ctl);
   *  telegram — голубая Telegram (вход и переход в Telegram / Mini App);
   *  danger — красная заливка (подтверждение необратимого действия в алерте);
   *  danger-ghost — тоновая, как ghost, с красным текстом (опасное вторичное действие: «Отменить событие»);
   *  link — текст цвета акцента без подложки и полей (действие внутри плитки или строки: «Карта ›»);
   *  white — белая с тёмным текстом: действие на синем герое или тёмной плитке («Добавить запись» в «Балансе кассы»). */
  variant?: ButtonVariant;
  /** sm — 13px, md — 14px, lg — 16px (см. components/buttons.md → «Размеры»). */
  size?: ButtonSize;
  fullWidth?: boolean;
  /** Иконка из набора макета — слева или справа от текста. */
  icon?: IconName;
  iconPosition?: 'left' | 'right';
  /** Ссылка: кнопка рендерится как <a>. */
  href?: string;
  target?: string;
  rel?: string;
  /** Точка «есть новое» в правом верхнем углу (как у IconButton): «Что нового» с непрочитанными изменениями.
   *  Для скринридера к имени кнопки добавляется «, есть новое». */
  badge?: boolean;
  /** Неинтерактивная копия для иллюстраций (макет телефона): рендерится <span>. */
  decorative?: boolean;
  children?: ReactNode;
}

/** Имя класса CSS-модуля для варианта (дефис в имени варианта → camelCase класса). */
const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'primary', accent: 'accent', ink: 'ink', ghost: 'ghost', telegram: 'telegram',
  danger: 'danger', 'danger-ghost': 'dangerGhost', link: 'link', white: 'white',
};

const ICON_SIZE: Record<ButtonSize, number> = { sm: 14, md: 16, lg: 18 };

/** Кнопка Volley Time (.vt-btn макета). Заливка ghost зависит от поверхности — см. Card. */
export const Button = forwardRef<HTMLElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', fullWidth, icon, iconPosition = 'left', href, decorative, badge, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  const cls = [styles.btn, styles[size], styles[VARIANT_CLASS[variant]], fullWidth ? styles.full : '', decorative ? styles.decorative : '', badge ? styles.badged : '', className]
    .filter(Boolean)
    .join(' ');
  const glyph = icon ? <Icon name={icon} size={ICON_SIZE[size]} strokeWidth={2} /> : null;
  const content = (
    <>
      {iconPosition === 'left' && glyph}
      {children}
      {iconPosition === 'right' && glyph}
      {badge ? (
        <span className={styles.badge}>
          <span className={styles.badgeText}>, есть новое</span>
        </span>
      ) : null}
    </>
  );

  if (decorative) {
    return <span ref={ref as Ref<HTMLSpanElement>} className={cls}>{content}</span>;
  }
  if (href !== undefined) {
    const anchorProps = rest as unknown as React.AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a ref={ref as Ref<HTMLAnchorElement>} className={cls} href={href} aria-disabled={disabled || undefined} {...anchorProps}>
        {content}
      </a>
    );
  }
  return (
    <button ref={ref as Ref<HTMLButtonElement>} className={cls} type={type} disabled={disabled} {...rest}>
      {content}
    </button>
  );
});
