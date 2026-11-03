'use client';

import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../cx';
import styles from './ParticleField.module.css';

interface ParticleFieldProps {
  /** Площадь, px², на одну точку: меньше — гуще. */
  density?: number;
  /** Расстояние, на котором соседние точки соединяются линией. */
  link?: number;
  /** Потолок числа точек. */
  max?: number;
}

interface Dot { x: number; y: number; vx: number; vy: number; r: number; accent: boolean }

/** Поле точек на синей поверхности: точки дрейфуют, как игроки на площадке,
    соседние соединяются линиями, курсор собирает ближайших в «кружок».
    Цвета — из токенов; рисуется за контентом, вне экрана не считается. */
export function ParticleField({ density = 9000, link = 110, max = 110 }: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    const host = cv?.parentElement;
    const ctx = cv?.getContext('2d');
    if (!cv || !host || !ctx) return;

    const css = getComputedStyle(host);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const dotColor = token('--vt-on-hero');
    const accentColor = token('--vt-orange');
    const still = prefersReducedMotion();

    let W = 0, H = 0, dots: Dot[] = [], visible = true, raf = 0;
    const mouse = { x: -9999, y: -9999, on: false };

    const seed = () => {
      const n = Math.max(24, Math.min(max, Math.round((W * H) / density)));
      dots = Array.from({ length: n }, (_, i) => ({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.6 + 0.8,
        accent: i % 7 === 0,
      }));
    };
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i];
        ctx.strokeStyle = dotColor;
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j];
          const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
          if (d >= link * link) continue;
          ctx.globalAlpha = (1 - Math.sqrt(d) / link) * 0.18;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        if (mouse.on) {
          const d = Math.hypot(a.x - mouse.x, a.y - mouse.y);
          if (d < 160) {
            ctx.strokeStyle = accentColor;
            ctx.globalAlpha = (1 - d / 160) * 0.55;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
          }
        }
        ctx.globalAlpha = a.accent ? 1 : 0.7;
        ctx.fillStyle = a.accent ? accentColor : dotColor;
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const step = () => {
      for (const a of dots) {
        if (mouse.on) {
          const dx = mouse.x - a.x, dy = mouse.y - a.y, d = Math.hypot(dx, dy) || 1;
          if (d < 160 && d > 40) { a.vx += (dx / d) * 0.03; a.vy += (dy / d) * 0.03; }
          else if (d <= 40) { a.vx -= (dx / d) * 0.09; a.vy -= (dy / d) * 0.09; }
        }
        a.vx *= 0.985; a.vy *= 0.985;
        if (Math.hypot(a.vx, a.vy) < 0.12) { a.vx += (Math.random() - 0.5) * 0.04; a.vy += (Math.random() - 0.5) * 0.04; }
        a.x += a.vx; a.y += a.vy;
        if (a.x < -10) a.x = W + 10; if (a.x > W + 10) a.x = -10;
        if (a.y < -10) a.y = H + 10; if (a.y > H + 10) a.y = -10;
      }
    };
    const size = () => {
      const r = host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
      if (still) draw();
    };
    const loop = () => {
      if (visible) { step(); draw(); }
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.on = true;
    };
    const onLeave = () => { mouse.on = false; };

    const ro = new ResizeObserver(size);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    ro.observe(host); io.observe(host);
    host.addEventListener('pointermove', onMove);
    host.addEventListener('pointerleave', onLeave);
    size();
    if (!still) raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
    };
  }, [density, link, max]);

  return <canvas ref={canvasRef} className={styles.canvas} aria-hidden />;
}
