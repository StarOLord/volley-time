import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Случайный токен сессии (в БД — только sha256). */
export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Короткий код invite-ссылки: t.me/<bot>?start=org_<code>. */
export const newInviteCode = () => randomBytes(9).toString('base64url').replace(/[-_]/g, 'x');

/** Подписанный payload (callback-кнопки бота): «data.sig», sig — 10 символов HMAC.
    Callback data в Telegram ≤ 64 байт, поэтому подпись короткая. */
export function signPayload(data: string, secret: string): string {
  const sig = createHmac('sha256', secret).update(data).digest('base64url').slice(0, 10);
  return `${data}.${sig}`;
}

export function verifyPayload(signed: string, secret: string): string | null {
  const i = signed.lastIndexOf('.');
  if (i <= 0) return null;
  const data = signed.slice(0, i);
  const expected = Buffer.from(signPayload(data, secret).slice(i + 1));
  const got = Buffer.from(signed.slice(i + 1));
  return expected.length === got.length && timingSafeEqual(expected, got) ? data : null;
}
