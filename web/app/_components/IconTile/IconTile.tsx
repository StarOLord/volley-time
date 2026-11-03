import { Icon, type IconName } from '@volley/design-system';
import { cx } from '../cx';
import styles from './IconTile.module.css';

interface IconTileProps {
  icon: IconName;
  /** lg — 48 (плитка бенто); sm — 34 (строка списка, всплывающая заметка). */
  size?: 'sm' | 'lg';
  /** surface — заливка от поверхности (--vt-ctl); grass / rose / orange — мягкий тон. */
  tone?: 'surface' | 'grass' | 'rose' | 'orange';
  /** Цвет иконки: по умолчанию — от поверхности; orange — акцент на тёплой плитке. */
  ink?: 'orange';
  className?: string;
}

const GLYPH = { sm: { size: 17, stroke: 2.2 }, lg: { size: 24, stroke: 1.8 } } as const;

/** Иконка в квадратной плашке. */
export function IconTile({ icon, size = 'lg', tone = 'surface', ink, className }: IconTileProps) {
  return (
    <span className={cx(styles.tile, styles[size], styles[tone], ink === 'orange' && styles.inkOrange, className)}>
      <Icon name={icon} size={GLYPH[size].size} strokeWidth={GLYPH[size].stroke} />
    </span>
  );
}
