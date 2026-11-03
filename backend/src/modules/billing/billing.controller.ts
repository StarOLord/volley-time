import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { createZodDto } from '../../shared/dto';
import { AdminOnly, CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import { AdminService } from './admin.service';
import { BillingService } from './billing.service';

/* ---------- Схемы ---------- */

const AccessSchema = z.object({
  kind: z.enum(['credits', 'none', 'requested', 'trial']),
  trialUntil: z.string().nullable(),
  requestedAt: z.string().nullable(),
  unlimited: z.boolean(),
  daysLeft: z.number().int(),
  canRequestTrial: z.boolean(),
});
class AccessDto extends createZodDto(AccessSchema) {}

const PackageSchema = z.object({
  id: z.string().uuid(),
  credits: z.number().int(),
  priceKop: z.number().int(),
  currency: z.string(),
  perCreditKop: z.number().int(),
  badge: z.string().nullable(),
  featured: z.boolean(),
});
const PurchaseSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  packageId: z.string().uuid(),
  credits: z.number().int(),
  priceKop: z.number().int(),
  currency: z.string(),
  invoiceNumber: z.string().describe('Указать в назначении платежа'),
  status: z.enum(['pending', 'paid', 'cancelled']),
  comment: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});
class CreditsPurchaseDto extends createZodDto(PurchaseSchema) {}

class BillingDto extends createZodDto(
  z.object({
    billingEnabled: z.boolean().describe('Платная публикация включена (BILLING_ENABLED). Выключена — публикация бесплатна, credits в интерфейсе не показываем'),
    creditsSaleEnabled: z.boolean().describe('Продажа пакетов открыта (CREDITS_SALE_ENABLED). Закрыта — покупка отвечает 409 credits_sale_disabled, в интерфейсе — «появится позже»'),
    balance: z.number().int(),
    lowThreshold: z.number().int(),
    access: AccessSchema,
    trialBonusCredits: z.number().int(),
    monthSpend: z.number().int(),
    spend: z.array(z.object({ from: z.string(), to: z.string(), credits: z.number().int() })),
    history: z.array(
      z.object({
        id: z.string().uuid(),
        kind: z.enum(['spend', 'refund', 'purchase', 'grant']),
        delta: z.number().int(),
        comment: z.string(),
        event: z.object({ id: z.string().uuid(), title: z.string(), startsAt: z.string() }).nullable(),
        purchase: z.object({ invoiceNumber: z.string(), priceKop: z.number().int() }).nullable(),
        at: z.string(),
      }),
    ),
    packages: z.array(PackageSchema),
    pendingPurchases: z.array(PurchaseSchema),
    paymentDetails: z.string(),
  }),
) {}
class CreditsPurchaseInputDto extends createZodDto(z.object({ packageId: z.string().uuid() })) {}
class CreditsPurchaseResponseDto extends createZodDto(z.object({ purchase: PurchaseSchema, paymentDetails: z.string() })) {}

const Limit = z.coerce.number().int().min(1).max(200).default(50);
const Bool = z
  .enum(['true', 'false'])
  .optional()
  .transform(v => (v === undefined ? undefined : v === 'true'));
class AdminOrgsQueryDto extends createZodDto(
  z.object({ q: z.string().trim().max(80).optional(), access: z.enum(['none', 'requested', 'trial', 'credits']).optional(), blocked: Bool, limit: Limit }),
) {}
class AdminOrgsDto extends createZodDto(
  z.object({
    items: z.array(
      z.object({
        id: z.string().uuid(),
        slug: z.string(),
        name: z.string(),
        city: z.string(),
        createdAt: z.string(),
        archived: z.boolean(),
        blocked: z.object({ at: z.string(), reason: z.string().nullable() }).nullable(),
        catalogHidden: z.object({ at: z.string(), reason: z.string().nullable() }).nullable().describe('Скрыта из каталога модерацией'),
        openReports: z.number().int().describe('Открытые жалобы на группу'),
        access: AccessSchema,
        balance: z.number().int(),
        players: z.number().int(),
        owner: z.object({ id: z.string().uuid(), name: z.string(), tg: z.string().nullable() }).nullable(),
      }),
    ),
  }),
) {}
class AdminUsersQueryDto extends createZodDto(z.object({ q: z.string().trim().max(80).optional(), blocked: Bool, limit: Limit })) {}
class AdminUsersDto extends createZodDto(
  z.object({
    items: z.array(
      z.object({
        id: z.string().uuid(),
        tgId: z.number(),
        name: z.string(),
        tg: z.string().nullable(),
        isAdmin: z.boolean(),
        blockedAt: z.string().nullable(),
        botBlocked: z.boolean(),
        createdAt: z.string(),
      }),
    ),
  }),
) {}
class TrialDto extends createZodDto(z.object({ days: z.number().int().min(1).max(365).default(30) })) {}
class GrantDto extends createZodDto(z.object({ credits: z.number().int().min(1).max(10_000), comment: z.string().trim().max(200).default('') })) {}
class BalanceDto extends createZodDto(z.object({ balance: z.number().int() })) {}
class AdminPurchasesQueryDto extends createZodDto(z.object({ status: z.enum(['pending', 'paid', 'cancelled', 'all']).default('pending') })) {}
class AdminPurchasesDto extends createZodDto(z.object({ items: z.array(PurchaseSchema.extend({ org: z.object({ slug: z.string(), name: z.string() }) })) })) {}
class ReasonDto extends createZodDto(z.object({ reason: z.string().trim().max(300).nullable().default(null) })) {}
class CommentDto extends createZodDto(z.object({ comment: z.string().trim().max(300).nullable().default(null) })) {}
class AuditQueryDto extends createZodDto(
  z.object({ orgId: z.string().uuid().optional(), actorId: z.string().uuid().optional(), action: z.string().max(60).optional(), before: z.string().datetime().optional(), limit: Limit }),
) {}
class AuditDto extends createZodDto(
  z.object({
    items: z.array(
      z.object({
        id: z.string().uuid(),
        at: z.string(),
        action: z.string(),
        target: z.string().nullable(),
        data: z.record(z.string(), z.unknown()),
        actor: z.object({ id: z.string().uuid(), name: z.string() }).nullable(),
        org: z.object({ id: z.string().uuid(), slug: z.string(), name: z.string() }).nullable(),
      }),
    ),
    nextBefore: z.string().nullable(),
  }),
) {}

/* ---------- Группа ---------- */

@ApiTags('billing')
@Controller('orgs/:id')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** «Credits & биллинг»: баланс, доступ, расход по неделям, история, пакеты, счета. */
  @Get('billing')
  @OrgRole('organizer')
  @ApiOkResponse({ type: BillingDto })
  get(@CurrentOrg() org: OrgContext) {
    return this.billing.billing(org.orgId) as Promise<BillingDto>;
  }

  /** Счёт на пакет credits; начислятся после подтверждения оплаты админом. */
  @Post('credits/purchase')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: CreditsPurchaseResponseDto })
  purchase(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: CreditsPurchaseInputDto): Promise<CreditsPurchaseResponseDto> {
    return this.billing.purchase(org.orgId, u.id, dto.packageId);
  }

  @Post('credits/purchases/:purchaseId/cancel')
  @OrgRole('organizer')
  @HttpCode(200)
  @ApiOkResponse({ type: CreditsPurchaseDto })
  cancel(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('purchaseId', ParseUUIDPipe) purchaseId: string): Promise<CreditsPurchaseDto> {
    return this.billing.cancelPurchase(org.orgId, purchaseId, u.id);
  }

  /** Запрос бесплатного периода — только владелец, один раз. */
  @Post('trial/request')
  @OrgRole('owner')
  @HttpCode(200)
  @ApiOkResponse({ type: AccessDto })
  requestTrial(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<AccessDto> {
    return this.billing.requestTrial(org.orgId, u.id);
  }
}

/* ---------- Админка ---------- */

@ApiTags('admin')
@AdminOnly()
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly billing: BillingService,
  ) {}

  /** Организации; запросы бесплатного периода — сверху. */
  @Get('orgs')
  @ApiOkResponse({ type: AdminOrgsDto })
  orgs(@Query() q: AdminOrgsQueryDto) {
    return this.admin.orgs(q) as Promise<AdminOrgsDto>;
  }

  @Post('orgs/:orgId/trial')
  @HttpCode(200)
  @ApiOkResponse({ type: AccessDto })
  approveTrial(@Param('orgId', ParseUUIDPipe) orgId: string, @CurrentUser() u: AuthUser, @Body() dto: TrialDto): Promise<AccessDto> {
    return this.admin.approveTrial(orgId, u.id, dto.days);
  }

  @Post('orgs/:orgId/trial/decline')
  @HttpCode(200)
  @ApiOkResponse({ type: AccessDto })
  declineTrial(@Param('orgId', ParseUUIDPipe) orgId: string, @CurrentUser() u: AuthUser): Promise<AccessDto> {
    return this.admin.declineTrial(orgId, u.id);
  }

  @Post('orgs/:orgId/credits')
  @HttpCode(200)
  @ApiOkResponse({ type: BalanceDto })
  grant(@Param('orgId', ParseUUIDPipe) orgId: string, @CurrentUser() u: AuthUser, @Body() dto: GrantDto): Promise<BalanceDto> {
    return this.admin.grant(orgId, u.id, dto.credits, dto.comment);
  }

  @Get('orgs/:orgId/billing')
  @ApiOkResponse({ type: BillingDto })
  orgBilling(@Param('orgId', ParseUUIDPipe) orgId: string) {
    return this.billing.billing(orgId) as Promise<BillingDto>;
  }

  @Post('orgs/:orgId/block')
  @HttpCode(204)
  blockOrg(@Param('orgId', ParseUUIDPipe) orgId: string, @CurrentUser() u: AuthUser, @Body() dto: ReasonDto) {
    return this.admin.blockOrg(orgId, u.id, dto.reason);
  }

  @Post('orgs/:orgId/unblock')
  @HttpCode(204)
  unblockOrg(@Param('orgId', ParseUUIDPipe) orgId: string, @CurrentUser() u: AuthUser) {
    return this.admin.unblockOrg(orgId, u.id);
  }

  @Get('credit-purchases')
  @ApiOkResponse({ type: AdminPurchasesDto })
  purchases(@Query() q: AdminPurchasesQueryDto) {
    return this.admin.purchases(q.status) as Promise<AdminPurchasesDto>;
  }

  @Post('credit-purchases/:purchaseId/confirm')
  @HttpCode(200)
  @ApiOkResponse({ type: CreditsPurchaseDto })
  confirmPurchase(@Param('purchaseId', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser): Promise<CreditsPurchaseDto> {
    return this.admin.confirmPurchase(id, u.id);
  }

  @Post('credit-purchases/:purchaseId/cancel')
  @HttpCode(200)
  @ApiOkResponse({ type: CreditsPurchaseDto })
  cancelPurchase(@Param('purchaseId', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: CommentDto): Promise<CreditsPurchaseDto> {
    return this.admin.cancelPurchase(id, u.id, dto.comment);
  }

  @Get('users')
  @ApiOkResponse({ type: AdminUsersDto })
  users(@Query() q: AdminUsersQueryDto) {
    return this.admin.users(q) as Promise<AdminUsersDto>;
  }

  @Post('users/:userId/block')
  @HttpCode(204)
  blockUser(@Param('userId', ParseUUIDPipe) userId: string, @CurrentUser() u: AuthUser, @Body() dto: ReasonDto) {
    return this.admin.blockUser(userId, u.id, dto.reason);
  }

  @Post('users/:userId/unblock')
  @HttpCode(204)
  unblockUser(@Param('userId', ParseUUIDPipe) userId: string, @CurrentUser() u: AuthUser) {
    return this.admin.unblockUser(userId, u.id);
  }

  @Get('audit')
  @ApiOkResponse({ type: AuditDto })
  audit(@Query() q: AuditQueryDto) {
    return this.admin.auditLog(q) as Promise<AuditDto>;
  }
}
