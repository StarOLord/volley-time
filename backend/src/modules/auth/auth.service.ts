import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, sql } from 'drizzle-orm';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { sessions, users } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { verifyInitData, verifyWidget, type TelegramUser } from '../../shared/telegram-auth';
import { hashToken, newToken } from '../../shared/tokens';
import type { AuthUser } from './auth.decorators';

export const SESSION_COOKIE = 'vt_session';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Создать/обновить пользователя по данным Telegram. Один Telegram-аккаунт = один пользователь. */
  async upsertTelegramUser(tg: TelegramUser) {
    const [user] = await this.db
      .insert(users)
      .values({
        tgId: tg.id,
        tgUsername: tg.username ?? null,
        firstName: tg.first_name,
        lastName: tg.last_name ?? null,
        photoUrl: tg.photo_url ?? null,
        locale: tg.language_code?.slice(0, 2) || 'ru',
      })
      .onConflictDoUpdate({
        target: users.tgId,
        set: {
          tgUsername: tg.username ?? null,
          firstName: tg.first_name,
          lastName: tg.last_name ?? null,
          photoUrl: sql`coalesce(${tg.photo_url ?? null}, ${users.photoUrl})`,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async loginWebApp(initData: string, userAgent?: string) {
    const tg = verifyInitData(initData, this.config.TELEGRAM_BOT_TOKEN);
    if (!tg) throw Errors.unauthorized('Подпись Telegram не прошла проверку');
    const user = await this.upsertTelegramUser(tg);
    const ttl = this.config.WEBAPP_TOKEN_TTL_HOURS * 3600_000;
    return { user, ...(await this.createSession(user.id, 'bearer', ttl, userAgent)) };
  }

  async loginWidget(data: Record<string, string | number | undefined>, userAgent?: string) {
    const tg = verifyWidget(data, this.config.TELEGRAM_BOT_TOKEN);
    if (!tg) throw Errors.unauthorized('Подпись Telegram не прошла проверку');
    const user = await this.upsertTelegramUser(tg);
    const ttl = this.config.SESSION_TTL_DAYS * 86_400_000;
    return { user, ...(await this.createSession(user.id, 'cookie', ttl, userAgent)) };
  }

  /** Вход без Telegram для локальной разработки (AUTH_DEV_LOGIN, не production). */
  async loginDev(tg: TelegramUser, kind: 'cookie' | 'bearer') {
    if (!this.config.devLogin) throw Errors.notFound('Маршрут');
    // Существующий пользователь входит как есть: dev-вход не перезаписывает имя и ник (демо-данные сидов)
    const [existing] = await this.db.select().from(users).where(eq(users.tgId, tg.id));
    const user = existing ?? (await this.upsertTelegramUser(tg));
    return { user, ...(await this.createSession(user.id, kind, this.config.SESSION_TTL_DAYS * 86_400_000)) };
  }

  async createSession(userId: string, kind: 'cookie' | 'bearer', ttlMs: number, userAgent?: string) {
    const token = newToken();
    const expiresAt = new Date(Date.now() + ttlMs);
    await this.db.insert(sessions).values({ userId, tokenHash: hashToken(token), kind, expiresAt, userAgent: userAgent?.slice(0, 300) });
    return { token, expiresAt };
  }

  async resolve(token: string): Promise<AuthUser | null> {
    const [row] = await this.db
      .select({ sessionId: sessions.id, id: users.id, tgId: users.tgId, isAdmin: users.isAdmin, blockedAt: users.blockedAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);
    return row ?? null;
  }

  async logout(sessionId: string) {
    await this.db.delete(sessions).where(eq(sessions.id, sessionId));
  }
}
