import { createZodDto } from '../../shared/dto';
import { z } from 'zod';

export class CatalogQueryDto extends createZodDto(
  z.object({
    q: z.string().trim().max(80).optional(),
    city: z.string().trim().max(80).optional(),
    sport: z.string().max(40).optional(),
    /** Только со свободным входом. */
    open: z
      .enum(['true', 'false'])
      .optional()
      .transform(v => v === 'true'),
    level: z.string().max(20).optional(),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
) {}

const ClubCard = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  city: z.string(),
  district: z.string().nullable(),
  level: z.string().nullable(),
  tagline: z.string(),
  logoUrl: z.string().nullable(),
  joinMode: z.enum(['open', 'approval']),
  players: z.number().int(),
  /** Ближайшая игра (запись открыта или закрыта, ещё не началась); null — игр нет. */
  nextEvent: z
    .object({ id: z.string().uuid(), title: z.string(), startsAt: z.string(), priceKop: z.number().int(), capacity: z.number().int(), taken: z.number().int() })
    .nullable(),
  timezone: z.string(),
  currency: z.string(),
});

export class CatalogResponseDto extends createZodDto(
  z.object({
    items: z.array(ClubCard),
    nextCursor: z.string().nullable(),
    /** Счётчики городов по всему каталогу (с учётом sport, без q/city). */
    cities: z.array(z.object({ city: z.string(), count: z.number().int() })),
  }),
) {}

export class ClubPageDto extends createZodDto(
  z.object({
    id: z.string().uuid(),
    slug: z.string(),
    name: z.string(),
    sport: z.string(),
    city: z.string(),
    district: z.string().nullable(),
    level: z.string().nullable(),
    description: z.string(),
    logoUrl: z.string().nullable(),
    listed: z.boolean(),
    joinMode: z.enum(['open', 'approval']),
    players: z.number().int(),
    since: z.string(),
    organizer: z.object({ name: z.string(), tg: z.string().nullable(), photoUrl: z.string().nullable() }).nullable(),
    venues: z.array(z.object({ name: z.string(), address: z.string() })),
    rules: z.object({
      cancelCutoffMin: z.number().int(),
      maxSeatsPerPlayer: z.number().int(),
      paymentMethods: z.array(z.string()),
      erip: z
        .object({ link: z.string().nullable(), account: z.string(), path: z.string() })
        .nullable()
        .describe('Реквизиты своего ЕРИП организации; null — ЕРИП не принимается'),
    }),
    /** Ближайшие события с заполненностью (до 10). */
    events: z.array(
      z.object({
        id: z.string().uuid(),
        title: z.string(),
        startsAt: z.string(),
        durationMin: z.number().int(),
        venue: z.string().nullable(),
        /** Тренер (имя) и заметка организатора; null — нет. */
        coach: z.string().nullable(),
        note: z.string().nullable(),
        priceKop: z.number().int(),
        capacity: z.number().int(),
        /** Занято с учётом удержанных за листом ожидания. */
        taken: z.number().int(),
        waitlist: z.number().int(),
        /** Запись закрыта организатором или по времени. */
        closed: z.boolean(),
      }),
    ),
    /** Абонементы в продаже (пусто, если абонементы выключены). */
    plans: z.array(
      z.object({
        id: z.string().uuid(),
        name: z.string(),
        kind: z.enum(['sessions', 'unlimited']),
        priceKop: z.number().int(),
        perSessionKop: z.number().int().nullable(),
        validDays: z.number().int().nullable(),
        popular: z.boolean(),
      }),
    ),
    timezone: z.string(),
    currency: z.string(),
    /** Ссылки бота: вступление и Mini App. */
    links: z.object({ join: z.string(), miniApp: z.string() }),
    /** Статус текущего пользователя (если вошёл): null — не участник. */
    myStatus: z.enum(['active', 'requested', 'declined', 'blocked', 'left']).nullable(),
  }),
) {}
