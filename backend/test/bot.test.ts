import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { and, eq } from 'drizzle-orm';
import type { Bot } from 'grammy';
import type { Update } from 'grammy/types';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BotAppModule } from '../src/app.module';
import { notifications, users } from '../src/db/schema';
import { BookingsService } from '../src/modules/bookings/bookings.service';
import { BotService } from '../src/modules/bot/bot.service';
import { SchedulerService } from '../src/modules/scheduler/scheduler.service';
import { localDate } from '../src/shared/time';
import { signPayload } from '../src/shared/tokens';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { createTestApp, createTestWorker, dbOf, login, resetDb, testConfig, unlimited } from './helpers';

/* Обработчики бота на фейковом Telegram API: исходящие вызовы перехватываются трансформером. */

let app: NestFastifyApplication;
let worker: INestApplicationContext;
let botCtx: INestApplicationContext;
let bot: Bot;
let sent: { method: string; payload: Record<string, unknown> }[] = [];
let updateId = 1;

beforeAll(async () => {
  app = await createTestApp();
  worker = await createTestWorker();
  botCtx = await NestFactory.createApplicationContext(BotAppModule.forRoot(testConfig()), { logger: false });
  bot = botCtx.get(BotService).bot;
  bot.botInfo = { id: 1, is_bot: true, first_name: 'Test', username: 'test_bot' } as Bot['botInfo'];
  bot.api.config.use(async (_prev, method, payload) => {
    sent.push({ method, payload: payload as Record<string, unknown> });
    const result = method === 'sendMessage' ? { message_id: 1 } : method === 'getFile' ? { file_id: 'f', file_unique_id: 'u', file_path: 'photos/check.jpg' } : true;
    return { ok: true, result } as never;
  });
});
afterAll(async () => {
  await botCtx.close();
  await worker.close();
  await app.close();
});
beforeEach(async () => {
  sent = [];
  await resetDb(dbOf(app));
});

const from = (id: number, first_name: string) => ({ id, is_bot: false, first_name, username: `u${id}` });
const chat = (id: number) => ({ id, type: 'private' as const, first_name: 'x' });

async function start(tgId: number, name: string, payload = '') {
  const text = payload ? `/start ${payload}` : '/start';
  const update: Update = {
    update_id: updateId++,
    message: { message_id: 1, date: Math.floor(Date.now() / 1000), chat: chat(tgId), from: from(tgId, name), text, entities: [{ type: 'bot_command', offset: 0, length: 6 }] },
  };
  await bot.handleUpdate(update);
}

async function press(tgId: number, data: string) {
  await bot.handleUpdate({
    update_id: updateId++,
    callback_query: {
      id: String(updateId),
      chat_instance: '1',
      from: from(tgId, 'X'),
      data,
      message: { message_id: 5, date: 0, chat: chat(tgId), text: 'x' },
    },
  } as Update);
}

const replies = () => sent.filter(s => s.method === 'sendMessage').map(s => s.payload.text as string);

describe('бот', () => {
  it('/start без параметра — баннер с приветствием и кнопкой приложения; пользователь создан', async () => {
    await start(7001, 'Оля');
    const photo = sent.find(s => s.method === 'sendPhoto');
    expect(photo?.payload.caption).toMatch(/^Привет, Оля!/);
    expect(JSON.stringify(photo?.payload.reply_markup)).toContain('Открыть приложение');
    expect(replies()).toHaveLength(0);
    const [u] = await dbOf(app).select().from(users).where(eq(users.tgId, 7001));
    expect(u.tgUsername).toBe('u7001');
  });

  it('блокировка бота: kicked ставит botBlockedAt, разблокировка (member) и любое сообщение снимают', async () => {
    await start(7002, 'Ника');
    const flag = async () => (await dbOf(app).select({ b: users.botBlockedAt }).from(users).where(eq(users.tgId, 7002)))[0].b;
    const member = async (status: 'kicked' | 'member') =>
      bot.handleUpdate({
        update_id: updateId++,
        my_chat_member: {
          chat: chat(7002),
          from: from(7002, 'Ника'),
          date: 0,
          old_chat_member: { status: status === 'kicked' ? 'member' : 'kicked', user: { id: 1, is_bot: true, first_name: 'Test' } },
          new_chat_member: { status, user: { id: 1, is_bot: true, first_name: 'Test' }, ...(status === 'kicked' ? { until_date: 0 } : {}) },
        },
      } as Update);
    await member('kicked');
    expect(await flag()).not.toBeNull();
    await member('member');
    expect(await flag()).toBeNull();
    // Флаг поставил уведомитель (403), человек просто написал боту — снимается
    await dbOf(app).update(users).set({ botBlockedAt: new Date() }).where(eq(users.tgId, 7002));
    await start(7002, 'Ника');
    expect(await flag()).toBeNull();
  });

  it('join_<slug>: open — «Вы в группе», approval — «Заявка отправлена»; несуществующая — понятный ответ', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Бот Группа', city: 'Минск' })).body;
    await start(7002, 'Петя', `join_${org.slug}`);
    expect(replies().pop()).toBe('Вы в группе «Бот Группа»! Расписание и запись — в приложении.');

    await owner.patch(`/orgs/${org.id}/privacy`, { joinMode: 'approval' });
    await start(7003, 'Маша', `join_${org.slug}`);
    expect(replies().pop()).toMatch(/^Заявка в «Бот Группа» отправлена/);
    await start(7004, 'Кто', 'join_nope');
    expect(replies().pop()).toMatch(/не найдены/);
  });

  it('org_<code>: invite пускает без заявки', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Инвайт', city: 'Минск' })).body;
    await owner.patch(`/orgs/${org.id}/privacy`, { joinMode: 'approval' });
    const inv = (await owner.post(`/orgs/${org.id}/invites`)).body;
    await start(7005, 'Дима', `org_${inv.code}`);
    expect(replies().pop()).toMatch(/^Вы в группе «Инвайт»/);
  });

  it('кнопка «Принять заявку»: только адресат-организатор, подпись проверяется, заявка принимается', async () => {
    // Организатор входит через бота — тот же пользователь, что и в API
    await start(7100, 'Иван');
    const [ownerUser] = await dbOf(app).select().from(users).where(eq(users.tgId, 7100));
    const owner = await login(app, 'Иван2');
    const org = (await owner.post('/orgs', { name: 'Кнопки', city: 'Минск' })).body;
    await owner.patch(`/orgs/${org.id}/privacy`, { joinMode: 'approval' });
    const inv = (await owner.post(`/orgs/${org.id}/invites`)).body;
    await start(7100, 'Иван', `org_${inv.code}`);
    await owner.patch(`/orgs/${org.id}/members/${ownerUser.id}/role`, { role: 'organizer' });

    await start(7200, 'Полина', `join_${org.slug}`);
    await worker.get(OutboxProcessor).tick();
    const [n] = await dbOf(app).select().from(notifications).where(eq(notifications.userId, ownerUser.id));
    const approve = worker.get(NotificationsService).buttons(n.id, n.action)![0][0].callback!;

    sent = [];
    await press(7300, approve); // чужой
    expect(sent.find(s => s.method === 'answerCallbackQuery')?.payload.text).toBe('Это действие не для вас');
    await press(7100, approve.slice(0, -1) + (approve.endsWith('A') ? 'B' : 'A')); // подделка
    expect(sent.filter(s => s.method === 'answerCallbackQuery').pop()?.payload.text).toBe('Кнопка устарела');

    await press(7100, approve);
    expect(replies().pop()).toBe('Заявка принята ✓');
    const members = (await owner.get(`/orgs/${org.id}/members?tab=request`)).body;
    expect(members.counts.request).toBe(0);
    // Повторное нажатие — уже рассмотрено
    await press(7100, approve);
    expect(sent.filter(s => s.method === 'answerCallbackQuery').pop()?.payload.text).toBe('Заявки нет или она уже рассмотрена');
  });

  it('напоминание «Не смогу» → место уходит очереди → «Хочу войти» записывает', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Кнопки записи', city: 'Минск' })).body;
    await unlimited(app, org.id);
    const d = new Date(Date.now() + 23 * 3600_000);
    d.setUTCMinutes(0, 0, 0);
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    const ev = (await owner.post(`/orgs/${org.id}/events`, { title: 'Основа', date: localDate(d, 'Europe/Minsk'), time, durationMin: 120, capacity: 2, priceKop: 0, cancelCutoffMin: 60 })).body.event;

    await start(7400, 'Аня', `join_${org.slug}`);
    await start(7401, 'Боря', `join_${org.slug}`);
    const [anya] = await dbOf(app).select().from(users).where(eq(users.tgId, 7400));
    const [borya] = await dbOf(app).select().from(users).where(eq(users.tgId, 7401));
    const bookingsSvc = botCtx.get(BookingsService);
    await bookingsSvc.book(ev.id, anya.id, 2);
    await bookingsSvc.joinWaitlist(ev.id, borya.id, 1);

    await worker.get(SchedulerService).reminders(new Date(Date.now() + 21.5 * 3600_000));
    await worker.get(OutboxProcessor).tick();
    const button = async (userId: string, template: string, i: number) => {
      const [n] = await dbOf(app).select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.template, template)));
      return worker.get(NotificationsService).buttons(n.id, n.action)![0][i].callback!;
    };
    sent = [];
    await press(7400, await button(anya.id, 'event.reminder', 1));
    expect(replies().pop()).toBe('Запись отменена — место ушло следующему');

    await worker.get(OutboxProcessor).tick();
    await press(7401, await button(borya.id, 'waitlist.offered', 0));
    expect(replies().pop()).toBe('Вы в основном составе ✓');
    const view = (await owner.get(`/events/${ev.id}/roster`)).body;
    expect(view.bookings.filter((b: { status: string }) => b.status === 'active').map((b: { userId: string }) => b.userId)).toEqual([borya.id]);
  });

  it('кнопка «Подтвердить» платежа: только организатор, подтверждает и пишет в кассу', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Оплаты в боте', city: 'Минск' })).body;
    await unlimited(app, org.id);
    const d = new Date(Date.now() + 48 * 3600_000);
    d.setUTCMinutes(0, 0, 0);
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    const ev = (await owner.post(`/orgs/${org.id}/events`, { title: 'Основа', date: localDate(d, 'Europe/Minsk'), time, durationMin: 120, capacity: 10, priceKop: 1500 })).body.event;
    const p = await login(app, 'Петя');
    await p.post(`/clubs/${org.slug}/join`);
    const b = (await p.post(`/events/${ev.id}/bookings`, { seats: 1 })).body;
    const pay = (await p.post(`/bookings/${b.id}/payments`, { method: 'transfer' })).body;
    await worker.get(OutboxProcessor).tick();

    const [ownerRow] = await dbOf(app).select().from(users).where(eq(users.id, owner.userId));
    const [playerRow] = await dbOf(app).select().from(users).where(eq(users.id, p.userId));
    const [n] = await dbOf(app).select().from(notifications).where(and(eq(notifications.userId, owner.userId), eq(notifications.template, 'payment.pending')));
    const confirm = worker.get(NotificationsService).buttons(n.id, n.action)![0][0].callback!;
    sent = [];
    await press(playerRow.tgId, confirm);
    expect(sent.find(x => x.method === 'answerCallbackQuery')?.payload.text).toBe('Это действие не для вас');
    await press(ownerRow.tgId, confirm);
    expect(replies().pop()).toBe('Оплата подтверждена ✓ — в кассе');
    const ledger = (await owner.get(`/orgs/${org.id}/ledger`)).body;
    expect(ledger.items[0]).toMatchObject({ paymentId: pay.id, amountKop: 1500 });
  });

  it('чек ЕРИП в бот: одна запись с долгом — засчитан сразу; несколько — кнопка «за какую»; второй раз тот же чек не уходит', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('чек-из-банка'));
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: 'Чеки в боте', city: 'Минск' })).body;
    await unlimited(app, org.id);
    const link =
      'https://pay.raschet.by/?param=31517-2-131#00020101021132460010by.raschet01074440631101131517-2-13112021233440014by.epos.artpay03053151704012050110603131530393354031695802BY5914LLC%20Level%20Djim6005Gomel630466B5';
    await owner.patch(`/orgs/${org.id}/settings`, { erip: { link, account: '', path: '' }, paymentMethods: { cash: true, transfer: true, erip: true, card: false } });
    const ev = async (hours: number) => {
      const d = new Date(Date.now() + hours * 3600_000);
      d.setUTCMinutes(0, 0, 0);
      const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Minsk', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
      return (await owner.post(`/orgs/${org.id}/events`, { title: 'Основа', date: localDate(d, 'Europe/Minsk'), time, durationMin: 120, capacity: 10, priceKop: 1500 })).body.event;
    };
    const p = await login(app, 'Петя');
    await p.post(`/clubs/${org.slug}/join`);
    const [row] = await dbOf(app).select().from(users).where(eq(users.id, p.userId));
    const photo = () =>
      bot.handleUpdate({
        update_id: updateId++,
        message: { message_id: 2, date: 0, chat: chat(row.tgId), from: from(row.tgId, 'Петя'), photo: [{ file_id: 'f', file_unique_id: 'u', width: 600, height: 900, file_size: 1000 }] },
      } as Update);

    // Одна запись с долгом — чек уходит организатору без кнопок
    const b1 = (await p.post(`/events/${(await ev(48)).id}/bookings`, { seats: 1 })).body;
    await photo();
    expect(replies().pop()).toMatch(/^Чек принят ✓/);
    const mine = (await owner.get(`/orgs/${org.id}/payments`)).body.items;
    expect(mine).toEqual([expect.objectContaining({ bookingId: b1.id, method: 'erip', status: 'pending', hasReceipt: true })]);
    expect((await p.get('/me/receipts/bot')).body.receipt).toMatchObject({ usedAt: expect.any(String), bookingId: b1.id });

    // Две записи с долгом — бот спрашивает, за какую
    const b2 = (await p.post(`/events/${(await ev(72)).id}/bookings`, { seats: 1 })).body;
    const b3 = (await p.post(`/events/${(await ev(96)).id}/bookings`, { seats: 1 })).body;
    sent = [];
    await photo();
    const ask = sent.find(x => x.method === 'sendMessage')!;
    expect(ask.payload.text).toContain('За какую тренировку');
    expect(JSON.stringify(ask.payload.reply_markup)).toContain('15,00 Br');
    await press(row.tgId, signPayload(`r|${b3.id}`, testConfig().APP_SECRET));
    expect(replies().pop()).toMatch(/^Чек принят ✓ 15,00 Br/);
    // Тот же чек второй раз — нет
    await press(row.tgId, signPayload(`r|${b2.id}`, testConfig().APP_SECRET));
    const answers = sent.filter(x => x.method === 'answerCallbackQuery').map(x => x.payload.text);
    expect(answers.pop()).toBe('Этот чек уже отправлен организатору');
    const items = (await owner.get(`/orgs/${org.id}/payments`)).body.items.map((x: { bookingId: string }) => x.bookingId);
    expect(items.sort()).toEqual([b1.id, b3.id].sort());
    vi.restoreAllMocks();
  });
});
