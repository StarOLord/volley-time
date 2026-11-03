/* ============================================================
   Credits & биллинг — тексты и метки. Данные — GET /orgs/:id/billing (web/app/_lib/api/billing.ts).
   ============================================================ */
import type { ChipTone } from '@volley/design-system';
import type { CreditOp } from '../../_lib/api/billing';
import { monthGen } from '../../_lib/api/format';

export const BILLING_SUMMARY = {
  rule: '1 credit = 1 опубликованное событие',
  /** Биллинг на платформе выключен (BILLING_ENABLED=false). */
  free: 'Сейчас Volley Time бесплатен',
  freeNote: 'События публикуются без credits и без ограничений. Покупать ничего не нужно.',
  refund: 'Возврат при отмене, если запись не открывалась или никто не записался.',
  low: 'Credits заканчиваются — пополните баланс, чтобы публиковать события.',
  /** Продажа закрыта (CREDITS_SALE_ENABLED=false): пополнить нечем — путь к доступу через бесплатный период. */
  lowNoSale: 'Credits заканчиваются — для публикации событий запросите бесплатный период.',
  packagesNote: 'Чем больше пакет, тем дешевле каждый credit. Без подписки, без обязательств.',
  paymentNote: 'Оплата переводом по счёту: после выбора пакета покажем номер счёта и реквизиты.',
};

/** Метки операций для людей — enum остаётся внутренним. */
export const CREDIT_OP_LABEL: Record<CreditOp['kind'], { label: string; tone: ChipTone }> = {
  spend: { label: 'списание', tone: 'neutral' },
  purchase: { label: 'покупка', tone: 'neutral' },
  refund: { label: 'возврат', tone: 'neutral' },
  grant: { label: 'начисление', tone: 'neutral' },
};

/** «2026-10-12», «2026-10-18» → «12–18 октября»; через месяц — «28 сентября – 4 октября». */
export function spendRange(from: string, to: string) {
  const [, m1, d1] = from.split('-').map(Number);
  const [, m2, d2] = to.split('-').map(Number);
  return m1 === m2 ? `${d1}–${d2} ${monthGen(m2)}` : `${d1} ${monthGen(m1)} – ${d2} ${monthGen(m2)}`;
}
