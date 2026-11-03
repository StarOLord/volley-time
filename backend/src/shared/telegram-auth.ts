import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/* Проверка подписи данных Telegram.
   Mini App (initData):   secret = HMAC_SHA256("WebAppData", bot_token)
   Login Widget:          secret = SHA256(bot_token)
   hash = hex(HMAC_SHA256(secret, data_check_string)), где data_check_string — пары key=value
   без hash, отсортированные по ключу и склеенные через \n. Поле signature (Bot API 8.0, проверка
   третьими сторонами по ключу Telegram) в строку ВХОДИТ: без него hash не сойдётся. */

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

export const MAX_AUTH_AGE_SEC = 24 * 60 * 60;

function dataCheckString(fields: Record<string, string>): string {
  return Object.keys(fields)
    .filter(k => k !== 'hash' && fields[k] !== undefined)
    .sort()
    .map(k => `${k}=${fields[k]}`)
    .join('\n');
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ab.length === bb.length && ab.length > 0 && timingSafeEqual(ab, bb);
}

function freshEnough(authDate: number, nowSec: number): boolean {
  return Number.isFinite(authDate) && authDate <= nowSec + 60 && nowSec - authDate <= MAX_AUTH_AGE_SEC;
}

export function webAppSecret(botToken: string): Buffer {
  return createHmac('sha256', 'WebAppData').update(botToken).digest();
}

export function widgetSecret(botToken: string): Buffer {
  return createHash('sha256').update(botToken).digest();
}

export function sign(fields: Record<string, string>, secret: Buffer): string {
  return createHmac('sha256', secret).update(dataCheckString(fields)).digest('hex');
}

/** Mini App: строка initData → пользователь, или null при плохой подписи / устаревших данных. */
export function verifyInitData(initData: string, botToken: string, nowSec = Date.now() / 1000): TelegramUser | null {
  const params = new URLSearchParams(initData);
  const fields: Record<string, string> = {};
  params.forEach((v, k) => (fields[k] = v));
  const hash = fields.hash;
  if (!hash || !fields.user) return null;
  if (!safeEqualHex(sign(fields, webAppSecret(botToken)), hash)) return null;
  if (!freshEnough(Number(fields.auth_date), nowSec)) return null;
  try {
    const user = JSON.parse(fields.user) as TelegramUser;
    return typeof user.id === 'number' && user.first_name !== undefined ? user : null;
  } catch {
    return null;
  }
}

/** Login Widget: объект полей виджета → пользователь, или null. */
export function verifyWidget(data: Record<string, string | number | undefined>, botToken: string, nowSec = Date.now() / 1000): TelegramUser | null {
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null) fields[k] = String(v);
  if (!fields.hash || !fields.id) return null;
  if (!safeEqualHex(sign(fields, widgetSecret(botToken)), fields.hash)) return null;
  if (!freshEnough(Number(fields.auth_date), nowSec)) return null;
  return {
    id: Number(fields.id),
    first_name: fields.first_name ?? '',
    last_name: fields.last_name,
    username: fields.username,
    photo_url: fields.photo_url,
  };
}
