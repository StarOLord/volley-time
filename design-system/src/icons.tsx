import type { SVGProps } from 'react';
import { ICONS, ICONS_FILLED, type IconName } from './icons.art';

export { ICONS, ICONS_FILLED };
export type { IconName };

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  /** Имя из набора макета (icons.art.tsx), camelCase. */
  name: IconName;
  /** Сторона квадрата, px. */
  size?: number;
  /** Толщина контура: 1.6 — по умолчанию; 2–2.4 — мелкие иконки в чипах и галочки. */
  strokeWidth?: number;
  /** Залитый силуэт (ICONS_FILLED) — пункты таб-бара. Залитой версии нет → контур 2.2. */
  filled?: boolean;
}

/** Иконка 24×24 из набора: контурная, с `filled` — залитая. Цвет — currentColor. */
export function Icon({ name, size = 18, strokeWidth, filled, className, ...rest }: IconProps) {
  const solid = filled ? ICONS_FILLED[name] : undefined;
  return (
    <svg
      className={['ds-ic', solid ? 'ds-ic--fill' : '', className].filter(Boolean).join(' ')}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      strokeWidth={solid ? undefined : strokeWidth ?? (filled ? 2.2 : 1.6)}
      aria-hidden
      {...rest}
    >
      {solid ?? ICONS[name]}
    </svg>
  );
}
