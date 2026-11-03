/* Адреса и секреты E2E-стенда. Порты отличаются от рабочего стенда (web :3010, API :4000),
   чтобы прогон не мешал разработке. E2E_WEB_URL / E2E_API_URL — прогнать на уже запущенном стенде
   (тогда global-setup ничего не поднимает; на стенде должен быть AUTH_DEV_LOGIN=true и тот же бот-токен). */

export const E2E_WEB_PORT = 3197;
export const E2E_API_PORT = 4197;

export const WEB_URL = process.env.E2E_WEB_URL ?? `http://localhost:${E2E_WEB_PORT}`;
export const API_URL = process.env.E2E_API_URL ?? `http://localhost:${E2E_API_PORT}`;

/** Токен тестового бота: им API проверяет подпись initData, им же тесты её ставят. */
export const BOT_TOKEN = process.env.E2E_BOT_TOKEN ?? '123456789:e2e-test-token';

/** Владелец демо-организаций из сидов (backend/src/db/seed.ts → OWNER). */
export const OWNER_TG_ID = 100_000_001;
/** Демо-группа с событиями, кассой и вступлением по заявке. */
export const DEMO_SLUG = 'vt-minsk';
