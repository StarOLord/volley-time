import { Controller, Get, Inject, Injectable, Module, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { DB, type Db, type Tx } from '../../db/db';
import { releases, type ReleaseNote } from '../../db/schema';
import { createZodDto } from '../../shared/dto';

/* «Что нового» — список изменений после выкаток в прод (кабинет организатора).
   Пишет CI после деплоя: scripts/changelog/generate.mjs собирает коммиты prevSha..sha, Claude пересказывает их
   человеческим языком, а `node dist/changelog.cli.js publish` в контейнере api сохраняет выкатку (changelog.cli.ts). */

export const ReleaseNoteSchema = z.object({
  kind: z.enum(['new', 'improved', 'fixed']),
  title: z.string().trim().min(1).max(200),
  text: z.string().trim().max(1000).optional(),
  points: z.array(z.string().trim().min(1).max(400)).max(10).optional(),
});

export const ReleaseInput = z.object({
  sha: z.string().trim().min(7).max(64),
  version: z.string().trim().regex(/^\d+\.\d+\.\d+$/).nullable().default(null),
  prevSha: z.string().trim().min(7).max(64).nullable().default(null),
  notes: z.array(ReleaseNoteSchema).min(1).max(40),
});

const ReleaseSchema = z.object({
  id: z.string().uuid(),
  publishedAt: z.string().datetime(),
  /** «0.2.0»; null — выкатка без номера. */
  version: z.string().nullable(),
  notes: z.array(ReleaseNoteSchema),
});
class ChangelogDto extends createZodDto(z.object({ items: z.array(ReleaseSchema) })) {}
class ChangelogQueryDto extends createZodDto(z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) })) {}

@Injectable()
export class ChangelogService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async list(limit: number) {
    const rows = await this.db.select().from(releases).orderBy(desc(releases.publishedAt)).limit(limit);
    return {
      items: rows.map(r => ({ id: r.id, publishedAt: r.publishedAt.toISOString(), version: r.version, notes: r.notes })),
    };
  }
}

/** Последняя выкатка (sha) — от неё CI берёт диапазон коммитов. */
export async function lastReleaseSha(db: Tx): Promise<string | null> {
  const [row] = await db.select({ sha: releases.sha }).from(releases).orderBy(desc(releases.publishedAt)).limit(1);
  return row?.sha ?? null;
}

/** Сохранить выкатку; повтор того же sha (перезапуск деплоя) ничего не меняет. */
export async function publishRelease(db: Tx, input: z.input<typeof ReleaseInput>) {
  const dto = ReleaseInput.parse(input);
  const notes: ReleaseNote[] = dto.notes;
  const [row] = await db
    .insert(releases)
    .values({ sha: dto.sha, version: dto.version, prevSha: dto.prevSha, notes })
    .onConflictDoNothing({ target: releases.sha })
    .returning({ id: releases.id });
  return { created: !!row };
}

@ApiTags('changelog')
@Controller('changelog')
export class ChangelogController {
  constructor(private readonly changelog: ChangelogService) {}

  /** Выкатки — новые сверху. Любой вошедший пользователь; кнопка — только в кабинете организатора. */
  @Get()
  @ApiOkResponse({ type: ChangelogDto })
  list(@Query() q: ChangelogQueryDto) {
    return this.changelog.list(q.limit);
  }
}

@Module({ controllers: [ChangelogController], providers: [ChangelogService] })
export class ChangelogModule {}
