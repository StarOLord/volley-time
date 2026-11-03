'use client';

import { useEffect, useRef } from 'react';

/* Telegram WebApp SDK (telegram-web-app.js подключается в layout).
   Вне Telegram объекта нет — все вызовы молча пропускаются, Mini App работает как обычная страница. */

interface TgBackButton {
  show(): void;
  hide(): void;
  onClick(fn: () => void): void;
  offClick(fn: () => void): void;
}

interface TgInset {
  top: number;
  bottom: number;
}

type TgInsetEvent = 'safeAreaChanged' | 'contentSafeAreaChanged' | 'fullscreenChanged' | 'viewportChanged';

interface TgWebApp {
  initData: string;
  initDataUnsafe?: { start_param?: string };
  ready(): void;
  expand(): void;
  disableVerticalSwipes?(): void;
  safeAreaInset?: TgInset;
  contentSafeAreaInset?: TgInset;
  onEvent?(event: TgInsetEvent, fn: () => void): void;
  offEvent?(event: TgInsetEvent, fn: () => void): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  BackButton?: TgBackButton;
  openLink?(url: string): void;
}

/** Объект WebApp, только если страница открыта внутри Telegram (есть подписанный initData). */
export function telegram(): TgWebApp | null {
  if (typeof window === 'undefined') return null;
  const tg = (window as unknown as { Telegram?: { WebApp?: TgWebApp } }).Telegram?.WebApp;
  return tg && tg.initData ? tg : null;
}

/** Внешняя ссылка: в Telegram — во внешнем браузере (openLink), вне Telegram — новая вкладка. */
export function openExternal(url: string) {
  const tg = telegram();
  if (tg?.openLink) tg.openLink(url);
  else window.open(url, '_blank', 'noopener');
}

/** Роль из ссылки запуска: t.me/<bot>/app?startapp=organizer → организатор; без параметра — null. */
export function startRole(): 'organizer' | 'player' | null {
  const tg = telegram();
  const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
  const start = tg?.initDataUnsafe?.start_param ?? q?.get('tgWebAppStartParam') ?? q?.get('role');
  if (!start) return null;
  return start === 'organizer' ? 'organizer' : 'player';
}

/** Код приглашения из ссылки запуска: startapp=org_<code> (или ?code= в браузере). */
export function startInvite(): string | null {
  const tg = telegram();
  const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
  const start = tg?.initDataUnsafe?.start_param ?? q?.get('tgWebAppStartParam') ?? '';
  const m = /^org_(.+)$/.exec(start);
  return m?.[1] ?? q?.get('code') ?? null;
}

const INSET_EVENTS: TgInsetEvent[] = ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged', 'viewportChanged'];

/** Готовность и цвета: шапка и фон Telegram — цветом холста Mini App (--vt-bone).
 *  Свайп вниз не сворачивает Mini App — только кнопки Telegram «Закрыть» и «⌄».
 *  Безопасные зоны Telegram (строка состояния + его кнопки сверху, полоска «домой» снизу) → --vt-inset-*. */
export function useTelegramInit() {
  useEffect(() => {
    const tg = telegram();
    if (!tg) return;
    tg.ready();
    tg.expand();
    tg.disableVerticalSwipes?.();

    const root = document.documentElement.style;
    const insets = () => {
      const safe = tg.safeAreaInset;
      const content = tg.contentSafeAreaInset;
      // Старый клиент без safeAreaInset — остаются значения tokens.css
      if (!safe && !content) return;
      root.setProperty('--vt-inset-top', `${(safe?.top ?? 0) + (content?.top ?? 0)}px`);
      root.setProperty('--vt-inset-bottom', `${(safe?.bottom ?? 0) + (content?.bottom ?? 0)}px`);
    };
    insets();
    INSET_EVENTS.forEach(e => tg.onEvent?.(e, insets));

    const canvas = getComputedStyle(document.documentElement).getPropertyValue('--vt-bone').trim();
    try {
      tg.setHeaderColor?.(canvas);
      tg.setBackgroundColor?.(canvas);
    } catch {
      /* старый клиент Telegram — цвета остаются системными */
    }
    return () => INSET_EVENTS.forEach(e => tg.offEvent?.(e, insets));
  }, []);
}

/** Системная кнопка «Назад» Telegram повторяет «назад» шапки экрана. */
export function useTelegramBack(onBack?: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;
  const has = Boolean(onBack);
  useEffect(() => {
    const back = telegram()?.BackButton;
    if (!back) return;
    if (!has) {
      back.hide();
      return;
    }
    const fn = () => ref.current?.();
    back.show();
    back.onClick(fn);
    return () => back.offClick(fn);
  }, [has]);
}
