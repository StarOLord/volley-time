/** Звон колокольчика — синтез Web Audio, без аудиофайла (25.11.2026).
 *  Два удара маленького колокольчика: неровные обертоны (1 : 2.76 : 5.4 : 8.93), быстрая атака и затухание ~0.9 с.
 *  Тон и длина подобраны по характеру «Hail» с bencho.dev (тёплый звук уведомления); сам WAV там только в Pro.
 *  Появится файл — заменить тело ringBell() на `new Audio('/sounds/bell.wav').play()`. */

import { audio } from '../../_lib/audio';

const PARTIALS: { ratio: number; gain: number; decay: number }[] = [
  { ratio: 1, gain: 1, decay: 0.9 },
  { ratio: 2.76, gain: 0.42, decay: 0.55 },
  { ratio: 5.4, gain: 0.2, decay: 0.32 },
  { ratio: 8.93, gain: 0.08, decay: 0.18 },
];

function strike(ac: AudioContext, at: number, base: number, level: number) {
  const out = ac.createGain();
  out.gain.value = level;
  out.connect(ac.destination);
  for (const p of PARTIALS) {
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = 'sine';
    osc.frequency.value = base * p.ratio;
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(p.gain, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + p.decay);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + p.decay + 0.05);
  }
}

/** «Динь-дилинь»: удар и второй, чуть выше и тише, в такт покачиванию колокольчика. Тихо, если звук недоступен. */
export function ringBell() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  strike(ac, t, 784, 0.16);
  strike(ac, t + 0.16, 880, 0.11);
}
