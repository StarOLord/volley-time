/** Звук мяча на пустой главной — синтез Web Audio, без файла (26.11.2026).
 *  Удар — хлопок ладони по мячу: короткий шум через полосовой фильтр и упругий «тук» с падающим тоном.
 *  Приземление — через время полёта: глухой удар об пол и маленький отскок, тише. */

import { audio } from '../../_lib/audio';

/** Шумовой хлопок: белый шум → фильтр → короткая огибающая. */
function slap(ac: AudioContext, at: number, freq: number, q: number, len: number, level: number) {
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const env = ac.createGain();
  env.gain.setValueAtTime(level, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(filter).connect(env).connect(ac.destination);
  src.start(at);
  src.stop(at + len + 0.02);
}

/** Упругий «тук»: синус с быстро падающим тоном — корпус мяча. */
function thump(ac: AudioContext, at: number, from: number, to: number, len: number, level: number) {
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + len);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(level, at + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, at + len);
  osc.connect(env).connect(ac.destination);
  osc.start(at);
  osc.stop(at + len + 0.02);
}

/** Удар по мячу и приземление через `flight` секунд (перелёт в EmptyCourt — 0.7 с). Тихо, если звук недоступен. */
export function hitBall(flight = 0.7) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  // Удар ладонью
  slap(ac, t, 1400, 0.9, 0.05, 0.35);
  thump(ac, t, 260, 110, 0.12, 0.3);
  // Приземление и маленький отскок
  const land = t + flight;
  slap(ac, land, 700, 0.7, 0.04, 0.12);
  thump(ac, land, 150, 70, 0.1, 0.22);
  thump(ac, land + 0.17, 140, 70, 0.07, 0.08);
}
