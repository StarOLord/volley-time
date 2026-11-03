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

/** Разбор TLV: ID (2 цифры) + длина (2 цифры) + значение. Битые данные → null. */
export function parseTlv(s: string): Map<string, string> | null {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(s.slice(i + 2, i + 4)) || i + 4 + len > s.length) return null;
    out.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Ссылка ЕРИП из того, что вставил организатор (ссылка целиком или текст QR-кода). Не похоже — null. */
export function parseEripLink(raw: string): EripLinkInfo | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.protocol = 'https:';
  const param = url.searchParams.get('param')?.trim() || null;
  const tlv = url.hash.length > 1 ? parseTlv(decode(url.hash.slice(1))) : null;
  // Без данных EMV — только хост ЕРИП с лицевым счётом
  if (!tlv && !(url.hostname.endsWith('raschet.by') && param)) return null;
  const erip = tlv?.get('32') ? parseTlv(tlv.get('32')!) : null;
  if (tlv && erip?.get('00') !== 'by.raschet') return null;
  const amount = tlv?.get('54');
  const amountKop = amount && /^\d+(\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : null;
  return {
    link: url.toString(),
    account: erip?.get('10') ?? param,
    recipient: tlv?.get('59')?.trim() || null,
    amountKop,
  };
}
