# CONTEXT — Volley Time

Верхнеуровневый контекст сервиса и **карта документации**. Точка входа: отсюда переходим к нужному разделу. Сам файл не дублирует содержимое — он отвечает на вопрос «где что лежит».

> 📌 **Правило раскладки.** Каждый документ отвечает за свою область и только за неё:
> - дизайн-система и визуальные правила → `STYLE_GUIDE.md`;
> - frontend-технологии → `FRONTEND_TECHNOLOGY.md`;
> - паттерны взаимодействия и доменные правила UI → `PATTERNS.md`;
> - рабочие правила для LLM → `CLAUDE.md`.
>
> Не смешивать. Новый крупный раздел = новый файл + ссылка отсюда.

---

## Что такое Volley Time

Volley Time — Telegram-бот и Mini App для организаторов любительских волейбольных тренировок: запись на события, лист ожидания, оплаты, абонементы, сборы и касса. Игроки записываются в Telegram и ничего не устанавливают; организатор ведёт расписание в Mini App и в веб-кабинете. Домен — `volleytime.app`, валюта — белорусский рубль (`Br`).

| Часть | Кратко |
|---|---|
| Источник истины | Код: `tokens.css`, `@volley/design-system`, `web/app`. Макеты `art/` — архив, больше не используются |
| Дизайн-система | `@volley/design-system`: стиль Bento Bold, синий + оранжевый, Oswald + Golos Text |
| Frontend | React + Next.js + TypeScript, CSS Modules + токены |
| Перенесено в код | Лендинг (`web/app/page.tsx`), вход (`web/app/login/`), кабинет организатора (`web/app/cabinet/`), Mini App (`web/app/mini/`), лендинг для игроков (`web/app/players/`), каталог групп (`web/app/clubs/`) и страница группы (`web/app/[slug]/`) |
| Backend | `backend/` — api, worker, bot; Postgres, Redis, S3. API: http://localhost:4000, Swagger (не prod): `/api/docs` |
| Docker | `Dockerfile` (web) + `backend/Dockerfile` + `docker-compose.yml` — web http://localhost:8080, api http://localhost:4000. Сервер (prod + staging, Caddy, бэкапы в R2, GitHub Actions → GHCR → SSH) — `deploy/`, запуск по `deploy/README.md` |
| Ранний прототип | `app/` + `Dockerfile.prototype` — Mini App на старых стилях, архив: перенесён в `web/app/mini/` |

---

## Карта документации

### 🎨 Дизайн-система и UI
- [**STYLE_GUIDE.md**](STYLE_GUIDE.md) — ядро: стиль Bento Bold, цвет и токены, поверхности, типографика, отступы, радиусы, тени, иконки, движение.
- [**PATTERNS.md**](PATTERNS.md) — паттерны: бенто-композиция, статусная модель, деньги, места, лендинг; анти-паттерны; чек-лист перед сдачей.
- [**CLAUDE.md**](CLAUDE.md) — рабочие правила для LLM: источник истины (код), токены, ds-lint, флоу экрана, DoD.
- [**guidelines/git-workflow.md**](guidelines/git-workflow.md) — ветки, коммиты, pull request и squash, параллельные сессии, релиз тегом, уборка веток.

**Компоненты (`components/`)** — [реестр и что ещё не перенесено](components/README.md):
[реестр](components/README.md) — 36 компонентов: кнопки (и выбор файла), поля, контролы форм, меню и оверлеи (диалог, шторка, боковая панель), оболочки кабинета и Mini App, таблица, список, метрики, баннер, болванка загрузки

**Локальные компоненты (`local-components/`)** — блоки одной страницы, не входят в DS: [правила и реестр](local-components/README.md).

**Страницы (`pages/`):** [landing](pages/landing.md) · [players](pages/players.md) · [clubs](pages/clubs.md) · [login](pages/login.md) · [cabinet](pages/cabinet.md) · [admin](pages/admin.md) · [mini-app](pages/mini-app.md) · [privacy](pages/privacy.md) · [terms](pages/terms.md) · [seo](pages/seo.md) (индексация, страницы городов, разметка)

**Проектирование компонентов (`guidelines/`):** [component-design-principles](guidelines/component-design-principles.md) · [component-template](guidelines/component-template.md) · [demo-pages](guidelines/demo-pages.md) (демо вариантов экрана: оболочка `DemoLab`, раскладка, моки)

### 🗄 Бэкенд
- [**BACKEND_PLAN.md**](BACKEND_PLAN.md) — план реализации бэкенда: технологии, архитектура, модель данных, API по модулям, этапы и статус.
- [**backend/README.md**](backend/README.md) — бэкенд `@volley/backend` (NestJS + Drizzle + BullMQ + grammY): запуск, тесты, миграции, соглашения. Бэкенд по плану — в коде (этапы 0–6); внешнее: мерчант bePaid, прод-хостинг, боевой бот. Фронт на API: этапы 1–3 (этап 4 — в ветке).
- `packages/api-client/` — `@volley/api-client`: типизированный клиент из OpenAPI бэкенда (`npm run api:generate`).

### 🖥 Frontend-технологии
- [**FRONTEND_TECHNOLOGY.md**](FRONTEND_TECHNOLOGY.md) — стек, структура репозитория, данные и состояние, запуск, playbook нового экрана.
- [**design-system/README.md**](design-system/README.md) — пакет компонентов и Storybook.

### 🗄 Архив макетов (`art/`)

Из макетов перенесено всё нужное; новых не будет. Источник истины — код. Таблица — что откуда пришло.

| Файл | Что внутри | Статус в коде |
|---|---|---|
| `Volley Time Brand System.html` | Библиотека: токены, компоненты, паттерны | Токены, иконки, шрифты, часть компонентов — в `design-system/` |
| `Volley Time Landing.html` | Лендинг | Перенесён — `web/app/` |
| `Volley Time Mini App (1).html` | Mini App: игрок и организатор | Перенесён по прототипу `app/` — `web/app/mini/` (24 экрана) |
| `Volley Time Кабинет организатора.html` | Веб-кабинет | Перенесён — `web/app/cabinet/` (16 экранов) |
| `Volley Time Авторизация.html` | Вход | Перенесён — `web/app/login/` (веб-кабинет); экраны Mini App — на доске `/login/states` |
| `Volley Time Публичная страница.html` | Публичные страницы события и группы | Не переносился: страница группы спроектирована заново в коде — `web/app/[slug]/` ([clubs](pages/clubs.md)); страницы события нет |

---

## Как пользоваться

| Задача | Куда смотреть |
|---|---|
| Сверстать экран по дизайн-системе | `CLAUDE.md` (флоу) → `components/` → `PATTERNS.md` → похожий экран в `web/app` |
| Понять цвета, токены, типографику | `STYLE_GUIDE.md` |
| Добавить компонент | `guidelines/` + скилл `describe-component` |
| Изменить или добавить токен | `tokens.css` → таблица в `STYLE_GUIDE.md` (`CLAUDE.md` → «Токены») |
| Проверить правила | `npm run lint:ds` |
| Запустить | `npm run dev` → лендинг http://localhost:3010 · Storybook http://localhost:6007 |

> При добавлении нового документа — положить его по принципу «один файл = одна область» и добавить ссылку в карту выше.
