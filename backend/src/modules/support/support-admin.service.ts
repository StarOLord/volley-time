import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { GrammyError, InputFile } from 'grammy';
import type { Api } from 'grammy';
import type { Message } from 'grammy/types';
import { DB, type Db } from '../../db/db';
import { memberships, organizations, SUPPORT_STATUSES, supportMessages, supportThreads, type SupportAttachment, users } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { TelegramService } from '../telegram/telegram.service';
import { attachmentOf, SUPPORT_SOURCES, type SupportBot } from './support.service';

export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
/** Фильтр списка: open — новые и в работе. */
export type SupportFilter = 'open' | SupportStatus | 'all';

/** Вложение ответа из админки: до 10 МБ (лимит прокси Next для тела запроса). */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
/** Фото Telegram сжимает и показывает превью; остальное — файлом. */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type UserRow = typeof users.$inferSelect;
type MessageRow = typeof supportMessages.$inferSelect;

const fullName = (u: { firstName: string; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(' ');
const iso = (d: Date | null) => d?.toISOString() ?? null;
const sourceLabel = (s: string | null) => (s ? (SUPPORT_SOURCES[s] ?? s) : null);
/** Ждёт ответа: не решено и последним писал пользователь. */
const waitingSql = sql<boolean>`(${supportThreads.status} <> 'resolved' and ${supportThreads.lastUserAt} is not null and (${supportThreads.lastReplyAt} is null or ${supportThreads.lastUserAt} > ${supportThreads.lastReplyAt}))`;

/* Поддержка — сторона админки: список обращений, карточка с перепиской, ответы и заметки.
   Ответ уходит пользователю от имени бота сразу (не через очередь): админ видит, доставлен ли он. */
@Injectable()
export class SupportAdminService {
  private readonly log = new Logger('SupportAdmin');

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly telegram: TelegramService,
  ) {}

  async list(q: { status: SupportFilter; q?: string; limit: number }) {
    const where: SQL[] = [];
    if (q.status === 'open') where.push(inArray(supportThreads.status, ['new', 'in_progress']));
    else if (q.status !== 'all') where.push(eq(supportThreads.status, q.status));
    if (q.q) {
      const like = `%${q.q.replace(/^@/, '')}%`;
      where.push(or(ilike(users.firstName, like), ilike(users.lastName, like), ilike(users.tgUsername, like))!);
    }
    const rows = await this.db
      .select({ t: supportThreads, u: users, waiting: waitingSql })
      .from(supportThreads)
      .innerJoin(users, eq(users.id, supportThreads.userId))
      .where(where.length ? and(...where) : undefined)
      // Ждущие ответа — сверху, дольше всех ждущий — первым; остальные — по последней активности
      .orderBy(desc(waitingSql), sql`case when ${waitingSql} then ${supportThreads.lastUserAt} end asc`, desc(sql`greatest(${supportThreads.lastUserAt}, ${supportThreads.lastReplyAt})`))
      .limit(q.limit);
    // Последнее сообщение переписки (без заметок) — превью в карточке списка
    const ids = rows.map(r => r.t.id);
    const lastRows = ids.length
      ? await this.db
          .selectDistinctOn([supportMessages.threadId], { threadId: supportMessages.threadId, kind: supportMessages.kind, text: supportMessages.text, attachment: supportMessages.attachment, createdAt: supportMessages.createdAt })
          .from(supportMessages)
          .where(and(inArray(supportMessages.threadId, ids), sql`${supportMessages.kind} <> 'note'`))
          .orderBy(supportMessages.threadId, desc(supportMessages.createdAt), desc(supportMessages.id))
      : [];
    const lastOf = new Map(lastRows.map(m => [m.threadId, m]));
    const [counts] = await this.db
      .select({
        waiting: sql<number>`count(*) filter (where ${waitingSql})::int`,
        new: sql<number>`count(*) filter (where ${supportThreads.status} = 'new')::int`,
        inProgress: sql<number>`count(*) filter (where ${supportThreads.status} = 'in_progress')::int`,
        resolved: sql<number>`count(*) filter (where ${supportThreads.status} = 'resolved')::int`,
      })
      .from(supportThreads);
    return {
      items: rows.map(({ t, u, waiting }) => {
        const last = lastOf.get(t.id);
        return {
          ...this.threadView(t, waiting),
          user: this.userBrief(u),
          last: last ? { kind: last.kind, text: last.text, attachment: last.attachment?.kind ?? null, createdAt: last.createdAt.toISOString() } : null,
        };
      }),
      counts,
    };
  }

  /** Карточка: пользователь, его группы и вся переписка. */
  async get(threadId: string) {
    const { t, u, waiting } = await this.thread(threadId);
    const groups = await this.db
      .select({ orgId: organizations.id, role: memberships.role, name: organizations.name, slug: organizations.slug, city: organizations.city, blockedAt: organizations.blockedAt })
      .from(memberships)
      .innerJoin(organizations, eq(organizations.id, memberships.orgId))
      .where(and(eq(memberships.userId, u.id), eq(memberships.status, 'active')))
      .orderBy(memberships.role, organizations.name);
    const msgs = await this.db
      .select({ m: supportMessages, author: { id: users.id, firstName: users.firstName, lastName: users.lastName } })
      .from(supportMessages)
      .leftJoin(users, eq(users.id, supportMessages.authorId))
      .where(eq(supportMessages.threadId, t.id))
      .orderBy(asc(supportMessages.createdAt), asc(supportMessages.id));
    return {
      ...this.threadView(t, waiting),
      resolvedAt: iso(t.resolvedAt),
      user: {
        ...this.userBrief(u),
        tgId: u.tgId,
        createdAt: u.createdAt.toISOString(),
        botBlockedAt: iso(u.botBlockedAt),
        blockedAt: iso(u.blockedAt),
        isAdmin: u.isAdmin,
      },
      groups: groups.map(g => ({ orgId: g.orgId, role: g.role, name: g.name, slug: g.slug, city: g.city, blocked: !!g.blockedAt })),
      messages: msgs.map(({ m, author }) => this.messageView(m, author)),
    };
  }

  /** Ответ пользователю (note — заметка для своих, пользователю не уходит). */
  async reply(threadId: string, adminId: string, text: string, note: boolean) {
    const { t, u } = await this.thread(threadId);
    if (note) return this.save(t.id, adminId, { kind: 'note', text });
    const res = await this.deliver(u, t.bot, api => api.sendMessage(u.tgId, text, { link_preview_options: { is_disabled: true } }));
    return this.save(t.id, adminId, { kind: 'agent', bot: t.bot, text, ...res });
  }

  /** Ответ с файлом: фото (JPEG / PNG / WebP) — фото, остальное — документом. */
  async replyFile(threadId: string, adminId: string, file: { body: Buffer; name: string; mime: string }, caption: string) {
    if (!file.body.length) throw Errors.invalid('Пустой файл');
    if (file.body.length > ATTACHMENT_MAX_BYTES) throw Errors.invalid('Файл больше 10 МБ');
    const { t, u } = await this.thread(threadId);
    const asPhoto = PHOTO_TYPES.includes(file.mime);
    const input = new InputFile(file.body, file.name);
    const opts = caption ? { caption } : {};
    let attachment: SupportAttachment = { kind: asPhoto ? 'photo' : 'document', fileId: '', name: file.name, mime: file.mime, size: file.body.length };
    const res = await this.deliver(u, t.bot, async api => {
      const sent: Message = asPhoto ? await api.sendPhoto(u.tgId, input, opts) : await api.sendDocument(u.tgId, input, opts);
      // file_id — от Telegram: им файл потом показывается в админке
      const got = attachmentOf(sent).attachment;
      if (got) attachment = { ...got, name: file.name, mime: asPhoto ? file.mime : (got.mime ?? file.mime) };
      return sent;
    });
    return this.save(t.id, adminId, { kind: 'agent', bot: t.bot, text: caption, attachment, ...res });
  }

  async setStatus(threadId: string, adminId: string, status: SupportStatus) {
    const { t } = await this.thread(threadId);
    if (t.status === status) return;
    const resolved = status === 'resolved';
    await this.db
      .update(supportThreads)
      .set({ status, resolvedAt: resolved ? new Date() : null, resolvedBy: resolved ? adminId : null })
      .where(eq(supportThreads.id, t.id));
  }

  /** Файл вложения — из Telegram через Bot API (getFile отдаёт файлы до 20 МБ). */
  async file(messageId: string) {
    const [m] = await this.db.select().from(supportMessages).where(eq(supportMessages.id, messageId));
    const a = m?.attachment;
    if (!a) throw Errors.notFound('Файл');
    if (!a.fileId) throw Errors.conflict('file_unavailable', 'Файл не сохранился в Telegram');
    if (a.size && a.size > 20 * 1024 * 1024) throw Errors.conflict('file_too_large', 'Файл больше 20 МБ — Telegram не отдаёт его боту');
    // file_id действует только у бота, через которого прошло сообщение
    const bot = this.telegram.bot(m.bot);
    if (!bot) throw Errors.conflict('file_unavailable', 'Бот поддержки не настроен — файл недоступен');
    let path: string | undefined;
    try {
      path = (await bot.api.getFile(a.fileId)).file_path;
    } catch (e) {
      this.log.warn(`getFile ${messageId}: ${String(e)}`);
    }
    if (!path) throw Errors.conflict('file_unavailable', 'Telegram не отдал файл');
    const res = await fetch(bot.fileUrl(path));
    if (!res.ok) throw Errors.conflict('file_unavailable', 'Telegram не отдал файл');
    const name = a.name ?? path.split('/').pop() ?? 'file';
    return { body: Buffer.from(await res.arrayBuffer()), contentType: a.mime ?? res.headers.get('content-type') ?? 'application/octet-stream', name };
  }

  /* ---------- внутреннее ---------- */

  private async thread(threadId: string) {
    const [row] = await this.db
      .select({ t: supportThreads, u: users, waiting: waitingSql })
      .from(supportThreads)
      .innerJoin(users, eq(users.id, supportThreads.userId))
      .where(eq(supportThreads.id, threadId));
    if (!row) throw Errors.notFound('Обращение');
    return row;
  }

  /** Отправка в Telegram через бота переписки: ошибка не роняет ответ — сообщение сохраняется с причиной недоставки.
      botBlockedAt пользователя — про основного бота (уведомления), бот поддержки его не трогает. */
  private async deliver(u: UserRow, which: SupportBot, send: (api: Api) => Promise<Message>): Promise<{ tgMessageId: number | null; error: string | null }> {
    if (this.telegram.dryRun) return { tgMessageId: null, error: null };
    const bot = this.telegram.bot(which);
    if (!bot) return { tgMessageId: null, error: 'Бот поддержки не настроен' };
    try {
      const sent = await send(bot.api);
      if (which === 'main' && u.botBlockedAt) await this.db.update(users).set({ botBlockedAt: null }).where(eq(users.id, u.id));
      return { tgMessageId: sent.message_id, error: null };
    } catch (e) {
      if (!(e instanceof GrammyError)) throw e;
      if (e.error_code === 403) {
        if (which === 'support') return { tgMessageId: null, error: 'Пользователь остановил бота поддержки' };
        await this.db.update(users).set({ botBlockedAt: new Date() }).where(eq(users.id, u.id));
        return { tgMessageId: null, error: 'Пользователь заблокировал бота' };
      }
      return { tgMessageId: null, error: e.description };
    }
  }

  private async save(threadId: string, adminId: string, m: Pick<MessageRow, 'kind' | 'text'> & Partial<Pick<MessageRow, 'bot' | 'attachment' | 'tgMessageId' | 'error'>>) {
    return this.db.transaction(async tx => {
      const now = new Date();
      const [row] = await tx.insert(supportMessages).values({ threadId, authorId: adminId, createdAt: now, ...m }).returning();
      // Доставленный ответ: обращение — в работе, ожидание ответа снято
      if (m.kind === 'agent' && !m.error) {
        await tx
          .update(supportThreads)
          .set({ lastReplyAt: now, status: 'in_progress', resolvedAt: null, resolvedBy: null })
          .where(eq(supportThreads.id, threadId));
      }
      const [author] = await tx.select({ id: users.id, firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, adminId));
      return this.messageView(row, author ?? null);
    });
  }

  private threadView(t: typeof supportThreads.$inferSelect, waiting: boolean) {
    return {
      id: t.id,
      status: t.status,
      waiting,
      bot: t.bot,
      source: sourceLabel(t.source),
      createdAt: t.createdAt.toISOString(),
      lastUserAt: iso(t.lastUserAt),
      lastReplyAt: iso(t.lastReplyAt),
    };
  }

  private userBrief(u: UserRow) {
    return { id: u.id, name: fullName(u), tg: u.tgUsername, photoUrl: u.photoUrl, blocked: !!u.blockedAt };
  }

  private messageView(m: MessageRow, author: { id: string; firstName: string; lastName: string | null } | null) {
    const a = m.attachment;
    return {
      id: m.id,
      kind: m.kind,
      text: m.text,
      attachment: a ? { kind: a.kind, name: a.name, mime: a.mime, size: a.size } : null,
      source: m.kind === 'user' ? sourceLabel(m.source) : null,
      error: m.error,
      createdAt: m.createdAt.toISOString(),
      author: author ? { id: author.id, name: fullName(author) } : null,
    };
  }
}
