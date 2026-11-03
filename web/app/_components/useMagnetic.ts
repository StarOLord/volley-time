'use client';

import { useEffect, useRef } from 'react';
import { hasFinePointer, prefersReducedMotion } from './cx';

/** «Магнитная» кнопка: главная CTA слегка тянется за курсором.
    Только для мыши и без prefers-reduced-motion. */
export function useMagnetic<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !hasFinePointer() || prefersReducedMotion()) return;
    let reset: ReturnType<typeof setTimeout>;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      el.style.translate = `${dx * 0.18}px ${dy * 0.3}px`;
    };
    const onLeave = () => {
      el.style.transition = 'translate .4s cubic-bezier(.2,.7,.2,1)';
      el.style.translate = '';
      reset = setTimeout(() => { el.style.transition = ''; }, 400);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      clearTimeout(reset);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return ref;
}
