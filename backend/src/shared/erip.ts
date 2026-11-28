/* ---------- Платёжная ссылка ЕРИП (pay.raschet.by) ----------
   Ссылка организации: https://pay.raschet.by/?param=<лицевой счёт>#<данные в формате EMV QR (TLV)>.
   QR-код ЕРИП кодирует ту же ссылку. Из данных берём лицевой счёт (тег 32 → 10), получателя (59)
   и сумму (54), если она зашита. Ссылку игроку отдаём как есть: контрольная сумма ЕРИП (63) не совпадает
   со стандартной EMV CRC-16, поэтому данные не меняем (сумму не подставляем). */

export interface EripLinkInfo {
  /** Нормализованная ссылка (https). */
  link: string;
  account: string | null;
  recipient: string | null;
  /** Сумма, зашитая в ссылку, в копейках; null — сумму вводит плательщик. */
  amountKop: number | null;
}

/** Разбор TLV по символам: ID (2 цифры) + длина (2 цифры) + значение. Битые данные → null. */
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

/** То же, но длины — в байтах UTF-8: так ЕРИП считает кириллицу в имени получателя. */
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

/** Разбор TLV (EMV QR): сначала длины в символах, не сошлось — в байтах UTF-8. Битые данные → null. */
export function parseTlv(s: string): Map<string, string> | null {
  return parseTlvChars(s) ?? parseTlvBytes(s);
}

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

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

/** Ссылка ЕРИП из того, что вставил организатор (ссылка целиком или текст QR-кода). Не похоже — null.
 *  Ссылка на хост raschet.by с данными (?param= или #…) принимается всегда: данные EMV в ней бывают нестандартными (кириллица, свои теги),
 *  из них берём что получится. Чужой хост — только с данными EMV ЕРИП (тег 32 → by.raschet). */
export function parseEripLink(raw: string): EripLinkInfo | null {
  const url = findUrl(raw);
  if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;
  url.protocol = 'https:';
  const raschet = url.hostname === 'raschet.by' || url.hostname.endsWith('.raschet.by');
  const param = url.searchParams.get('param')?.trim() || null;
  const tlv = url.hash.length > 1 ? parseTlv(decode(url.hash.slice(1))) : null;
  const erip = tlv?.get('32') ? parseTlv(tlv.get('32')!) : null;
  // Ссылка без данных (просто сайт raschet.by) — не платёжная
  if (raschet ? !param && url.hash.length <= 1 : erip?.get('00') !== 'by.raschet') return null;
  const amount = tlv?.get('54');
  const amountKop = amount && /^\d+(\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : null;
  return {
    link: url.toString(),
    account: erip?.get('10')?.trim() || param,
    recipient: tlv?.get('59')?.trim() || null,
    amountKop,
  };
}
