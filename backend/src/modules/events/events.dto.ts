import { createZodDto } from '../../shared/dto';
import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата — ГГГГ-ММ-ДД');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Время — ЧЧ:ММ');

const EventFields = z.object({
  title: z.string().trim().min(1).max(80),
  /** Местная дата и время начала (в поясе организации). */
  date,
  time,
  durationMin: z.number().int().min(15).max(24 * 60),
  venueId: z.string().uuid().nullable().default(null),
  /** Тренер из справочника группы; null — «Без тренера». */
  coachId: z.string().uuid().nullable().default(null),
  /** Заметка для игроков: trim, пустая — null, до 300 символов. */
  note: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .default(null)
    .transform(v => (v ? v : null)),
  capacity: z.number().int().min(2).max(200),
  priceKop: z.number().int().min(0).max(100_000_00),
  /** Нет — из настроек организации. */
  maxSeatsPerPlayer: z.number().int().min(1).max(10).optional(),
  cancelCutoffMin: z.number().int().min(0).max(7 * 24 * 60).optional(),
  /** Запись закрывается за N минут до начала («за 2 ч» → 120). */
  closeBeforeMin: z.number().int().min(0).max(7 * 24 * 60).default(120),
  /** Запись открывается за N минут до начала; null — сразу после публикации. */
  openBeforeMin: z.number().int().min(60).max(60 * 24 * 60).nullable().default(null),
});

export class CreateEventDto extends createZodDto(
  EventFields.extend({
    /** false — черновик (игроки не видят). */
    publish: z.boolean().default(true),
    /** Повтор: события создаются на 8 недель вперёд и дописываются дальше. */
    repeat: z
      .object({
        weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).describe('ISO: 1 — пн … 7 — вс'),
        until: date.nullable().default(null),
      })
      .optional(),
  }),
) {}

export class UpdateEventDto extends createZodDto(
  EventFields.partial().extend({
    // В правке «нет поля» ≠ null: default(null) из EventFields сбросил бы тренера и заметку
    coachId: z.string().uuid().nullable().optional(),
    note: z
      .string()
      .trim()
      .max(300)
      .nullable()
      .optional()
      .transform(v => (v === undefined ? undefined : v ? v : null)),
    venueId: z.string().uuid().nullable().optional(),
    // Окно записи тоже без default: иначе любая правка (вместимость, тренер) сбрасывала его на «за 2 ч» / «сразу»
    closeBeforeMin: z.number().int().min(0).max(7 * 24 * 60).optional(),
    openBeforeMin: z.number().int().min(60).max(60 * 24 * 60).nullable().optional(),
  }),
) {}

export class EventsQueryDto extends createZodDto(
  z.object({
    filter: z.enum(['all', 'upcoming', 'open', 'past', 'cancelled']).default('upcoming'),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  }),
) {}

export class CancelEventDto extends createZodDto(z.object({ reason: z.string().trim().max(300).nullable().default(null) })) {}

const Venue = z.object({ id: z.string().uuid(), name: z.string(), address: z.string() });
const Coach = z.object({ id: z.string().uuid(), name: z.string(), photoUrl: z.string().nullable() });

export const EventSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  seriesId: z.string().uuid().nullable(),
  title: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  durationMin: z.number().int(),
  timezone: z.string(),
  venue: Venue.nullable(),
  /** Тренер; null — «Без тренера». */
  coach: Coach.nullable(),
  /** Заметка организатора для игроков; null — нет. */
  note: z.string().nullable(),
  capacity: z.number().int(),
  seatsTaken: z.number().int(),
  seatsHeld: z.number().int(),
  seatsFree: z.number().int(),
  waitlist: z.number().int(),
  /** Мест оплачено (оплата или абонемент) / ждут оплаты. */
  seatsPaid: z.number().int(),
  seatsPending: z.number().int(),
  priceKop: z.number().int(),
  currency: z.string(),
  maxSeatsPerPlayer: z.number().int(),
  cancelCutoffMin: z.number().int(),
  cancelUntil: z.string(),
  bookingOpensAt: z.string().nullable(),
  bookingClosesAt: z.string(),
  status: z.enum(['draft', 'open', 'closed', 'cancelled', 'finished']),
  /** Можно ли записаться прямо сейчас (с учётом окна записи). */
  booking: z.enum(['open', 'not_open', 'closed']),
  cancelReason: z.string().nullable(),
  version: z.number().int(),
  myBooking: z
    .object({
      id: z.string().uuid(),
      seats: z.number().int(),
      payStatus: z.string(),
      confirmed: z.boolean(),
      amountKop: z.number().int(),
      /** Осталось оплатить. */
      dueKop: z.number().int(),
      /** «Оплатил» отмечено — ждёт подтверждения организатора. */
      paymentPending: z.boolean(),
      /** Отметка организатора после игры: пришёл / не пришёл; null — не отмечено. */
      attendance: z.enum(['attended', 'no_show']).nullable(),
    })
    .nullable(),
  /** Предоплата игрока в группе события (26.11.2026): оплаченная и отменённая им запись. > 0 и у записи есть долг —
   *  «Подтвердить» (POST /bookings/:id/payments/credit) вместо оплаты. Только у платных событий. */
  myCreditKop: z.number().int(),
  myWaitlist: z
    .object({ id: z.string().uuid(), seats: z.number().int(), status: z.string(), ahead: z.number().int(), offerExpiresAt: z.string().nullable() })
    .nullable(),
});
export class EventDto extends createZodDto(EventSchema) {}
export class EventsResponseDto extends createZodDto(
  z.object({ items: z.array(EventSchema), counts: z.object({ upcoming: z.number().int(), open: z.number().int(), past: z.number().int(), cancelled: z.number().int() }) }),
) {}
export class CreateEventResponseDto extends createZodDto(
  z.object({ event: EventSchema, seriesId: z.string().uuid().nullable(), created: z.number().int().describe('Сколько событий создано (серия — на 8 недель)') }),
) {}

/** «Кто идёт» для игроков группы: основной состав без контактов и оплат — имя «Анна С.», фото, сколько мест. */
export class EventPlayersDto extends createZodDto(
  z.object({
    players: z.array(z.object({ userId: z.string().uuid(), name: z.string(), photoUrl: z.string().nullable(), seats: z.number().int(), me: z.boolean() })),
  }),
) {}
const Person = z.object({ userId: z.string().uuid(), name: z.string(), tg: z.string().nullable(), photoUrl: z.string().nullable() });

export class RosterDto extends createZodDto(
  z.object({
    bookings: z.array(
      Person.extend({
        bookingId: z.string().uuid(),
        seats: z.number().int(),
        status: z.string(),
        payStatus: z.string(),
        source: z.string(),
        confirmed: z.boolean(),
        createdAt: z.string(),
      }),
    ),
    waitlist: z.array(Person.extend({ entryId: z.string().uuid(), seats: z.number().int(), status: z.string(), position: z.number().int(), offerExpiresAt: z.string().nullable() })),
    log: z.array(z.object({ at: z.string(), action: z.string(), actor: z.string().nullable(), data: z.record(z.string(), z.unknown()) })),
  }),
) {}
