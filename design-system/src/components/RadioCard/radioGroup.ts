'use client';

/* Общая клавиатурная логика для элементов role="radio", которые страница собирает
   в контейнер role="radiogroup" (RadioCard, ChipButton role="radio").
   - Стрелки ← → ↑ ↓ и Home / End переносят фокус на соседний доступный элемент
     группы и сразу выбирают его (click) — выбор следует за фокусом, как у нативного радио.
   - Roving tabindex: в порядке Tab участвует только выбранный элемент группы
     (или первый доступный, если ничего не выбрано). */
import { useCallback, useEffect, useRef } from 'react';
import type { ForwardedRef, KeyboardEvent } from 'react';

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

function groupItems(el: HTMLElement): HTMLElement[] | null {
  const group = el.closest('[role="radiogroup"]');
  if (!group) return null;
  return Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]')).filter(
    r => !(r as HTMLButtonElement).disabled && r.getAttribute('aria-disabled') !== 'true',
  );
}

/** Обработчик onKeyDown для элемента радиогруппы. Вне radiogroup ничего не делает. */
export function moveInRadioGroup(e: KeyboardEvent<HTMLElement>): void {
  const isStep = e.key in STEP;
  if (!isStep && e.key !== 'Home' && e.key !== 'End') return;
  const items = groupItems(e.currentTarget);
  if (!items || items.length === 0) return;
  const i = items.indexOf(e.currentTarget);
  let next: number;
  if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  else next = ((i < 0 ? 0 : i) + STEP[e.key] + items.length) % items.length;
  e.preventDefault();
  items[next].focus();
  if (items[next] !== e.currentTarget) items[next].click();
}

/** Roving tabindex для элемента группы + слияние с внешним ref.
 *  Возвращает callback-ref, который вешается на элемент. */
export function useRadioGroupItem<T extends HTMLElement>(checked: boolean, managed: boolean, outer: ForwardedRef<T>) {
  const node = useRef<T | null>(null);

  useEffect(() => {
    const el = node.current;
    if (!el || !managed) return;
    const items = groupItems(el);
    if (!items) {
      el.removeAttribute('tabindex');
      return;
    }
    const anyChecked = items.some(r => r.getAttribute('aria-checked') === 'true');
    el.tabIndex = checked || (!anyChecked && items[0] === el) ? 0 : -1;
  });

  return useCallback(
    (el: T | null) => {
      node.current = el;
      if (typeof outer === 'function') outer(el);
      else if (outer) outer.current = el;
    },
    [outer],
  );
}
