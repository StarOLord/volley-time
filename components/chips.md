# Чипы (Chip)

> **Источник:** `art/Volley Time Brand System.html` → «Компоненты» → Chips · статусы; «Доменные паттерны» → Статусная модель. Класс макета — `.vt-chip`.
>
> Размер `md`, форма-пилюля и тон `accent` — слой лендинга (`art/Volley Time Landing.html`, класс `.chip`).

Короткая метка: статус, тег, счётчик, бейдж. Не кнопка.

## Анатомия
- Контейнер без обводки, скругление `--r-chip` (или пилюля).
- Текст Golos Text 600, одна строка.
- Необязательно: иконка 12px (контур 2.4) или точка-индикатор перед текстом.

## Тона

| `tone` | Фон | Текст | Смысл |
|---|---|---|---|
| `neutral` | `--vt-ctl-chip` | `--vt-ctl-ink` | Нейтральный факт: «за 2 ч», «до 3 мест». **Заливку даёт поверхность** |
| `solid` | `--vt-ink` | `--vt-paper` | Роль: «Владелец» |
| `flame` | `--vt-accent-soft` | `--vt-flame-ink` | Состав, «+N мест» |
| `orange` | оранжевый 12% | `--vt-orange-ink` | Акцент энергии |
| `accent` | `--vt-orange` | `--vt-on-accent` | Бейдж: «Популярный» |
| `amber` | `--vt-amber-soft` | `--vt-amber-ink` | Нужно действие: «Ждёт оплаты» |
| `grass` | `--vt-grass-soft` | `--vt-grass-ink` | В порядке: «Оплачено», свободные места |
| `rose` | `--vt-rose-soft` | `--vt-rose-ink` | Мест нет, ошибка |
| `mine` | `--vt-mine` | `--vt-on-hero` | Моё участие: «Иду» |
| `queue` | `--vt-accent-soft` | `--vt-flame-ink` | Моё участие: «В очереди · 2-й» |
| `state` | `--vt-bone-2` | `--vt-ink-3` | Состояние события: «Запись закрыта», «Прошла»; оплата абонементом |

## Размеры и форма

| Проп | Значение |
|---|---|
| `size="sm"` (по умолчанию) | padding 4 × 8, `--fs-xs` 12 — продукт |
| `size="md"` | padding 6 × 12, `--fs-sm` 13 — лендинг |
| `pill` | Радиус `--r-pill` вместо `--r-chip` |
| `dot` | Точка 6px цвета текста перед подписью |

## Поведение
- Не интерактивен: нет hover и фокуса. Выбор из вариантов — [чип-кнопки](chip-buttons.md) (`ChipButton`).
- Текст не переносится; длинные подписи сокращать: «абон.».

## Правила статусов
Оси **не смешиваются в одном чипе** (см. `../PATTERNS.md` → «Статусная модель»): участие — `mine` / `queue`, событие — `state`, оплата — `amber` / `grass` / `state`. «Иду» остаётся синим и после закрытия записи — рядом ставится серый `state`.

## Доступность
- Смысл несёт слово, цвет — дополнение.
- Иконка внутри чипа декоративна (`aria-hidden` ставит `Icon`).

## Связанные компоненты
- [cards.md](cards.md) — откуда `neutral` берёт заливку.
- [meter.md](meter.md) — места показываются шкалой и числом, а не чипом.

## Флаги
- Padding `sm` в макете 4 × 9 (вне сетки) → 4 × 8.
- `mine` в Dark: макет ссылается на необъявленный токен `--vt-flame-bright` с fallback `#3B4CD6` — взят fallback (расширение `--vt-mine`).
- Нейтральный чип на холсте в Landing залит `--vt-bone`, по Brand System — `--vt-bone-2`. В коде — по Brand System.
- `accent`, `md`, `pill` — из Landing, в Brand System их нет.

## Code
> Мост «макет → код». Держать в синхроне с `@volley/design-system`.

### `.vt-chip` (Brand System), `.chip` (Landing) → `Chip`

- **Код:** `import { Chip } from '@volley/design-system'`
- **Маппинг вариантов:**

  | Макет | Проп кода |
  |---|---|
  | `.vt-chip` без модификатора | `tone="neutral"` (по умолчанию) |
  | `.vt-chip--solid` | `tone="solid"` |
  | `.vt-chip--flame` | `tone="flame"` |
  | `.vt-chip--orange` | `tone="orange"` |
  | `.vt-chip--amber` | `tone="amber"` |
  | `.vt-chip--grass` | `tone="grass"` |
  | `.vt-chip--rose` | `tone="rose"` |
  | `.vt-chip--mine` | `tone="mine"` |
  | `.vt-chip--queue` | `tone="queue"` |
  | `.vt-chip--state` | `tone="state"` |
  | `.vt-chip--dot` | `dot` |
  | `.chip` (Landing) | `size="md" pill` |
  | `.chip.badge` (Landing, оранжевый) | `tone="accent" size="md" pill` |
  | `.chip` с инлайн-фоном `--vt-grass-soft` / `--vt-amber-soft` / `--vt-accent-soft` | `tone="grass"` / `"amber"` / `"flame"` |
  | мелкие плашки макета телефона (`.pl`, `.ck`) | `Chip` размера `sm` с тоном по смыслу |

- **Не реализовано в коде / заглушки:** чип-кнопка (`<button class="vt-chip">`, «Формы и контролы») — отдельный компонент `ChipButton` ([chip-buttons.md](chip-buttons.md)); чип «Иду» на синей поверхности (`MyChip onDark`: белый фон, синий текст) — нет варианта.
