'use client';

/* Внутренние помощники для выпадающих панелей (Select, Menu). Не входят в публичный API. */
import { useEffect, useLayoutEffect, useState } from 'react';
import type { CSSProperties, MutableRefObject, Ref, RefObject } from 'react';

export type PopoverPlacement = 'bottom' | 'top';

/** Зазор между триггером и панелью, px (как в макете: top: calc(100% + 6px)). */
const GAP = 6;

/** Панель открывается вниз; если снизу не хватает места, а сверху его больше — вверх. */
export function useFlipPlacement(
  open: boolean,
  anchorRef: RefObject<HTMLElement>,
  panelRef: RefObject<HTMLElement>,
): PopoverPlacement {
  const [placement, setPlacement] = useState<PopoverPlacement>('bottom');
  useLayoutEffect(() => {
    if (!open) {
      setPlacement('bottom');
      return;
    }
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const r = anchor.getBoundingClientRect();
    const need = panel.offsetHeight + GAP;
    const below = window.innerHeight - r.bottom;
    const above = r.top;
    setPlacement(below < need && above > below ? 'top' : 'bottom');
  }, [open, anchorRef, panelRef]);
  return placement;
}

/** Координаты панели, вынесенной порталом в body (position:fixed): от прямоугольника якоря,
 *  с переворотом вверх, как useFlipPlacement. Так панель не обрезается контейнерами
 *  с overflow (таблица на одну строку). Пересчёт — при прокрутке и ресайзе. */
export function useAnchoredPosition(
  open: boolean,
  anchorRef: RefObject<HTMLElement>,
  panelRef: RefObject<HTMLElement>,
  align: 'left' | 'right',
  /** Ширина панели = ширине якоря (список Select). */
  matchWidth = false,
): { placement: PopoverPlacement; style: CSSProperties } {
  // До замера — в углу окна: координаты ставятся в layout-эффекте, до отрисовки.
  // Не visibility:hidden — иначе первый пункт не примет фокус при открытии.
  const [pos, setPos] = useState<{ placement: PopoverPlacement; style: CSSProperties }>({
    placement: 'bottom',
    style: { top: 0, left: 0 },
  });
  useLayoutEffect(() => {
    if (!open) {
      setPos({ placement: 'bottom', style: { top: 0, left: 0 } });
      return;
    }
    const update = () => {
      const anchor = anchorRef.current;
      const panel = panelRef.current;
      if (!anchor || !panel) return;
      const r = anchor.getBoundingClientRect();
      const vw = document.documentElement.clientWidth;
      const vh = document.documentElement.clientHeight;
      const need = panel.offsetHeight + GAP;
      const below = vh - r.bottom;
      const placement: PopoverPlacement = below < need && r.top > below ? 'top' : 'bottom';
      const style: CSSProperties =
        placement === 'top' ? { bottom: vh - r.top + GAP } : { top: r.bottom + GAP };
      if (align === 'right') style.right = Math.max(0, vw - r.right);
      else style.left = Math.max(0, r.left);
      if (matchWidth) style.width = r.width;
      setPos({ placement, style });
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [open, anchorRef, panelRef, align, matchWidth]);
  return pos;
}

/** Закрыть панель по нажатию мыши / касанию вне корня компонента (и вне вынесенной панели). */
export function useOutsideClose(
  open: boolean,
  rootRef: RefObject<HTMLElement>,
  onClose: () => void,
  panelRef?: RefObject<HTMLElement>,
) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const root = rootRef.current;
      const t = e.target as Node;
      if (root && !root.contains(t) && !panelRef?.current?.contains(t)) onClose();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [open, rootRef, onClose, panelRef]);
}

/** Объединяет несколько ref в один колбэк (внутренний ref компонента + ref снаружи). */
export function mergeRefs<T>(...refs: Array<Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === 'function') ref(node);
      else (ref as MutableRefObject<T | null>).current = node;
    }
  };
}
