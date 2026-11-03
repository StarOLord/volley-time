import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put, Req } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { Inject } from '@nestjs/common';
import { z } from 'zod';
import { DB, type Db } from '../../db/db';
import { PAYMENT_METHODS, payments } from '../../db/schema';
import { createZodDto } from '../../shared/dto';
import { Errors } from '../../shared/errors';
import { roleAtLeast } from '../auth/auth.guard';
import { CurrentOrg, CurrentUser, OrgRole, Public, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import { paymentView } from '../money/payments.service';
import { OnlineService } from './online.service';

/** ЕРИП — свой у организации (POST /bookings/:id/payments), онлайн через bePaid — только карта. */
const OnlineMethod = z.enum(['card']);
class OnlinePayDto extends createZodDto(z.object({ method: OnlineMethod })) {}

const PaymentFields = {
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  userId: z.string().uuid(),
  purpose: z.enum(['booking', 'subscription', 'credits']),
  bookingId: z.string().uuid().nullable(),
  subscriptionId: z.string().uuid().nullable(),
  method: z.enum(PAYMENT_METHODS),
  amountKop: z.number().int(),
  status: z.enum(['created', 'pending', 'succeeded', 'failed', 'refunded']),
  confirmedAt: z.string().nullable(),
  rejectReason: z.string().nullable(),
  refundedAt: z.string().nullable(),
  createdAt: z.string(),
};
class OnlineCheckoutDto extends createZodDto(
  z.object({
    ...PaymentFields,
    /** Страница оплаты провайдера: открыть (в Mini App — Telegram.WebApp.openLink). */
    redirectUrl: z.string(),
    /** ЕРИП: лицевой счёт для оплаты в банке («ЕРИП → … → номер»). */
    eripAccount: z.string().nullable(),
  }),
) {}
class PaymentStatusDto extends createZodDto(
  z.object({ ...PaymentFields, redirectUrl: z.string().nullable(), eripAccount: z.string().nullable(), test: z.boolean() }),
) {}

class MerchantDto extends createZodDto(
  z.object({
    connected: z.boolean(),
    provider: z.string().nullable(),
    shopId: z.string().nullable(),
    testMode: z.boolean().nullable(),
    eripAvailable: z.boolean(),
    signatureCheck: z.boolean(),
    connectedAt: z.string().nullable(),
    notificationUrl: z.string(),
  }),
) {}
class MerchantInputDto extends createZodDto(
  z.object({
    shopId: z.string().trim().min(1).max(40),
    secretKey: z.string().trim().min(8).max(200),
    publicKey: z.string().trim().max(2000).nullable().default(null).describe('Для проверки подписи уведомлений (Content-Signature)'),
    eripServiceNo: z.string().trim().max(20).nullable().default(null).describe('Номер услуги ЕРИП; нет — только карты'),
    testMode: z.boolean().default(true),
  }),
) {}
class WebhookResultDto extends createZodDto(z.object({ result: z.string() })) {}

@ApiTags('online-payments')
@Controller()
export class OnlineController {
  constructor(
    private readonly online: OnlineService,
    @Inject(DB) private readonly db: Db,
  ) {}

  /* ---------- Мерчант организации ---------- */

  @Get('orgs/:id/merchant')
  @OrgRole('organizer')
  @ApiOkResponse({ type: MerchantDto })
  merchant(@CurrentOrg() org: OrgContext): Promise<MerchantDto> {
    return this.online.merchantView(org.orgId);
  }

  /** Подключить / обновить мерчанта bePaid — только владелец. Секрет в ответе не возвращается. */
  @Put('orgs/:id/merchant')
  @OrgRole('owner')
  @ApiOkResponse({ type: MerchantDto })
  connect(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: MerchantInputDto): Promise<MerchantDto> {
    return this.online.connect(org.orgId, u.id, dto);
  }

  @Delete('orgs/:id/merchant')
  @OrgRole('owner')
  @ApiOkResponse({ type: MerchantDto })
  disconnect(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<MerchantDto> {
    return this.online.disconnect(org.orgId, u.id);
  }

  /* ---------- Оплата ---------- */

  /** Оплатить запись картой или через ЕРИП: ссылка на оплату. Повтор — та же ссылка. */
  @Post('bookings/:id/payments/online')
  @OrgRole('guest', 'booking')
  @ApiCreatedResponse({ type: OnlineCheckoutDto })
  payBooking(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: OnlinePayDto): Promise<OnlineCheckoutDto> {
    return this.online.payBooking(org.entityId!, u.id, dto.method);
  }

  @Post('orgs/:id/plans/:planId/purchase/online')
  @OrgRole('guest')
  @ApiCreatedResponse({ type: OnlineCheckoutDto })
  purchase(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('planId', ParseUUIDPipe) planId: string, @Body() dto: OnlinePayDto): Promise<OnlineCheckoutDto> {
    return this.online.purchase(org.orgId, planId, u.id, dto.method);
  }

  /** Статус платежа — для экрана «Оплата» после возврата со страницы провайдера. */
  @Get('payments/:id')
  @OrgRole('guest', 'payment')
  @ApiOkResponse({ type: PaymentStatusDto })
  async status(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<PaymentStatusDto> {
    const [p] = await this.db.select().from(payments).where(eq(payments.id, org.entityId!));
    if (!p || (p.userId !== u.id && !roleAtLeast(org.role, 'organizer'))) throw Errors.notFound('Платёж');
    return { ...paymentView(p), redirectUrl: p.status === 'created' ? (p.providerData?.redirectUrl ?? null) : null, eripAccount: p.providerData?.eripAccount ?? null, test: !!p.providerData?.test };
  }

  /** Уведомление bePaid. Подлинность — Basic shop_id:secret_key мерчанта (+ подпись, если задан ключ). */
  @Public()
  @Post('payments/webhooks/bepaid/:orgId')
  @HttpCode(200)
  @ApiOkResponse({ type: WebhookResultDto })
  webhook(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Req() req: FastifyRequest,
    @Body() body: Record<string, unknown>,
  ): Promise<WebhookResultDto> {
    return this.online.webhook(orgId, headers, (req as unknown as { rawBody?: string }).rawBody ?? '', body ?? {});
  }
}
