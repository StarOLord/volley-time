'use client';

import type { PointerEvent, ReactNode } from 'react';
import { Card, type CardVariant } from '@volley/design-system';
import { cx } from '../cx';
import { Reveal } from '../Reveal/Reveal';
import styles from './BentoTile.module.css';

interface BentoTileProps {
  variant?: CardVariant;
  /** Плитка на две колонки сетки. */
  wide?: boolean;
  /** Номер в группе появления. */
  index?: number;
  children?: ReactNode;
}

/** Плитка бенто-сетки возможностей: приподнимается при наведении,
    под курсором — мягкое пятно света. */
export function BentoTile({ variant = 'tone', wide, index, children }: BentoTileProps) {
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  const dark = variant === 'hero' || variant === 'night';
  return (
    <Reveal
      as={Card}
      index={index}
      variant={variant}
      radius="block"
      className={cx(styles.tile, wide && styles.wide, dark && styles.dark, variant === 'raised' && styles.raised)}
      onPointerMove={onMove}
    >
      {children}
    </Reveal>
  );
}
