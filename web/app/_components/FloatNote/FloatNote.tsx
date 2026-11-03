'use client';

import { useEffect, useState } from 'react';
import { Card, type IconName } from '@volley/design-system';
import { cx, prefersReducedMotion } from '../cx';
import { IconTile } from '../IconTile/IconTile';
import styles from './FloatNote.module.css';

interface FloatNoteProps {
  icon: IconName;
  tone: 'grass' | 'orange';
  /** Пары «заголовок / подпись» — сменяются по кругу. */
  items: [string, string][];
  /** Период смены, мс. */
  interval?: number;
  className?: string;
}

/** Всплывающая заметка «живой активности» в герое. */
export function FloatNote({ icon, tone, items, interval = 3600, className }: FloatNoteProps) {
  const [index, setIndex] = useState(0);
  const [swap, setSwap] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion() || items.length < 2) return;
    let out: ReturnType<typeof setTimeout>;
    const id = setInterval(() => {
      if (document.hidden) return;
      setSwap(true);
      out = setTimeout(() => {
        setIndex(i => (i + 1) % items.length);
        setSwap(false);
      }, 320);
    }, interval);
    return () => { clearInterval(id); clearTimeout(out); };
  }, [items.length, interval]);

  const [title, sub] = items[index];
  return (
    <Card variant="raised" radius="tile" float className={cx(styles.note, className)}>
      <IconTile icon={icon} size="sm" tone={tone} />
      <div className={cx(styles.text, swap && styles.swap)}>
        {title}
        <small className={styles.sub}>{sub}</small>
      </div>
    </Card>
  );
}
