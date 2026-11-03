# Иконки (Icon)

> **Источник:** `art/Volley Time Brand System.html` → `atoms.jsx`, компонент `Icon`. В коде набор — `design-system/src/icons.art.tsx` (**производный**, руками не править).

Один набор контурных иконок 24×24 на весь продукт и лендинг.

## Правила рисунка
- Контур без заливки, скруглённые концы и стыки, цвет — `currentColor`.
- Геометричные, без фигурок людей «в стиле иллюстрации».

## Набор (44)

Навигация и действия: `home` `calendar` `ticket` `user` `users` `settings` `menu` `more` `search` `filter` `plus` `close` `check` `edit` `trash` `copy` `link` `send` `flag` (пожаловаться) `chat` (поддержка, переписка) `paperclip` (вложение) `logout`
Стрелки: `chevronR` `chevronL` `chevronD` `arrowR` `arrowU` `arrowD`
Домен: `bell` `pin` `clock` `wallet` `card` `chart` `building` `globe` `qr` `gift` `star` `tg`
Спорт и категории: `ball` `trophy` `shirt` `arena` `party` `bus` `court`

Каталог с именами — Storybook → «Основы / Icon».

## Размер и толщина

| Где | `size` | `strokeWidth` |
|---|---|---|
| По умолчанию | 18 | 1.6 |
| Крупная иконка в плашке 48 | 24 | 1.8 |
| Иконка в кнопке | 14 / 16 / 18 по размеру кнопки | 2 |
| Иконка в плашке 34 | 17 | 2.2 |
| Мелкая иконка в чипе, галочка в списке | 12–20 | 2.4 |

## Цвет
Иконка наследует цвет текста. Отдельный цвет — классом страницы с токеном: галочка-обещание — `--vt-grass`, знак Telegram в бейдже — `--vt-tg-blue`.

## Доступность
- `Icon` ставит `aria-hidden`: иконка декоративна, смысл — в тексте рядом.
- Кнопка только с иконкой обязана иметь `aria-label` (такого варианта `Button` пока нет).

## Синхронизация
`npm run art:sync -- --icons` перечитывает `atoms.jsx` из макета и перезаписывает `icons.art.tsx`. Имя в коде = имя в макете в camelCase (`chevron-d` → `chevronD`). **Свои контуры не рисуются**: нужной иконки нет → заглушка + флаг.

## Флаги
- Иконки лендинга совпадают с набором Brand System (те же контуры), отдельного набора нет.
- Системные значки статус-бара телефона (сеть, Wi-Fi, батарея) — часть компонента `StatusBar`, в набор не входят.

## Code
> Мост «макет → код». Держать в синхроне с `@volley/design-system`.

### `Icon` (`atoms.jsx`), инлайн-SVG Landing → `Icon`

- **Код:** `import { Icon, type IconName } from '@volley/design-system'`
- **Маппинг:**

  | Макет | Проп кода |
  |---|---|
  | `<Icon name="chevron-d">` | `name="chevronD"` |
  | `size={14}` | `size={14}` |
  | `sw={2.4}`; `stroke-width="2.4"` | `strokeWidth={2.4}` |
  | `stroke="var(--vt-grass)"` | класс страницы с `color: var(--vt-grass)` |
  | инлайн-SVG Landing с тем же контуром (`m5 12 5 5 9-11` и т.п.) | `name` по совпадению контура: `check`, `tg`, `bell`, `users`, `wallet`, `user`, `chart`, `ticket`, `arrowD`, `arrowU`, `plus` |

- **Не реализовано в коде / заглушки:** иконки сборов `CampaignIcon` (иконка в цветной плашке) — не перенесены.
