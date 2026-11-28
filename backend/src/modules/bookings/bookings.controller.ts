import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { createZodDto } from '../../shared/dto';
import { z } from 'zod';
import { roleAtLeast } from '../auth/auth.guard';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import { BookingsService } from './bookings.service';

const Seats = z.object({ seats: z.number().int().min(1).max(10).default(1).describe('«+N мест»: сам игрок и друзья') });
class SeatsDto extends createZodDto(Seats) {}
class AttendanceDto extends createZodDto(z.object({ attended: z.boolean() })) {}

const BookingSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  userId: z.string().uuid(),
  seats: z.number().int(),
  status: z.enum(['active', 'cancelled', 'no_show', 'attended']),
  payStatus: z.enum(['pending', 'paid', 'subscription', 'refunded']),
  /** Сумма записи (цена × места на момент записи). */
  amountKop: z.number().int(),
  subscriptionId: z.string().uuid().nullable(),
  source: z.enum(['self', 'waitlist', 'organizer']),
  confirmed: z.boolean(),
  createdAt: z.string(),
  cancelledAt: z.string().nullable(),
});
class BookingDto extends createZodDto(BookingSchema) {}

const EntrySchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  userId: z.string().uuid(),
  seats: z.number().int(),
  status: z.enum(['waiting', 'offered', 'accepted', 'expired', 'left']),
  ahead: z.number().int(),
  offerExpiresAt: z.string().nullable(),
  createdAt: z.string(),
});
class WaitlistEntryDto extends createZodDto(EntrySchema) {}

const Brief = z.object({ id: z.string().uuid(), title: z.string(), startsAt: z.string(), durationMin: z.number().int(), status: z.string(), priceKop: z.number().int() });
const OrgBrief = z.object({ id: z.string().uuid(), slug: z.string(), name: z.string(), timezone: z.string() });
class MyBookingsDto extends createZodDto(
  z.object({
    bookings: z.array(
      BookingSchema.extend({
        event: Brief.extend({
          venue: z.object({ name: z.string(), address: z.string() }).nullable(),
          /** Тренер (имя) и заметка организатора; null — нет. */
          coach: z.string().nullable(),
          note: z.string().nullable(),
          cancelUntil: z.string(),
        }),
        org: OrgBrief,
      }),
    ),
    waitlist: z.array(EntrySchema.extend({ event: Brief, org: OrgBrief })),
  }),
) {}
class UnpaidGamesDto extends createZodDto(
  z.object({
    games: z.array(
      z.object({
        bookingId: z.string().uuid(),
        orgId: z.string().uuid(),
        eventId: z.string().uuid(),
        title: z.string(),
        startsAt: z.string(),
        dueKop: z.number().int().describe('Сколько осталось оплатить'),
      }),
    ),
  }),
) {}
class MyBookingsQueryDto extends createZodDto(z.object({ scope: z.enum(['upcoming', 'past']).default('upcoming') })) {}

const actor = (u: AuthUser, org: OrgContext) => ({ id: u.id, organizer: roleAtLeast(org.role, 'organizer') });

@ApiTags('bookings')
@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  /** Запись. Мест нет → 409 full (details.waitlist: true). */
  @Post('events/:id/bookings')
  @OrgRole('guest', 'event')
  @ApiCreatedResponse({ type: BookingDto })
  book(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: SeatsDto): Promise<BookingDto> {
    return this.bookings.book(org.entityId!, u.id, dto.seats);
  }

  /** Отмена: игрок — до срока отмены (иначе 409 cutoff_passed), организатор — в любой момент. */
  @Delete('bookings/:id')
  @OrgRole('guest', 'booking')
  @ApiOkResponse({ type: BookingDto })
  cancel(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<BookingDto> {
    return this.bookings.cancel(org.entityId!, actor(u, org));
  }

  @Patch('bookings/:id')
  @OrgRole('guest', 'booking')
  @ApiOkResponse({ type: BookingDto })
  seats(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: SeatsDto): Promise<BookingDto> {
    return this.bookings.changeSeats(org.entityId!, actor(u, org), dto.seats);
  }

  @Post('bookings/:id/confirm')
  @OrgRole('guest', 'booking')
  @HttpCode(200)
  @ApiOkResponse({ type: BookingDto })
  confirm(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<BookingDto> {
    return this.bookings.confirm(org.entityId!, u.id);
  }

  @Post('bookings/:id/attendance')
  @OrgRole('organizer', 'booking')
  @HttpCode(200)
  @ApiOkResponse({ type: BookingDto })
  attendance(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: AttendanceDto): Promise<BookingDto> {
    return this.bookings.attendance(org.entityId!, u.id, dto.attended);
  }

  /** Встать в лист ожидания (только когда мест нет). */
  @Post('events/:id/waitlist')
  @OrgRole('guest', 'event')
  @ApiCreatedResponse({ type: WaitlistEntryDto })
  join(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: SeatsDto): Promise<WaitlistEntryDto> {
    return this.bookings.joinWaitlist(org.entityId!, u.id, dto.seats);
  }

  /** Выйти из очереди или отказаться от предложенного места («Пас»). */
  @Delete('waitlist/:id')
  @OrgRole('guest', 'waitlist')
  @HttpCode(204)
  leave(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser) {
    return this.bookings.leaveWaitlist(org.entityId!, actor(u, org));
  }

  /** «Хочу войти»: только в окне предложения (иначе 409 offer_expired). */
  @Post('waitlist/:id/accept')
  @OrgRole('guest', 'waitlist')
  @ApiCreatedResponse({ type: BookingDto })
  accept(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<BookingDto> {
    return this.bookings.acceptOffer(org.entityId!, u.id);
  }

  /** Неоплаченные прошедшие игры: пока они есть, запись в их группе закрыта (409 unpaid_games). */
  @Get('me/unpaid')
  @ApiOkResponse({ type: UnpaidGamesDto })
  unpaid(@CurrentUser() u: AuthUser): Promise<UnpaidGamesDto> {
    return this.bookings.unpaid(u.id);
  }

  @Get('me/bookings')
  @ApiOkResponse({ type: MyBookingsDto })
  mine(@CurrentUser() u: AuthUser, @Query() q: MyBookingsQueryDto) {
    return this.bookings.mine(u.id, q.scope) as Promise<MyBookingsDto>;
  }
}
