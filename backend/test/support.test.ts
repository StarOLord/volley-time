import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import type { Bot } from 'grammy';
import type { Message, Update } from 'grammy/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BotAppModule } from '../src/app.module';
import { DB, type Db } from '../src/db/db';
import { notifications, supportMessages, supportThreads, users } from '../src/db/schema';
import { BotService } from '../src/modules/bot/bot.service';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { SupportBotService } from '../src/modules/bot/support-bot.service';
import { SUPPORT_ACK, SUPPORT_HELLO, SUPPORT_MOVED, SUPPORT_PROMPT } from '../src/modules/support/support.service';
import { TelegramService } from '../src/modules/telegram/telegram.service';
import { createTestApp, createTestWorker, dbOf, login, resetDb, testConfig, type Client } from './helpers';

/* Поддержка: пользователь пишет боту → переписка в БД → админ отвечает из админки (фейковый Telegram API). */

let botCtx: INestApplicationContext;
let bot: Bot;
let app: NestFastifyApplication;
let worker: INestApplicationContext;
let db: Db;
let sent: { method: string; payload: Record<string, unknown>; bot: string }[] = [];
/** Ошибка, которую вернёт следующий вызов метода: { sendMessage: [403, 'Forbidden: bot was blocked by the user'] }. */
let failOnce: Record<string, [number, string]> = {};
let updateId = 1;

function fakeApi(api: Bot['api'], tag = 'main') {
  api.config.use(async (_prev, method, payload) => {
    const p = payload as Record<string, unknown>;
    if (failOnce[method]) {
      const [error_code, description] = failOnce[method];
      delete failOnce[method];
      return { ok: false, error_code, description } as never;
    }
    sent.push({ method, payload: p, bot: tag });
    const base = { message_id: 77, date: 0, chat: { id: p.chat_id, type: 'private' } };
    if (method === 'sendPhoto') return { ok: true, result: { ...base, photo: [{ file_id: 'small', file_unique_id: 's', width: 90, height: 90 }, { file_id: 'agent-photo', file_unique_id: 'b', width: 800, height: 800, file_size: 4 }] } } as never;
    if (method === 'sendDocument') return { ok: true, result: { ...base, document: { file_id: 'agent-doc', file_unique_id: 'd', file_name: 'x.pdf', mime_type: 'application/pdf' } } } as never;
    if (method === 'getFile') return { ok: true, result: { file_id: p.file_id, file_unique_id: 'u', file_path: 'photos/file_1.jpg' } } as never;
    if (method === 'sendMessage') return { ok: true, result: { ...base, text: p.text } } as never;
    return { ok: true, result: true } as never;
  });
}

beforeAll(async () => {
  botCtx = await NestFactory.createApplicationContext(BotAppModule.forRoot(testConfig()), { logger: false });
  bot = botCtx.get(BotService).bot;
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Test', username: 'test_bot' } as Bot['botInfo'];
  fakeApi(bot.api);
  // Ответы из админки уходят в Telegram по-настоящему (не dry run) — в фейковый API
  app = await createTestApp({ TELEGRAM_DRY_RUN: 'false' });
  fakeApi(app.get(TelegramService).api as Bot['api']);
  worker = await createTestWorker();
  db = dbOf(app);
});
afterAll(async () => {
  await worker.close();
  await app.close();
  await botCtx.close();
});
beforeEach(async () => {
  sent = [];
  failOnce = {};
  await resetDb(db);
});

const now = () => Math.floor(Date.now() / 1000);

/** Сообщение пользователя в личку бота. */
async function dm(tgId: number, text: string, extra: Record<string, unknown> = {}) {
  const isCmd = text.startsWith('/');
  const message = {
    message_id: updateId,
    date: now(),
    chat: { id: tgId, type: 'private', first_name: 'x' },
    from: { id: tgId, is_bot: false, first_name: 'Оля', username: `u${tgId}` },
    ...(text ? { text } : {}),
    ...(isCmd ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } : {}),
    ...extra,
  } as Message;
  await bot.handleUpdate({ update_id: updateId++, message } as Update);
}

const calls = (method: string) => sent.filter(s => s.method === method).map(s => s.payload);
const repliesTo = (chatId: number) => calls('sendMessage').filter(p => p.chat_id === chatId).map(p => p.text as string);
const threadOf = async (tgId: number) => {
  const [row] = await db.select({ t: supportThreads }).from(supportThreads).innerJoin(users, eq(users.id, supportThreads.userId)).where(eq(users.tgId, tgId));
  return row?.t;
};

async function admin(on = app): Promise<Client> {
  const a = await login(on, 'Админ');
  await db.update(users).set({ isAdmin: true }).where(eq(users.id, a.userId));
  return a;
}

/** Уведомления «поддержка» у админа после прохода outbox. */
async function supportPings(adminId: string) {
  await worker.get(OutboxProcessor).tick();
  return (await db.select().from(notifications).where(eq(notifications.userId, adminId))).filter(n => n.template === 'support.waiting');
}

describe('поддержка: бот', () => {
  it('/start support — подсказка; первое сообщение — переписка «новое», автоответ, уведомление админам', async () => {
    const a = await admin();
    await dm(5001, '/start support_login');
    expect(repliesTo(5001)).toEqual([SUPPORT_PROMPT]);
    expect(await threadOf(5001)).toBeUndefined();

    await dm(5001, 'Не могу войти');
    const t = await threadOf(5001);
    expect(t).toMatchObject({ status: 'new', source: 'login' });
    expect(repliesTo(5001).pop()).toBe(SUPPORT_ACK);
    const pings = await supportPings(a.userId);
    expect(pings).toHaveLength(1);
    expect(pings[0]).toMatchObject({ params: { name: 'Оля', preview: 'Не могу войти' }, action: { kind: 'admin.support', threadId: t.id } });

    // Второе сообщение подряд — та же переписка, без автоответа и второго уведомления
    sent = [];
    await dm(5001, 'Совсем никак');
    expect(repliesTo(5001)).toEqual([]);
    expect(await supportPings(a.userId)).toHaveLength(1);
    expect(await db.$count(supportMessages, eq(supportMessages.threadId, t.id))).toBe(2);
  });

  it('два сообщения одновременно — одна переписка', async () => {
    await Promise.all([dm(5003, 'раз'), dm(5003, 'два')]);
    expect(await db.$count(supportThreads)).toBe(1);
    expect(await db.$count(supportMessages)).toBe(2);
  });

  it('фото с подписью и геопозиция сохраняются', async () => {
    await dm(5004, '', { photo: [{ file_id: 'p-small', file_unique_id: 'a', width: 90, height: 90 }, { file_id: 'p-big', file_unique_id: 'b', width: 900, height: 900, file_size: 1234 }], caption: 'Вот ошибка' });
    await dm(5004, '', { location: { latitude: 53.9, longitude: 27.56 } });
    const rows = await db.select().from(supportMessages).orderBy(supportMessages.createdAt);
    expect(rows[0]).toMatchObject({ kind: 'user', text: 'Вот ошибка', attachment: { kind: 'photo', fileId: 'p-big', size: 1234 } });
    expect(rows[1].text).toMatch(/Геопозиция: 53.9, 27.56/);
  });

  it('команды в личке не уходят в поддержку; заблокированный платформой — доходит', async () => {
    await dm(5010, '/whatever');
    expect(await db.$count(supportThreads)).toBe(0);

    await dm(5009, '/start');
    await db.update(users).set({ blockedAt: new Date() }).where(eq(users.tgId, 5009));
    sent = [];
    await dm(5009, '/start');
    expect(repliesTo(5009)[0]).toMatch(/напишите сюда, в этот чат/);
    await dm(5009, 'Почему меня заблокировали?');
    expect(await threadOf(5009)).toMatchObject({ status: 'new' });
  });
});

describe('поддержка: админка', () => {
  it('список и карточка: пользователь, группы, переписка; не админ — 403', async () => {
    const a = await admin();
    const player = await login(app, 'Петя');
    await dm(5101, '/start support_site');
    await dm(5101, 'Здравствуйте');

    expect((await player.get('/admin/support/threads')).status).toBe(403);
    const list = (await a.get('/admin/support/threads')).body;
    expect(list.counts).toEqual({ waiting: 1, new: 1, inProgress: 0, resolved: 0 });
    expect(list.items[0]).toMatchObject({ status: 'new', waiting: true, source: 'сайт', user: { name: 'Оля', tg: 'u5101' }, last: { kind: 'user', text: 'Здравствуйте' } });
    expect((await a.get('/admin/support/threads?q=u5101')).body.items).toHaveLength(1);
    expect((await a.get('/admin/support/threads?q=nobody')).body.items).toHaveLength(0);

    const card = (await a.get(`/admin/support/threads/${list.items[0].id}`)).body;
    expect(card.user).toMatchObject({ tgId: 5101, blockedAt: null, isAdmin: false });
    expect(card.groups).toEqual([]);
    expect(card.messages).toEqual([expect.objectContaining({ kind: 'user', text: 'Здравствуйте', source: 'сайт', author: null })]);
  });

  it('ответ уходит пользователю, обращение — «в работе»; заметка — не уходит; снова пишет — ждёт ответа и уведомление', async () => {
    const a = await admin();
    await dm(5102, 'Вопрос');
    const t = await threadOf(5102);
    await supportPings(a.userId);
    sent = [];

    const note = await a.post(`/admin/support/threads/${t.id}/messages`, { text: 'проверить платёж', note: true });
    expect(note.body).toMatchObject({ kind: 'note', author: { name: 'Админ' } });
    expect(calls('sendMessage')).toHaveLength(0);

    const r = await a.post(`/admin/support/threads/${t.id}/messages`, { text: 'Проверили, всё ок' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ kind: 'agent', text: 'Проверили, всё ок', error: null });
    expect(calls('sendMessage')).toEqual([expect.objectContaining({ chat_id: 5102, text: 'Проверили, всё ок' })]);
    expect(await threadOf(5102)).toMatchObject({ status: 'in_progress' });
    expect((await a.get('/admin/support/threads')).body.items[0].waiting).toBe(false);

    sent = [];
    await dm(5102, 'Спасибо, а ещё…');
    expect(repliesTo(5102)).toEqual([]);
    expect((await a.get('/admin/support/threads')).body.items[0]).toMatchObject({ status: 'in_progress', waiting: true });
    expect(await supportPings(a.userId)).toHaveLength(2);
  });

  it('«решено»; новое сообщение пользователя возвращает в «новое» с автоответом', async () => {
    const a = await admin();
    await dm(5103, 'Вопрос');
    const t = await threadOf(5103);
    await a.post(`/admin/support/threads/${t.id}/status`, { status: 'resolved' });
    expect(await threadOf(5103)).toMatchObject({ status: 'resolved', resolvedBy: a.userId });
    expect((await a.get('/admin/support/threads')).body.items).toHaveLength(0);
    expect((await a.get('/admin/support/threads?status=resolved')).body.items).toHaveLength(1);

    sent = [];
    await dm(5103, 'Опять не работает');
    expect(await threadOf(5103)).toMatchObject({ status: 'new', resolvedBy: null });
    expect(repliesTo(5103)).toEqual([SUPPORT_ACK]);
  });

  it('пользователь заблокировал бота — ответ сохранён с ошибкой, отметка у пользователя', async () => {
    const a = await admin();
    await dm(5104, 'Вопрос');
    const t = await threadOf(5104);
    failOnce = { sendMessage: [403, 'Forbidden: bot was blocked by the user'] };
    const r = await a.post(`/admin/support/threads/${t.id}/messages`, { text: 'Ответ' });
    expect(r.body.error).toBe('Пользователь заблокировал бота');
    expect(await threadOf(5104)).toMatchObject({ status: 'new', lastReplyAt: null });
    const [u] = await db.select().from(users).where(eq(users.tgId, 5104));
    expect(u.botBlockedAt).not.toBeNull();
  });

  it('ответ с файлом: картинка — фото, PDF — документ; файл открывается через API', async () => {
    const a = await admin();
    await dm(5105, 'Пришлите инструкцию');
    const t = await threadOf(5105);
    const upload = (name: string, type: string, caption = '') =>
      app.inject({
        method: 'POST',
        url: `/api/v1/admin/support/threads/${t.id}/files?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}&caption=${encodeURIComponent(caption)}`,
        headers: { authorization: `Bearer ${a.token}`, 'content-type': 'application/octet-stream' },
        payload: Buffer.from('test'),
      });

    const photo = await upload('screen.png', 'image/png', 'Вот так');
    expect(photo.statusCode).toBe(201);
    expect(photo.json()).toMatchObject({ kind: 'agent', text: 'Вот так', attachment: { kind: 'photo', name: 'screen.png', mime: 'image/png' } });
    expect(calls('sendPhoto')).toEqual([expect.objectContaining({ chat_id: 5105, caption: 'Вот так' })]);
    const doc = await upload('guide.pdf', 'application/pdf');
    expect(doc.json()).toMatchObject({ attachment: { kind: 'document', name: 'guide.pdf' } });
    expect(calls('sendDocument')).toHaveLength(1);

    const [saved] = await db.select().from(supportMessages).where(eq(supportMessages.id, photo.json().id));
    expect(saved.attachment?.fileId).toBe('agent-photo');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(Buffer.from('PNG'), { status: 200 }));
    const file = await app.inject({ method: 'GET', url: `/api/v1/admin/support/messages/${photo.json().id}/file`, headers: { authorization: `Bearer ${a.token}` } });
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.body).toBe('PNG');
    expect(String(fetchSpy.mock.calls[0][0])).toMatch(/\/file\/bot.+\/photos\/file_1\.jpg$/);
    fetchSpy.mockRestore();
  });
});

/* ---------- Отдельный бот поддержки (SUPPORT_BOT_TOKEN) ---------- */

describe('поддержка: отдельный бот', () => {
  const SUPPORT_TOKEN = '654321:support-token';
  let ctx2: INestApplicationContext;
  let main2: Bot;
  let help: Bot;
  let app2: NestFastifyApplication;

  beforeAll(async () => {
    ctx2 = await NestFactory.createApplicationContext(BotAppModule.forRoot(testConfig({ SUPPORT_BOT_TOKEN: SUPPORT_TOKEN })), { logger: false });
    main2 = ctx2.get(BotService).bot;
    help = ctx2.get(SupportBotService).bot!;
    for (const [b, tag] of [[main2, 'main'], [help, 'support']] as const) {
      b.botInfo = { id: 2, is_bot: true, first_name: 'Test', username: `${tag}_bot` } as Bot['botInfo'];
      fakeApi(b.api, tag);
    }
    app2 = await createTestApp({ TELEGRAM_DRY_RUN: 'false', SUPPORT_BOT_TOKEN: SUPPORT_TOKEN });
    const tg = app2.get(TelegramService);
    fakeApi(tg.api as Bot['api'], 'main');
    fakeApi(tg.supportApi as Bot['api'], 'support');
  });
  afterAll(async () => {
    await app2.close();
    await ctx2.close();
  });

  const to = (b: Bot) => (tgId: number, text: string) => {
    const isCmd = text.startsWith('/');
    const message = {
      message_id: updateId,
      date: now(),
      chat: { id: tgId, type: 'private', first_name: 'x' },
      from: { id: tgId, is_bot: false, first_name: 'Оля', username: `u${tgId}` },
      text,
      ...(isCmd ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } : {}),
    } as Message;
    return b.handleUpdate({ update_id: updateId++, message } as Update);
  };
  const sentBy = (bot: string, chatId: number) => sent.filter(s => s.bot === bot && s.method === 'sendMessage' && s.payload.chat_id === chatId).map(s => s.payload);

  it('основной бот: вопросы не принимает — текст и кнопка «Поддержка» в бот поддержки', async () => {
    await to(main2)(6001, 'Помогите');
    await to(main2)(6001, '/help');
    await to(main2)(6001, '/start support_login');
    const replies = sentBy('main', 6001);
    expect(replies.map(r => r.text)).toEqual([SUPPORT_MOVED, SUPPORT_MOVED, SUPPORT_MOVED]);
    const button = (r: Record<string, unknown>) => (r.reply_markup as { inline_keyboard: { text: string; url: string }[][] }).inline_keyboard[0][0];
    expect(button(replies[0])).toEqual({ text: 'Поддержка', url: 'https://t.me/volleytime_help_bot' });
    expect(button(replies[2]).url).toBe('https://t.me/volleytime_help_bot?start=login');
    expect(await db.$count(supportThreads)).toBe(0);
  });

  it('бот поддержки: /start <source> — приветствие; вопрос — в админку, ответ — через бота поддержки', async () => {
    const a = await admin(app2);
    await to(help)(6002, '/start site');
    expect(sentBy('support', 6002).map(r => r.text)).toEqual([SUPPORT_HELLO]);
    await to(help)(6002, 'Как создать группу?');
    expect(sentBy('support', 6002).pop()!.text).toBe(SUPPORT_ACK);
    const t = await threadOf(6002);
    expect(t).toMatchObject({ bot: 'support', source: 'site', status: 'new' });

    sent = [];
    const r = await a.post(`/admin/support/threads/${t.id}/messages`, { text: 'Кабинет → Новая организация' });
    expect(r.body.error).toBeNull();
    expect(sentBy('support', 6002).map(x => x.text)).toEqual(['Кабинет → Новая организация']);
    expect(sentBy('main', 6002)).toEqual([]);
    expect((await a.get(`/admin/support/threads/${t.id}`)).body).toMatchObject({ bot: 'support' });
  });

  it('старая переписка в основном боте: ответ — туда же; написал в бот поддержки — переписка переходит туда', async () => {
    const a = await admin(app2);
    await dm(6003, 'Вопрос по старинке');
    const t = await threadOf(6003);
    expect(t.bot).toBe('main');
    sent = [];
    await a.post(`/admin/support/threads/${t.id}/messages`, { text: 'Ответ' });
    expect(sentBy('main', 6003)).toHaveLength(1);

    await to(help)(6003, 'Продолжу тут');
    expect((await threadOf(6003)).bot).toBe('support');
    sent = [];
    await a.post(`/admin/support/threads/${t.id}/messages`, { text: 'Ок' });
    expect(sentBy('support', 6003)).toHaveLength(1);
  });

  it('пользователь остановил бота поддержки — ошибка в ответе, отметка основного бота не трогается', async () => {
    const a = await admin(app2);
    await to(help)(6004, 'Вопрос');
    const t = await threadOf(6004);
    failOnce = { sendMessage: [403, 'Forbidden: bot was blocked by the user'] };
    const r = await a.post(`/admin/support/threads/${t.id}/messages`, { text: 'Ответ' });
    expect(r.body.error).toBe('Пользователь остановил бота поддержки');
    const [u] = await db.select().from(users).where(eq(users.tgId, 6004));
    expect(u.botBlockedAt).toBeNull();
  });
});
