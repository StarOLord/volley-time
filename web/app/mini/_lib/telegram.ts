'use client';

import { useEffect, useRef } from 'react';
import { subscribeModal, type ModalState } from '@volley/design-system';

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
  /** ios, android, android_x — телефоны; tdesktop, macos, weba, webk — компьютер и веб. */
  platform?: string;
  isVersionAtLeast?(version: string): boolean;
  /** Bot API 8.0+: полноэкранный режим — без шапки Telegram, его кнопки поверх приложения. */
  isFullscreen?: boolean;
  requestFullscreen?(): void;
  safeAreaInset?: TgInset;
  contentSafeAreaInset?: TgInset;
  onEvent?(event: TgInsetEvent, fn: () => void): void;
  offEvent?(event: TgInsetEvent, fn: () => void): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  /** Bot API 7.10+: полоса Telegram под веб-вью (зона полоски «домой»). */
  setBottomBarColor?(color: string): void;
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

type Rgba = [number, number, number, number];

/** Цвет токена → [r, g, b, a]: #RGB / #RRGGBB / rgb() / rgba(). Иное — null. */
function parseColor(value: string): Rgba | null {
  const v = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, c => c + c) : hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const fn = /^rgba?\(([^)]+)\)$/i.exec(v);
  if (!fn) return null;
  const [r, g, b, a = '1'] = fn[1].split(/[\s,/]+/).filter(Boolean);
  return [Number(r), Number(g), Number(b), Number(a)];
}

const toHex = (c: Rgba) => `#${c.slice(0, 3).map(n => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** Непрозрачный цвет фона под полупрозрачным слоем: так подложка шторки ложится на холст. */
function over(base: Rgba, layer: Rgba): Rgba {
  const a = layer[3];
  return [0, 1, 2].map(i => layer[i] * a + base[i] * (1 - a)).concat(1) as Rgba;
}

/** Цвета хрома Telegram по токенам: холст, бумага (шторка) и холст под подложкой. Telegram принимает только #RRGGBB. */
function chromeColors() {
  const css = getComputedStyle(document.documentElement);
  const bone = parseColor(css.getPropertyValue('--vt-bone'));
  const paper = parseColor(css.getPropertyValue('--vt-paper'));
  const scrim = parseColor(css.getPropertyValue('--vt-scrim'));
  if (!bone || !paper || !scrim) return null;
  return { canvas: toHex(bone), paper: toHex(paper), dimmed: toHex(over(bone, scrim)) };
}

const MOBILE = new Set(['ios', 'android', 'android_x']);

/** Готовность и цвета: шапка, фон и нижняя полоса Telegram — цветом холста Mini App (--vt-bone).
 *  Пока открыта шторка или диалог, шапка и фон темнеют вместе с подложкой (--vt-scrim поверх холста),
 *  а нижняя полоса — белая под шторкой (её край у полоски «домой») и тёмная под диалогом.
 *  На телефоне Mini App открывается во весь экран (requestFullscreen), на компьютере — обычным окном.
 *  Свайп вниз не сворачивает Mini App — только кнопки Telegram «Закрыть» и «⌄».
 *  Безопасные зоны Telegram (строка состояния + его кнопки сверху, полоска «домой» снизу) → --vt-inset-*. */
export function useTelegramInit() {
  useEffect(() => {
    const tg = telegram();
    if (!tg) return;
    tg.ready();
    tg.expand();
    tg.disableVerticalSwipes?.();
    // Режим окна задаёт код, а не настройки бота в BotFather (решение 25.11.2026): на телефоне — во весь экран,
    // как на проде; на компьютере и в вебе — обычное окно (полноэкранное там разворачивает окно на весь монитор).
    // Отступ под кнопки Telegram даёт contentSafeAreaInset (--vt-inset-top)
    if (MOBILE.has(tg.platform ?? '') && tg.isVersionAtLeast?.('8.0') && !tg.isFullscreen) {
      try {
        tg.requestFullscreen?.();
      } catch {
        /* клиент отказал — остаётся обычное окно */
      }
    }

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

    const colors = chromeColors();
    let current: ModalState = 'none';
    const paint = (state: ModalState) => {
      current = state;
      if (!colors) return;
      const top = state === 'none' ? colors.canvas : colors.dimmed;
      const bottom = state === 'sheet' ? colors.paper : top;
      try {
        tg.setHeaderColor?.(top);
        tg.setBackgroundColor?.(top);
        tg.setBottomBarColor?.(bottom);
      } catch {
        /* старый клиент Telegram — цвета остаются системными */
      }
    };
    const unsubscribe = subscribeModal(paint);
    // Переход во весь экран (requestFullscreen) и смена окна пересоздают хром Telegram — нижняя полоса под
    // полоской «домой» возвращается к цвету темы (тёмная полоса снизу). Перекрашиваем после каждого такого события
    const repaint = () => paint(current);
    INSET_EVENTS.forEach(e => tg.onEvent?.(e, repaint));
    return () => {
      unsubscribe();
      INSET_EVENTS.forEach(e => {
        tg.offEvent?.(e, insets);
        tg.offEvent?.(e, repaint);
      });
    };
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
