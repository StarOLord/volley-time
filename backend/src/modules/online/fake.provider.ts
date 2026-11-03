import { randomUUID } from 'node:crypto';
import { fromBepaidTransaction, ProviderError, type CheckoutParams, type MerchantCreds, type PaymentProvider, type ProviderTransaction } from './provider';

/* Фейковый провайдер — локально и в тестах: «оплата» без денег. Ссылка ведёт на APP_URL;
   результат приходит webhook-ом в формате bePaid (тесты шлют его сами) или через сверку (setResult). */
export class FakeProvider implements PaymentProvider {
  readonly name = 'fake' as const;
  /** tracking_id → транзакции, которые «вернёт» сверка. */
  readonly results = new Map<string, ProviderTransaction[]>();
  readonly refunds: { uid: string; amountKop: number }[] = [];
  /** Для тестов: следующий возврат упадёт. */
  failNextRefund = false;

  constructor(private readonly appUrl: string) {}

  async verifyCredentials(m: MerchantCreds) {
    // Тесты: ключ, начинающийся с «wrong», — «неверный»
    return !m.secretKey.startsWith('wrong');
  }

  async createCheckout(_m: MerchantCreds, p: CheckoutParams) {
    const token = randomUUID().replace(/-/g, '');
    return { token, redirectUrl: `${this.appUrl}/pay/fake?token=${token}&tracking_id=${p.trackingId}&method=${p.method}` };
  }

  setResult(trackingId: string, t: { uid?: string; status: string; amountKop: number; currency?: string; type?: string }) {
    const tx = fromBepaidTransaction({ uid: t.uid ?? `fake-${randomUUID()}`, tracking_id: trackingId, type: t.type ?? 'payment', status: t.status, amount: t.amountKop, currency: t.currency ?? 'BYN' });
    this.results.set(trackingId, [tx]);
    return tx;
  }

  async findByTrackingId(_m: MerchantCreds, trackingId: string) {
    return this.results.get(trackingId) ?? [];
  }

  async refund(_m: MerchantCreds, p: { uid: string; amountKop: number }) {
    if (this.failNextRefund) {
      this.failNextRefund = false;
      throw new ProviderError('fake: refund declined', 422);
    }
    this.refunds.push(p);
    return fromBepaidTransaction({ uid: `refund-${randomUUID()}`, parent_uid: p.uid, type: 'refund', status: 'successful', amount: p.amountKop, currency: 'BYN' });
  }

  parseWebhook(body: Record<string, unknown>) {
    return body.transaction && typeof body.transaction === 'object' ? fromBepaidTransaction(body.transaction as Record<string, unknown>) : null;
  }
}
