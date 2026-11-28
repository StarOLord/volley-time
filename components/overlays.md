# Оверлеи страницы (OverlayProvider)

> **Источник:** ⚑ **нет в Brand System — взято из макета кабинета, ждёт появления в Brand System.** `art/Volley Time Кабинет организатора.html` → `app-nav.jsx` → `useNavState` / `NavOverlays`: `nav.toast(msg)`, `nav.alert(cfg)`, `nav.sheet(cfg)`.

Один провайдер в корне приложения, который держит тост, алерт-подтверждение и шторку действий, и хуки, через которые страница вызывает их императивно — как `nav.*` в макете.

## Состав
- [`Toast`](toast.md) — `useToast()`; один тост за раз, 2,4 с.
- [`Dialog`](dialog.md) — `useConfirm()`; промис с ответом.
- [`ActionSheet`](action-sheet.md) — `useActionSheet()`.

## Подключение
Один раз — в корневом layout (клиентский компонент в Next.js):

```tsx
'use client';
import { OverlayProvider } from '@volley/design-system';

export function Providers({ children }: { children: React.ReactNode }) {
  return <OverlayProvider>{children}</OverlayProvider>;
}
```

## Поведение
- `toast(message, { tone? })` — показать тост; новый заменяет текущий.
- `confirm({ title, description?, confirmLabel, cancelLabel?, danger? })` → `Promise<boolean>`: `true` — подтвердили, `false` — «Отмена», Escape или подложка. Новый `confirm` при открытом алерте закрывает прежний с `false`.
- `openSheet({ title?, sub?, items, cancelLabel?, content?, 'aria-label'?, onDismiss? })` — открыть шторку (`content` — свой блок над строками, функция получает `close`; `onDismiss` — шторку отклонили закрывающей кнопкой, подложкой или Escape: «Оплачу позже» → на главную) (`cancelLabel` — текст закрывающей кнопки: «Отмена» по умолчанию, «Закрыть» — для выбора из списка); выбор строки закрывает шторку и вызывает её `onSelect`. Из `onSelect` можно сразу вызвать `confirm()` — фокус и Escape переходят к алерту, после него фокус вернётся на исходную кнопку.
- Хуки вне провайдера бросают ошибку с подсказкой «должен быть внутри `<OverlayProvider>`».
- Порталы — после монтирования; на сервере провайдер рендерит только детей.
- `subscribeModal(fn)` — подписка на верхний открытый слой: `'none' | 'dialog' | 'sheet'` (сразу сообщает текущее, возвращает отписку). Для хрома оболочки вне страницы: Mini App красит шапку и нижнюю полосу Telegram в тон подложки, пока открыта шторка или диалог.

## Когда использовать
- Страница вызывает подтверждение / шторку / тост из обработчика — хуки.
- Состояние оверлея — часть разметки страницы (например, шторка открыта по адресу) — декларативные `Dialog` / `ActionSheet` с `open`.

## Флаги
- ⚑ Провайдера нет в Brand System — механизм взят из макета кабинета (`app-nav.jsx`), ждёт появления в Brand System.
- Поповер `nav.popover` (меню «⋯» на десктопе) сюда не входит — это отдельный компонент `Menu`.

## Code
> Мост «макет → код». Держать в синхроне с `@volley/design-system`.

### `useNavState` + `NavOverlays` (app-nav.jsx) → `OverlayProvider`

- **Код:** `import { OverlayProvider, useToast, useConfirm, useActionSheet } from '@volley/design-system'`
- **Маппинг:**

  | Макет | Код |
  |---|---|
  | `NavOverlays` + `useNavState` (оверлеи) | `OverlayProvider` |
  | `nav.toast(msg)` | `const toast = useToast(); toast(msg)` |
  | `nav.alert({ title, body, confirm, danger, onConfirm })` | `const confirm = useConfirm(); if (await confirm({ title, description, confirmLabel, danger })) onConfirm()` |
  | `nav.sheet({ title, sub, items })` | `const openSheet = useActionSheet(); openSheet({ title, sub, items })` (`'---'` → `'divider'`, `onClick` → `onSelect`, `check` → `checked`) |

- **Типы:** `ConfirmOptions`, `ConfirmFn`, `SheetOptions`, `OpenSheetFn`, `ToastFn`, `ToastOptions`, `ModalState`.
- **Хром вне страницы:** `import { subscribeModal } from '@volley/design-system'`; `useEffect(() => subscribeModal(state => …), [])` — `state`: `none` / `dialog` / `sheet`.
- **Не реализовано в коде / заглушки:** `nav.popover` (поповер-меню) — компонент `Menu`; навигационный стек `push / back / reset` — роутинг Next.js, не дизайн-система.
