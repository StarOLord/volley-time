# Оболочка Mini App (Phone, MiniScreen, MiniHeader, TabBar)

> **Где используется:** Mini App — все экраны игрока и организатора (`web/app/mini/`, `pages/mini-app.md`).

Каркас Telegram Mini App: корпус телефона на широком экране, экран с шапкой, прокручиваемым телом на сером холсте, нижней панелью действия или парящим таб-баром. Перенесено из раннего прототипа (`app/src/02-atoms.jsx`: `Phone`, `StatusBar`, `MiniHeader`, `TabBar`, `OrgTabBar`) на токены и схему продуктовых экранов.

## Анатомия

- **`Phone`** — корпус `--vt-night`, поля 8, радиус `--r-band`, тень `--vt-modal-shadow`; внутри экран 392 × min(812, высота окна − 48), радиус `--r-stage`, холст `--vt-bone`, строка состояния (время, сеть, батарея; Oswald 600 `--fs-base`). **≤ 480px** — без корпуса и строки состояния, экран во всю высоту окна (`100dvh`), как внутри Telegram.
- **`MiniScreen`** — колонка: `header` → тело (`overflow-y: auto`, без полосы прокрутки, поля `4 16 24`) → `footer` или `tabBar`.
  - `footer` — белая полоса (`--vt-paper`, линия `--vt-bone-2` сверху), поля `12 16` + `--vt-inset-bottom`, колонка с зазором 8.
  - `tabBar` — парит над телом; тело получает отступ снизу 104.
- **`MiniHeader`** — высота от 56, поля `8 16`: «назад» (`IconButton chevronL`) → заголовок `h1` (Golos 700 `--fs-md`, одна строка) с подзаголовком (`--fs-xs`, `--vt-mute-2`) или свой блок `lead` → действия справа.
- **`TabBar`** — тёмная парящая панель: `--vt-dock`, радиус `--r-card`, тень `--vt-shadow-float`, отступ 12 от краёв экрана, снизу — не меньше `--vt-inset-bottom` (полоска «домой»). Вкладка: иконка 20 + подпись `--fs-2xs` 600, высота 52.

## Варианты

| Компонент | Вариант | Когда |
|---|---|---|
| `MiniScreen` | `tabBar` | Экран раздела (вкладки таб-бара): главная, абонементы, сборы, профиль; события, игроки, касса |
| `MiniScreen` | `footer` | Вложенный экран с одним главным действием: запись, покупка, взнос, форма |
| `MiniScreen` | без нижней части | Вложенный экран без действия (состав, отчёт) |
| `MiniScreen` | `padding="none"` | Экран раскладывает тело сам (шапка-сегменты во всю ширину) |
| `MiniHeader` | `title` + `sub` | Обычный экран |
| `MiniHeader` | `lead` | Главная: переключатель группы вместо заголовка |
| `TabBar` | пункт `href` | Раздел |
| `TabBar` | пункт `onSelect` | Не раздел, а меню («Меню» организатора — шторка) |

## Состояния

- **Вкладка:** покой — `--vt-dock-idle`; hover — `--vt-on-hero-2`; текущая — фон `--vt-on-hero-fill`, текст `--vt-on-hero`, `aria-current="page"`; точка `badge` — `--vt-orange` с обводкой цветом панели.
- **«Назад»:** состояния `IconButton ghost`; на сером холсте — белая кнопка (контролы холста белые).
- **Фокус:** глобальный контур; у вкладки — `--vt-on-hero` на тёмной панели.

## Поведение

- **Оверлеи в рамке.** `Phone` подставляет свой экран целью портала: `OverlayProvider` внутри телефона рендерит шторку, диалог и тост в экран, а не в `body`; экран — контейнер для `position: fixed` (`transform`). Тост поднят над таб-баром (`--vt-toast-bottom`).
- **Безопасные зоны.** `MiniScreen` отступает сверху на `--vt-inset-top` (в Telegram полноэкранном — строка состояния и кнопки «Закрыть» / «⋯» поверх экрана), таб-бар и нижняя панель — снизу на `--vt-inset-bottom`. Значения в Telegram ставит приложение (`useTelegramInit` → `safeAreaInset` + `contentSafeAreaInset`); вне Telegram — `0` и `env(safe-area-inset-bottom)`.
- **Холст серый** — контролы на нём белые (`--vt-ctl-tone`, как в `WebShell`); панели — `Card variant="paper"` / `List`. `footer` возвращает контролам серую заливку.
- Навигацию (стек экранов) ведёт приложение: таб-бар — ссылки (`linkAs={Link}`), «назад» — обработчик `onBack`.
- Шапка не липнет отдельно: прокручивается только тело.

## Контент

- Заголовок шапки — название экрана или объекта («Мои абонементы», «Открытая игра»), подзаголовок — контекст («Пт 30 мая · 19:30»).
- Подписи вкладок — одно слово: «Главная», «Абонементы», «Профиль»; у организатора «События», «Игроки», «Касса», «Меню». Вкладки «Сборы» нет — раздел удалён (решение продукта).

## Доступность

- `MiniHeader` — `<header>` с `h1`; «назад» подписан «Назад».
- `TabBar` — `<nav aria-label="Разделы">`, текущая вкладка — `aria-current="page"`; вкладка-меню — кнопка с `aria-haspopup="dialog"`.
- Зона нажатия: вкладка 52, «назад» 40 (как `IconButton md`).
- Строка состояния — иллюстрация, `aria-hidden`.

## Когда использовать / не использовать

- Да: экраны Mini App (`web/app/mini`).
- Нет: кабинет (`WebShell`), лендинг (макет телефона — локальный `PhoneMock`: уменьшенная иллюстрация, не рабочий экран).

## Связанные компоненты

- [web-shell.md](web-shell.md) — оболочка кабинета, та же схема холста.
- [list.md](list.md) — строки списков на экранах.
- [overlays.md](overlays.md) — `OverlayProvider` внутри `Phone`.
- [icon-button.md](icon-button.md), [buttons.md](buttons.md).

## Флаги

- Схема — продуктовая (серый холст, белые панели), а не белый холст прототипа; заголовок шапки — Golos Text, как в кабинете.
- Таб-бар — тёмный парящий (`--vt-dock`, токены были в системе); в прототипе — белая полоса с линией сверху.
- Шапка без линии снизу (в прототипе `border-bottom` убран слоем Bento Bold).
- Размеры экрана 392 × 812 — сетка 4 (в прототипе экран по размеру окна).

## Code
> Держать в синхроне с `@volley/design-system`.

### Корпус и экран Mini App (`Phone`, `StatusBar` прототипа) → `Phone`

- **Код:** `import { Phone } from '@volley/design-system'`; тип — `PhoneProps`.
- **Пропсы:** `time?` (по умолчанию «19:24»), `children` (экран), `className?` — только раскладка (место на странице).
- **Маппинг:**

  | Задача | Код |
  |---|---|
  | `<Phone time="19:24">` | `<Phone>` |
  | `.vt-phone.vt-frame` вокруг приложения | `<Phone><OverlayProvider>…</OverlayProvider></Phone>` — оверлеи остаются в рамке |

### Раскладка экрана (`.vt-phone__body` + нижняя панель) → `MiniScreen`

- **Код:** `import { MiniScreen } from '@volley/design-system'`; тип — `MiniScreenProps`.
- **Пропсы:** `header?`, `footer?`, `tabBar?`, `padding?` (`md` | `none`), `children`, `className?` — только раскладка.
- **Маппинг:**

  | Прототип | Код |
  |---|---|
  | `<div className="vt-phone__body" style={{padding:'8px 16px 16px'}}>` | `children` (поля по умолчанию) |
  | `<div style={{padding:'12px 16px', borderTop:…}}><button className="vt-btn--primary vt-btn--lg vt-btn--full">` | `footer={<Button size="lg" fullWidth>…</Button>}` |
  | `<TabBar active="home"/>` в конце экрана | `tabBar={<TabBar items={…} />}` |

### Шапка экрана (`MiniHeader` прототипа) → `MiniHeader`

- **Код:** `import { MiniHeader } from '@volley/design-system'`; тип — `MiniHeaderProps`.
- **Пропсы:** `title?`, `sub?`, `lead?`, `onBack?`, `actions?`, `className?`.
- **Маппинг:**

  | Прототип | Код |
  |---|---|
  | `<MiniHeader title sub onBack/>` | `<MiniHeader title sub onBack={() => router.push(parent)} />` |
  | `right={<ActionMore items/>}` | `actions={<IconButton icon="more" label="Действия" onClick={() => openSheet({…})} />}` |
  | `right={<button>Создать</button>}` | `actions={<Button size="sm">Создать</Button>}` |
  | шапка главной (логотип группы + название + колокольчик) | `lead={<Card as="button">…</Card>}` + `actions={<IconButton icon="bell" badge />}` |

### Разделы Mini App (`TabBar`, `OrgTabBar` прототипа) → `TabBar`

- **Код:** `import { TabBar } from '@volley/design-system'`; типы — `TabBarProps`, `TabBarItem`.
- **Пропсы:** `items: TabBarItem[]` (`{ key, label, icon, href? | onSelect?, active?, badge? }`), `linkAs?` (по умолчанию `a`; в Next.js — `Link`), `aria-label?`.
- **Маппинг:**

  | Прототип | Код |
  |---|---|
  | `{ id, screen, label, icon }` + `nav.reset(screen)` | `{ key, label, icon, href }` + `linkAs={Link}` |
  | `data-active={active === t.id}` | `active` |
  | вкладка «Меню» → `nav.sheet(…)` | `{ key: 'menu', label: 'Меню', icon: 'menu', onSelect: () => openSheet({…}) }` |

- **Не реализовано в коде / заглушки:** баннер «нет сети» (`OfflineBanner` прототипа — в прототипе недостижим, режим задавала панель Tweaks); системная кнопка «Назад» Telegram и цвет шапки — делает приложение (`web/app/mini/_lib/telegram.ts`), не оболочка.
