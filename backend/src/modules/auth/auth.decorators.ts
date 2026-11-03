import { applyDecorators, createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import { ApiParam } from '@nestjs/swagger';
import type { Role } from '../../db/schema';

export interface AuthUser {
  id: string;
  tgId: number;
  isAdmin: boolean;
  sessionId: string;
  blockedAt: Date | null;
}

export interface OrgContext {
  orgId: string;
  role: Role;
  /** id из `:id`, если организация определена по событию / записи / заявке / серии. */
  entityId?: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
    org?: OrgContext;
  }
}

export const IS_PUBLIC = 'auth:public';
/** Эндпоинт без входа (каталог, webhook-и, сам вход). Если сессия есть — пользователь всё равно определяется. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ORG_ROLE = 'auth:org-role';
/** Откуда взять организацию: `:id` / `:orgId` — сама организация; иначе `:id` — событие, запись,
    заявка листа ожидания или серия, организация берётся из неё. */
export type OrgSource = 'org' | 'event' | 'booking' | 'waitlist' | 'series' | 'payment' | 'ledger' | 'export';
export interface OrgRoleMeta {
  role: Role;
  from: OrgSource;
}
/** Минимальная роль в организации (owner ⊃ organizer ⊃ player ⊃ guest). */
export const OrgRole = (role: Role, from: OrgSource = 'org') =>
  applyDecorators(
    SetMetadata(ORG_ROLE, { role, from } satisfies OrgRoleMeta),
    // `:id` читает guard, а не @Param — описываем его в OpenAPI здесь
    ApiParam({ name: 'id', required: true, schema: { type: 'string', format: 'uuid' }, description: ID_DESCRIPTION[from] }),
  );

const ID_DESCRIPTION: Record<OrgSource, string> = {
  org: 'id организации',
  event: 'id события',
  booking: 'id записи',
  waitlist: 'id заявки в листе ожидания',
  series: 'id серии',
  payment: 'id платежа',
  ledger: 'id записи кассы',
  export: 'id выгрузки',
};

export const ALLOW_BLOCKED = 'auth:allow-blocked';
/** Доступно и заблокированному платформой пользователю (/me — экран «Доступ ограничен», выход). */
export const AllowBlocked = () => SetMetadata(ALLOW_BLOCKED, true);

export const ADMIN = 'auth:admin';
export const AdminOnly = () => SetMetadata(ADMIN, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user as AuthUser);
export const CurrentOrg = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().org as OrgContext);
