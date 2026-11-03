/* Деньги — integer копейки; округление только при отображении (BACKEND_PLAN §6). */

const SYMBOL: Record<string, string> = { BYN: 'Br', RUB: '₽', EUR: '€', USD: '$' };

/** 1550 → «15,50 Br». */
export function formatMoney(kop: number, currency = 'BYN'): string {
  const sign = kop < 0 ? '−' : '';
  const abs = Math.abs(kop);
  const rub = Math.floor(abs / 100).toLocaleString('ru-RU');
  return `${sign}${rub},${String(abs % 100).padStart(2, '0')} ${SYMBOL[currency] ?? currency}`;
}

/** Склонение: plural(5, ['сессия', 'сессии', 'сессий']). */
export function plural(n: number, forms: [string, string, string]): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return forms[0];
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return forms[1];
  return forms[2];
}
