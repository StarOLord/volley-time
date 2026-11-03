'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ElementType, ReactNode } from 'react';
import { cx, prefersReducedMotion } from '../cx';
import styles from './Reveal.module.css';

/** true — блок уже показан. Вне Reveal значение true: «продуктовые моменты»
    (CountUp, SeatsBar) там проигрываются сразу после монтирования. */
const RevealContext = createContext(true);
export const useRevealed = () => useContext(RevealContext);

interface RevealProps {
  /** Тег или компонент-обёртка (Card и т.п.) — Reveal не добавляет свой узел. */
  as?: ElementType;
  /** Порядковый номер в группе: задержка 80 мс на шаг, не больше 6 шагов. */
  index?: number;
  className?: string;
  children?: ReactNode;
  [prop: string]: unknown;
}

/** Появление блока при прокрутке: подъём на 28px с проявлением. */
export function Reveal({ as: Tag = 'div', index = 0, className, children, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      setShown(true);
      setSettled(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShown(true);
        io.disconnect();
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // После появления снимаем задержку, чтобы она не тормозила hover-переходы блока.
  useEffect(() => {
    if (!shown || settled) return;
    const t = setTimeout(() => setSettled(true), 1400);
    return () => clearTimeout(t);
  }, [shown, settled]);

  return (
    <Tag
      ref={ref}
      className={cx(styles.rv, shown && styles.in, className)}
      style={settled ? undefined : { transitionDelay: `${Math.min(index, 6) * 80}ms` }}
      {...rest}
    >
      <RevealContext.Provider value={shown}>{children}</RevealContext.Provider>
    </Tag>
  );
}
