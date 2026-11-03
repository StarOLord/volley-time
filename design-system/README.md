# @volley/design-system

Переиспользуемые React-компоненты Volley Time + Storybook.

Стек согласован с [`FRONTEND_TECHNOLOGY.md`](../FRONTEND_TECHNOLOGY.md): **React**, стилизация на CSS-токенах
(`src/styles/tokens.css` — источник истины токенов) через CSS Modules. **Без Tailwind** (правило
неизменности стека). Правила работы — [`CLAUDE.md`](../CLAUDE.md).

## Запуск

```bash
npm install                                   # из корня репозитория (workspaces)
npm --prefix design-system run storybook      # http://localhost:6007
npm --prefix design-system run build-storybook
```

## Структура

```
src/
  styles/tokens.css     — токены (Light + Dark). Производный: руками не править
  styles/fonts.css      — @font-face Golos Text и Oswald (производный) + fonts/*.woff2
  styles/global.css     — подключение шрифтов, reset, ссылки, фокус, reduced motion, .ds-ic
  icons.art.tsx         — набор иконок из макета (производный)
  icons.tsx             — <Icon name=… />
  assets/logo/          — знак логотипа: цветной и для тёмной поверхности (производные)
  components/
    Button/  Chip/  Card/  Avatar/  Meter/  Logo/  Typography/
  index.ts              — публичный API (барелл-экспорт)
tokens/
  art-snapshot.json     — архив: снапшот токенов старого макета (не поддерживается)
  tokens-map.json       — архив: откуда пришли токены вне макета (не поддерживается)
```

Каждый компонент = `Component.tsx` + `Component.module.css` + `Component.stories.tsx`.

## Компоненты

| Компонент | Назначение | Описание |
|---|---|---|
| `Button` | Кнопка: primary / accent / ink / ghost, размеры sm / md / lg | [buttons.md](../components/buttons.md) |
| `Chip` | Чип, статус, бейдж | [chips.md](../components/chips.md) |
| `Card` | Поверхность; задаёт вид контролов внутри | [cards.md](../components/cards.md) |
| `Avatar`, `AvatarStack` | Монограмма участника, стопка | [avatars.md](../components/avatars.md) |
| `Meter`, `capacityTone` | Шкала заполненности и её цвет-код | [meter.md](../components/meter.md) |
| `Heading`, `Numeral`, `Caption` | Заголовок, число, капшен | [typography.md](../components/typography.md) |
| `Logo` | Знак и слово VolleyTime | [logo.md](../components/logo.md) |
| `Icon` | Контурная иконка из набора макета | [icons.md](../components/icons.md) |

Что ещё не перенесено из Brand System — [`components/README.md`](../components/README.md).

## Подключение в приложении

```tsx
// корневой layout — один раз
import '@volley/design-system/styles/tokens.css';
import '@volley/design-system/styles/global.css';

// страница
import { Button, Card, Heading } from '@volley/design-system';
```

Импорт только из корня пакета (ds-lint: `no-deep-import`). В Next.js пакет транспилируется через
`transpilePackages`.
