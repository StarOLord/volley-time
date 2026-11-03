# FRONTEND_TECHNOLOGY — Volley Time

Стек фронтенда и устройство репозитория. Общая карта документации — `CONTEXT.md`; дизайн-система, токены и компоненты — `STYLE_GUIDE.md` и `components/`; паттерны UI — `PATTERNS.md`; рабочие правила для LLM — `CLAUDE.md`.

> ⚠️ **Правило неизменности стека.** Набор ниже — согласованный фундамент. Не вводить новые библиотеки «на глаз» (state-менеджер, UI-кит, CSS-фреймворк, библиотека анимаций) без согласования. Анимации лендинга сделаны средствами браузера: `IntersectionObserver`, `requestAnimationFrame`, CSS-переходы.

---

## Состав стека

| Слой | Технология | Назначение |
|---|---|---|
| UI-фреймворк | **React 18** | Компонентная модель, хуки |
| Мета-фреймворк / роутинг | **Next.js 14** (App Router) | Роутинг страниц, сборка, пререндер |
| Язык | **TypeScript** | Типы пропсов компонентов и данных |
| Стили | **CSS Modules + токены** | `var(--…)` из `tokens.css` (источник истины токенов); без Tailwind и CSS-in-JS |
| Библиотека компонентов | **`@volley/design-system`** | npm-workspace пакет (`design-system/`), исходники TS + CSS Modules |
| Витрина компонентов | **Storybook 8** (Vite) | Все состояния компонентов, переключение Light / Dark |
| Проверка правил DS | **ds-lint** (`npm run lint:ds`) | Токены, шкалы, DoD компонентов — см. `CLAUDE.md` |
| Клиент API | **`@volley/api-client`** (openapi-fetch) | Типы из OpenAPI бэкенда (`packages/api-client`, `npm run api:generate`) |
| Запросы и кеш | **TanStack Query 5** | `QueryProvider` в `web/app/layout.tsx`; хуки запросов рядом с экранами |

---

## Структура репозитория

```
package.json            npm workspaces: design-system, web; скрипты dev, lint:ds (art:sync, art:unpack — архив)
art/                    архив макетов (перенесены; источник истины — код)
design-system/          @volley/design-system — компоненты, токены, Storybook
  src/components/<Имя>/ <Имя>.tsx · <Имя>.module.css · <Имя>.stories.tsx
  src/styles/           tokens.css, fonts.css + fonts/ (производные макета), global.css
  src/icons.art.tsx     набор иконок (производный); icons.tsx — компонент <Icon>
  src/assets/logo/      знак логотипа (производный)
  tokens/               art-snapshot.json, tokens-map.json — связь токенов с макетом
web/                    Next.js-приложение: страницы из макетов
  app/page.tsx          лендинг: композиция секций
  app/_sections/        секции лендинга
  app/_components/      локальные компоненты страницы (см. local-components/)
  app/landing.data.ts   контент, ссылки, тарифы
  app/Landing.module.css раскладка страницы
components/             описания компонентов DS (+ секция «Code»)
local-components/       реестр локальных компонентов
pages/                  описания страниц
guidelines/             как проектировать и описывать компонент
scripts/                ds-lint.mjs, art-sync.mjs, lib/art-bundle.mjs
.claude/                хук ds-lint, launch.json, скиллы
Dockerfile, docker-compose.yml        сборка web/ в контейнер (:8080)
app/, Dockerfile.prototype            ранний прототип Mini App (вне дизайн-системы)
```

---

## Слой UI и рендеринг

### React
- Компоненты функциональные, состояние — хуками.
- Страница = композиция компонентов дизайн-системы. То, что есть в библиотеке, руками не верстается (`CLAUDE.md`).
- Компоненты DS принимают `className` только для раскладки (`CLAUDE.md` → «Правило `className`»).

### Next.js

| Параметр | Подход |
|---|---|
| Роутинг | App Router: `/` — лендинг. Остальные экраны появятся по мере переноса макетов |
| Рендеринг | Страница пререндерится статически; интерактив — клиентские компоненты (`'use client'`) |
| Design-system | Workspace-пакет, транспилируется через `transpilePackages` |
| Шрифты и логотип | Локальные файлы из пакета DS; CSS `url()` обрабатывает сборщик |
| Иконка сайта | `web/app/icon.svg` |

### Анимации лендинга
- Появление блоков — `Reveal`: элемент скрыт только при работающем JS (класс `js` на `<html>` ставит инлайн-скрипт в `layout.tsx`), без JS страница видна целиком.
- Появление анимирует `transform`; hover-подъём блоков — отдельное свойство `translate`, чтобы переходы не конфликтовали.
- Циклы `requestAnimationFrame` (параллакс героя, бегущая строка, поле точек) останавливаются при `prefers-reduced-motion`; поле точек не считается вне экрана.
- Цвета для `<canvas>` читаются из токенов через `getComputedStyle`, а не хардкодятся в JS.

---

## Данные и состояние

| Что | Где живёт | Как |
|---|---|---|
| Контент лендинга (тексты, шаги, вопросы, демо-данные) | `web/app/landing.data.ts` | Типизированные константы рядом со страницей |
| Тарифы | `PRICING` и флаг `PRICING_ENABLED` там же | Значения `null` до утверждения цен; секция скрыта флагом |
| Ссылки | `LINKS` там же | Незаданные адреса — `'#'` (флаг в `pages/landing.md`) |
| Данные с бэкенда | `web/app/_lib/api/` (`client.ts`, `me.ts`) + хуки рядом с экраном (`members.api.ts`, `privacy.store.ts`, `clubs.api.ts`) | `api` из `@volley/api-client` → `unwrap()` (ошибка — `ApiRequestError` с `code`) → TanStack Query; DTO → фронтовые типы адаптерами (`memberFromDto`, `clubFromPage`) |
| Интерактив | Компонент | `useState` / `useRef` / `useEffect` |
| Тема Light / Dark | `<html data-theme>` | Dark включается только явно; лендинг светлый |

Правила:
1. **Данные — рядом со страницей** и типизированы. С бэкенда — через `@volley/api-client` и TanStack Query; фронтовые типы (`Member`, `Club`…) сохраняются, DTO приводятся адаптерами. Разделы, которые ещё не переведены на API (`BACKEND_PLAN.md` §7–8), — на `*.data.ts` / `*.store.ts`.
2. **Неизвестное значение — `null`**, а не выдуманное число; интерфейс показывает прочерк.
3. Сквозное состояние — через React Context, пока его мало. Отдельный state-менеджер — только по согласованию.

---

## Запуск

| Задача | Команда | Адрес |
|---|---|---|
| Разработка (Next dev + Storybook) | `npm run dev` | http://localhost:3010 · http://localhost:6007 |
| Только лендинг | `npm --prefix web run dev` | http://localhost:3010 |
| Только Storybook | `npm --prefix design-system run storybook` | http://localhost:6007 |
| Сборка лендинга | `npm --prefix web run build` | — |
| Проверка правил дизайн-системы | `npm run lint:ds` | — |

Порты отличаются от LogicBPM (3000 / 6006), чтобы оба проекта запускались одновременно.

**API.** Браузер ходит на `/api/v1/*` своего origin — Next проксирует на `API_URL` (`next.config.mjs`, по умолчанию `http://localhost:4000`), поэтому cookie-сессия кабинета живёт на домене сайта и её видит middleware `/cabinet/*`. `NEXT_PUBLIC_API_URL` — прямой адрес API вместо прокси. Серверные страницы (каталог, страница группы, лендинг игроков) ходят на `API_URL` с ISR 30 с. Переменные — `web/.env.example`. Бэкенд локально — `backend/README.md`; вход без Telegram — `NEXT_PUBLIC_DEV_LOGIN_TG_ID` + `AUTH_DEV_LOGIN=true` на бэкенде. Docker-окружение в корне относится к раннему прототипу Mini App (`app/`); новый стек в Docker пока не упакован.

---

## Playbook (новый экран)

1. Найти похожий экран в `web/app` и его описание в `pages/*.md` — новый строится по тем же правилам.
2. Разобрать экран по компонентам через секцию «Code» в `components/*.md`.
3. Создать `web/app/<раздел>/page.tsx`: композиция компонентов `@volley/design-system`.
4. Данные — типизированный модуль рядом; неизвестные значения — `null`.
5. Раскладка — `<Раздел>.module.css`: только токены и шкалы.
6. Блок, которого нет в библиотеке, — локальный компонент в `_components/` + строка в `local-components/README.md`.
7. Нет нужного компонента / варианта / токена → добавить в дизайн-систему по DoD (скилл `describe-component`), не верстать на странице.
8. `npm run lint:ds` без новых нарушений; проверка в браузере на 1440 / ~1000 / 375; описание страницы — `pages/<страница>.md`.

### Сводка ролей

```
React                   UI / компоненты / хуки
Next.js                 роутинг, статический пререндер
TypeScript              типы пропсов и данных
CSS Modules + токены    стили только через var(--…) из макета
@volley/design-system   единая библиотека компонентов (workspace)
Storybook               витрина и проверка состояний компонентов
ds-lint                 автоматическая проверка правил дизайн-системы
art-sync                перенос токенов, шрифтов, иконок из макета
```
