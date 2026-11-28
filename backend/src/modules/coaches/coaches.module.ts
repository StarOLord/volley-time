import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { createZodDto } from '../../shared/dto';
import { z } from 'zod';
import { DB, type Db, type Tx } from '../../db/db';
import { coaches, memberships, users } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';

/* Тренеры группы (решение 25.11.2026) — справочник, как залы: имя и по желанию участник группы (фото из Telegram).
   Удаление — архивом: события ссылаются на тренера, прошедшие остаются со своим. */

const CoachInput = z.object({
  name: z.string().trim().min(1).max(80),
  /** Участник группы — фото тренера берётся из его Telegram; null — без связи. */
  userId: z.string().uuid().nullable().default(null),
});
class CoachInputDto extends createZodDto(CoachInput) {}
// Правка: без default — поле не прислали, значит не трогаем (partial() с default(null) сбросил бы связь)
class CoachPatchDto extends createZodDto(z.object({ name: CoachInput.shape.name.optional(), userId: z.string().uuid().nullable().optional() })) {}
export const CoachSchema = z.object({ id: z.string().uuid(), name: z.string(), userId: z.string().uuid().nullable(), photoUrl: z.string().nullable() });
class CoachDto extends createZodDto(CoachSchema) {}
class CoachesDto extends createZodDto(z.object({ items: z.array(CoachSchema) })) {}

type CoachRow = typeof coaches.$inferSelect;

/** Тренеры с фото участника; порядок — как добавляли. */
export async function coachViews(db: Db | Tx, rows: CoachRow[]) {
  const ids = rows.map(r => r.userId).filter((v): v is string => !!v);
  const photos = ids.length ? await db.select({ id: users.id, photoUrl: users.photoUrl }).from(users).where(inArray(users.id, ids)) : [];
  return rows.map(c => ({ id: c.id, name: c.name, userId: c.userId, photoUrl: photos.find(p => p.id === c.userId)?.photoUrl ?? null }));
}

@Injectable()
export class CoachesService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Связать можно только с действующим участником этой группы. */
  private async assertMember(tx: Db | Tx, orgId: string, userId: string | null | undefined) {
    if (!userId) return;
    const [m] = await tx
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId), eq(memberships.status, 'active')));
    if (!m) throw Errors.invalid('Участник не найден в группе', { field: 'userId' });
  }

  async list(orgId: string) {
    const rows = await this.db
      .select()
      .from(coaches)
      .where(and(eq(coaches.orgId, orgId), isNull(coaches.archivedAt)))
      .orderBy(coaches.createdAt);
    return { items: await coachViews(this.db, rows) };
  }

  async create(orgId: string, actorId: string, dto: z.infer<typeof CoachInput>) {
    return this.db.transaction(async tx => {
      await this.assertMember(tx, orgId, dto.userId);
      const [c] = await tx.insert(coaches).values({ orgId, ...dto }).returning();
      await audit(tx, { orgId, actorId, action: 'coach.create', target: c.id });
      return (await coachViews(tx, [c]))[0];
    });
  }

  async update(orgId: string, id: string, dto: Partial<z.infer<typeof CoachInput>>) {
    return this.db.transaction(async tx => {
      await this.assertMember(tx, orgId, dto.userId);
      const [c] = await tx
        .update(coaches)
        .set(dto)
        .where(and(eq(coaches.id, id), eq(coaches.orgId, orgId), isNull(coaches.archivedAt)))
        .returning();
      if (!c) throw Errors.notFound('Тренер');
      return (await coachViews(tx, [c]))[0];
    });
  }

  async archive(orgId: string, actorId: string, id: string) {
    await this.db.transaction(async tx => {
      const [c] = await tx
        .update(coaches)
        .set({ archivedAt: new Date() })
        .where(and(eq(coaches.id, id), eq(coaches.orgId, orgId), isNull(coaches.archivedAt)))
        .returning();
      if (!c) throw Errors.notFound('Тренер');
      await audit(tx, { orgId, actorId, action: 'coach.archive', target: id });
    });
  }
}

@ApiTags('coaches')
@Controller('orgs/:id/coaches')
export class CoachesController {
  constructor(private readonly coaches: CoachesService) {}

  @Get()
  @OrgRole('player')
  @ApiOkResponse({ type: CoachesDto })
  list(@CurrentOrg() org: OrgContext): Promise<CoachesDto> {
    return this.coaches.list(org.orgId);
  }

  @Post()
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: CoachDto })
  create(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: CoachInputDto): Promise<CoachDto> {
    return this.coaches.create(org.orgId, u.id, dto);
  }

  @Patch(':coachId')
  @OrgRole('organizer')
  @ApiOkResponse({ type: CoachDto })
  update(@CurrentOrg() org: OrgContext, @Param('coachId', ParseUUIDPipe) id: string, @Body() dto: CoachPatchDto): Promise<CoachDto> {
    return this.coaches.update(org.orgId, id, dto);
  }

  @Delete(':coachId')
  @OrgRole('organizer')
  @HttpCode(204)
  remove(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('coachId', ParseUUIDPipe) id: string) {
    return this.coaches.archive(org.orgId, u.id, id);
  }
}

@Module({ controllers: [CoachesController], providers: [CoachesService] })
export class CoachesModule {}
