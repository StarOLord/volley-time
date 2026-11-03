/* Провайдер онлайн-оплаты. Сейчас — bePaid (карта + ЕРИП через checkout); fake — локально и в тестах.
   Суммы — в минимальных единицах (копейки), как в bePaid. */

export interface MerchantCreds {
  shopId: string;
  secretKey: string;
  testMode: boolean;
  eripServiceNo: string | null;
}

export interface CheckoutParams {
  /** = payments.id — по нему webhook и сверка находят платёж. */
  trackingId: string;
  amountKop: number;
  currency: string;
  description: string;
  method: 'card' | 'erip';
  notificationUrl: string;
  returnUrl: string;
  language: string;
  /** ЕРИП: номер заказа (12 цифр) и лицевой счёт для поиска в дереве ЕРИП. */
  erip?: { orderId: number; accountNumber: string; info: string[] };
}

export interface CheckoutResult {
  token: string;
  redirectUrl: string;
}

/** Нормализованная транзакция провайдера (из webhook-а или запроса статуса). */
export interface ProviderTransaction {
  uid: string;
  trackingId: string | null;
  /** payment / refund / … */
  type: string;
  /** successful — деньги получены; failed / expired / declined / error — нет; pending / incomplete — ждём. */
  status: string;
  amountKop: number;
  currency: string;
  parentUid?: string | null;
  raw: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: 'bepaid' | 'fake';
  /** Проверить ключи магазина (при подключении мерчанта). */
  verifyCredentials(m: MerchantCreds): Promise<boolean>;
  createCheckout(m: MerchantCreds, p: CheckoutParams): Promise<CheckoutResult>;
  /** Сверка: транзакции по tracking_id (последние). */
  findByTrackingId(m: MerchantCreds, trackingId: string): Promise<ProviderTransaction[]>;
  refund(m: MerchantCreds, p: { uid: string; amountKop: number; reason: string; method: 'card' | 'erip' }): Promise<ProviderTransaction>;
  /** Разобрать тело webhook-а в транзакцию (или null — не транзакция, например событие checkout). */
  parseWebhook(body: Record<string, unknown>): ProviderTransaction | null;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

/** Транзакция bePaid (карта / ЕРИП) → нормализованная. */
export function fromBepaidTransaction(t: Record<string, unknown>): ProviderTransaction {
  return {
    uid: String(t.uid),
    trackingId: (t.tracking_id as string) ?? null,
    type: String(t.type ?? 'payment'),
    status: String(t.status),
    amountKop: Number(t.amount),
    currency: String(t.currency),
    parentUid: (t.parent_uid as string) ?? null,
    raw: t,
  };
}
