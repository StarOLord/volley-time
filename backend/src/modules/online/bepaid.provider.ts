import { Logger } from '@nestjs/common';
import type { AppConfig } from '../../config/config';
import { fromBepaidTransaction, ProviderError, type CheckoutParams, type CheckoutResult, type MerchantCreds, type PaymentProvider, type ProviderTransaction } from './provider';

/* bePaid по документации docs.bepaid.by:
   - checkout (карта и ЕРИП): POST {CHECKOUT}/ctp/api/checkouts, Basic shop_id:secret_key, X-API-Version: 2;
   - статус по tracking_id: GET {GATEWAY}/v2/transactions/tracking_id/{id};
   - возврат: карты — POST {GATEWAY}/transactions/refunds, ЕРИП (APM) — POST {API}/beyag/transactions/refunds.
   ⚠ Проверить на тестовом мерчанте: размещение блока erip в checkout и URL возврата по картам. */
export class BepaidProvider implements PaymentProvider {
  readonly name = 'bepaid' as const;
  private readonly log = new Logger('bePaid');

  constructor(private readonly config: Pick<AppConfig, 'BEPAID_CHECKOUT_URL' | 'BEPAID_GATEWAY_URL' | 'BEPAID_API_URL'>) {}

  private async call<T>(m: MerchantCreds, method: 'GET' | 'POST', url: string, body?: unknown): Promise<T> {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${m.shopId}:${m.secretKey}`).toString('base64')}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-API-Version': '2',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* не JSON */
    }
    if (!res.ok) {
      const msg = (json as { message?: string; errors?: unknown })?.message ?? text.slice(0, 300);
      this.log.warn(`${method} ${url} → ${res.status}: ${msg}`);
      throw new ProviderError(`bePaid: ${msg}`, res.status);
    }
    return json as T;
  }

  async verifyCredentials(m: MerchantCreds) {
    // Неверные ключи → 401; неизвестный tracking_id → 404 / пустой список — ключи верны
    try {
      await this.call(m, 'GET', `${this.config.BEPAID_GATEWAY_URL}/v2/transactions/tracking_id/credentials-check`);
      return true;
    } catch (e) {
      if (e instanceof ProviderError && e.status === 404) return true;
      if (e instanceof ProviderError && (e.status === 401 || e.status === 403)) return false;
      throw e;
    }
  }

  async createCheckout(m: MerchantCreds, p: CheckoutParams): Promise<CheckoutResult> {
    const body = {
      checkout: {
        test: m.testMode,
        transaction_type: 'payment',
        attempts: 3,
        settings: {
          success_url: p.returnUrl,
          decline_url: p.returnUrl,
          fail_url: p.returnUrl,
          cancel_url: p.returnUrl,
          notification_url: p.notificationUrl,
          language: p.language,
        },
        payment_method:
          p.method === 'erip'
            ? {
                types: ['erip'],
                erip: { order_id: p.erip!.orderId, account_number: p.erip!.accountNumber, service_no: m.eripServiceNo, service_info: p.erip!.info },
              }
            : { types: ['credit_card'] },
        order: { amount: p.amountKop, currency: p.currency, description: p.description, tracking_id: p.trackingId },
      },
    };
    const res = await this.call<{ checkout: { token: string; redirect_url: string } }>(m, 'POST', `${this.config.BEPAID_CHECKOUT_URL}/ctp/api/checkouts`, body);
    return { token: res.checkout.token, redirectUrl: res.checkout.redirect_url };
  }

  async findByTrackingId(m: MerchantCreds, trackingId: string): Promise<ProviderTransaction[]> {
    try {
      const res = await this.call<{ transactions?: Record<string, unknown>[]; transaction?: Record<string, unknown> }>(
        m,
        'GET',
        `${this.config.BEPAID_GATEWAY_URL}/v2/transactions/tracking_id/${encodeURIComponent(trackingId)}`,
      );
      const list = res.transactions ?? (res.transaction ? [res.transaction] : []);
      return list.map(fromBepaidTransaction);
    } catch (e) {
      if (e instanceof ProviderError && e.status === 404) return [];
      throw e;
    }
  }

  async refund(m: MerchantCreds, p: { uid: string; amountKop: number; reason: string; method: 'card' | 'erip' }) {
    const url = p.method === 'erip' ? `${this.config.BEPAID_API_URL}/beyag/transactions/refunds` : `${this.config.BEPAID_GATEWAY_URL}/transactions/refunds`;
    const res = await this.call<{ transaction: Record<string, unknown> }>(m, 'POST', url, {
      request: { parent_uid: p.uid, amount: p.amountKop, reason: p.reason },
    });
    return fromBepaidTransaction(res.transaction);
  }

  parseWebhook(body: Record<string, unknown>): ProviderTransaction | null {
    // Карта / ЕРИП: { transaction: {...} }; checkout: { checkout: { ..., gateway_response: { payment: {...} } } } — берём транзакцию
    if (body.transaction && typeof body.transaction === 'object') return fromBepaidTransaction(body.transaction as Record<string, unknown>);
    const checkout = body.checkout as { gateway_response?: { payment?: Record<string, unknown> } } | undefined;
    const payment = checkout?.gateway_response?.payment;
    return payment ? fromBepaidTransaction(payment) : null;
  }
}
