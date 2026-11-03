import type { SVGProps } from 'react';
import { ICONS, type IconName } from './icons.art';

export { ICONS };
export type { IconName };

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  /** Имя из набора макета (icons.art.tsx), camelCase. */
  name: IconName;
  /** Сторона квадрата, px. */
  size?: number;
  /** Толщина контура: 1.6 — по умолчанию; 2–2.4 — мелкие иконки в чипах и галочки. */
  strokeWidth?: number;
}

/** Контурная иконка 24×24 из набора макета. Цвет — currentColor. */
export function Icon({ name, size = 18, strokeWidth = 1.6, className, ...rest }: IconProps) {
  return (
    <svg
      className={['ds-ic', className].filter(Boolean).join(' ')}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      strokeWidth={strokeWidth}
      aria-hidden
      {...rest}
    >
      {ICONS[name]}
    </svg>
  );
}
