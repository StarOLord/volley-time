# Тоновая иконка (ToneIcon)

> **Где используется:** кабинет — уведомления, сборы, залы; Mini App — уведомления, сборы, журнал кассы.

Иконка в тоновой плитке: тип записи, категория сбора. Декоративна — смысл несёт текст рядом. Перенесена из локального компонента кабинета, когда понадобилась Mini App.

## Анатомия
- Плитка с тональной заливкой `--vt-<тон>-soft` и иконкой `--vt-<тон>-ink`, контур 1.8.

## Варианты

| `tone` | Фон | Иконка | Когда |
|---|---|---|---|
| `flame` | `--vt-accent-soft` | `--vt-flame-deep` | Записи, новый игрок |
| `grass` | `--vt-grass-soft` | `--vt-grass-ink` | Оплата подтверждена, приход |
| `amber` | `--vt-amber-soft` | `--vt-amber-ink` | Ждёт действия: платежи, мало credits |
| `rose` | `--vt-rose-soft` | `--vt-rose-ink` | Отмена, расход |
| `orange` | `--vt-orange-soft` | `--vt-orange-ink` | Сбор на инвентарь |
| `cool` | `--vt-blue-soft-tile` | `--vt-flame-deep` | Турнир, справка |
| `bone` / `ink` | `--vt-bone` | `--vt-ink-3` / `--vt-ink` | Служебное, зал |

## Размеры

| `size` | Плитка | Радиус | Иконка | Когда |
|---|---|---|---|---|
| `xs` | 32 | `--r-sm` | 16 | Строка журнала кассы (Mini App) |
| `sm` (по умолчанию) | 38 | `--r-chip` | 18 | Уведомление, зал |
| `md` | 48 | `--r-tile` | 24 | Сбор |

## Состояния
Статичная, без состояний.

## Доступность
- `aria-hidden`: значение дублируется текстом строки.

## Когда использовать / не использовать
- Да: тип записи в ленте и списке.
- Нет: пустой раздел — `EmptyState` (плитка внутри него).

## Связанные компоненты
- [empty-state.md](empty-state.md) — те же тона плитки.
- [list.md](list.md) — ведущий элемент строки.

## Флаги
- Размер `xs` добавлен для журнала кассы Mini App (в прототипе плашка 30 × 30, радиус 8 → 32, `--r-sm`).

## Code
> Держать в синхроне с `@volley/design-system`.

### `CampaignIcon`, `NotifIcon` прототипа, плашка прихода/расхода → `ToneIcon`

- **Код:** `import { ToneIcon } from '@volley/design-system'`; типы — `ToneIconProps`, `ToneIconTone`, `ToneIconSize`.
- **Пропсы:** `icon: IconName`, `tone?` (по умолчанию `bone`), `size?` (`xs` | `sm` | `md`, по умолчанию `sm`), `className?` — раскладка.
- **Маппинг:**

  | Прототип | Код |
  |---|---|
  | `<CampaignIcon name="ball" size={44}/>` | `<ToneIcon icon="ball" tone={CAMPAIGN_ICONS.ball.tone} size="md" />` |
  | `<NotifIcon tone="amber" icon="wallet"/>` | `<ToneIcon icon="wallet" tone="amber" />` |
  | `<div style={{width:30, background: in ? grass-soft : rose-soft}}><Icon arrow-d/></div>` | `<ToneIcon icon="arrowD" tone="grass" size="xs" />` |

- **Не реализовано в коде / заглушки:** вид на синей поверхности (`CampaignIcon onDark`) — на герое иконка без плитки.
