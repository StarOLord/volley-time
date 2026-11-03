import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor } from '@nestjs/common';
import { and, eq, lt, or } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { catchError, from, map, mergeMap, of, switchMap, throwError } from 'rxjs';
import { DB, type Db } from '../db/db';
import { idempotencyKeys } from '../db/schema';
import { Errors } from './errors';

const TTL_MS = 24 * 3600_000;
const MUTATIONS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** `status` резерва: запрос с этим ключом ещё выполняется. */
const IN_PROGRESS = 0;
/** Резерв старше этого — брошен (процесс упал посреди запроса), ключ можно занять заново. */
const STALE_MS = 2 * 60_000;
/** Сколько повтор ждёт завершения первого запроса, прежде чем ответить 409 idempotency_in_progress. */
const WAIT_MS = 5_000;
const POLL_MS = 50;

type Saved = typeof idempotencyKeys.$inferSelect;

/* Idempotency-Key для мутаций (двойной тап в Mini App): повтор с тем же ключом возвращает
   сохранённый ответ, а не выполняет действие второй раз. Ключ — в пределах пользователя.
   До обработчика ключ резервируется вставкой с `status = 0` (PK userId+key): из одновременных
   запросов выполняется один, остальные ждут его ответ опросом. Ошибка обработчика снимает резерв,
   чтобы повтор мог выполниться. */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(@Inject(DB) private readonly db: Db) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<FastifyRequest>();
    const reply = ctx.switchToHttp().getResponse<FastifyReply>();
    const key = req.headers['idempotency-key'];
    if (typeof key !== 'string' || !key || !req.user || !MUTATIONS.has(req.method)) return next.handle();
    if (key.length > 100) throw Errors.invalid('Idempotency-Key длиннее 100 символов');
    const userId = req.user.id;
    const method = req.method;
    const path = req.url.split('?')[0];
    const pk = and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, key));

    return from(this.acquire(userId, key, method, path)).pipe(
      switchMap(saved => {
        if (saved) {
          void reply.status(saved.status).header('Idempotent-Replayed', 'true');
          return of(saved.response ?? undefined);
        }
        // Ответ уходит только после сохранения: иначе повтор, пришедший сразу за ответом
        // (двойной тап), застанет резерв и будет ждать зря.
        return next.handle().pipe(
          mergeMap(body =>
            from(
              this.db
                .update(idempotencyKeys)
                .set({ status: reply.statusCode, response: body ?? null })
                .where(and(pk, eq(idempotencyKeys.status, IN_PROGRESS))),
            ).pipe(map(() => body)),
          ),
          catchError(err =>
            from(this.db.delete(idempotencyKeys).where(and(pk, eq(idempotencyKeys.status, IN_PROGRESS)))).pipe(
              mergeMap(() => throwError(() => err)),
            ),
          ),
        );
      }),
    );
  }

  /** Резервирует ключ (→ `null`: выполнять обработчик) или возвращает сохранённый ответ для повтора. */
  private async acquire(userId: string, key: string, method: string, path: string): Promise<Saved | null> {
    const now = Date.now();
    await this.db
      .delete(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.userId, userId),
          or(
            lt(idempotencyKeys.createdAt, new Date(now - TTL_MS)),
            and(eq(idempotencyKeys.status, IN_PROGRESS), lt(idempotencyKeys.createdAt, new Date(now - STALE_MS))),
          ),
        ),
      );

    const deadline = now + WAIT_MS;
    for (;;) {
      const [reserved] = await this.db
        .insert(idempotencyKeys)
        .values({ userId, key, method, path, status: IN_PROGRESS, response: null })
        .onConflictDoNothing()
        .returning({ key: idempotencyKeys.key });
      if (reserved) return null;

      const [saved] = await this.db
        .select()
        .from(idempotencyKeys)
        .where(and(eq(idempotencyKeys.userId, userId), eq(idempotencyKeys.key, key)));
      // Нет записи — первый запрос упал и снял резерв: пробуем занять ключ сами.
      if (!saved) continue;
      if (saved.method !== method || saved.path !== path) throw Errors.conflict('idempotency_mismatch', 'Ключ уже использован для другого запроса');
      if (saved.status !== IN_PROGRESS) return saved;
      if (Date.now() >= deadline) throw Errors.conflict('idempotency_in_progress', 'Запрос с этим ключом ещё выполняется — повторите позже');
      await new Promise(resolve => setTimeout(resolve, POLL_MS));
    }
  }
}
