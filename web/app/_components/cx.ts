/** Склейка классов: пропускает пустые значения. */
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const hasFinePointer = () => typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches;
