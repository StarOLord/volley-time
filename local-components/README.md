# Локальные компоненты

Блоки, которые есть на экране-макете, но **не входят в Brand System**. Они описывают один экран (сцена героя лендинга, макет телефона, шкала мест по делениям) и живут рядом со страницей.

## Правила

1. **Остаются локальными.** Не добавляются в `@volley/design-system`, их нет в `components/*.md` и в `design-system/src/index.ts`.
2. **Собираются из компонентов DS и токенов.** Внутри — `Card`, `Chip`, `Button`, `Numeral`… и `var(--…)`. Если в макете блока есть то, чего нет в DS (литерал цвета, свой радиус), — значение снимается к токену или фиксируется флагом, а не копируется «как есть».
3. **Код — рядом со страницей:** `web/app/_components/<Имя>/` (`<Имя>.tsx` + `<Имя>.module.css`). Правила ds-lint (токены, шкалы, запрет голых контролов) действуют и здесь.
4. **Эффекты — тоже локальные.** Появление по скроллу, параллакс, счётчики — поведение страницы, а не свойства компонентов DS.
5. **Понадобился второму экрану → в DS** по DoD из `../CLAUDE.md` (как `ToneIcon` и `DateBadge` для Mini App).

## Реестр

### Общие для нескольких экранов — [`web/app/_components/`](../web/app/_components/)

| Блок | Код | Из чего собран | Что делает |
|---|---|---|---|
| Юридический документ | `LegalPage` (+ типы `LegalSection`, `LegalBlock`) | `PublicShell`, `Card tone`, `Heading` | Страницы `/privacy` и `/terms`: заголовок, дата редакции, оглавление-якоря (липкое; ≤620 скрыто), разделы с абзацами, списками и парами «термин — пояснение». Текст — в `*.data.ts` страницы |
| Чек об оплате | `ReceiptDialog` | `Dialog`, `Button`, `EmptyState` | Окно «Чек об оплате»: приватный файл чека (`GET /payments/:id/receipt`) через API — фото в окне, PDF кнопкой; «Деньги получены» подтверждает платёж. Платежи на обзоре кабинета, «Ждут подтверждения», «Оплаты» события в Mini App, окно игрока в кабинете |
| Болванки загрузки | `LoadingBlocks`: `ListSkeleton`, `CardsSkeleton`, `TextSkeleton` | `Skeleton`, `SkeletonGroup`, `List`, `ListRow`, `Card` | Болванки на время загрузки (решение 25.11.2026, `components/skeleton.md`): строки списка (круг / плашка даты / без, значение справа), карточки (сетка 1–3 колонки), текстовый блок или форма. Mini App, кабинет, админка |
| Заглушка мобильной версии | `MobileGate` | `Logo`, `Button` | На телефоне (≤ 720px) перед входом и кабинетом: логотип, «Volley Time может нестабильно работать в мобильной версии сайта…», «Перейти в Mini App» (бот, `startapp=organizer`) и «Продолжить тут» (запоминается в браузере). В Telegram и на широком экране — нет |
| Аватар организации | `OrgAvatar` (+ `orgTone`, `orgInitials`) | `Avatar` | Логотип, если загружен (`Avatar src`); иначе монограмма цветом организации — только `flame` / `amber` / `grass` / `orange`, без чёрного и серого; цвет закреплён за `id`. Переключатель организаций в кабинете, выбор организации при входе |

### Админка, поддержка — [`web/app/admin/support/`](../web/app/admin/support/page.tsx)

| Блок | Код | Из чего собран | Что делает |
|---|---|---|---|
| Переписка | `support/_components/SupportChat` | `Icon`, токены `--vt-bubble-*` | Лента сообщений обращения: разделители дней, «открыл поддержку: …», пузыри (пользователь — слева серый, наш ответ — справа синий, заметка — справа жёлтая), вложения (фото — картинкой, видео и звук — плеером, остальное — ссылкой; не загрузилось — ссылкой с пометкой), «не доставлено». Новое сообщение — прокрутка вниз |

### Лендинг — [`web/app/page.tsx`](../web/app/page.tsx)

Макет: `art/Volley Time Landing.html` (разметка + `landing-fx.js`). Описание страницы — [`../pages/landing.md`](../pages/landing.md).

| Блок макета | Код (`web/app/_components/`) | Из чего собран | Что делает |
|---|---|---|---|
| `.nav` | `SiteNav` | `Logo`, `Button` | Липкая шапка; тень после начала прокрутки; подсветка пункта для секции в середине экрана. Пропсы для других страниц: `loginHref` (нет — без «Войти»), `startLabel`, `logoHref`, `current` (подсвеченная ссылка на текущую страницу) |
| `.fx-progress` | `ScrollProgress` | — | Полоса прогресса прокрутки, 3px, `--vt-orange` |
| `.hero-vis` | `HeroStage` | `Card hero`, `PhoneMock`, `LaptopMock`, `FloatNote`, `ParticleField` | Сцена героя; слои смещаются за курсором и дрейфуют при прокрутке. `feeds` — заметки. `devices`: два телефона (`kind: 'phones'`, у игроков — `CatalogScreen` + `ClubScreen`) или телефон + ноутбук (`kind: 'desk'`, у организаторов: `PlayerHomeScreen` в `PhoneMock bare` + `CabinetHomeScreen` в `LaptopMock`) |
| `.phone` + `.scr` | `PhoneMock` + `screens.tsx` | `Card paper`, `Card`, `Chip`, `Avatar`, `Button`, `Heading`, `Numeral`, `Caption` | Макет телефона. Экраны: главная игрока (копия настоящей главной Mini App — `MiniScreen` со своей шапкой и таб-баром, показывается в режиме `bare` 375×812), каталог групп, страница группы. Экран — `inert`. Экран свёрстан в натуральную величину (352×762) и уменьшен целиком до окна корпуса (×0.6875) — внутри действуют обычные токены |
| — | `LaptopMock` | `Card paper` (экран — `CabinetHomeScreen` из `screens.tsx`: копия обзора кабинета — `SideNav`, `Stat`, `DateBadge`, `Meter`, `Button`) | Макет ноутбука с обзором кабинета организатора. Экран 1040×650 в натуральную величину, уменьшен до окна крышки (×0.477); экран `inert` |
| `.float` | `FloatNote` | `Card raised float`, `IconTile` | Всплывающая заметка «живой активности»: тексты сменяются по кругу |
| `<canvas class="fx-canvas">` | `ParticleField` | — | Поле точек на синей поверхности; цвета читаются из токенов |
| `.marq` | `Marquee` | — | Бегущая строка; при прокрутке ускоряется и меняет направление |
| `.seg` | `SeatsBar` | `capacityTone` | Шкала мест «деление на место»; заполняется слева направо при появлении |
| `.bt` | `BentoTile` | `Card`, `Reveal` | Плитка возможностей: hover-подъём и пятно света под курсором |
| `.ic`, `.dot`, `.lrow .i` | `IconTile` | `Icon` | Иконка в квадратной плашке; заливку `surface` даёт поверхность |
| `.faq details` | `Faq` | `Card`, `Icon` | Вопрос-ответ на `<details>`; первый открыт |
| `.rv` | `Reveal` | — | Появление блока при прокрутке; отдаёт вниз контекст «блок показан» |
| счётчики `countUp` | `CountUp` | — | Число «набегает» от нуля, когда блок показан |
| «магнитная» `.btn--orange` | `useMagnetic` | — | Главная CTA тянется за курсором (только мышь) |

Блоки без отдельного компонента (свёрстаны в `Landing.module.css`): пузырь чата `.bub`, карточка события `.card-ev`, строка кассы `.lrow`, пузырь напоминания, шапка секции `.sec-h`.

Секции `SiteFooter` (`columns`, `note`, `logoHref`) и `FaqSection` (`items`) — общие для лендингов организаторов и игроков, по умолчанию — контент организаторов.

### Лендинг для игроков, каталог и страница группы — [`web/app/players/`](../web/app/players/page.tsx), [`web/app/clubs/`](../web/app/clubs/page.tsx), [`web/app/[slug]/`](../web/app/[slug]/page.tsx)

Без макета, спроектированы в коде (15.10.2026). Описание — [`../pages/players.md`](../pages/players.md), [`../pages/clubs.md`](../pages/clubs.md). Лендинг игроков собран из блоков лендинга выше; свои — плитки городов и поиск (`Players.module.css`).

| Блок | Код | Из чего собран | Что делает |
|---|---|---|---|
| Оболочка публичных страниц | `clubs/_components/PublicShell` | `SiteNav`, `SiteFooter`, `OverlayProvider` | Шапка (Игрокам / Каталог групп / Организаторам) и подвал лендинга; тосты и подтверждения. Каталог, страница группы, `/privacy`. `nav={false}` — без шапки (`/privacy`, `/demo`); `footer="short"` — подвал без ссылок, логотип ведёт на лендинг организаторов (`/demo`) |
| Карточка группы | `clubs/_components/ClubCard` | `Card`, `OrgAvatar`, `Heading`, `Caption`, `Chip`, `Numeral` | Карточка-ссылка в каталоге и на странице города (`/players/<город>`): кто, где, тип входа, уровень, дни, ближайшая игра, цена |
| Жалоба на группу | `[slug]/_components/ReportClub` | `Button`, `Dialog`, `RadioCard`, `TextArea`, `useConfirm`, `useToast` | «Пожаловаться» → причина и комментарий → `POST /clubs/:slug/reports`; без входа — сначала вход |
| Панель «Вернуть деньги» | `cabinet/_dashboard/RefundsDue` | `Card paper`, `Avatar`, `Button`, `useConfirm`, `useToast` | Оплаченные места отменённых событий: «Вернул» → возврат и сторно. Касса (на обзоре — группа в «Делах») |
| Плитки обзора | `cabinet/_dashboard/KpiTiles` | `Stat paper` | Касса, места на 7 дней, ждут оплаты, игроки. Обзор |
| «N дел на сегодня» | `cabinet/_dashboard/TodayTasks` (+ `useLeave`) | `Card paper / tone`, `ToneIcon`, `Chip`, `ChipButton`, `Avatar`, `Button`, `IconButton`, `ReceiptDialog`, `useConfirm`, `useToast` | Группы дел (оплаты, возвраты, заявки), действие в строке, уход с анимацией, прокрутка внутри, «Всё разобрано». Обзор |
| «Неделя» | `cabinet/_dashboard/WeekPanel` (+ `week.ts`) | `Card paper`, `Button`, `capacityTone` | 7 дней с точками заполненности, тренировки выбранного дня ссылками. Обзор |
| Панель вступления | `[slug]/_components/JoinPanel` | `Card raised float`, `Chip`, `Heading`, `Button`, `Icon`, `useConfirm`, `useToast` | Вступить / подать заявку / отозвать / открыть в Telegram / выйти — по режиму входа и статусу игрока |
| Строка расписания группы | `[slug]/_components/ClubEventRow` | `Numeral`, `Caption`, `Meter`, `Chip`, `Button` | Дата, игра, заполненность, цена; игроку в группе — запись в Mini App |

### Вход — [`web/app/login/`](../web/app/login/page.tsx)

Макет: `art/Volley Time Авторизация.html` (`screens-auth.jsx`). Описание страницы — [`../pages/login.md`](../pages/login.md). Код — `web/app/login/_components/`.

| Блок макета | Код | Из чего собран | Что делает |
|---|---|---|---|
| `AuthShell` | `AuthShell` | `Logo` | Колонка 360px по центру, подвал со ссылками; в режиме иллюстрации — без `<main>` |
| `H` | `AuthTitle` | `Heading` | Заголовок экрана (`4xl` веб / `3xl` Mini App) с подзаголовком; `h1` получает фокус при смене шага |
| `Divider` | `OrDivider` | — | Линии `--vt-bone-2` и подпись «или» |
| `Spinner` | `Spinner` | — | Кольцо с разрывом: `lg` 22 / `sm` 14, тон `flame` / `mute` |
| `<button class="vt-card vt-card--raised">` со стрелкой | `OptionCard` | `Card raised`, `Icon`; `tone` — поверхность контрола (`--vt-ctl`) | Строка-выбор: организация, приглашение; `md` / `lg`; `variant`: `raised` (Mini App) / `tone` (веб: серая, hover — затемнение, ⚑) |
| плашка 60px с иконкой (Mini App) | `StateIcon` | `Icon` | Иконка состояния в мягком тоне `rose` / `amber` |

### Кабинет организатора — [`web/app/cabinet/`](../web/app/cabinet/layout.tsx)

Макет: `art/Volley Time Кабинет организатора.html`. Описание — [`../pages/cabinet.md`](../pages/cabinet.md).

| Блок макета | Код (`web/app/cabinet/…`) | Из чего собран | Что делает |
|---|---|---|---|
| `WebShell` (сайдбар, шапка) | `_components/CabinetShell`, `_components/CabinetPage` | `WebShell`, `SideNav`, `TopBar`, `Menu`, `Card`, `Field`, `IconButton`, `Avatar`, `OverlayProvider` | Оболочка кабинета: разделы одним списком, переключатель организации, плашка Credits — ссылка на биллинг; шапка страницы — только «Уведомления» и «Что нового»; `CabinetPage` — `toolbar` / `actions` в строке над содержимым, `fill` — на высоту окна; `CabinetPageFrame` — то же без данных (для демо) (28.11.2026) |
| Уведомления (27.11.2026) | `_components/Notifications` | `IconButton badgePlacement="edge"`, `Drawer actions`, `Segmented`, `ToneIcon`, `Caption`, `EmptyState`, `ListSkeleton` | Колокольчик в шапке каждой страницы кабинета и шторка с лентой организатора (`GET /me/notifications`): фильтр по категориям, дни, строка целиком ведёт на экран действия и отмечает прочитанной, «Прочитать всё» в шапке шторки. Метка на кнопке — есть непрочитанные. См. `pages/cabinet.md` |
| «Что нового» (кода, 26.11.2026) | `_components/WhatsNew` | `Button badge`, `Drawer`, `Segmented`, `Chip`, `Caption`, `EmptyState`, `TextSkeleton` | Кнопка в шапке каждой страницы кабинета и боковая панель со списком изменений после выкаток (`GET /changelog`): фильтр по виду, дни, разделы «Новое / Улучшили / Исправили»; точка — есть непрочитанное (`localStorage`). См. `pages/cabinet.md` |
| Мини-графики кассы / credits | `_components/BarChart` | токены | Столбцы по неделям, выделенный — синим |
| Баннер доступа | `_components/AccessNotice` | `Notice`, `Button` | Запросить бесплатный период / запрос отправлен / мало credits по `GET /orgs/:id/billing`; «Обзор» и «Credits & биллинг» |
| `WebEventsCalendar` | `events/_components/EventsCalendar` | `Card`, `Caption`, `Button`, `IconButton`, `Chip`, `Skeleton`, `capacityTone` | Календарь «Месяц» (28.11.2026): тепловая карта заполнения по дням (`--vt-heat-1…4`), сегодня и выбранный день, справа — тренировки выбранного дня; на высоту окна |
| Таблица событий | `events/_components/EventsTable` | `Table` (`toolbar`, `search`, `pageSize="fill"`), `ChipButton`, `Chip`, `Meter`, `Menu` | Список событий (28.11.2026): фильтры и поиск над таблицей, страницы, текст 14 / 13 |
| Состав события | `events/_components/EventRoster` | `Card`, `Meter`, `Avatar`, `Chip` | Шапка с заполненностью, сетка игроков со статусом оплаты, лист ожидания |
| Оплаты по местам, журнал | `events/_components/PaymentSeats`, `EventTimeline` | `Card` | Полоса мест (оплачено / абонемент / ждёт); лента событий |
| Блок серии (`screens-schedule.jsx`) | `events/new/_components/RecurrenceBlock` | `Segmented`, `ChipButton`, `Card cool`, `Chip`, `Numeral` | Серия тренировок: `useRecurrence` (состояние), `RecurrenceControls` (один раз / каждую неделю, дни, срок) в форме и `SeriesPreview` (число тренировок, даты, нехватка credits) справа. `useRecurrence` + `RecurrenceControls` — и в «Новой тренировке» Mini App |
| Карточка плана | `plans/_components/PlanCard` | `Card`, `Numeral`, `Divider`, `Chip`, `Menu` | План абонемента в списке и превью формы |
| Ячейка игрока | `members/_components/MemberCell` | `Avatar` | Аватар, имя (14 / 600), ник Telegram (13) |
| Таблица игроков | `members/_components/MembersTable` | `Table`, `Chip`, `Menu` | Колонки «Игрок (с ником) · Роль (по ней сортировка по умолчанию) · Активность · Абонемент · Баланс», сортировка по каждой; роль — цветной бейдж, блокировка — бейджем на месте роли, заблокированные внизу; без абонемента — «Без абонемента» |
| Вкладки состава | `members/_components/MemberTabs` | `Segmented` | Все / Активные / Заблокированы со счётчиками; узко — прокрутка |
| Окно игрока | `members/_components/PlayerDialog` | `Dialog` (`lg`, `lead`, `actions`, `closeButton`), `Avatar`, `Chip`, `Stat`, `Segmented`, `List` + `ListRow`, `DateBadge`, `ToneIcon`, `IconButton` | Всё об игроке в группе: роль, ник, с какого дня; тренировки / неявки / баланс; вкладки «Тренировки», «Платежи» (с чеками), «Абонементы» |
| Заявки на вступление | `members/_components/MemberRequests` | `Card paper` + `Card tone`, `Button`, `Avatar`, `IconButton` | Над вкладками белая панель, в ней серые горизонтальные карточки слева направо с переносом (сетка `auto-fill`, от 300 px): фото, имя, ник, когда подана; зелёная «Принять» / красная «Отклонить» (`IconButton success / danger`) |
| Окно «Пригласить игрока» | `members/_components/InviteDialog` | `Dialog` (`actions`, `closeButton`) | Без ссылки на экране: «Скопировать ссылку», «Отправить в Telegram» |
| Окна действий над игроком | `members/_components/MemberDialogs`: `MemberSummary`, `MemberConfirmDialog`, `IssueSubDialog` | `Dialog`, `List tone` + `ListRow`, `Avatar`, `Select`, `Notice` | Блокировка / удаление (кто + последствия), «Начислить абонемент» (план и итог, без оплаты) |
| Форма записи кассы | `ledger/new/_components/LedgerEntryForm` | `Segmented`, `Field`, `ChipButton`, `Select`, `TextArea`, `Card` | Поступление / расход с балансом после записи |
| Касса по неделям / месяцам (отчёты) | `reports/_components/CashFlowChart` | токены | `series` отчёта в копейках: поступления над расходами, легенда |
| Меню, карточки и строки настроек | `settings/_components/SettingsNav`, `SettingsCard`, `SettingsRow` | `Card`, `next/link` | Вкладки настроек в URL, карточка-раздел, строки списков |
| Разделы настроек | `settings/_tabs/*Tab` | `SettingsCard`, `SettingsRow`, контролы DS | Содержимое раздела `?tab=`. Те же панели — экраны «Настроек группы» Mini App (`/mini/org/settings/[tab]`); узкая раскладка — `@media` в кабинете и `@container vt-narrow` в Mini App. `AccessTab requestsHref` — куда ведут «Заявки» |
| Окно зала | `_components/VenueDialog` | `Dialog`, `Field` | Новый зал / правка: название, адрес, аренда. Раздел «Площадки», «Добавить зал» в форме события кабинета и Mini App |
| Окно тренера | `_components/CoachDialog` | `Dialog`, `Field` | Новый тренер / переименование (25.11.2026). Раздел «Тренеры», «Добавить тренера» в форме события кабинета и Mini App |
| Раздел «Площадки» | `_components/VenuesPanel` | `SettingsCard`, `SettingsRow`, `Menu`, `ToneIcon` | Залы группы — `/cabinet/venues` и `/mini/org/venues` (25.11.2026, был вкладкой настроек `VenuesTab`) |
| Раздел «Тренеры» | `_components/CoachesPanel` | `SettingsCard`, `SettingsRow`, `Menu`, `Avatar` | Тренеры группы — `/cabinet/coaches` и `/mini/org/coaches` (25.11.2026) |
| Тренер и заметка события | `events/_components/CoachNoteDialog` | `Dialog`, `Select`, `TextArea` (`showCount`, `hint`) | Правка тренера и заметки в карточке события кабинета и Mini App организатора (25.11.2026) |

### Админка платформы — [`web/app/admin/`](../web/app/admin/layout.tsx)

Без макета, спроектирована в коде (15.10.2026). Описание — [`../pages/admin.md`](../pages/admin.md).

| Блок | Код (`web/app/admin/…`) | Из чего собран | Что делает |
|---|---|---|---|
| Оболочка | `_components/AdminShell` | `WebShell`, `SideNav`, `Logo`, `Chip`, `Button`, `EmptyState`, `OverlayProvider` | Доступ по `user.isAdmin` (`GET /me`), разделы со счётчиками запросов периода и неоплаченных счетов, «В кабинет»; не админ — «Нет доступа» |
| Страница | `_components/AdminPage` | `TopBar` | Шапка и поля содержимого, как `CabinetPage`; `fill` — на высоту окна (28.11.2026) |

Общий для кабинета и Mini App хук `web/app/_components/useCreditsRequired.ts` (`useConfirm`): `402 credits_required` → окно «Не хватает credits» с балансом и переходом в «Credits & биллинг».

### Mini App — [`web/app/mini/`](../web/app/mini/layout.tsx)

Перенесено из прототипа `app/src/*.jsx`. Описание — [`../pages/mini-app.md`](../pages/mini-app.md). Код — `web/app/mini/_components/`.

| Блок прототипа | Код | Из чего собран | Что делает |
|---|---|---|---|
| `.vt-phone.vt-frame` + роль из ссылки | `MiniStage` | `Phone`, `OverlayProvider`, `Segmented`, `Button`, `Heading` | Сцена демо: телефон, слева переключатель «Игрок / Организатор»; ≤ 480px — только экран. Роль из ссылки запуска или запомненная (`_lib/role.ts`) |
| экран с `MiniHeader` и `TabBar` / `OrgTabBar` | `MiniPage` | `MiniScreen`, `MiniHeader`, `TabBar`, `useActionSheet` | Экран: шапка с «назад» (и кнопка Telegram), таб-бар роли с активной вкладкой по адресу, меню организатора |
| шапка главной: логотип + название + шеврон | `GroupSwitch` | `Card paper as="button"`, `OrgAvatar`, `Icon` | Переключатель группы / организации |
| — | `GroupMenu` | `ActionSheet content`, `Card as="button"` (`hero` / `tone`), `ToneIcon`, `Numeral weight={600}`, `Button ghost`, `OrgAvatar` | «Меню группы» организатора (25.11.2026): шапка группы со «Сменить» (только если групп под управлением больше одной), плитки 3 в ряд — «Создать тренировку», «События», «Абонементы», «Отчёт», Credits (баланс или дни бесплатного периода; без биллинга плитки нет, «Создать» на две колонки), «Настройки» |
| — | `EventFacts` | `Card paper` / `Card as="button"`, `Icon`, `Button link decorative` | Экран события игрока (25.11.2026): факты плитками 2 × 2 — зал (плитка открывает карту), время, тренер, стоимость |
| — | `EventSkeleton` | `SkeletonGroup`, `Skeleton`, `Card paper`, `ListSkeleton` | Болванка экрана события игрока и организатора на время загрузки (25.11.2026): факты 2 × 2 как `EventFacts` и строки состава |
| — | `EventPlayers` | `Caption`, `Meter`, `Card paper`, `Avatar`, `Icon` | «Кто идёт» на экране события (25.11.2026): весь основной состав по два в ряд, «+1» — «Гость …», пустой состав — строка «Будьте первым» |
| — | `EventMenu` | `Card as="button"`, `ToneIcon` | Меню «⋯» события игрока (25.11.2026) в `content` шторки — по образцу «Меню группы»: шапка события и плитки действий в ряд (карта, отменить запись, выйти из очереди) |
| — | `BookFlow` (`useBookFlow`) | `useActionSheet` (`content`, `onDismiss`), `Stepper`, `Card tone`, `Button`, `Heading` | Запись шторкой вместо экрана `/book` (25.11.2026): «сколько мест» (если можно несколько), «Вы записаны!» — «Оплатить сейчас» / «Оплачу позже» → главная |
| строка события (дата, название, места) | `EventRow` | `ListRow`, `DateBadge`, `Meter` | Событие в списке: шкала мест на всю ширину текста и число, статус справа |
| `.vt-cap` + блок | `Section` | `Caption` | Секция экрана с действием справа: 20 до секции, капшен — в 8 от блока |
| — | `GroupCatalog` | `Section`, `Select`, `List`, `ListRow`, `OrgAvatar`, `Chip`, `EmptyState`, `useActionSheet` | Каталог групп города на главной игрока без группы: выбор города (запоминается), строки групп, шторка «Вступить» / «Подать заявку» |
| плашка-пояснение `background: --vt-bone` / `--vt-amber-soft` | `Hint` | `Card cool / warm`, `Icon` | Справка под блоком |
| деления абонемента | `SessionBar` | токены | Сессии делениями, вид на герое |
| `NotifFeed` | `NotifFeed` | `Card paper`, `ToneIcon`, `Button`, `Caption` | Лента уведомлений по дням, непрочитанные с точкой |
| — | `EmptyCourt` | `Card paper`, токены | Пустое состояние «площадка» (22.11.2026): корт сверху с сеткой и мячом, заголовок, пояснение. Нажатие (или Enter / пробел) — удар по мячу со звуком (`ballSound.ts`, синтез Web Audio), мяч перелетает через сетку и приземляется с глухим стуком. Главная игрока без будущих тренировок |
| — | `EmptyBell` | `Card paper`, токены, Web Audio | Пустые «Уведомления» игрока (25.11.2026): колокольчик дремлет на корте; нажатие (Enter / пробел) — просыпается, качается и звенит (`bellSound.ts`, синтез без файла) |
| — | `EmptyTicket` | `Card paper`, токены, Web Audio | Пустые «Мои абонементы» (26.11.2026): билет на 8 тренировок на оранжевой плитке; нажатие (Enter / пробел) — компостер пробивает тренировку со звуком (`ticketSound.ts`, синтез без файла), пробиты все — билет снова чистый. `action` — кнопка внутри панели |
| — | `SubPass` (+ тип `PassTicket`) | `Card paper`, `Numeral`, токены | Абонемент игрока билетом на «Моих абонементах» (26.11.2026): тот же билет, что в `EmptyTicket` — потраченные пробиты, остаток на корешке; следующие из очереди — белыми билетами под ним; закончившийся (`expired`) — серым, всё пробито. Строка срока, заголовок с пояснением и кнопка — внутри панели |
| — | `NextGameHero` | `Card hero / amber / paper as="button"`, `Meter`, `Numeral`, `Button decorative` | Ближайшая игра на главной игрока (24.11.2026): записан — синяя с плашкой «Вы идёте», лист ожидания — жёлтая с «В очереди · N-й» / «Занять место»; нет — белая с «Записаться»; одна раскладка; «5 из 14» и «свободно N мест» |
| — | `SubTile` | `Card warm as="button"`, `Icon`, `Numeral`, токены | Плитка абонемента на главной игрока (26.11.2026, вариант A): уменьшенный билет `SubPass` на оранжевой плитке и строка под ним; `kind` — empty («×8», купить) / pending (белый пунктиром, часы) / current (жёлтый, потраченные пробиты; `next` — белый билет из-под текущего) / ended (серый, всё пробито) |
| — | `ScheduleTile` | `Card paper`, `Button` | Плитка «Расписание» на главной игрока (25.11.2026): дни текущей недели с отметками (кольцо — игра группы, точка — моя запись); высокая — дни столбиком и «Смотреть все», `compact` — дни строкой под плиткой абонемента |
| — | `schedule/_components/WeekStrip` | `Card paper`, `IconButton` | Лента дней недели на экране «Расписание»: выбранный день — `--vt-blue-soft-tile` с синей обводкой, сегодня — синим; неделя листается стрелками и свайпом (дорожка из трёх недель едет за пальцем, порог 20% ширины, на краю — пружина). Ячейка дня — своя кнопка (исключение `no-raw-control` с причиной) |
| — | `schedule/_components/ScheduleCard` | `Card paper as="button"`, `Chip`, `Numeral`, `Icon` | Карточка события в расписании: время + название (до 2 строк) + бейдж участия, разделитель, всегда 4 факта 2×2 (длительность, тренер / «Без тренера», зал, «записано N из M» — полный зал жёлтым), заметка организатора серой плашкой |
| — | `profile/_components/ProfileCard` | `Card paper`, `Avatar` | Карточка «Профиля» (25.11.2026): фото, имя и ник из Telegram |
| — | `org/_components/EntryDialog` | `Dialog`, `Field`, `ChipButton`, `Segmented`, `DatePicker` | Ручная запись кассы организатора (поля формы кабинета): «Касса» и «Расход» на обзоре |
| — | `org/plans/_components/MiniPlanForm` | `MiniPage`, `ChipButton`, `Stepper`, `Field`, `Toggle`, `Section` | Создание и правка плана абонемента — правила формы кабинета |

### Флаги по локальным компонентам
- `PhoneMock`: в макете экран нарисован мелкими значениями (кегли 7.5–11px, радиусы 5–18) — это уменьшенная копия Mini App. В коде экран собран в натуральную величину из компонентов DS, поэтому пропорции отличаются от макета в пределах 1–2px.
- `PhoneMock`: вкладки таб-бара в макете — квадраты-заглушки; оставлены как в макете (не иконки).
- `SeatsBar`: в Brand System такой шкалы нет (там непрерывная `Meter` и `SeatsMini`). Кандидат на перенос в DS, если появится в Mini App.
- `Notice` перенесён в DS (15.10.2026, понадобился кабинету и админке) — [`../components/notice.md`](../components/notice.md).
- `Spinner`, `OrDivider`: кандидаты в DS (алерт из `app-nav.jsx`, `.vt-divider`) — решение дизайнера.
- `RecurrenceBlock`: есть в Brand System («блок серии тренировок»), но в DS не перенесён — кандидат на `describe-component`.
- `BarChart`, `CashFlowChart`: кандидаты в DS, если графики понадобятся второму экрану.
- `ToneIcon` и `DateBadge` перенесены в DS (15.10.2026), когда понадобились Mini App: `components/tone-icon.md`, `components/date-badge.md`.
- `IconTile`: радиусы 15 и 11 из макета сняты к `--r-btn` 14 и `--r-btn-sm` 12.
