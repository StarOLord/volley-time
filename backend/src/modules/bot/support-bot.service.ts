import { Inject, Injectable, Logger } from '@nestjs/common';
import { Bot, type Context } from 'grammy';
import { CONFIG, type AppConfig } from '../../config/config';
import { AuthService } from '../auth/auth.service';
import { SUPPORT_HELLO, SupportService } from '../support/support.service';

/* Бот поддержки (SUPPORT_BOT_TOKEN, @volleytime_help_bot): пользователь пишет вопрос — он попадает в админку
   (раздел «Поддержка»), ответы приходят сюда же. Работает в процессе бота рядом с основным; нет токена — null. */
@Injectable()
export class SupportBotService {
  readonly bot: Bot | null;
  private readonly log = new Logger('SupportBot');

  constructor(
    @Inject(CONFIG) config: AppConfig,
    private readonly auth: AuthService,
    private readonly support: SupportService,
  ) {
    this.bot = config.SUPPORT_BOT_TOKEN ? new Bot(config.SUPPORT_BOT_TOKEN) : null;
    if (!this.bot) return;
    const dm = this.bot.chatType('private');
    // /start <source> — откуда открыли поддержку (ссылки сайта: t.me/<бот>?start=site)
    dm.command('start', async ctx => this.support.prompt(ctx, await this.user(ctx), (ctx.match as string | undefined)?.trim() || undefined, SUPPORT_HELLO));
    dm.command('help', async ctx => this.support.prompt(ctx, await this.user(ctx)));
    dm.on('message', async ctx => {
      if (ctx.msg.text?.startsWith('/')) return;
      await this.support.fromUser(ctx, await this.user(ctx), 'support');
    });
    this.bot.catch(err => this.log.error(`update ${err.ctx.update.update_id}: ${String(err.error)}`));
  }

  private user(ctx: Context) {
    const from = ctx.from!;
    return this.auth.upsertTelegramUser({
      id: from.id,
      first_name: from.first_name,
      last_name: from.last_name,
      username: from.username,
      language_code: from.language_code,
    });
  }
}
