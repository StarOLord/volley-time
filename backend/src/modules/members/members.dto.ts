import { createZodDto } from '../../shared/dto';
import { z } from 'zod';

/** any — весь видимый состав (участники, заявки, заблокированные) одним ответом: кабинет делит его сам
 *  (заявки — карточкой над таблицей, заблокированные — внизу «Всех», 26.11.2026). */
export const MEMBER_TABS = ['all', 'active', 'request', 'guest', 'blocked', 'any'] as const;
export type MemberTab = (typeof MEMBER_TABS)[number];

export class MembersQueryDto extends createZodDto(z.object({ tab: z.enum(MEMBER_TABS).default('all') })) {}

export const MemberSchema = z.object({
  userId: z.string().uuid(),
  name: z.string(),
  firstName: z.string(),
  lastName: z.string().nullable(),
  /** Ник в Telegram без «@». */
  tg: z.string().nullable(),
  photoUrl: z.string().nullable(),
  role: z.enum(['owner', 'organizer', 'player', 'guest']),
  /** Как во фронте: request — заявка. */
  status: z.enum(['active', 'request', 'blocked']),
  joinedVia: z.string(),
  requestedAt: z.string().nullable(),
  joinedAt: z.string().nullable(),
  /** Предоплата игрока: оплатил запись и отменил её сам — деньги у организатора, спишутся при следующей оплате. */
  creditKop: z.number().int(),
});

export class MembersResponseDto extends createZodDto(
  z.object({
    items: z.array(MemberSchema),
    counts: z.object({ all: z.number(), active: z.number(), request: z.number(), guest: z.number(), blocked: z.number() }),
  }),
) {}

/** Записи игрока на события группы — окно игрока в кабинете (26.11.2026): посещения, неявки, отмены. */
export class MemberBookingsDto extends createZodDto(
  z.object({
    items: z.array(
      z.object({
        id: z.string().uuid(),
        eventId: z.string().uuid(),
        title: z.string(),
        startsAt: z.string(),
        seats: z.number().int(),
        /** active — записан (игра впереди или не отмечен), attended — пришёл, no_show — не пришёл, cancelled — отменил. */
        status: z.enum(['active', 'cancelled', 'no_show', 'attended']),
        payStatus: z.enum(['pending', 'paid', 'subscription', 'refunded']),
        amountKop: z.number().int(),
        /** Событие отменено организатором. */
        eventCancelled: z.boolean(),
      }),
    ),
  }),
) {}

export class SetRoleDto extends createZodDto(z.object({ role: z.enum(['organizer', 'player', 'guest']) })) {}

export const InviteSchema = z.object({
  code: z.string(),
  link: z.string().describe('t.me/<bot>?start=org_<code>'),
  createdAt: z.string(),
  createdBy: z.string().uuid(),
});
export class InviteDto extends createZodDto(InviteSchema) {}
export class InvitesResponseDto extends createZodDto(z.object({ items: z.array(InviteSchema) })) {}

export const JoinResult = z.object({
  /** active — уже в группе; requested — заявка отправлена организаторам. */
  status: z.enum(['active', 'requested']),
  orgId: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  /** Уже был участником / заявка уже была. */
  already: z.boolean(),
});
export class JoinResultDto extends createZodDto(JoinResult) {}

export class MyMembershipsDto extends createZodDto(
  z.object({
    items: z.array(
      z.object({
        orgId: z.string().uuid(),
        slug: z.string(),
        name: z.string(),
        logoUrl: z.string().nullable(),
        role: z.enum(['owner', 'organizer', 'player', 'guest']),
        status: z.enum(['active', 'requested', 'declined', 'blocked', 'left']),
      }),
    ),
  }),
) {}
