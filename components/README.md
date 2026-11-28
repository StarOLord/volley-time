# Компоненты дизайн-системы Volley Time

Реестр компонентов `@volley/design-system`. Источник истины — код пакета; каждый файл здесь описывает компонент и в секции **«Code»** — как его подключать. Колонка «Откуда» — история: из какого раздела архивного макета `art/` компонент пришёл. Правила — `../CLAUDE.md`, токены — `../STYLE_GUIDE.md`.

## Перенесено

| Компонент | Описание | Откуда (история) | Код |
|---|---|---|---|
| Кнопка | [buttons.md](buttons.md) | «Компоненты» → Buttons; «Поверхности и контролы»; вариант `telegram` — экран «Авторизация» (⚑ ждёт Brand System) | `Button` |
| Чип | [chips.md](chips.md) | «Компоненты» → Chips; «Доменные паттерны» → статусная модель | `Chip` |
| Поверхность | [cards.md](cards.md) | «Основы» → Поверхности; «Поверхности и контролы» | `Card` |
| Аватар | [avatars.md](avatars.md) | «Компоненты» → Avatars | `Avatar`, `AvatarStack` |
| Шкала | [meter.md](meter.md) | «Компоненты» → Meter; «Доменные паттерны» → шкала заполненности | `Meter`, `capacityTone` |
| Типографика | [typography.md](typography.md) | «Типографика» | `Heading`, `Numeral`, `Caption` |
| Логотип | [logo.md](logo.md) | «Айдентика» | `Logo` |
| Иконки | [icons.md](icons.md) | `atoms.jsx` → `Icon` | `Icon` |
| Поле ввода | [fields.md](fields.md) | «Формы и контролы» → Fields; ошибка — экран «Авторизация»; `size="sm"`, иконка, приставка, `TextArea` — кабинет (⚑ ждут Brand System) | `Field`, `TextArea` |
| Тумблер | [toggle.md](toggle.md) | «Формы и контролы» → Toggle; строка с иконкой и пояснением — кабинет (⚑ ждёт Brand System) | `Toggle` |
| Сегменты | [segmented.md](segmented.md) | «Формы и контролы» → Segmented | `Segmented` |
| Чип-кнопка | [chip-buttons.md](chip-buttons.md) | «Формы и контролы» → Chip-buttons; размер `md` и счётчик — фильтры кабинета (⚑ ждёт Brand System) | `ChipButton` |
| Радио-карточка | [radio-card.md](radio-card.md) | «Формы и контролы» → Radio; пояснение и пример — кабинет (⚑ ждёт Brand System) | `RadioCard` |
| Счётчик | [stepper.md](stepper.md) | «Формы и контролы» → Stepper | `Stepper` |
| Выпадающий список | [select.md](select.md) | «Формы и контролы» → VtSelect; `size="sm"` — кабинет | `Select` |
| Поле выбора даты | [date-picker.md](date-picker.md) | кабинет: дата в форме события (по соседям — `Select`, `Field`) | `DatePicker` |
| Меню действий | [menu.md](menu.md) | ⚑ кабинет → `app-nav.jsx` (Popover + ActionMore) | `Menu` |
| Кнопка-иконка | [icon-button.md](icon-button.md) | ⚑ кабинет (колокольчик, пагинация, «⋯») | `IconButton` |
| Кнопка выбора файла | [file-button.md](file-button.md) | кабинет: логотип в «Настройки → Профиль» (по соседям — `Button`) | `FileButton` |
| Разделитель | [divider.md](divider.md) | `.vt-divider`; подпись «или» — экран «Авторизация» | `Divider` |
| Алерт-подтверждение | [dialog.md](dialog.md) | ⚑ кабинет → `app-nav.jsx` `AlertModal` | `Dialog` |
| Боковая панель | [drawer.md](drawer.md) | код (26.11.2026, «Что нового» в кабинете) | `Drawer` |
| Шторка действий | [action-sheet.md](action-sheet.md) | ⚑ кабинет → `app-nav.jsx` `ActionSheet` | `ActionSheet` |
| Тост | [toast.md](toast.md) | ⚑ кабинет → `app-nav.jsx` `Toast` | `Toast`, `ToastProvider` |
| Оверлеи страницы | [overlays.md](overlays.md) | ⚑ кабинет → `app-nav.jsx` `useNavState` | `OverlayProvider` |
| Оболочка кабинета | [web-shell.md](web-shell.md) | ⚑ кабинет: `WebShell`, CSS `.vt-web*` | `WebShell`, `SideNav`, `TopBar` |
| Таблица | [table.md](table.md) | ⚑ кабинет: события, игроки, касса, абонементы | `Table` |
| Плитка-метрика | [stat.md](stat.md) | ⚑ кабинет: KPI дашборда, кассы, абонементов, сборов | `Stat` |
| Подсказка | [tooltip.md](tooltip.md) | ⚑ кабинет: точные данные столбца графика (обзор) | `Tooltip` |
| Пустое состояние | [empty-state.md](empty-state.md) | кабинет: разделы новой организации без данных | `EmptyState` |
| Баннер-пояснение | [notice.md](notice.md) | вход (локальный `Notice`) → кабинет: бесплатный период, credits | `Notice` |
| Тоновая иконка | [tone-icon.md](tone-icon.md) | кабинет (уведомления, сборы, залы) → Mini App; прототип `CampaignIcon`, `NotifIcon` | `ToneIcon` |
| Плашка даты | [date-badge.md](date-badge.md) | кабинет (обзор) → Mini App (расписание) | `DateBadge` |
| Список | [list.md](list.md) | Mini App: строки состава, журнала, настроек (прототип `app/src`) | `List`, `ListRow` |
| Болванка загрузки | [skeleton.md](skeleton.md) | решение 25.11.2026: единственный вид загрузки в продукте (демо из 4 вариантов) | `Skeleton`, `SkeletonGroup` |
| Оболочка Mini App | [mini-app.md](mini-app.md) | прототип `app/src/02-atoms.jsx`: `Phone`, `StatusBar`, `MiniHeader`, `TabBar`, `OrgTabBar` | `Phone`, `MiniScreen`, `MiniHeader`, `TabBar` |

## Понадобятся позже

Были в архивных макетах, в коде ещё нет. Понадобятся при работе над публичными страницами и офлайн-режимом Mini App — тогда их проектируем и добавляем в DS по DoD (`../CLAUDE.md`), опираясь на соседние компоненты.

| Компонент | Где был в макете (архив) | Нужен для |
|---|---|---|
| Мини-шкала мест `SeatsMini` | «Доменные паттерны» → Места | Строка события |
| Логотип группы `OrgLogo` | «Экранные паттерны» | Шапка группы |
| Баннер «нет сети» | `atoms.jsx` | Офлайн (в прототипе Mini App недостижим) |
| Месячное расписание, блок серии тренировок | `screens-schedule.jsx` | Расписание |

## Как добавить компонент

`../guidelines/component-template.md` + скилл `describe-component`. Definition of Done — в `../CLAUDE.md`.
