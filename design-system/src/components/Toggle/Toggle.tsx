'use client';

import { forwardRef, useId } from 'react';
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { Icon, type IconName } from '../../icons';
import styles from './Toggle.module.css';

export interface ToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'role' | 'children'> {
  /** Включён ли тумблер. */
  checked: boolean;
  /** Новое значение после нажатия (Space / Enter / клик). */
  onChange?: (checked: boolean) => void;
  /** Строка-настройка: вся строка — переключатель. Без label — голый тумблер (нужен aria-label). */
  label?: ReactNode;
  /** Пояснение под названием (только в режиме строки). */
  description?: ReactNode;
  /** Иконка слева (только в режиме строки). Выключено — --vt-icon-idle. */
  icon?: IconName;
  /** Действие в строке перед дорожкой (только в режиме строки): кнопка «Настроить» и т. п.
   *  Строка становится контейнером, переключатель — дорожка; действие доступно и при `disabled`. */
  action?: ReactNode;
}

/** Тумблер Volley Time (Toggle из «Формы и контролы» Brand System).
 *  С label — строка-настройка с заливкой поверхности (--vt-ctl); без — голый переключатель. */
export const Toggle = forwardRef<HTMLButtonElement, ToggleProps>(function Toggle(
  { checked, onChange, label, description, icon, action, className, disabled, onClick, type = 'button', ...rest },
  ref,
) {
  const uid = useId();
  const handleClick: ButtonHTMLAttributes<HTMLButtonElement>['onClick'] = e => {
    onClick?.(e);
    if (!e.defaultPrevented) onChange?.(!checked);
  };
  const track = (
    <span className={[styles.track, checked ? styles.on : ''].filter(Boolean).join(' ')} aria-hidden={label ? true : undefined}>
      <span className={styles.knob} />
    </span>
  );

  if (label === undefined || label === null) {
    return (
      <button
        ref={ref}
        type={type}
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={[styles.bare, className].filter(Boolean).join(' ')}
        onClick={handleClick}
        {...rest}
      >
        {track}
      </button>
    );
  }

  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const text = (
    <span className={styles.text}>
      <span id={titleId} className={styles.title}>
        {label}
      </span>
      {description ? (
        <span id={descId} className={styles.desc}>
          {description}
        </span>
      ) : null}
    </span>
  );

  if (action) {
    // Кнопку нельзя вложить в кнопку: строка — div, клик мимо действия и дорожки переключает.
    const rowClick = (e: MouseEvent<HTMLDivElement>) => {
      if (disabled || (e.target as HTMLElement).closest('button, a')) return;
      onChange?.(!checked);
    };
    return (
      <div
        className={[styles.row, styles.withAction, description ? styles.withDesc : '', checked ? styles.rowOn : '', disabled ? styles.rowDisabled : '', className]
          .filter(Boolean)
          .join(' ')}
        onClick={rowClick}
      >
        {icon ? <Icon name={icon} size={18} className={styles.icon} /> : null}
        {text}
        <span className={styles.action}>{action}</span>
        <button
          ref={ref}
          type={type}
          role="switch"
          aria-checked={checked}
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          disabled={disabled}
          className={styles.bare}
          onClick={handleClick}
          {...rest}
        >
          {track}
        </button>
      </div>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      role="switch"
      aria-checked={checked}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      disabled={disabled}
      className={[styles.row, description ? styles.withDesc : '', checked ? styles.rowOn : '', className].filter(Boolean).join(' ')}
      onClick={handleClick}
      {...rest}
    >
      {icon ? <Icon name={icon} size={18} className={styles.icon} /> : null}
      {text}
      {track}
    </button>
  );
});
