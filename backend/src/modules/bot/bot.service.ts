import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNotNull } from 'drizzle-orm';
import { join } from 'node:path';
import { Bot, type Context, InputFile, InlineKeyboard } from 'grammy';
import type { Message } from 'grammy/types';
import { CONFIG, type AppConfig } from '../../config/config';
import { DB, type Db } from '../../db/db';
import { memberships, notifications, users } from '../../db/schema';
import { AppError } from '../../shared/errors';
import { formatMoney } from '../../shared/money';
import { signPayload, verifyPayload } from '../../shared/tokens';
import { roleAtLeast } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { BookingsService } from '../bookings/bookings.service';
import { MembersService } from '../members/members.service';
import { PaymentsService, RECEIPT_TYPES, type ReceiptType } from '../money/payments.service';
import { SupportService } from '../support/support.service';

/* Бот — тонкий слой (BACKEND_PLAN §5.15): разбирает /start, deep-links и нажатия кнопок
   и вызывает те же сервисы, что и API. Сообщения-уведомления шлёт воркер через очередь. */
@Injectable()
export class BotService {
  readonly bot: Bot;
  private readonly log = new Logger('Bot');
  /** file_id баннера после первой отправки: дальше Telegram берёт его у себя, файл не загружается заново. */
  private bannerId?: string;

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(DB) private readonly db: Db,
    private readonly auth: AuthService,
    private readonly members: MembersService,
    private readonly bookings: BookingsService,
    private readonly payments: PaymentsService,
    private readonly support: SupportService,
  ) {
    this.bot = new Bot(config.TELEGRAM_BOT_TOKEN);
    // Блокировка бота: Telegram присылает my_chat_member (kicked → заблокировал, member → разблокировал, нажал «Перезапустить»).
    // Любое сообщение или нажатие в личке — тоже знак, что бот доступен: флаг снимаем (раньше он не снимался никогда).
    this.bot.on('my_chat_member', async ctx => {
      if (ctx.chat.type !== 'private') return;
      await this.setBotBlocked(ctx.myChatMember.from.id, ctx.myChatMember.new_chat_member.status === 'kicked');
    });
    this.bot.use(async (ctx, next) => {
      if (ctx.chat?.type === 'private' && ctx.from && (ctx.message || ctx.callbackQuery)) await this.setBotBlocked(ctx.from.id, false);
      await next();
    });
    this.bot.command('start', ctx => this.start(ctx));
    this.bot.command('help', ctx => this.help(ctx));
    // Остальное в личке (не команды) — в поддержку; есть бот поддержки — кнопка в него.
    // Фото и PDF — чек об оплате ЕРИП («Поделиться» в приложении банка → Telegram → бот)
    this.bot.chatType('private').on('message', async ctx => {
      if (ctx.msg.text?.startsWith('/')) return;
      if (await this.receipt(ctx, ctx.msg)) return;
      if (this.support.separateBot) return this.support.redirect(ctx);
      await this.support.fromUser(ctx, await this.user(ctx));
    });
    this.bot.on('callback_query:data', ctx => this.callback(ctx));
    this.bot.catch(err => this.log.error(`update ${err.ctx.update.update_id}: ${String(err.error)}`));
  }

  private appUrl(slug?: string) {
    return `https://t.me/${this.config.TELEGRAM_BOT_USERNAME}/app${slug ? `?startapp=${slug}` : ''}`;
  }

  /** users.botBlockedAt: ставит уведомитель на ответ 403, снимает бот — по my_chat_member и любому сообщению в личке. */
  async setBotBlocked(tgId: number, blocked: boolean) {
    if (blocked) await this.db.update(users).set({ botBlockedAt: new Date() }).where(eq(users.tgId, tgId));
    else await this.db.update(users).set({ botBlockedAt: null }).where(and(eq(users.tgId, tgId), isNotNull(users.botBlockedAt)));
  }

  private async user(ctx: Context) {
    const from = ctx.from!;
    return this.auth.upsertTelegramUser({
      id: from.id,
      first_name: from.first_name,
      last_name: from.last_name,
      username: from.username,
      language_code: from.language_code,
    });
  }

  async start(ctx: Context) {
    if (!ctx.from || ctx.chat?.type !== 'private') return;
    const payload = (ctx.match as string | undefined)?.trim() ?? '';
    const user = await this.user(ctx);
    // Поддержка — и для заблокированных: им больше некуда написать
    if (payload === 'support' || payload.startsWith('support_')) {
      const source = payload.slice(8) || undefined;
      return this.support.separateBot ? this.support.redirect(ctx, source) : this.support.prompt(ctx, user, source);
    }
    if (user.blockedAt) {
      if (this.support.separateBot) return this.support.redirect(ctx, 'blocked', 'Доступ к сервису ограничен. Если это ошибка — напишите в поддержку.');
      return void (await ctx.reply('Доступ к сервису ограничен. Если это ошибка — напишите сюда, в этот чат: сообщение получит поддержка.'));
    }

    try {
      if (payload.startsWith('join_')) {
        const r = await this.members.joinBySlug(user.id, payload.slice(5), 'bot');
        return await this.replyJoin(ctx, r);
      }
      if (payload.startsWith('org_')) {
        const r = await this.members.joinByInvite(user.id, payload.slice(4));
        return await this.replyJoin(ctx, r);
      }
    } catch (e) {
      if (e instanceof AppError) {
        const text =
          e.code === 'blocked' ? 'Организатор ограничил вам доступ к этой группе.' : e.code === 'not_found' ? 'Группа или приглашение не найдены — проверьте ссылку.' : e.message;
        return void (await ctx.reply(text));
      }
      throw e;
    }

    await this.welcome(ctx, user.firstName);
  }

  /** Приветствие на /start без параметра: баннер с подписью и кнопкой приложения (тексты — deploy/telegram-bot/README.md). */
  private async welcome(ctx: Context, firstName: string) {
    const staging = this.config.DEPLOY_ENV === 'staging';
    const text = [
      ...(staging ? ['🧪 Тестовый бот (staging): данные ненастоящие, оплаты не проходят.', ''] : []),
      `Привет, ${firstName}! 👋`,
      '',
      `${this.config.BRAND_NAME} — запись на волейбол вашего клуба прямо в Telegram:`,
      '• расписание тренировок и игр;',
      '• запись и отмена в одно касание;',
      '• лист ожидания — напишем, когда освободится место;',
      '• оплата через ЕРИП.',
      '',
      'Откройте приложение и найдите свою группу — или перейдите по ссылке-приглашению от организатора.',
    ].join('\n');
    const reply_markup = new InlineKeyboard().url('Открыть приложение', this.appUrl());
    try {
      const photo = this.bannerId ?? new InputFile(join(__dirname, '../../../assets/bot', `banner-${staging ? 'staging' : 'prod'}.png`));
      const msg = await ctx.replyWithPhoto(photo, { caption: text, reply_markup });
      this.bannerId ??= msg?.photo?.at(-1)?.file_id;
    } catch (e) {
      // Баннер не ушёл (файл, сеть) — приветствие всё равно нужно
      this.log.warn(`баннер приветствия: ${String(e)}`);
      await ctx.reply(text, { reply_markup });
    }
  }

  /** /help — написать в поддержку (есть бот поддержки — кнопка в него). */
  async help(ctx: Context) {
    if (!ctx.from || ctx.chat?.type !== 'private') return;
    if (this.support.separateBot) return this.support.redirect(ctx);
    await this.support.prompt(ctx, await this.user(ctx));
  }

  private async replyJoin(ctx: Context, r: { status: 'active' | 'requested'; slug: string; name: string; already: boolean }) {
    if (r.status === 'active') {
      await ctx.reply(r.already ? `Вы уже в группе «${r.name}».` : `Вы в группе «${r.name}»! Расписание и запись — в приложении.`, {
        reply_markup: new InlineKeyboard().url('Открыть группу', this.appUrl(r.slug)),
      });
    } else {
      await ctx.reply(
        r.already ? `Заявка в «${r.name}» уже отправлена — ждём решения организатора.` : `Заявка в «${r.name}» отправлена. Напишем, когда организатор её рассмотрит.`,
      );
    }
  }

  /** Чек об оплате ЕРИП, присланный боту: фото или PDF до 10 МБ. Засчитывается сразу (26.11.2026): одна запись с
   *  долгом — чек уходит организатору без вопросов; несколько — кнопки «за какую»; ни одной — чек ждёт экран
   *  «Оплата через ЕРИП», который отправит его сам. Не чек (видео, голос, файл другого типа) — false: в поддержку. */
  private async receipt(ctx: Context, msg: Message): Promise<boolean> {
    const photo = msg.photo?.at(-1);
    const doc = msg.document;
    const type = (photo ? 'image/jpeg' : doc?.mime_type && doc.mime_type in RECEIPT_TYPES ? doc.mime_type : null) as ReceiptType | null;
    const file = photo ?? doc;
    if (!type || !file) return false;
    const user = await this.user(ctx);
    if (user.blockedAt) return false;
    // Основной бот — он же поддержка (отдельного нет): фото — чек, только если есть что оплатить через ЕРИП,
    // иначе это скриншот к вопросу
    const due = (await this.payments.eripDue(user.id)).slice(0, 5);
    if (!this.support.separateBot && !due.length) return false;
    if ((file.file_size ?? 0) > 10 * 1024 * 1024) {
      await ctx.reply('Файл больше 10 МБ — пришлите скриншот чека.');
      return true;
    }
    try {
      const { file_path } = await ctx.api.getFile(file.file_id);
      const res = await fetch(`https://api.telegram.org/file/bot${this.config.TELEGRAM_BOT_TOKEN}/${file_path}`);
      if (!res.ok) throw new Error(`скачивание ${res.status}`);
      await this.payments.saveBotReceipt(user.id, Buffer.from(await res.arrayBuffer()), type);
    } catch (e) {
      this.log.warn(`чек от ${ctx.from?.id}: ${String(e)}`);
      await ctx.reply('Не удалось сохранить чек — пришлите его ещё раз.');
      return true;
    }

    // Одна запись с долгом — чек засчитывается сразу, без «Отправить чек» (решение 26.11.2026)
    if (due.length === 1) {
      try {
        const r = await this.payments.botReceipt(user.id);
        const p = await this.payments.payBooking(due[0].bookingId, { id: user.id, organizer: false }, 'erip', false, r!.receiptKey);
        await ctx.reply(['Чек принят ✓', '', `${due[0].label.replace(/ · [^·]+$/, '')} · ${formatMoney(p.amountKop)}`, 'Отправили организатору — он проверит и подтвердит оплату.'].join('\n'));
        return true;
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        this.log.warn(`чек от ${ctx.from?.id}: ${e.message}`);
      }
    }
    if (due.length > 1) {
      const kb = new InlineKeyboard();
      due.forEach(d => kb.text(d.label, signPayload(`r|${d.bookingId}`, this.config.APP_SECRET)).row());
      await ctx.reply(['Чек получен ✓', '', 'За какую тренировку этот чек? Нажмите — отправим организатору.'].join('\n'), { reply_markup: kb });
      return true;
    }
    // Записей с долгом нет (абонемент, оплата уже отмечена): чек ждёт экран оплаты в приложении
    await ctx.reply(['Чек получен ✓', '', 'Вернитесь на экран «Оплата через ЕРИП» в приложении — чек отправится организатору сам.'].join('\n'), {
      reply_markup: new InlineKeyboard().url('Открыть приложение', this.appUrl()),
    });
    return true;
  }

  /** Кнопка «за эту тренировку» под чеком: последний чек из бота уходит в оплату записи. */
  private async sendReceipt(ctx: Context, userId: string, bookingId: string) {
    const r = await this.payments.botReceipt(userId);
    if (!r || r.usedAt) {
      await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
      return void (await ctx.answerCallbackQuery({ text: r ? 'Этот чек уже отправлен организатору' : 'Чек устарел — пришлите его ещё раз', show_alert: true }));
    }
    const p = await this.payments.payBooking(bookingId, { id: userId, organizer: false }, 'erip', false, r.receiptKey);
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
    await ctx.reply(`Чек принят ✓ ${formatMoney(p.amountKop)} — отправили организатору, он проверит и подтвердит оплату.`);
    await ctx.answerCallbackQuery();
  }

  /** Действие выполнено: убрать кнопки, ответить, пометить уведомление прочитанным. */
  private async done(ctx: Context, notificationId: string, text: string) {
    await this.db.update(notifications).set({ readAt: new Date() }).where(eq(notifications.id, notificationId));
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
    await ctx.reply(text);
    await ctx.answerCallbackQuery();
  }

  /** Inline-кнопки уведомлений: «a|<notificationId>|<op>» с подписью. */
  async callback(ctx: Context) {
    const data = verifyPayload(ctx.callbackQuery!.data!, this.config.APP_SECRET);
    if (!data) return void (await ctx.answerCallbackQuery({ text: 'Кнопка устарела' }));
    const [kind, notificationId, op] = data.split('|');
    if (kind !== 'a' && kind !== 'r') return void (await ctx.answerCallbackQuery());

    const user = await this.user(ctx);
    if (user.blockedAt) return void (await ctx.answerCallbackQuery({ text: 'Доступ ограничен' }));
    if (kind === 'r') {
      try {
        return await this.sendReceipt(ctx, user.id, notificationId);
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
        return void (await ctx.answerCallbackQuery({ text: e.message, show_alert: true }));
      }
    }
    const [n] = await this.db.select().from(notifications).where(eq(notifications.id, notificationId));
    // Кнопку нажал не адресат (пересланное сообщение)
    if (!n || n.userId !== user.id) return void (await ctx.answerCallbackQuery({ text: 'Это действие не для вас' }));

    try {
      if (n.action?.kind === 'member.request' && (op === 'approve' || op === 'decline')) {
        const { orgId, userId } = n.action as unknown as { orgId: string; userId: string };
        const [m] = await this.db
          .select({ role: memberships.role, status: memberships.status })
          .from(memberships)
          .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, user.id)));
        if (!m || m.status !== 'active' || !roleAtLeast(m.role, 'organizer')) {
          return void (await ctx.answerCallbackQuery({ text: 'Недостаточно прав' }));
        }
        if (op === 'approve') await this.members.approve(orgId, { id: user.id, role: m.role }, userId);
        else await this.members.decline(orgId, { id: user.id, role: m.role }, userId);
        await this.db.update(notifications).set({ readAt: new Date() }).where(eq(notifications.id, n.id));
        await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
        await ctx.reply(op === 'approve' ? 'Заявка принята ✓' : 'Заявка отклонена');
        return void (await ctx.answerCallbackQuery());
      }
      if (n.action?.kind === 'booking.reminder' && (op === 'confirm' || op === 'cancel')) {
        const bookingId = String(n.action.bookingId);
        if (op === 'confirm') await this.bookings.confirm(bookingId, user.id);
        else await this.bookings.cancel(bookingId, { id: user.id, organizer: false });
        await this.done(ctx, n.id, op === 'confirm' ? 'Отлично, ждём вас ✓' : 'Запись отменена — место ушло следующему');
        return;
      }
      if (n.action?.kind === 'waitlist.offer' && (op === 'accept' || op === 'pass')) {
        const entryId = String(n.action.entryId);
        if (op === 'accept') await this.bookings.acceptOffer(entryId, user.id);
        else await this.bookings.leaveWaitlist(entryId, { id: user.id, organizer: false });
        await this.done(ctx, n.id, op === 'accept' ? 'Вы в основном составе ✓' : 'Хорошо, место ушло следующему');
        return;
      }
      if (n.action?.kind === 'payment.pending' && (op === 'confirm' || op === 'reject')) {
        // Подтверждает только организатор этой группы (уведомление адресовано ему, но роль могла смениться)
        const [m] = await this.db
          .select({ role: memberships.role, status: memberships.status })
          .from(memberships)
          .where(and(eq(memberships.orgId, n.orgId!), eq(memberships.userId, user.id)));
        if (!m || m.status !== 'active' || !roleAtLeast(m.role, 'organizer')) return void (await ctx.answerCallbackQuery({ text: 'Недостаточно прав' }));
        const paymentId = String(n.action.paymentId);
        if (op === 'confirm') await this.payments.confirm(paymentId, user.id);
        else await this.payments.reject(paymentId, user.id, null);
        await this.done(ctx, n.id, op === 'confirm' ? 'Оплата подтверждена ✓ — в кассе' : 'Оплата отклонена');
        return;
      }
      await ctx.answerCallbackQuery();
    } catch (e) {
      if (e instanceof AppError) {
        await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => undefined);
        return void (await ctx.answerCallbackQuery({ text: e.message }));
      }
      throw e;
    }
  }
}
