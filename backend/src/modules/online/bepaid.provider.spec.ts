import { afterEach, describe, expect, it, vi } from 'vitest';
import { BepaidProvider } from './bepaid.provider';
import { ProviderError } from './provider';

/* Форма запросов к bePaid — по docs.bepaid.by (payment token, status query, APM refund). */
const cfg = { BEPAID_CHECKOUT_URL: 'https://checkout.bepaid.by', BEPAID_GATEWAY_URL: 'https://gateway.bepaid.by', BEPAID_API_URL: 'https://api.bepaid.by' };
const m = { shopId: '361', secretKey: 'secret', testMode: true, eripServiceNo: '12345' };

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fn);
  return fn;
}
afterEach(() => vi.unstubAllGlobals());

describe('BepaidProvider', () => {
  it('checkout: URL, Basic shop_id:secret_key, X-API-Version 2, сумма в копейках, notification_url в settings', async () => {
    const fn = mockFetch(200, { checkout: { token: 'tok', redirect_url: 'https://checkout.bepaid.by/v2/checkout?token=tok' } });
    const r = await new BepaidProvider(cfg).createCheckout(m, {
      trackingId: 'pay-1',
      amountKop: 1500,
      currency: 'BYN',
      description: 'Основа',
      method: 'card',
      notificationUrl: 'https://api.x/hook',
      returnUrl: 'https://x/return',
      language: 'ru',
    });
    expect(r).toEqual({ token: 'tok', redirectUrl: 'https://checkout.bepaid.by/v2/checkout?token=tok' });
    const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://checkout.bepaid.by/ctp/api/checkouts');
    const h = init.headers as Record<string, string>;
    expect(h.Authorization).toBe(`Basic ${Buffer.from('361:secret').toString('base64')}`);
    expect(h['X-API-Version']).toBe('2');
    const body = JSON.parse(init.body as string);
    expect(body.checkout).toMatchObject({
      test: true,
      transaction_type: 'payment',
      settings: { notification_url: 'https://api.x/hook', success_url: 'https://x/return', language: 'ru' },
      payment_method: { types: ['credit_card'] },
      order: { amount: 1500, currency: 'BYN', description: 'Основа', tracking_id: 'pay-1' },
    });
  });

  it('ЕРИП: тип erip и номер услуги мерчанта', async () => {
    const fn = mockFetch(200, { checkout: { token: 't', redirect_url: 'u' } });
    await new BepaidProvider(cfg).createCheckout(m, {
      trackingId: 'p',
      amountKop: 100,
      currency: 'BYN',
      description: 'd',
      method: 'erip',
      notificationUrl: 'n',
      returnUrl: 'r',
      language: 'ru',
      erip: { orderId: 123456789012, accountNumber: 'ABCD1234', info: ['d'] },
    });
    const body = JSON.parse((fn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.checkout.payment_method).toEqual({ types: ['erip'], erip: { order_id: 123456789012, account_number: 'ABCD1234', service_no: '12345', service_info: ['d'] } });
  });

  it('сверка по tracking_id; 404 — пусто; ошибки → ProviderError', async () => {
    const fn = mockFetch(200, { transactions: [{ uid: 'u1', tracking_id: 'p', type: 'payment', status: 'successful', amount: 1500, currency: 'BYN' }] });
    const list = await new BepaidProvider(cfg).findByTrackingId(m, 'p');
    expect((fn.mock.calls[0] as unknown as [string])[0]).toBe('https://gateway.bepaid.by/v2/transactions/tracking_id/p');
    expect(list[0]).toMatchObject({ uid: 'u1', status: 'successful', amountKop: 1500 });
    mockFetch(404, { message: 'not found' });
    expect(await new BepaidProvider(cfg).findByTrackingId(m, 'p')).toEqual([]);
    mockFetch(500, { message: 'boom' });
    await expect(new BepaidProvider(cfg).findByTrackingId(m, 'p')).rejects.toBeInstanceOf(ProviderError);
  });

  it('возврат: ЕРИП — beyag API, карта — gateway; тело request.parent_uid', async () => {
    const fn = mockFetch(200, { transaction: { uid: 'r1', parent_uid: 'u1', type: 'refund', status: 'successful', amount: 1500, currency: 'BYN' } });
    const p = new BepaidProvider(cfg);
    await p.refund(m, { uid: 'u1', amountKop: 1500, reason: 'x', method: 'erip' });
    await p.refund(m, { uid: 'u1', amountKop: 1500, reason: 'x', method: 'card' });
    const urls = fn.mock.calls.map(c => (c as unknown as [string])[0]);
    expect(urls).toEqual(['https://api.bepaid.by/beyag/transactions/refunds', 'https://gateway.bepaid.by/transactions/refunds']);
    expect(JSON.parse((fn.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toEqual({ request: { parent_uid: 'u1', amount: 1500, reason: 'x' } });
  });

  it('webhook: транзакция или gateway_response.payment из checkout', () => {
    const p = new BepaidProvider(cfg);
    expect(p.parseWebhook({ transaction: { uid: 'u', tracking_id: 't', type: 'payment', status: 'successful', amount: 1, currency: 'BYN' } })).toMatchObject({ uid: 'u', trackingId: 't' });
    expect(p.parseWebhook({ checkout: { gateway_response: { payment: { uid: 'u2', tracking_id: 't2', status: 'failed', amount: 1, currency: 'BYN' } } } })).toMatchObject({ uid: 'u2', status: 'failed' });
    expect(p.parseWebhook({ checkout: { token: 'x', finished: false } })).toBeNull();
  });
});
