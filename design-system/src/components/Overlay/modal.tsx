'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';

/* Общая механика модальных слоёв (Dialog, ActionSheet): портал, фокус, Escape, блокировка прокрутки.
   SSR-безопасно: document трогаем только в эффектах, портал появляется после монтирования. */

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Куда рендерятся модальные слои. Нет значения — document.body.
 *  Phone (оболочка Mini App) подставляет свой экран: шторка, диалог и тост остаются в рамке телефона. */
export const PortalTargetContext = createContext<HTMLElement | null>(null);

/** Рендерит детей в цель портала (по умолчанию document.body) — только после монтирования на клиенте. */
export function Portal({ children }: { children: ReactNode }) {
  const target = useContext(PortalTargetContext);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, target ?? document.body) : null;
}

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => !el.hasAttribute('inert'));
}

/** Какой модальный слой открыт сверху: нет, диалог по центру или шторка у нижнего края. */
export type ModalState = 'none' | 'dialog' | 'sheet';

/** Стек открытых модальных слоёв: Escape и Tab обрабатывает только верхний. */
const stack: { kind: 'dialog' | 'sheet' }[] = [];
const modalListeners = new Set<(state: ModalState) => void>();
const modalState = (): ModalState => stack[stack.length - 1]?.kind ?? 'none';
const notifyModal = () => modalListeners.forEach(fn => fn(modalState()));

/** Подписка на открытие и закрытие модальных слоёв (Dialog, ActionSheet). Сразу сообщает текущее
 *  состояние; возвращает отписку. Нужна оболочке, чей хром вне страницы должен затемняться вместе с
 *  подложкой (шапка и нижняя полоса Telegram в Mini App). */
export function subscribeModal(fn: (state: ModalState) => void): () => void {
  modalListeners.add(fn);
  fn(modalState());
  return () => {
    modalListeners.delete(fn);
  };
}
/** Счётчик слоёв, держащих блокировку прокрутки body. */
let scrollLocks = 0;
let savedOverflow = '';

export interface UseModalOptions {
  /** Панель слоя: внутри неё держится фокус. */
  panelRef: RefObject<HTMLElement>;
  /** Элемент, получающий фокус при открытии; нет — первый фокусируемый в панели, затем сама панель. */
  initialFocusRef?: RefObject<HTMLElement>;
  /** Закрытие: Escape (клик по подложке вешает сам компонент). */
  onClose: () => void;
  /** Вид слоя для subscribeModal: шторка у нижнего края или диалог по центру (по умолчанию). */
  kind?: 'dialog' | 'sheet';
}

/** Поведение модального слоя. Вызывать в компоненте, который смонтирован только пока слой открыт
 *  (внутри Portal): эффекты отрабатывают, когда панель уже в DOM. */
export function useModal({ panelRef, initialFocusRef, onClose, kind = 'dialog' }: UseModalOptions) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useIsoLayoutEffect(() => {
    const token = { kind };
    const previous = document.activeElement as HTMLElement | null;
    stack.push(token);
    notifyModal();

    if (scrollLocks++ === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    const panel = panelRef.current;
    const first = initialFocusRef?.current ?? (panel ? focusables(panel)[0] : null) ?? panel;
    first?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== token) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const list = focusables(panelRef.current);
      if (list.length === 0) {
        e.preventDefault();
        panelRef.current.focus();
        return;
      }
      const head = list[0];
      const tail = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = active ? panelRef.current.contains(active) : false;
      if (e.shiftKey && (active === head || !inside)) {
        e.preventDefault();
        tail.focus();
      } else if (!e.shiftKey && (active === tail || !inside)) {
        e.preventDefault();
        head.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const i = stack.indexOf(token);
      if (i >= 0) stack.splice(i, 1);
      notifyModal();
      if (--scrollLocks === 0) document.body.style.overflow = savedOverflow;
      if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus();
    };
  }, []);
}
