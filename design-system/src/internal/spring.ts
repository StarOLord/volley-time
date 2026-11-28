/* Пружина переезда активной плашки — общая для TabBar и Segmented (одно ощущение на весь продукт).
   Как у таб-бара Telegram: быстрый разгон, лёгкий перелёт, без «прыжков». Не входит в публичный API. */

/** Длительность переезда, мс. */
export const SPRING_DURATION = 460;

/** Отклик затухающей пружины (ζ = 0.78, перелёт ≈ 2%) в виде linear()-кривой. */
function springCurve(): string {
  const zeta = 0.78;
  const omega = 11.5; // собственная частота, рад/с
  const span = 0.9; // секунд пружины на всю анимацию: к концу отклик успокаивается
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const pts: string[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * span;
    const v = i === steps ? 1 : 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
    pts.push(v.toFixed(4));
  }
  return `linear(${pts.join(', ')})`;
}

let cache: string | null = null;
/** Кривая пружины; браузер без linear() — близкая cubic-bezier с перелётом. */
export function springEasing(): string {
  if (cache) return cache;
  const spring = springCurve();
  cache = typeof CSS !== 'undefined' && CSS.supports('transition-timing-function', spring) ? spring : 'cubic-bezier(.3,1.3,.55,1)';
  return cache;
}

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
