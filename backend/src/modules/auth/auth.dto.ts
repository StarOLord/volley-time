import { createZodDto } from '../../shared/dto';
import { z } from 'zod';

export class WebAppLoginDto extends createZodDto(
  z.object({ initData: z.string().min(1).max(4096).describe('Telegram.WebApp.initData как есть') }),
) {}

export class WidgetLoginDto extends createZodDto(
  z.object({
    id: z.coerce.number().int(),
    first_name: z.string(),
    last_name: z.string().optional(),
    username: z.string().optional(),
    photo_url: z.string().optional(),
    auth_date: z.coerce.number().int(),
    hash: z.string(),
  }),
) {}

export class DevLoginDto extends createZodDto(
  z.object({
    tgId: z.number().int().positive(),
    firstName: z.string().min(1),
    lastName: z.string().optional(),
    username: z.string().optional(),
    kind: z.enum(['cookie', 'bearer']).default('cookie'),
  }),
) {}

export const SessionResponse = z.object({
  token: z.string().describe('Mini App: передавать в Authorization: Bearer. Кабинет: cookie уже установлена'),
  expiresAt: z.string(),
  userId: z.string().uuid(),
});
export class SessionResponseDto extends createZodDto(SessionResponse) {}

export const MeOrg = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  role: z.enum(['owner', 'organizer', 'player', 'guest']),
  logoUrl: z.string().nullable(),
  /** Город группы — для ссылок на карту и подписей. */
  city: z.string(),
  players: z.number().int(),
  blocked: z.boolean(),
});

/** Группа, где человек — игрок (экран входа отличает игрока от новичка). */
export const MePlayingOrg = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  logoUrl: z.string().nullable(),
});

export const MeResponse = z.object({
  user: z.object({
    id: z.string().uuid(),
    tgId: z.number(),
    username: z.string().nullable(),
    firstName: z.string(),
    lastName: z.string().nullable(),
    photoUrl: z.string().nullable(),
    isAdmin: z.boolean(),
  }),
  /** Организации, где человек — owner/organizer (кабинет). */
  orgs: z.array(MeOrg),
  /** Группы, где человек — активный игрок. */
  playing: z.array(MePlayingOrg),
  /** Вход в кабинет: ok — есть организации; no-access — нет ни одной; blocked — заблокирован платформой. */
  access: z.enum(['ok', 'no-access', 'blocked']),
  blocked: z.object({ org: z.string().nullable(), date: z.string(), reason: z.string().nullable() }).nullable(),
  /** Платная публикация (credits) включена — BILLING_ENABLED. Выключена — всё про credits и покупку в интерфейсе скрыто. */
  billingEnabled: z.boolean(),
  /** Продажа пакетов credits открыта — CREDITS_SALE_ENABLED. Закрыта — «Купить» показывает окно «появится позже». */
  creditsSaleEnabled: z.boolean(),
});
export class MeResponseDto extends createZodDto(MeResponse) {}
