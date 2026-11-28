import 'reflect-metadata';
import { Logger as NestLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import Fastify from 'fastify';
import { webhookCallback } from 'grammy';
import { Logger } from 'nestjs-pino';
import { BotAppModule } from './app.module';
import { loadConfig } from './config/config';
import { BotService } from './modules/bot/bot.service';
import { SupportBotService } from './modules/bot/support-bot.service';
import { initSentry } from './shared/sentry';

/* Бот: webhook (staging/prod, TELEGRAM_WEBHOOK_URL) или long polling (локально). Рядом — бот поддержки
   (SUPPORT_BOT_TOKEN): webhook на /telegram/support-webhook того же хоста, тот же секрет. */
async function main() {
  const config = loadConfig();
  initSentry(config, 'bot');
  const app = await NestFactory.createApplicationContext(BotAppModule.forRoot(config), { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  const log = new NestLogger('Bot');
  const { bot } = app.get(BotService);
  const support = app.get(SupportBotService).bot;

  await bot.api
    .setMyCommands([
      { command: 'start', description: 'Открыть приложение' },
      { command: 'help', description: 'Написать в поддержку' },
    ])
    .catch(e => log.warn(`setMyCommands: ${e}`));
  await bot.api
    .setChatMenuButton({ menu_button: { type: 'web_app', text: 'Открыть', web_app: { url: `${config.APP_URL}/mini` } } })
    .catch(e => log.warn(`setChatMenuButton: ${e}`));

  if (support) {
    await support.api
      .setMyCommands([{ command: 'start', description: 'Написать в поддержку' }])
      .catch(e => log.warn(`support setMyCommands: ${e}`));
  }

  if (config.TELEGRAM_WEBHOOK_URL) {
    const server = Fastify();
    server.get('/health', async () => ({ status: 'ok' }));
    server.post('/telegram/webhook', webhookCallback(bot, 'fastify', { secretToken: config.TELEGRAM_WEBHOOK_SECRET }));
    if (support) server.post('/telegram/support-webhook', webhookCallback(support, 'fastify', { secretToken: config.TELEGRAM_WEBHOOK_SECRET }));
    await server.listen({ port: config.BOT_PORT, host: '0.0.0.0' });
    await bot.api.setWebhook(config.TELEGRAM_WEBHOOK_URL, { secret_token: config.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query', 'my_chat_member'] });
    log.log(`webhook → ${config.TELEGRAM_WEBHOOK_URL}`);
    if (support) {
      const url = new URL('/telegram/support-webhook', config.TELEGRAM_WEBHOOK_URL).toString();
      await support.api.setWebhook(url, { secret_token: config.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ['message'] });
      log.log(`support webhook → ${url}`);
    }
  } else {
    await bot.api.deleteWebhook();
    void bot.start({ allowed_updates: ['message', 'callback_query', 'my_chat_member'], onStart: me => log.log(`polling as @${me.username}`) });
    if (support) {
      await support.api.deleteWebhook();
      void support.start({ allowed_updates: ['message'], onStart: me => log.log(`support polling as @${me.username}`) });
    }
  }

  const shutdown = async () => {
    await support?.stop().catch(() => undefined);
    await bot.stop().catch(() => undefined);
    await app.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

void main();
