import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { AppConfig } from '../config/config';

/* Шифрование секретов мерчантов (AES-256-GCM). Ключ — MERCHANT_ENC_KEY (в production обязателен);
   локально — производный от APP_SECRET. Формат: v1.<iv>.<tag>.<data> (base64url). */

function key(config: Pick<AppConfig, 'MERCHANT_ENC_KEY' | 'APP_SECRET'>): Buffer {
  const k = Buffer.from(config.MERCHANT_ENC_KEY, 'base64');
  return k.length === 32 ? k : createHash('sha256').update(`merchant:${config.APP_SECRET}`).digest();
}

export function encryptSecret(plain: string, config: Pick<AppConfig, 'MERCHANT_ENC_KEY' | 'APP_SECRET'>): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(config), iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}

export function decryptSecret(enc: string, config: Pick<AppConfig, 'MERCHANT_ENC_KEY' | 'APP_SECRET'>): string {
  const [v, iv, tag, data] = enc.split('.');
  if (v !== 'v1') throw new Error('unknown secret format');
  const d = createDecipheriv('aes-256-gcm', key(config), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}
