'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Длительность ухода сделанного дела, мс. */
export const LEAVE_MS = 360;

/** Уход строки или группы «Дел»: сначала гаснет и сдвигается вправо (40% времени), затем схлопывается
 *  по своей настоящей высоте вместе с зазором до соседа — следующий подъезжает ровно, без рывка.
 *  «Меньше движения» — только гаснет. */
export function useLeaveAnimation<T extends HTMLElement>(leaving: boolean): RefObject<T> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!leaving || !el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const fade = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS, fill: 'forwards' });
      return () => fade.cancel();
    }
    const h = el.getBoundingClientRect().height;
    const cs = getComputedStyle(el);
    const gap = parseFloat(getComputedStyle(el.parentElement ?? el).rowGap) || 0;
    const shown = { height: `${h}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginBottom: '0px' };
    const anim = el.animate(
      [
        { ...shown, opacity: 1, transform: 'translateX(0)', offset: 0, easing: 'cubic-bezier(.4,0,1,1)' },
        { ...shown, opacity: 0, transform: 'translateX(24px)', offset: 0.4, easing: 'cubic-bezier(.2,0,0,1)' },
        { opacity: 0, transform: 'translateX(24px)', height: '0px', paddingTop: '0px', paddingBottom: '0px', marginBottom: `${-gap}px`, offset: 1 },
      ],
      { duration: LEAVE_MS, fill: 'forwards' },
    );
    return () => anim.cancel();
  }, [leaving]);
  return ref;
}
