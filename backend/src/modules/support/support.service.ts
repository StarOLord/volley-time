import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { type Context, InlineKeyboard } from 'grammy';
import type { Message } from 'grammy/types';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { SUPPORT_BOTS, supportMessages, supportThreads, type SupportAttachment, users } from '../../db/schema';
import { emit } from '../../shared/outbox';

type User = typeof users.$inferSelect;
export type SupportBot = (typeof SUPPORT_BOTS)[number];

/** Автоответ на первое сообщение новой (или решённой) переписки. */
export const SUPPORT_ACK = 'Передали ваш вопрос в поддержку — ответим здесь, обычно в течение дня.';
export const SUPPORT_PROMPT = 'Напишите вопрос одним или несколькими сообщениями — можно с фото или файлом. Ответим здесь же.';
/** Бот поддержки, /start: приветствие + подсказка. */
export const SUPPORT_HELLO = `Здравствуйте! Это поддержка Volley Time.\n\n${SUPPORT_PROMPT}`;
/** Основной бот, когда есть отдельный бот поддержки: сюда вопросы не принимаются. */
export const SUPPORT_MOVED = 'Здравствуйте. Этот чат только для уведомлений от Volley Time. Задать вопрос поддержке можно нажав на кнопку ниже';
export const SUPPORT_BUTTON = 'Поддержка';

/** Откуда открыли поддержку: /start support_<source>. Неизвестный код показывается как есть. */
export const SUPPORT_SOURCES: Record<string, string> = {
  site: 'сайт',
  login: 'вход',
  blocked: 'вход — доступ ограничен',
  players: 'страница для игроков',
  mini: 'Mini App',
};

/** Лимит сообщений пользователя в поддержку: больше — отбрасываются (спам). */
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;

/** Что в сообщении, кроме текста: вложение (файл в Telegram) или подпись для того, что файлом не является. */
export function attachmentOf(msg: Message): { attachment: SupportAttachment | null; placeholder: string | null } {
  const file = (kind: SupportAttachment['kind'], f: { file_id: string; file_size?: number; file_name?: string; mime_type?: string }) => ({
    attachment: { kind, fileId: f.file_id, name: f.file_name ?? null, mime: f.mime_type ?? null, size: f.file_size ?? null },
    placeholder: null,
  });
  if (msg.photo?.length) return file('photo', { ...msg.photo.at(-1)!, mime_type: 'image/jpeg' });
  if (msg.document) return file('document', msg.document);
  if (msg.video) return file('video', msg.video);
  if (msg.animation) return file('animation', msg.animation);
  if (msg.audio) return file('audio', msg.audio);
  if (msg.voice) return file('voice', msg.voice);
  if (msg.video_note) return file('video_note', msg.video_note);
  if (msg.sticker) return file('sticker', { ...msg.sticker, mime_type: msg.sticker.is_video ? 'video/webm' : msg.sticker.is_animated ? 'application/x-tgsticker' : 'image/webp' });
  if (msg.location) return { attachment: null, placeholder: `📍 Геопозиция: ${msg.location.latitude}, ${msg.location.longitude}` };
  if (msg.contact) return { attachment: null, placeholder: `👤 Контакт: ${[msg.contact.first_name, msg.contact.last_name].filter(Boolean).join(' ')} ${msg.contact.phone_number}` };
  if (msg.poll) return { attachment: null, placeholder: `📊 Опрос: ${msg.poll.question}` };
  return { attachment: null, placeholder: null };
}

/* Поддержка — входящая сторона: сообщение пользователя боту поддержки (или основному боту, если отдельного нет)
   → строка в support_messages его переписки. Отвечают из админки (SupportAdminService) через того бота,
   которому пользователь писал последним. Админам — уведомление, когда переписка начинает ждать ответа. */
@Injectable()
export class SupportService {
  private readonly log = new Logger('Support');
  /** Отметки времени последних сообщений пользователя — для лимита. Бот — один процесс на окружение. */
  private readonly recent = new Map<string, number[]>();
  /** Откуда пользователь открыл поддержку — пишется к его следующему сообщению. */
  private readonly pendingSource = new Map<string, string>();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  /** Есть отдельный бот поддержки — основной бот вопросы не принимает, а отправляет в него. */
  get separateBot() {
    return !!this.config.SUPPORT_BOT_TOKEN;
  }

  /** Подсказка, что писать: /start (бот поддержки), /start support[_<source>] и /help (основной без бота поддержки). */
  async prompt(ctx: Context, user: User, source?: string, text = SUPPORT_PROMPT) {
    if (source && /^[a-z_]{1,32}$/.test(source)) this.pendingSource.set(user.id, source);
    await ctx.reply(text);
  }

  /** Основной бот при отдельном боте поддержки: «этот чат только для уведомлений» + кнопка в бот поддержки. */
  async redirect(ctx: Context, source?: string, text = SUPPORT_MOVED) {
    const start = source && /^[a-z_]{1,32}$/.test(source) ? `?start=${source}` : '';
    await ctx.reply(text, { reply_markup: new InlineKeyboard().url(SUPPORT_BUTTON, `https://t.me/${this.config.SUPPORT_BOT_USERNAME}${start}`) });
  }

  /** Сообщение пользователя в личке бота `bot` → в его переписку. */
  async fromUser(ctx: Context, user: User, bot: SupportBot = 'main') {
    const msg = ctx.msg!;
    if (this.limited(user.id)) return;
    const { attachment, placeholder } = attachmentOf(msg);
    const text = msg.text ?? msg.caption ?? placeholder ?? '';
    // Служебное без содержимого (например, закреп) — мимо
    if (!text && !attachment) return;
    const source = this.pendingSource.get(user.id) ?? null;
    this.pendingSource.delete(user.id);

    const fresh = await this.db.transaction(async tx => {
      // Два сообщения подряд не должны создать две переписки
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`support:${user.id}`}))`);
      const now = new Date();
      const [prev] = await tx.select().from(supportThreads).where(eq(supportThreads.userId, user.id));
      const [thread] = await tx
        .insert(supportThreads)
        .values({ userId: user.id, status: 'new', bot, source, lastUserAt: now })
        .onConflictDoUpdate({
          target: supportThreads.userId,
          set: {
            // Решённое — снова новое; в работе — остаётся в работе (ждёт ответа по времени)
            status: sql`case when ${supportThreads.status} = 'resolved' then 'new' else ${supportThreads.status} end`,
            bot,
            source: source ?? sql`${supportThreads.source}`,
            lastUserAt: now,
            resolvedAt: sql`case when ${supportThreads.status} = 'resolved' then null else ${supportThreads.resolvedAt} end`,
            resolvedBy: sql`case when ${supportThreads.status} = 'resolved' then null else ${supportThreads.resolvedBy} end`,
          },
        })
        .returning();
      await tx.insert(supportMessages).values({ threadId: thread.id, kind: 'user', bot, text, attachment, source, tgMessageId: msg.message_id, createdAt: now });
      // Начала ждать ответа: новая переписка, решённая или та, где последним ответила поддержка
      const waiting = prev && prev.status !== 'resolved' && prev.lastUserAt && (!prev.lastReplyAt || prev.lastUserAt > prev.lastReplyAt);
      if (!waiting) await emit(tx, 'SupportWaiting', { threadId: thread.id, userId: user.id });
      return !prev || prev.status === 'resolved';
    });
    if (fresh) await ctx.reply(SUPPORT_ACK);
  }

  private limited(userId: string) {
    const now = Date.now();
    const list = (this.recent.get(userId) ?? []).filter(t => now - t < RATE_WINDOW_MS);
    list.push(now);
    this.recent.set(userId, list);
    if (list.length === RATE_LIMIT + 1) this.log.warn(`support rate limit: ${userId}`);
    return list.length > RATE_LIMIT;
  }
}
