'use client';

import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { Card } from '@volley/design-system';
import { FEEDS } from '../../landing.data';
import { cx, hasFinePointer, prefersReducedMotion } from '../cx';
import { FloatNote } from '../FloatNote/FloatNote';
import { LaptopMock } from '../LaptopMock/LaptopMock';
import { ParticleField } from '../ParticleField/ParticleField';
import { PhoneMock } from '../PhoneMock/PhoneMock';
import styles from './HeroStage.module.css';

/** Слои параллакса: [класс слоя, сдвиг по X, сдвиг по Y, дрейф от прокрутки].
    В сцене присутствуют не все слои сразу — отсутствующие отфильтровываются. */
const LAYERS: [string, number, number, number][] = [
  [styles.phoneA, -14, -10, 0.06],
  [styles.phoneB, 18, 12, -0.08],
  [styles.phoneFront, -14, -10, 0.06],
  [styles.laptop, 16, 12, -0.07],
  [styles.noteA, 26, 16, 0.12],
  [styles.noteB, -22, 14, -0.1],
  [styles.orb, 30, 24, 0.18],
];

type Feed = Omit<ComponentProps<typeof FloatNote>, 'className'>;

/** Устройства сцены: два телефона с экранами-иллюстрациями (лендинг игроков) или
    телефон впереди и ноутбук позади (лендинг организаторов): phone — экран Mini App целиком
    (MiniScreen со своей шапкой и таб-баром), laptop — экран кабинета. */
export type HeroDevices =
  | { kind: 'phones'; screens: [front: ReactNode, back: ReactNode] }
  | { kind: 'desk'; phone: ReactNode; laptop: ReactNode };

interface HeroStageProps {
  devices: HeroDevices;
  /** Две всплывающие заметки «живой активности». */
  feeds?: [Feed, Feed];
}

/** Сцена героя: синяя поверхность с макетами устройств, всплывающими заметками
    и полем точек. Слои смещаются за курсором и дрейфуют при прокрутке. */
export function HeroStage({ devices, feeds = [FEEDS.joined, { ...FEEDS.freed, interval: 4500 }] }: HeroStageProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host || prefersReducedMotion()) return;
    const layers = LAYERS.map(([cls, ax, ay, sc]) => [host.querySelector<HTMLElement>(`.${cls}`), ax, ay, sc] as const)
      .filter((l): l is readonly [HTMLElement, number, number, number] => !!l[0]);
    const target = { x: 0, y: 0 }, cur = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      target.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    const onLeave = () => { target.x = 0; target.y = 0; };
    if (hasFinePointer()) {
      host.addEventListener('pointermove', onMove);
      host.addEventListener('pointerleave', onLeave);
    }
    let raf = 0;
    const frame = () => {
      cur.x += (target.x - cur.x) * 0.08;
      cur.y += (target.y - cur.y) * 0.08;
      const sy = Math.min(window.scrollY, 900);
      for (const [el, ax, ay, sc] of layers) {
        el.style.setProperty('--tx', `${cur.x * ax}px`);
        el.style.setProperty('--ty', `${cur.y * ay - sy * sc}px`);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <Card ref={ref} variant="hero" radius="stage" className={styles.stage} aria-hidden>
      <div className={cx(styles.layer, styles.orb)} />
      <div className={styles.orbSoft} />
      <ParticleField density={8200} />

      {devices.kind === 'desk' ? (
        <>
          <LaptopMock className={cx(styles.layer, styles.laptop)}>{devices.laptop}</LaptopMock>
          <PhoneMock bare className={cx(styles.layer, styles.phone, styles.phoneFront)}>
            {devices.phone}
          </PhoneMock>
        </>
      ) : (
        <>
          <PhoneMock className={cx(styles.layer, styles.phone, styles.phoneA)}>{devices.screens[0]}</PhoneMock>
          <PhoneMock className={cx(styles.layer, styles.phone, styles.phoneB)}>{devices.screens[1]}</PhoneMock>
        </>
      )}

      <FloatNote {...feeds[0]} className={cx(styles.layer, styles.note, styles.noteA)} />
      <FloatNote {...feeds[1]} className={cx(styles.layer, styles.note, styles.noteB)} />
    </Card>
  );
}
