import { Inject, Injectable, Logger } from '@nestjs/common';
import { Api, GrammyError, InlineKeyboard } from 'grammy';
import { CONFIG, type AppConfig } from '../../config/config';

export interface OutgoingMessage {
  chatId: number;
  text: string;
  buttons?: { text: string; callback?: string; url?: string; webApp?: string }[][];
}

export type SendResult = { ok: true; messageId: number } | { ok: false; blocked: boolean; error: string; retry: boolean };

/* Отправка в Telegram. Вызывается только воркером из очереди notifications-send (лимиты ~30 msg/s). */
@Injectable()
export class TelegramService {
  readonly api: Api;
  /** Бот поддержки (SUPPORT_BOT_TOKEN); нет токена — null, поддержка идёт через основного бота. */
  readonly supportApi: Api | null;
  private readonly log = new Logger('Telegram');

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {
    this.api = new Api(config.TELEGRAM_BOT_TOKEN);
    this.supportApi = config.SUPPORT_BOT_TOKEN ? new Api(config.SUPPORT_BOT_TOKEN) : null;
  }

  /** API нужного бота поддержки и адрес скачивания его файлов (file_id действует только у своего бота). */
  bot(which: 'main' | 'support') {
    const token = which === 'support' ? this.config.SUPPORT_BOT_TOKEN : this.config.TELEGRAM_BOT_TOKEN;
    const api = which === 'support' ? this.supportApi : this.api;
    return api ? { api, fileUrl: (path: string) => `https://api.telegram.org/file/bot${token}/${path}` } : null;
  }

  get dryRun() {
    return this.config.TELEGRAM_DRY_RUN;
  }

  keyboard(buttons: OutgoingMessage['buttons']) {
    if (!buttons?.length) return undefined;
    const kb = new InlineKeyboard();
    buttons.forEach((row, i) => {
      if (i) kb.row();
      row.forEach(b => {
        if (b.callback) kb.text(b.text, b.callback);
        else if (b.webApp) kb.webApp(b.text, b.webApp);
        else if (b.url) kb.url(b.text, b.url);
      });
    });
    return kb;
  }

  async send(msg: OutgoingMessage): Promise<SendResult> {
    if (this.dryRun) {
      this.log.debug(`[dry-run] → ${msg.chatId}: ${msg.text}`);
      return { ok: true, messageId: 0 };
    }
    try {
      const res = await this.api.sendMessage(msg.chatId, msg.text, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: this.keyboard(msg.buttons),
      });
      return { ok: true, messageId: res.message_id };
    } catch (e) {
      if (e instanceof GrammyError) {
        const blocked = e.error_code === 403;
        // 429 и 5xx — повторить через очередь; 400/403 — бессмысленно
        return { ok: false, blocked, error: e.description, retry: e.error_code === 429 || e.error_code >= 500 };
      }
      return { ok: false, blocked: false, error: String(e), retry: true };
    }
  }
}
