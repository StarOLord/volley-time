import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiCreatedResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { LEDGER_CATEGORIES, PAYMENT_METHODS } from '../../db/schema';
import { createZodDto } from '../../shared/dto';
import { Errors } from '../../shared/errors';
import { roleAtLeast } from '../auth/auth.guard';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import { LedgerService } from './ledger.service';
import { OFFLINE_METHODS, PaymentsService, RECEIPT_TYPES, type ReceiptType } from './payments.service';
import { PlansService } from './plans.service';

/* ---------- Схемы ---------- */

const Method = z.enum(OFFLINE_METHODS).describe('Наличные, перевод и свой ЕРИП организации — подтверждает организатор; карта — через bePaid');

const PaymentSchema = z.object({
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
  refundDueAt: z.string().nullable().describe('Деньги нужно вернуть игроку: событие отменено (только у подтверждённых)'),
  createdAt: z.string(),
  online: z.boolean().describe('Платёж через провайдера (bePaid): возврат — автоматически'),
  hasReceipt: z.boolean().describe('Игрок прикрепил чек — GET /payments/:id/receipt'),
});
class PaymentDto extends createZodDto(PaymentSchema) {}
class PayBookingResponseDto extends createZodDto(PaymentSchema.extend({ created: z.boolean().describe('false — «оплатил» уже был отмечен, вернули тот же платёж') })) {}
class PayFromCreditResponseDto extends createZodDto(PaymentSchema.extend({ dueKop: z.number().int().describe('Осталось оплатить после списания') })) {}
class PayBookingDto extends createZodDto(
  z.object({
    method: Method,
    received: z.boolean().default(false).describe('Организатор: деньги получены — сразу в кассу'),
    receiptKey: z.string().max(200).nullable().optional().describe('Чек из POST /me/receipts — обязателен, когда игрок отмечает ЕРИП (409 receipt_required)'),
  }),
) {}
class ReceiptQueryDto extends createZodDto(z.object({ type: z.enum(Object.keys(RECEIPT_TYPES) as [ReceiptType, ...ReceiptType[]]) })) {}
class ReceiptUploadedDto extends createZodDto(z.object({ receiptKey: z.string() })) {}
class BotReceiptDto extends createZodDto(
  z.object({
    receipt: z
      .object({
        receiptKey: z.string(),
        type: z.string(),
        receivedAt: z.string(),
        usedAt: z.string().nullable().describe('Чек уже ушёл в платёж (бот отправил сам или игрок выбрал запись)'),
        bookingId: z.string().nullable().describe('Запись, за которую ушёл чек'),
        subscriptionId: z.string().nullable().describe('Абонемент, за который ушёл чек'),
      })
      .nullable()
      .describe('Последний свежий чек, присланный боту (до 2 ч); null — нет'),
  }),
) {}
class PaymentsQueryDto extends createZodDto(
  z.object({
    status: z.enum(['pending', 'succeeded', 'failed', 'refunded', 'refund_due', 'all']).default('pending').describe('refund_due — подтверждённые, которые нужно вернуть (событие отменено)'),
    userId: z.string().uuid().optional(),
  }),
) {}
class PaymentsListDto extends createZodDto(
  z.object({
    items: z.array(
      PaymentSchema.extend({
        user: z.object({ name: z.string(), tg: z.string().nullable(), photoUrl: z.string().nullable() }),
        event: z.object({ id: z.string().uuid(), title: z.string(), startsAt: z.string(), seats: z.number().int() }).nullable(),
        subscription: z.object({ name: z.string() }).nullable(),
      }),
    ),
  }),
) {}
class RejectDto extends createZodDto(z.object({ reason: z.string().trim().max(300).nullable().default(null) })) {}
class RefundDto extends createZodDto(z.object({ comment: z.string().trim().max(300).nullable().default(null) })) {}

const PlanFields = z.object({
  kind: z.enum(['sessions', 'unlimited']),
  sessions: z.number().int().min(1).max(200).nullable().default(null),
  priceKop: z.number().int().min(0).max(100_000_00),
  validDays: z.number().int().min(1).max(730).nullable().default(null),
  status: z.enum(['sale', 'hidden', 'draft']).default('draft'),
  popular: z.boolean().default(false),
});
class PlanInputDto extends createZodDto(PlanFields) {}
class PlanPatchDto extends createZodDto(
  z.object({
    kind: z.enum(['sessions', 'unlimited']),
    sessions: z.number().int().min(1).max(200).nullable(),
    priceKop: z.number().int().min(0).max(100_000_00),
    validDays: z.number().int().min(1).max(730).nullable(),
    status: z.enum(['sale', 'hidden', 'draft']),
    popular: z.boolean(),
  }).partial(),
) {}
const PlanSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  kind: z.enum(['sessions', 'unlimited']),
  sessions: z.number().int().nullable(),
  priceKop: z.number().int(),
  perSessionKop: z.number().int().nullable(),
  validDays: z.number().int().nullable(),
  status: z.enum(['sale', 'hidden', 'draft']),
  popular: z.boolean(),
  sold: z.number().int(),
});
class PlanDto extends createZodDto(PlanSchema) {}
class PlansDto extends createZodDto(z.object({ items: z.array(PlanSchema) })) {}
class PurchaseDto extends createZodDto(z.object({ method: Method, receiptKey: z.string().max(200).nullable().optional().describe('Чек из POST /me/receipts — обязателен для ЕРИП') })) {}
class PurchaseResponseDto extends createZodDto(z.object({ subscriptionId: z.string().uuid(), payment: PaymentSchema })) {}
class IssueDto extends createZodDto(
  z.object({
    userId: z.string().uuid(),
    planId: z.string().uuid(),
    method: Method.optional().describe('Есть — оплата принята сразу (платёж и приход в кассу); нет — абонемент начислен без оплаты'),
  }),
) {}
class IssueResponseDto extends createZodDto(z.object({ subscriptionId: z.string().uuid(), payment: PaymentSchema.nullable() })) {}

const SubSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  userId: z.string().uuid(),
  planId: z.string().uuid(),
  name: z.string(),
  kind: z.enum(['sessions', 'unlimited']),
  sessionsTotal: z.number().int().nullable(),
  sessionsLeft: z.number().int().nullable(),
  priceKop: z.number().int(),
  status: z.enum(['pending', 'active', 'expired', 'cancelled']),
  /** expiring — на неделе или осталась одна сессия. */
  state: z.enum(['pending', 'queued', 'active', 'expiring', 'expired', 'cancelled']),
  startsAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  createdAt: z.string(),
});
class SubsQueryDto extends createZodDto(z.object({ state: z.enum(['all', 'active', 'expiring', 'expired', 'pending', 'queued']).default('active') })) {}
class SubsDto extends createZodDto(
  z.object({
    items: z.array(SubSchema.extend({ user: z.object({ name: z.string(), tg: z.string().nullable(), photoUrl: z.string().nullable() }) })),
    kpi: z.object({
      active: z.number().int(),
      players: z.number().int(),
      soldThisMonth: z.number().int(),
      revenueThisMonthKop: z.number().int(),
      expiringThisWeek: z.number().int(),
      pending: z.number().int(),
    }),
  }),
) {}
class MySubsQueryDto extends createZodDto(z.object({ orgId: z.string().uuid().optional() })) {}
class MySubsDto extends createZodDto(
  z.object({
    items: z.array(
      SubSchema.extend({
        org: z.object({ slug: z.string(), name: z.string() }),
        movements: z.array(z.object({ id: z.string().uuid(), delta: z.number().int(), reason: z.string(), bookingId: z.string().uuid().nullable(), at: z.string() })),
      }),
    ),
  }),
) {}

const EntrySchema = z.object({
  id: z.string().uuid(),
  kind: z.enum(['income', 'expense']),
  category: z.enum(LEDGER_CATEGORIES),
  amountKop: z.number().int().describe('У сторно — отрицательная'),
  method: z.enum(PAYMENT_METHODS).nullable(),
  occurredAt: z.string(),
  comment: z.string(),
  user: z.object({ id: z.string().uuid(), name: z.string() }).nullable(),
  event: z.object({ id: z.string().uuid(), title: z.string(), startsAt: z.string() }).nullable(),
  paymentId: z.string().uuid().nullable(),
  reversesId: z.string().uuid().nullable(),
  reversed: z.boolean(),
});
const Totals = z.object({ incomeKop: z.number().int(), expenseKop: z.number().int(), netKop: z.number().int() });
class LedgerQueryDto extends createZodDto(
  z.object({
    view: z.enum(['all', 'in', 'out', 'players', 'categories']).default('all'),
    period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Период — ГГГГ-ММ').optional(),
    sort: z.enum(['new', 'old', 'amount']).default('new'),
  }),
) {}
class LedgerDto extends createZodDto(
  z.object({
    period: z.string(),
    currency: z.string(),
    items: z.array(EntrySchema),
    groups: z.array(z.object({ key: z.string(), label: z.string(), count: z.number().int(), incomeKop: z.number().int(), expenseKop: z.number().int() })),
    totals: Totals,
    balanceKop: z.number().int(),
  }),
) {}
class LedgerEntryInputDto extends createZodDto(
  z.object({
    kind: z.enum(['income', 'expense']),
    category: z.enum(LEDGER_CATEGORIES),
    amountKop: z.number().int().min(1).max(100_000_000),
    method: z.enum(OFFLINE_METHODS).nullable().default(null),
    occurredAt: z.string().datetime().optional(),
    comment: z.string().trim().max(300).default(''),
    userId: z.string().uuid().nullable().optional(),
    eventId: z.string().uuid().nullable().optional(),
  }),
) {}
class LedgerEntryCreatedDto extends createZodDto(z.object({ id: z.string().uuid(), amountKop: z.number().int(), occurredAt: z.string() })) {}
class ReverseDto extends createZodDto(z.object({ comment: z.string().trim().max(300).nullable().default(null) })) {}
class SummaryQueryDto extends createZodDto(z.object({ weeks: z.coerce.number().int().min(1).max(26).default(4) })) {}
const Week = Totals.extend({ from: z.string(), to: z.string() });
class SummaryDto extends createZodDto(
  z.object({
    currency: z.string(),
    balanceKop: z.number().int(),
    week: Week,
    debtsKop: z.number().int().describe('Не оплачено по записям на начавшиеся события'),
    debtors: z.number().int(),
    pendingPayments: z.number().int(),
    weeks: z.array(Week),
  }),
) {}

const isOrganizer = (org: OrgContext) => roleAtLeast(org.role, 'organizer');

/* ---------- Платежи ---------- */

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** Игрок: «оплатил» (наличными / переводом) → ждёт подтверждения. Организатор с received — деньги получены. */
  @Post('bookings/:id/payments')
  @OrgRole('guest', 'booking')
  @ApiCreatedResponse({ type: PayBookingResponseDto })
  pay(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: PayBookingDto): Promise<PayBookingResponseDto> {
    return this.payments.payBooking(org.entityId!, { id: u.id, organizer: isOrganizer(org) }, dto.method, dto.received, dto.receiptKey);
  }

  /** Игрок: «Подтвердить» — оплатить запись предоплатой (оплаченной и отменённой раньше записью в этой группе).
   *  Списывается min(предоплата, долг), dueKop — что осталось оплатить. 409 no_credit — предоплаты нет. */
  @Post('bookings/:id/payments/credit')
  @OrgRole('guest', 'booking')
  @ApiCreatedResponse({ type: PayFromCreditResponseDto })
  payFromCredit(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<PayFromCreditResponseDto> {
    return this.payments.payFromCredit(org.entityId!, u.id);
  }

  /** Чек об оплате (фото или PDF до 10 МБ): тело — сам файл (application/octet-stream), тип — в query.
   *  Ключ из ответа передаётся в «оплатил» (receiptKey). Файл приватный: открыть его может только организатор. */
  @Post('me/receipts')
  @ApiConsumes('application/octet-stream')
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiCreatedResponse({ type: ReceiptUploadedDto })
  uploadReceipt(@CurrentUser() u: AuthUser, @Query() q: ReceiptQueryDto, @Req() req: FastifyRequest): Promise<ReceiptUploadedDto> {
    if (!Buffer.isBuffer(req.body)) throw Errors.invalid('Тело запроса — файл чека (application/octet-stream)');
    return this.payments.uploadReceipt(u.id, req.body, q.type);
  }

  /** Чек, который игрок прислал боту («Поделиться» в приложении банка → Telegram → бот): экран «Оплата через ЕРИП»
   *  опрашивает его: не отправлен — отправляет сам («оплатил» с этим ключом), отправлен — видно, за какую запись. */
  @Get('me/receipts/bot')
  @ApiOkResponse({ type: BotReceiptDto })
  async botReceipt(@CurrentUser() u: AuthUser): Promise<BotReceiptDto> {
    return { receipt: await this.payments.botReceipt(u.id) };
  }

  /** Чек, который прикрепил игрок, — организатору при подтверждении. */
  @Get('payments/:id/receipt')
  @OrgRole('organizer', 'payment')
  @ApiProduces('application/octet-stream')
  async receipt(@Param('id', ParseUUIDPipe) id: string, @Res() reply: FastifyReply) {
    const f = await this.payments.receipt(id);
    void reply
      .header('Content-Type', f.contentType)
      .header('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`)
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('X-Content-Type-Options', 'nosniff')
      .header('Cache-Control', 'private, max-age=3600')
      .send(f.body);
  }

  /** На подтверждение (по умолчанию) или история. */
  @Get('orgs/:id/payments')
  @OrgRole('organizer')
  @ApiOkResponse({ type: PaymentsListDto })
  list(@CurrentOrg() org: OrgContext, @Query() q: PaymentsQueryDto) {
    return this.payments.list(org.orgId, q.status, q.userId) as Promise<PaymentsListDto>;
  }

  @Post('payments/:id/confirm')
  @OrgRole('organizer', 'payment')
  @HttpCode(200)
  @ApiOkResponse({ type: PaymentDto })
  confirm(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<PaymentDto> {
    return this.payments.confirm(org.entityId!, u.id);
  }

  @Post('payments/:id/reject')
  @OrgRole('organizer', 'payment')
  @HttpCode(200)
  @ApiOkResponse({ type: PaymentDto })
  reject(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: RejectDto): Promise<PaymentDto> {
    return this.payments.reject(org.entityId!, u.id, dto.reason);
  }

  /** Возврат подтверждённого платежа: сторно в кассе; абонемент аннулируется. */
  @Post('payments/:id/refund')
  @OrgRole('organizer', 'payment')
  @HttpCode(200)
  @ApiOkResponse({ type: PaymentDto })
  refund(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: RefundDto): Promise<PaymentDto> {
    return this.payments.refund(org.entityId!, u.id, dto.comment);
  }
}

/* ---------- Абонементы ---------- */

@ApiTags('subscriptions')
@Controller()
export class PlansController {
  constructor(
    private readonly plans: PlansService,
    private readonly payments: PaymentsService,
  ) {}

  /** Игрок видит только планы в продаже. */
  @Get('orgs/:id/plans')
  @OrgRole('guest')
  @ApiOkResponse({ type: PlansDto })
  list(@CurrentOrg() org: OrgContext): Promise<PlansDto> {
    return this.plans.list(org.orgId, isOrganizer(org));
  }

  @Post('orgs/:id/plans')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: PlanDto })
  create(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: PlanInputDto): Promise<PlanDto> {
    return this.plans.create(org.orgId, u.id, dto);
  }

  /** Изменение плана не трогает уже купленные абонементы. */
  @Patch('orgs/:id/plans/:planId')
  @OrgRole('organizer')
  @ApiOkResponse({ type: PlanDto })
  update(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('planId', ParseUUIDPipe) planId: string, @Body() dto: PlanPatchDto): Promise<PlanDto> {
    return this.plans.update(org.orgId, planId, u.id, dto);
  }

  @Post('orgs/:id/plans/:planId/purchase')
  @OrgRole('guest')
  @ApiCreatedResponse({ type: PurchaseResponseDto })
  purchase(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('planId', ParseUUIDPipe) planId: string, @Body() dto: PurchaseDto): Promise<PurchaseResponseDto> {
    return this.payments.purchase(org.orgId, planId, u.id, dto.method, dto.receiptKey);
  }

  @Get('orgs/:id/subscriptions')
  @OrgRole('organizer')
  @ApiOkResponse({ type: SubsDto })
  subscriptions(@CurrentOrg() org: OrgContext, @Query() q: SubsQueryDto) {
    return this.plans.subscriptions(org.orgId, q.state) as Promise<SubsDto>;
  }

  /** Организатор выдаёт абонемент и сразу принимает оплату. */
  @Post('orgs/:id/subscriptions')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: IssueResponseDto })
  issue(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: IssueDto): Promise<IssueResponseDto> {
    return this.payments.issue(org.orgId, u.id, dto.userId, dto.planId, dto.method);
  }

  @Get('me/subscriptions')
  @ApiOkResponse({ type: MySubsDto })
  mine(@CurrentUser() u: AuthUser, @Query() q: MySubsQueryDto) {
    return this.plans.mine(u.id, q.orgId) as Promise<MySubsDto>;
  }
}

/* ---------- Касса ---------- */

@ApiTags('ledger')
@Controller()
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get('orgs/:id/ledger')
  @OrgRole('organizer')
  @ApiOkResponse({ type: LedgerDto })
  list(@CurrentOrg() org: OrgContext, @Query() q: LedgerQueryDto) {
    return this.ledger.list(org.orgId, q) as Promise<LedgerDto>;
  }

  @Get('orgs/:id/ledger/summary')
  @OrgRole('organizer')
  @ApiOkResponse({ type: SummaryDto })
  summary(@CurrentOrg() org: OrgContext, @Query() q: SummaryQueryDto): Promise<SummaryDto> {
    return this.ledger.summary(org.orgId, q.weeks);
  }

  /** Ручная запись: аренда зала, мячи, судья… */
  @Post('orgs/:id/ledger')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: LedgerEntryCreatedDto })
  async create(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: LedgerEntryInputDto): Promise<LedgerEntryCreatedDto> {
    const e = await this.ledger.create(org.orgId, u.id, dto);
    return { id: e.id, amountKop: e.amountKop, occurredAt: e.occurredAt.toISOString() };
  }

  /** Сторно вместо удаления. */
  @Post('ledger/:id/reverse')
  @OrgRole('organizer', 'ledger')
  @ApiCreatedResponse({ type: LedgerEntryCreatedDto })
  async reverse(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: ReverseDto): Promise<LedgerEntryCreatedDto> {
    const e = await this.ledger.reverse(org.entityId!, u.id, dto.comment);
    return { id: e.id, amountKop: e.amountKop, occurredAt: e.occurredAt.toISOString() };
  }
}
