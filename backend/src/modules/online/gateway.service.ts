import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { orgMerchants, type PaymentMethod } from '../../db/schema';
import { decryptSecret } from '../../shared/crypto';
import { AppError, Errors } from '../../shared/errors';
import { BepaidProvider } from './bepaid.provider';
import { FakeProvider } from './fake.provider';
import { PAYMENT_PROVIDER, ProviderError, type MerchantCreds, type PaymentProvider } from './provider';

/** Платёж прошёл через провайдера (bePaid): карта или ЕРИП через bePaid. Свой ЕРИП организации — нет:
 *  его, как наличные и перевод, подтверждает и возвращает организатор. */
export const isProviderPayment = (p: { method: PaymentMethod; providerRef: string | null }): p is typeof p & { method: 'card' | 'erip' } =>
  p.method === 'card' || (p.method === 'erip' && !!p.providerRef);

/** Ключи мерчанта организации и вызовы провайдера. Без зависимостей от денежных сервисов —
    их использует и PaymentsService (возврат), и OnlineService (checkout, webhook-и, сверка). */
@Injectable()
export class MerchantGateway {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(PAYMENT_PROVIDER) readonly provider: PaymentProvider,
  ) {}

  async merchant(orgId: string) {
    const [m] = await this.db.select().from(orgMerchants).where(and(eq(orgMerchants.orgId, orgId), eq(orgMerchants.status, 'active')));
    return m ?? null;
  }

  async creds(orgId: string): Promise<MerchantCreds & { publicKey: string | null }> {
    const m = await this.merchant(orgId);
    if (!m) throw Errors.conflict('merchant_required', 'Онлайн-оплата не подключена');
    return { shopId: m.shopId, secretKey: decryptSecret(m.secretKeyEnc, this.config), testMode: m.testMode, eripServiceNo: m.eripServiceNo, publicKey: m.publicKey };
  }

  /** Возврат у провайдера; ошибка провайдера → 502 provider_error. */
  async refund(orgId: string, p: { uid: string; amountKop: number; reason: string; method: 'card' | 'erip' }) {
    try {
      const t = await this.provider.refund(await this.creds(orgId), p);
      if (!['successful', 'pending'].includes(t.status)) throw new ProviderError(`refund ${t.status}`);
      return t;
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError('provider_error', 'Платёжная система не приняла возврат — попробуйте позже', 502, { message: String((e as Error).message) });
    }
  }
}

@Global()
@Module({
  providers: [
    MerchantGateway,
    {
      provide: PAYMENT_PROVIDER,
      inject: [CONFIG],
      useFactory: (c: AppConfig): PaymentProvider => (c.PAYMENTS_PROVIDER === 'bepaid' ? new BepaidProvider(c) : new FakeProvider(c.APP_URL)),
    },
  ],
  exports: [MerchantGateway, PAYMENT_PROVIDER],
})
export class OnlineCoreModule {}
