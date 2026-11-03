import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { and, eq, isNull } from 'drizzle-orm';
import { createZodDto } from '../../shared/dto';
import { z } from 'zod';
import { DB, type Db } from '../../db/db';
import { venues } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';

/* Залы и площадки (BACKEND_PLAN §5.5). Удаление — архивом: события этапа 2 ссылаются на зал. */

const VenueInput = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(200).default(''),
  /** Аренда в час, копейки; null — не указана. */
  rateKop: z.number().int().min(0).nullable().default(null),
});
class VenueInputDto extends createZodDto(VenueInput) {}
class VenuePatchDto extends createZodDto(VenueInput.partial()) {}
const VenueSchema = z.object({ id: z.string().uuid(), name: z.string(), address: z.string(), rateKop: z.number().int().nullable() });
class VenueDto extends createZodDto(VenueSchema) {}
class VenuesDto extends createZodDto(z.object({ items: z.array(VenueSchema) })) {}

const view = (v: typeof venues.$inferSelect) => ({ id: v.id, name: v.name, address: v.address, rateKop: v.rateKop });

@Injectable()
export class VenuesService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(orgId: string) {
    const rows = await this.db
      .select()
      .from(venues)
      .where(and(eq(venues.orgId, orgId), isNull(venues.archivedAt)))
      .orderBy(venues.createdAt);
    return { items: rows.map(view) };
  }

  async create(orgId: string, actorId: string, dto: z.infer<typeof VenueInput>) {
    return this.db.transaction(async tx => {
      const [v] = await tx.insert(venues).values({ orgId, ...dto }).returning();
      await audit(tx, { orgId, actorId, action: 'venue.create', target: v.id });
      return view(v);
    });
  }

  async update(orgId: string, id: string, dto: Partial<z.infer<typeof VenueInput>>) {
    const [v] = await this.db
      .update(venues)
      .set(dto)
      .where(and(eq(venues.id, id), eq(venues.orgId, orgId), isNull(venues.archivedAt)))
      .returning();
    if (!v) throw Errors.notFound('Зал');
    return view(v);
  }

  async archive(orgId: string, actorId: string, id: string) {
    await this.db.transaction(async tx => {
      const [v] = await tx
        .update(venues)
        .set({ archivedAt: new Date() })
        .where(and(eq(venues.id, id), eq(venues.orgId, orgId), isNull(venues.archivedAt)))
        .returning();
      if (!v) throw Errors.notFound('Зал');
      await audit(tx, { orgId, actorId, action: 'venue.archive', target: id });
    });
  }
}

@ApiTags('venues')
@Controller('orgs/:id/venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  @OrgRole('player')
  @ApiOkResponse({ type: VenuesDto })
  list(@CurrentOrg() org: OrgContext): Promise<VenuesDto> {
    return this.venues.list(org.orgId);
  }

  @Post()
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: VenueDto })
  create(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: VenueInputDto): Promise<VenueDto> {
    return this.venues.create(org.orgId, u.id, dto);
  }

  @Patch(':venueId')
  @OrgRole('organizer')
  @ApiOkResponse({ type: VenueDto })
  update(@CurrentOrg() org: OrgContext, @Param('venueId', ParseUUIDPipe) id: string, @Body() dto: VenuePatchDto): Promise<VenueDto> {
    return this.venues.update(org.orgId, id, dto);
  }

  @Delete(':venueId')
  @OrgRole('organizer')
  @HttpCode(204)
  remove(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Param('venueId', ParseUUIDPipe) id: string) {
    return this.venues.archive(org.orgId, u.id, id);
  }
}

@Module({ controllers: [VenuesController], providers: [VenuesService] })
export class VenuesModule {}
