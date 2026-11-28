/** Общий AudioContext для звуков Mini App (колокольчик, мяч) — синтез Web Audio, без аудиофайлов.
 *  Создаётся лениво при первом нажатии: iOS / Telegram разрешают звук только из жеста пользователя. */

let ctx: AudioContext | null = null;

/** Контекст или null (SSR, нет Web Audio). Спящий контекст будится здесь же — вызывать из обработчика нажатия. */
export function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
