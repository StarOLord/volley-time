/* ---------- Свой ЕРИП организации: разбор платёжной ссылки ----------
   Ссылка ЕРИП: https://pay.raschet.by/?param=<лицевой счёт>#<данные EMV QR (TLV)>; QR-код ЕРИП кодирует ту же
   ссылку. Здесь — только чтение для подсказок (получатель, счёт, сумма); проверяет и сохраняет ссылку сервер
   (backend/src/shared/erip.ts). Данные ссылки не меняем: игроку уходит ссылка организации как есть. */

export interface EripLinkInfo {
  account: string | null;
  recipient: string | null;
  /** Сумма, зашитая в ссылку, в копейках; null — сумму вводит плательщик. */
  amountKop: number | null;
}

function parseTlvChars(s: string): Map<string, string> | null {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const lenRaw = s.slice(i + 2, i + 4);
    const len = Number(lenRaw);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenRaw) || i + 4 + len > s.length) return null;
    out.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}

/** Длины в байтах UTF-8 — так ЕРИП считает кириллицу в имени получателя. */
function parseTlvBytes(s: string): Map<string, string> | null {
  const b = new TextEncoder().encode(s);
  const dec = new TextDecoder();
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  const out = new Map<string, string>();
  let i = 0;
  while (i < b.length) {
    const id = ascii(i, i + 2);
    const lenRaw = ascii(i + 2, i + 4);
    const len = Number(lenRaw);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenRaw) || i + 4 + len > b.length) return null;
    out.set(id, dec.decode(b.subarray(i + 4, i + 4 + len)));
    i += 4 + len;
  }
  return out;
}

const parseTlv = (s: string) => parseTlvChars(s) ?? parseTlvBytes(s);

/** URL из вставленного текста: ссылка может прийти с текстом вокруг или без https://. */
function findUrl(raw: string): URL | null {
  const text = raw.trim();
  const m = text.match(/https?:\/\/\S+/i) ?? text.match(/(?:[\w-]+\.)*raschet\.by\S*/i);
  if (!m) return null;
  try {
    return new URL(/^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`);
  } catch {
    return null;
  }
}

/** Что видно из ссылки ЕРИП. Не ссылка ЕРИП — null. Правила — как на сервере: ссылка raschet.by с данными
 *  принимается всегда (данные EMV в ней бывают нестандартными), чужой хост — только с данными EMV ЕРИП. */
export function readEripLink(raw: string): EripLinkInfo | null {
  const url = findUrl(raw);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;
  const raschet = url.hostname === 'raschet.by' || url.hostname.endsWith('.raschet.by');
  const param = url.searchParams.get('param')?.trim() || null;
  let hash = url.hash.slice(1);
  try {
    hash = decodeURIComponent(hash);
  } catch {
    /* оставляем как есть */
  }
  const tlv = hash ? parseTlv(hash) : null;
  const erip = tlv?.get('32') ? parseTlv(tlv.get('32')!) : null;
  if (raschet ? !param && !hash : erip?.get('00') !== 'by.raschet') return null;
  const amount = tlv?.get('54');
  return {
    account: erip?.get('10')?.trim() || param,
    recipient: tlv?.get('59')?.trim() || null,
    amountKop: amount && /^\d+(\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : null,
  };
}

/** Шаги пути в ЕРИП, которые ввёл организатор: по строке на шаг, без нумерации «1.» и кавычек по краям. */
export function eripSteps(path: string): string[] {
  return path
    .split('\n')
    .map(s => s.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
}
