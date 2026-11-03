# @volley/backend

Бэкенд Volley Time по [BACKEND_PLAN.md](../BACKEND_PLAN.md): модульный монолит на NestJS (Fastify) + Drizzle (PostgreSQL 16) + BullMQ (Redis 7) + grammY. Один код — три процесса:

| Процесс | Entrypoint | Что делает |
|---|---|---|
| `api` | `src/main.api.ts` | REST `/api/v1`, OpenAPI, вся бизнес-логика, единственный, кто пишет в БД |
| `worker` | `src/main.worker.ts` | outbox → уведомления, очередь `notifications-send` (доставка в бот, лимит 25 msg/s), планировщик раз в 30 с: напоминания 24 ч / 2 ч, окна листа ожидания, завершение прошедших событий, дописывание серий |
| `bot` | `src/main.bot.ts` | `/start`, deep-links `join_<slug>` / `org_<code>`, inline-кнопки уведомлений (заявки, «Подтверждаю / Не смогу», «Хочу войти / Пас»); webhook или long polling |

## Запуск

```bash
# Всё в Docker: Postgres, Redis, S3 (SeaweedFS), миграции + сиды, api :4000, worker
docker compose up -d --build postgres redis s3 migrate api worker
curl localhost:4000/health
```

Локальная разработка api (инфраструктура — из compose):

```bash
docker compose up -d postgres redis s3
cp backend/.env.example backend/.env   # AUTH_DEV_LOGIN=true — вход без Telegram
npm --workspace @volley/backend run build
npm --workspace @volley/backend run db:migrate
npm --workspace @volley/backend run db:seed
node --env-file=backend/.env backend/dist/main.api.js   # Swagger: http://localhost:4000/api/docs
```

Сиды повторяют демо фронта: VolleyTime Минск (14 игроков, 2 заявки, гость, заблокированный, 4 ближайшие игры с записями и оплатами, 4 плана абонементов, 5 абонементов, расходы в кассе), СпайкКлуб и 8 групп каталога. `SEED_OWNER_TG_ID=<ваш Telegram id>` — вы станете владельцем двух демо-организаций и войдёте в кабинет; `SEED_ADMIN_TG_ID` — платформенный админ.

Бот (нужен тестовый бот от @BotFather, переменные `TELEGRAM_*` в корневом `.env`): `docker compose --profile bot up -d bot`. Без токена воркер ничего не отправляет (`TELEGRAM_DRY_RUN=true`) — уведомления видны в ленте.

Сервер (prod и staging на одном VPS, Caddy, бэкапы в Cloudflare R2, деплой из GitHub Actions) — [deploy/README.md](../deploy/README.md).

## Тесты

```bash
npm run backend:test   # Vitest + Testcontainers (нужен Docker): Postgres 16 и Redis 7 поднимаются сами
```

Интеграционные сценарии через HTTP: вход (подпись initData и Login Widget), организации и slug, права «чужая организация», заявки и решения, invite, блокировки, роли, outbox → лента, Idempotency-Key, каталог на сидах; события и серии, запись и срок отмены, лист ожидания с окном 30 мин, гонка за последнее место, напоминания, отмена события; оплаты (подтверждение, отклонение, параллельное подтверждение, возврат со сторно), абонементы (покупка, списание, возврат, истечение), касса (ручные записи, сторно, сводка); credits (402, атомарная оплата серии, возврат, инвариант баланса), бесплатный период, пакеты и счета, черновики серии без credits, блокировки, админка; онлайн-оплата на фейковом провайдере (мерчант, checkout, webhook-и с Basic и RSA-подписью, повторы, расхождение суммы, сверка, брошенные платежи, возвраты); форма запросов к bePaid; отчёты, выгрузки CSV (cp1251) и XLSX, итог тренировки, еженедельный отчёт, метрики и заголовки; права по всем маршрутам из OpenAPI; обработчики бота на фейковом Telegram API.

## Эксплуатация

- **Метрики**: `GET /metrics` (Prometheus, `Authorization: Bearer $METRICS_TOKEN`), алерты — `infra/alerts.yml` (outbox, очередь уведомлений, напоминания, webhook-и, 5xx).
- **Rate limit**: по IP в Redis — вход `RATE_LIMIT_AUTH` (20/мин), остальное `RATE_LIMIT` (300/мин); webhook-и и health — без лимита.
- **Бэкапы**: `docker compose --profile ops up -d backup` — ежедневный `pg_dump` в `./backups` (14 дней). Проверка восстановления: `docker compose run --rm --entrypoint /infra/restore-check.sh backup`. Копию бэкапов держать вне сервера.
- **Production** требует `APP_SECRET`, `MERCHANT_ENC_KEY` (32 байта, base64) и `METRICS_TOKEN` — без них процесс не стартует.

## Схема и миграции

- Схема — `src/db/schema/index.ts` (колонки camelCase в коде, snake_case в БД). Миграции — `src/db/migrations`, генерируются: `npm --workspace @volley/backend run db:generate` (после правки схемы), применяются `db:migrate` (в compose — сервис `migrate`).
- Деньги — `integer` копейки, время — `timestamptz` UTC, id — uuid v7.

## Клиент для фронта

`npm run api:generate` (в корне) — OpenAPI (`packages/api-client/openapi.json`) и типы (`src/schema.d.ts`) для `@volley/api-client`. CI падает, если OpenAPI изменился, а клиент не перегенерирован.

```ts
import { createApiClient } from '@volley/api-client';
const api = createApiClient({ baseUrl: process.env.NEXT_PUBLIC_API_URL! });
const { data } = await api.GET('/api/v1/clubs', { params: { query: { city: 'Минск' } } });
```

## Соглашения

- Ошибки — `{ code, message, details }` (`src/shared/errors.ts`): `401 unauthorized`, `403 not_member / forbidden / blocked`, `404 not_found` (чужая организация неотличима от несуществующей), `409 <код>`, `422 validation_error`.
- Права — `@OrgRole(role, from?)` на эндпоинте: организация из `:id` или, с `from: 'event' | 'booking' | 'waitlist' | 'series'`, из самой сущности; `@Public()` — без входа.
- Онлайн-оплата — провайдер за интерфейсом `modules/online/provider.ts`: `bepaid` (по docs.bepaid.by) или `fake` (по умолчанию, без денег). Для bePaid нужны `PAYMENTS_PROVIDER=bepaid`, публичный https `API_PUBLIC_URL` (webhook `…/api/v1/payments/webhooks/bepaid/<orgId>`) и `MERCHANT_ENC_KEY` (32 байта, base64).
- Credits — только через `modules/billing/credits.ops.ts` (`addCredits` / `chargePublish` / `refundPublish`): баланс = сумма `credit_operations`. Платная публикация — под флагом `BILLING_ENABLED` (по умолчанию включён; `BILLING_ENABLED=false` — публикация бесплатна, покупка и бесплатный период — `409 billing_disabled`); фронту флаг отдаётся полем `billingEnabled` в `GET /me` и `GET /orgs/:id/billing`.
- Админка — `@AdminOnly()` на контроллере, доступ `users.is_admin` (локально — `SEED_ADMIN_TG_ID`).
- В тестах, не про credits, группе выдаётся бесплатный период (`unlimited()` в `test/helpers.ts`).
- Деньги — только через `modules/money/money.ops.ts` внутри транзакции: списание и возврат сессий — движениями, приход в кассу — один раз на платёж (уникальный индекс), исправление кассы — сторно.
- Места события меняются только функциями `modules/bookings/seats.ts` под `lockEvent` (`SELECT … FOR UPDATE`); свободно = `capacity − seats_taken − seats_held`.
- Изменение + доменное событие — в одной транзакции (`emit(tx, …)` → outbox); уведомления — шаблонами (`modules/notifications/templates.ts`).
- Деньги, роли, составы, приватность → `audit(tx, …)`.
- Мутации принимают `Idempotency-Key`.
