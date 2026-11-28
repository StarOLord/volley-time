import { Body, Controller, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { createZodDto } from '../../shared/dto';
import { z } from 'zod';
import { roleAtLeast } from '../auth/auth.guard';
import { CurrentOrg, CurrentUser, OrgRole, type AuthUser, type OrgContext } from '../auth/auth.decorators';
import { CancelEventDto, CreateEventDto, CreateEventResponseDto, EventDto, EventPlayersDto, EventsQueryDto, EventsResponseDto, RosterDto, UpdateEventDto } from './events.dto';
import { EventsService } from './events.service';

class StopSeriesDto extends createZodDto(z.object({ cancelled: z.number().int().describe('Отменено будущих событий без записей') })) {}

const isOrganizer = (org: OrgContext) => roleAtLeast(org.role, 'organizer');

@ApiTags('events')
@Controller()
export class EventsController {
  constructor(private readonly events: EventsService) {}

  /** Список и календарь. Игроки видят расписание без черновиков, со своей записью. */
  @Get('orgs/:id/events')
  @OrgRole('guest')
  @ApiOkResponse({ type: EventsResponseDto })
  list(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Query() q: EventsQueryDto): Promise<EventsResponseDto> {
    return this.events.list(org.orgId, q, { userId: u.id, organizer: isOrganizer(org) });
  }

  /** Разовое событие или серия (repeat): серия создаёт события на 8 недель вперёд. */
  @Post('orgs/:id/events')
  @OrgRole('organizer')
  @ApiCreatedResponse({ type: CreateEventResponseDto })
  async create(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: CreateEventDto): Promise<CreateEventResponseDto> {
    const r = await this.events.create(org.orgId, u.id, dto);
    return { event: await this.events.view(r.eventId, { userId: u.id, organizer: true }), seriesId: r.seriesId, created: r.created };
  }

  @Get('events/:id')
  @OrgRole('guest', 'event')
  @ApiOkResponse({ type: EventDto })
  get(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<EventDto> {
    return this.events.view(org.entityId!, { userId: u.id, organizer: isOrganizer(org) });
  }

  @Patch('events/:id')
  @OrgRole('organizer', 'event')
  @ApiOkResponse({ type: EventDto })
  async update(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: UpdateEventDto): Promise<EventDto> {
    await this.events.update(org.entityId!, u.id, dto);
    return this.events.view(org.entityId!, { userId: u.id, organizer: true });
  }

  @Post('events/:id/publish')
  @OrgRole('organizer', 'event')
  @ApiOkResponse({ type: EventDto })
  async publish(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<EventDto> {
    await this.events.setStatus(org.entityId!, u.id, 'open');
    return this.events.view(org.entityId!, { userId: u.id, organizer: true });
  }

  /** Закрыть запись вручную (места и очередь сохраняются). */
  @Post('events/:id/close')
  @OrgRole('organizer', 'event')
  @ApiOkResponse({ type: EventDto })
  async close(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<EventDto> {
    await this.events.setStatus(org.entityId!, u.id, 'closed');
    return this.events.view(org.entityId!, { userId: u.id, organizer: true });
  }

  @Post('events/:id/reopen')
  @OrgRole('organizer', 'event')
  @ApiOkResponse({ type: EventDto })
  async reopen(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<EventDto> {
    await this.events.setStatus(org.entityId!, u.id, 'open');
    return this.events.view(org.entityId!, { userId: u.id, organizer: true });
  }

  @Post('events/:id/cancel')
  @OrgRole('organizer', 'event')
  @ApiOkResponse({ type: EventDto })
  async cancel(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser, @Body() dto: CancelEventDto): Promise<EventDto> {
    await this.events.cancel(org.entityId!, u.id, dto.reason);
    return this.events.view(org.entityId!, { userId: u.id, organizer: true });
  }

  /** «Кто идёт» — основной состав для участников группы: короткое имя, фото, места. Без контактов и оплат. */
  @Get('events/:id/players')
  @OrgRole('player', 'event')
  @ApiOkResponse({ type: EventPlayersDto })
  players(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<EventPlayersDto> {
    return this.events.players(org.entityId!, u.id);
  }

  /** Состав, оплаты, лист ожидания, журнал. */
  @Get('events/:id/roster')
  @OrgRole('organizer', 'event')
  @ApiOkResponse({ type: RosterDto })
  roster(@CurrentOrg() org: OrgContext): Promise<RosterDto> {
    return this.events.roster(org.entityId!);
  }

  @Post('series/:id/stop')
  @OrgRole('organizer', 'series')
  @HttpCode(200)
  @ApiOkResponse({ type: StopSeriesDto })
  stop(@CurrentOrg() org: OrgContext, @CurrentUser() u: AuthUser): Promise<StopSeriesDto> {
    return this.events.stopSeries(org.entityId!, u.id);
  }
}
