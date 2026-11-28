'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

/* Растворение контента под парящей панелью (TabBar, парящая кнопка MiniScreen). Не входит в публичный API.
   Ищет прокручиваемое тело MiniScreen среди соседей слоя растворения и говорит, есть ли под панелью контент:
   пока не долистали до конца — true. */
export function useUnderFade(fadeRef: RefObject<HTMLElement | null>): boolean {
  const [under, setUnder] = useState(false);
  useLayoutEffect(() => {
    const parent = fadeRef.current?.parentElement;
    // Прокручиваемое тело MiniScreen — сосед слоя
    const body = parent && Array.from(parent.children).find(el => getComputedStyle(el).overflowY === 'auto');
    if (!(body instanceof HTMLElement)) return;
    // Нижний отступ тела — место под панель: пока он не прокручен целиком, контент ещё под ней
    const update = () => {
      const pad = parseFloat(getComputedStyle(body).paddingBottom) || 0;
      setUnder(body.scrollHeight - body.scrollTop - body.clientHeight > pad - 24);
    };
    body.addEventListener('scroll', update, { passive: true });
    // Высота контента меняется (данные догрузились) — следим за телом и его блоками
    const ro = new ResizeObserver(update);
    const watch = () => {
      ro.observe(body);
      Array.from(body.children).forEach(c => ro.observe(c));
      update();
    };
    const mo = new MutationObserver(watch);
    mo.observe(body, { childList: true });
    watch();
    return () => {
      body.removeEventListener('scroll', update);
      ro.disconnect();
      mo.disconnect();
    };
  }, [fadeRef]);
  return under;
}
