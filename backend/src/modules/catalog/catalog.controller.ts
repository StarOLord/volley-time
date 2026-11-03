import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { Public } from '../auth/auth.decorators';
import { CatalogQueryDto, CatalogResponseDto, ClubPageDto } from './catalog.dto';
import { CatalogService } from './catalog.service';

@ApiTags('catalog')
@Controller('clubs')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ type: CatalogResponseDto })
  list(@Query() q: CatalogQueryDto): Promise<CatalogResponseDto> {
    return this.catalog.list(q);
  }

  /** Страница группы. С сессией — ещё и myStatus (тогда без публичного кэша). */
  @Public()
  @Get(':slug')
  @ApiOkResponse({ type: ClubPageDto })
  async page(@Param('slug') slug: string, @Req() req: FastifyRequest): Promise<ClubPageDto> {
    return this.catalog.page(slug, req.user?.id);
  }
}
