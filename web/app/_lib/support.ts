/* Поддержка — отдельный бот @volleytime_help_bot (NEXT_PUBLIC_SUPPORT_BOT_USERNAME): t.me/<бот>?start=<source> →
   вопрос попадает в админку (раздел «Поддержка»), ответ приходит в тот же чат (backend/src/modules/support).
   Бот поддержки не задан (локально, staging без своего бота) — поддержка в основном боте: ?start=support_<source>.
   source — откуда открыли поддержку, показывается в обращении; коды — SUPPORT_SOURCES в support.service.ts. */

export type SupportSource = 'site' | 'login' | 'blocked' | 'players' | 'mini';

const SUPPORT_BOT = process.env.NEXT_PUBLIC_SUPPORT_BOT_USERNAME || '';
const MAIN_BOT = process.env.NEXT_PUBLIC_TG_BOT_USERNAME || 'volleytime_bot';

export const supportLink = (source: SupportSource = 'site') =>
  SUPPORT_BOT ? `https://t.me/${SUPPORT_BOT}?start=${source}` : `https://t.me/${MAIN_BOT}?start=support_${source}`;

/** Подпись ссылки на поддержку. */
export const SUPPORT_LABEL = 'Поддержка';
