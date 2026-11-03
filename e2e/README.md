# E2E (Playwright)

Сквозные сценарии из BACKEND_PLAN §9: вход, вступление в группу, запись на игру, оплата переводом, касса.

```bash
npm run e2e                     # поднять стенд, прогнать, погасить
E2E_VERBOSE=1 npm run e2e       # с логами api / worker / web
npm --workspace @volley/e2e run report   # HTML-отчёт после падения (в CI)
```

Нужен Docker (Postgres и Redis — Testcontainers) и Chromium Playwright (`npx playwright install chromium`).

## Как устроен стенд

`global-setup.ts` поднимает отдельный стенд, рабочий (:3010 / :4000) не трогает:

- Postgres и Redis в контейнерах, миграции и сиды из `backend/dist` (демо-группа `vt-minsk` с событиями и кассой);
- API на :4197 и worker с `AUTH_DEV_LOGIN=true`, `TELEGRAM_DRY_RUN=true`, `PAYMENTS_PROVIDER=fake` и тестовым бот-токеном;
- web — `next dev -p 3197` с папкой сборки `.next-e2e` (`NEXT_DIST_DIR`), чтобы не мешать основному dev-серверу.

Порт занят — прогон падает сразу. Прогнать на уже запущенном стенде: `E2E_WEB_URL=… E2E_API_URL=… npm run e2e`.

## Вход в тестах

- **Кабинет** — dev-вход (`POST /api/v1/auth/dev`, cookie) или кнопка на `/login`.
- **Mini App** — как в Telegram: `openMini()` подменяет `telegram-web-app.js` объектом `WebApp` с `initData`,
  подписанным тестовым бот-токеном. API проверяет подпись по-настоящему.
- **Подготовка данных** — запросами к API (`apiAs()`), проверяемый шаг — только через интерфейс.

Сценарии делят одну базу из сидов, поэтому идут в один поток; каждый тест заводит своих пользователей (`newTgUser()`).
Проект `desktop` — кабинет и публичные страницы (1440×900), `mini` — Mini App (`*.mini.spec.ts`, Pixel 7).
