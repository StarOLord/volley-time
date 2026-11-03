'use client';

import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../cx';
import styles from './Marquee.module.css';

/** Бегущая строка возможностей: по умолчанию едет сама, а при прокрутке
    страницы ускоряется и меняет направление вслед за скроллом. */
export function Marquee({ items }: { items: string[] }) {
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || prefersReducedMotion()) return;
    track.style.animation = 'none';
    let x = 0, lastY = window.scrollY, vel = 0, dir = 1, raf = 0;
    const frame = () => {
      const y = window.scrollY, dy = y - lastY;
      lastY = y;
      vel += (Math.abs(dy) - vel) * 0.12;
      if (dy) dir = dy > 0 ? 1 : -1;
      const half = track.scrollWidth / 2;
      x -= (0.6 + Math.min(vel, 40) * 0.35) * dir;
      if (x < -half) x += half;
      if (x > 0) x -= half;
      track.style.transform = `translateX(${x}px)`;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className={styles.marquee} aria-hidden>
      <div ref={trackRef} className={styles.track}>
        {[...items, ...items].map((text, i) => (
          <span key={i} className={styles.item}>{text}</span>
        ))}
      </div>
    </div>
  );
}
