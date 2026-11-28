/** Звук компостера на пустом «Мои абонементы» — синтез Web Audio, без файла (26.11.2026).
 *  Пробивка: щелчок пружины (короткий яркий шум), металлический «клац» пуансона с падающим тоном
 *  и шорох бумаги — тише и чуть позже. Пробиты все восемь — второй, звонкий щелчок: билет «сброшен». */

import { audio } from '../../_lib/audio';

function noise(ac: AudioContext, at: number, type: BiquadFilterType, freq: number, q: number, len: number, level: number) {
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const env = ac.createGain();
  env.gain.setValueAtTime(level, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(filter).connect(env).connect(ac.destination);
  src.start(at);
  src.stop(at + len + 0.02);
}

function clack(ac: AudioContext, at: number, from: number, to: number, len: number, level: number) {
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + len);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(level, at + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, at + len);
  osc.connect(env).connect(ac.destination);
  osc.start(at);
  osc.stop(at + len + 0.02);
}

/** Пробить тренировку; `reset` — пробиты все, билет снова чистый. Тихо, если звук недоступен. */
export function punchTicket(reset = false) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  if (reset) {
    noise(ac, t, 'bandpass', 5200, 2, 0.03, 0.2);
    clack(ac, t, 1500, 900, 0.08, 0.12);
    clack(ac, t + 0.09, 1900, 1200, 0.1, 0.1);
    return;
  }
  noise(ac, t, 'bandpass', 4200, 1.4, 0.025, 0.3);
  clack(ac, t + 0.005, 620, 180, 0.09, 0.28);
  noise(ac, t + 0.03, 'highpass', 2500, 0.7, 0.07, 0.08);
}
