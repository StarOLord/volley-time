/* ---------- Свой ЕРИП организации: разбор платёжной ссылки и QR-кода ----------
   Ссылка ЕРИП: https://pay.raschet.by/?param=<лицевой счёт>#<данные EMV QR (TLV)>; QR-код ЕРИП кодирует ту же
   ссылку. Здесь — только чтение для подсказок (получатель, счёт, сумма); проверяет и сохраняет ссылку сервер
   (backend/src/shared/erip.ts). Данные ссылки не меняем: игроку уходит ссылка организации как есть. */

export interface EripLinkInfo {
  account: string | null;
  recipient: string | null;
  /** Сумма, зашитая в ссылку, в копейках; null — сумму вводит плательщик. */
  amountKop: number | null;
}

function parseTlv(s: string): Map<string, string> | null {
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

/** Что видно из ссылки ЕРИП. Не ссылка ЕРИП — null. */
export function readEripLink(raw: string): EripLinkInfo | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const param = url.searchParams.get('param')?.trim() || null;
  let hash = url.hash.slice(1);
  try {
    hash = decodeURIComponent(hash);
  } catch {
    /* оставляем как есть */
  }
  const tlv = hash ? parseTlv(hash) : null;
  if (!tlv && !(url.hostname.endsWith('raschet.by') && param)) return null;
  const erip = tlv?.get('32') ? parseTlv(tlv.get('32')!) : null;
  if (tlv && erip?.get('00') !== 'by.raschet') return null;
  const amount = tlv?.get('54');
  return {
    account: erip?.get('10') ?? param,
    recipient: tlv?.get('59')?.trim() || null,
    amountKop: amount && /^\d+(\.\d{1,2})?$/.test(amount) ? Math.round(Number(amount) * 100) : null,
  };
}

/** Текст QR-кода с картинки (PNG / JPEG / WebP). Не нашли QR — null. */
export async function readQrImage(file: File): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  const bitmap = await createImageBitmap(file);
  // Крупные фото уменьшаем — jsQR быстрее и надёжнее на ~1000 px
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
  return code?.data ?? null;
}

/** Шаги пути в ЕРИП, которые ввёл организатор: по строке на шаг, без нумерации «1.» и кавычек по краям. */
export function eripSteps(path: string): string[] {
  return path
    .split('\n')
    .map(s => s.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
}
