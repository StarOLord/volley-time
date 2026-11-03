'use client';

import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '../cx';
import { useRevealed } from '../Reveal/Reveal';

interface CountUpProps {
  /** Конечное значение. */
  to: number;
  /** Длительность, мс. */
  duration?: number;
}

/** Число «набегает» от нуля, когда блок появился на экране. */
export function CountUp({ to, duration = 1100 }: CountUpProps) {
  const revealed = useRevealed();
  const [value, setValue] = useState(to);

  useEffect(() => {
    if (!revealed || prefersReducedMotion()) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      setValue(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [revealed, to, duration]);

  return <>{value}</>;
}
