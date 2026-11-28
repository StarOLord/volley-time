# Карта поверхности атаки Volley Time

Снимок на 2026-11-24. Код меняется — перед аудитом сверить пути и маршруты, расхождение
поправить здесь.

## Схема

```
Интернет ─► Cloudflare (прокси, TLS) ─► Caddy (VPS, 80/443) ─┬─► web (Next, :3000) ─► /api/v1 rewrite ─► api (:4000)
                                                              ├─► api.<домен>: только /health и /api/v1/payments/webhooks/*
                                                              ├─► api.<домен>/telegram/* ─► bot (:4001)
                                                              └─► files.<домен> ─► s3 (SeaweedFS, presigned PUT, CORS)
Внутри стека: postgres, redis, worker, backup (→ Cloudflare R2). Prod и staging — на одном VPS, разные сети.
CI: GitHub Actions ─► GHCR ─► SSH deploy@VPS ─► deploy/scripts/deploy.sh
```

## Где смотреть

| Область | Файлы | Что проверить |
|---|---|---|
| Глобальный guard, роли | `backend/src/modules/auth/auth.guard.ts`, `auth.decorators.ts` (`@Public`, `ADMIN`, `ORG_ROLE`, `ALLOW_BLOCKED`) | Guard глобальный? Что помечено `@Public`? Откуда берётся `orgId` для `ORG_ROLE` (`OrgSource`) — из параметра пути, тела или query, и совпадает ли с ресурсом, который реально меняется |
| Доступы к группе | `backend/src/modules/auth/access.service.ts` | Проверка членства и роли, блокировки |
| Вход Telegram | `backend/src/shared/telegram-auth.ts`, `modules/auth/auth.service.ts`, `auth.controller.ts`, `auth.dto.ts` | HMAC Login Widget (ключ = SHA256(bot token)) и initData (ключ = HMAC("WebAppData", token)), `auth_date` не старше N, `timingSafeEqual`, какой бот-токен (prod/staging) |
| Сессия | `auth.service.ts`, `web/middleware.ts` (`vt_session`) | HttpOnly, Secure, SameSite, срок, отзыв при блокировке; middleware проверяет только наличие cookie — настоящая проверка должна быть в api |
| Оплаты | `backend/src/modules/online/*` (`online.controller.ts`, `gateway.service.ts`, `online.service.ts`, bePaid provider, `fake.provider.ts`), `modules/money/*`, форма мерчанта в кабинете | Подпись вебхука bePaid, сверка суммы/валюты/заказа, идемпотентность (`shared/idempotency.ts`), `fake.provider` недоступен в prod. **Тестовый режим**: значение по умолчанию у мерчанта, учитывается ли флаг `test` транзакции, переиспользуется ли старая ссылка оплаты после смены режима. Тип транзакции (только `payment`), сумма возврата, вебхук не подтверждает офлайн-платежи. Ключ дедупликации вебхука включает группу/мерчанта |
| Деньги и леджер | `modules/money/ledger.service.ts`, `payments.service.ts`, `plans.service.ts`, `shared/money.ts`, `shared/erip.ts` | Транзакции и блокировки при списании, отрицательные суммы, двойной возврат |
| Файлы | `modules/storage/storage.service.ts`, `modules/reports` (выгрузки), чеки платежей, Caddyfile блок files, политика бакета (`backend/infra/s3.json`, если есть) | Тип и размер в presigned-политике, путь ключа не из ввода, нельзя перезаписать чужой объект, SVG/HTML на публичном домене. **Что лежит в бакете, кроме логотипов** (выгрузки кассы и посещаемости, чеки игроков) и открыт ли бакет анонимно на чтение/листинг через `files.<домен>`; сколько живёт ссылка и кэш Cloudflare; доступна ли старая выгрузка снятому с роли организатору |
| Вход и редиректы | `web/app/login`, функция проверки `next` (`safeNext` или аналог) | `?next=` принимает только относительный путь: `//host`, `/\host`, `/%5Chost`, `https:` — отклоняются; login CSRF (вход жертвы в аккаунт атакующего по ссылке) |
| Бот | `backend/src/main.bot.ts`, `modules/bot`, `modules/telegram` | `secret_token` вебхука, команды админа, инъекция в Markdown/HTML сообщений |
| Поддержка, модерация, админка | `modules/support`, `modules/moderation`, `web/app/admin` | Только `isAdmin`, аудит действий (`shared/audit.ts`, `ADMIN_VIEW_AUDIT_MS` в guard) |
| Каталог, публичные страницы | `modules/catalog`, `web/app/[slug]`, `web/app/clubs` | Какие поля отдаются анонимно (телефоны, Telegram id участников?) |
| Публичный прокси API | `web/next.config.mjs` (`rewrites`) | Весь api доступен с сайта через `/api/v1` — Caddy-фильтр api-хоста это не ограничивает |
| Приложение api | `backend/src/app.factory.ts`, `main.api.ts`, `openapi.ts`, `config/config.ts` | helmet, CORS, rate limit, Swagger выключен в prod. `trustProxy: true` + лимит по `req.ip` = обход лимита подделкой `X-Forwarded-For`; нужен счёт хопов или `CF-Connecting-IP`. Значения по умолчанию секретов (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` и т.п.) запрещены в prod в самом `loadConfig`, а не только через `:?` в compose |
| Периметр | `deploy/caddy/conf/Caddyfile`, `deploy/compose.yml` | Маршруты, заголовки, наружу только 80/443, лимиты, пользователь контейнеров |
| Секреты | `deploy/.env.*.example`, `.gitignore`, `Dockerfile`, `backend/Dockerfile` | Нет реальных `.env` в git, секреты не в слоях образа и не в `NEXT_PUBLIC_*` |
| Сборка и зависимости | `Dockerfile`, `backend/Dockerfile`, `deploy/caddy/Dockerfile`, `deploy/backup/Dockerfile`, `.dockerignore`, `docker-compose.yml`, `package-lock.json` | Базовые образы по digest, модули xcaddy с версиями, `USER` у каждого образа (web тоже), что попадает в контекст сборки, dev-порты на `127.0.0.1`, `npm audit` с оценкой применимости, Dependabot/gitleaks в CI |
| CI/CD | `.github/workflows/ci.yml`, `deploy.yml`, настройки репо через `gh api` (GET) | `permissions`, закрепление actions. **Каждый триггер деплоя отдельно**: `push: tags v*` (идёт ли через CI, на любой ли коммит можно поставить тег), `workflow_dispatch` с произвольным `ref` (исполняется ли на сервере `deploy.sh` из этого ref), `workflow_run` (проверяются ли `event == push` и `head_repository` — иначе PR из форка с веткой `main`). Секреты деплоя — на уровне репо или environment, есть ли правила у environments. Один ли SSH-ключ и пользователь для staging и prod. `ssh-keyscan` вместо закреплённого known_hosts. Токен с `packages: write` уходит на сервер? |
| Машина разработчика | `~/.ssh`, `gh auth status`, `.claude/settings*.json` | Только наличие и права (`ls -l`), **не содержимое**: копии ключа деплоя без пароля, scope токена `gh` (`repo`, `workflow`), что разрешено агентам. Через неё обходятся все защиты CI |
| Бэкапы | `deploy/backup/`, `backend/infra/backup.sh`, `restore-check.sh` | Шифрование дампа, права ключа R2 (только запись?), срок хранения |
| Миграции/seed | `backend/src/db/seed.ts`, `migrate.ts` | Seed с тестовыми админами не запускается в prod |
