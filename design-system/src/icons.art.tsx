/* ============================================================
   Набор иконок Volley Time — контурные 24×24 (stroke, скруглённые концы).
   Перенесён из макета (art/ — архив); дальше правится здесь: новая иконка — в стиле набора
   (сетка 24, тот же контур, скругления), имя в camelCase, строка в components/icons.md.
   ============================================================ */
import type { ReactNode } from 'react';

export const ICONS = {
  home: <><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></>,
  ticket: <><path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4Z"/><path d="M12 7v10"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></>,
  plus: <><path d="M12 5v14M5 12h14"/></>,
  chevronR: <><path d="m9 6 6 6-6 6"/></>,
  chevronL: <><path d="m15 6-6 6 6 6"/></>,
  chevronD: <><path d="m6 9 6 6 6-6"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  check: <><path d="m5 12 5 5 9-11"/></>,
  bell: <><path d="M6 16V10a6 6 0 0 1 12 0v6"/><path d="M4 17h16"/><path d="M10 20a2 2 0 0 0 4 0"/></>,
  pin: <><path d="M12 21s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  wallet: <><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><circle cx="16" cy="15" r="1.5"/></>,
  users: <><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5"/><path d="M15 4.7a3.5 3.5 0 0 1 0 6.6"/><path d="M17.5 14.9c2.1.6 3.5 2.4 4 5.1"/></>,
  card: <><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M5.6 18.4l1.5-1.5M16.9 7.1l1.5-1.5"/></>,
  chart: <><path d="M4 19V5M4 19h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/></>,
  send: <><path d="m22 2-7 20-4-9-9-4Z"/></>,
  chat: <><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M8 9h8M8 12.5h5"/></>,
  receipt: <><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5Z"/><path d="M9 8h6M9 12h6M9 16h3"/></>,
  paperclip: <><path d="m20 11.5-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6"/></>,
  flag: <><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></>,
  filter: <><path d="M3 5h18M6 12h12M10 19h4"/></>,
  sliders: <><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></>,
  edit: <><path d="M4 20h4l10-10-4-4L4 16Z"/><path d="m14 6 4 4"/></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7v13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7"/></>,
  more: <><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.5"/><path d="m21 16-5-5-9 9"/></>,
  copy: <><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
  link: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></>,
  tg: <><path d="m21 4-3 17-7-5-3 2v-4l11-9-13 7-4-1Z"/></>,
  arrowR: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
  arrowU: <><path d="M12 5v14M6 11l6-6 6 6"/></>,
  arrowD: <><path d="M12 5v14M6 13l6 6 6-6"/></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
  building: <><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M9 16h2M13 16h2"/></>,
  gift: <><rect x="3" y="9" width="18" height="12" rx="1"/><path d="M3 13h18M12 9v12M8 9a3 3 0 1 1 4-3 3 3 0 1 1 4 3"/></>,
  star: <><path d="m12 4 2.6 5.4 6 .9-4.3 4.2 1 6L12 17.6l-5.3 2.9 1-6L3.4 10.3l6-.9Z"/></>,
  sparkle: <><path d="M10 3.5 11.8 8.2 16.5 10l-4.7 1.8L10 16.5l-1.8-4.7L3.5 10l4.7-1.8Z"/><path d="M18 14v6M15 17h6"/></>,
  qr: <><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3M20 14v3M14 20h3M20 17v4"/></>,
  ban: <><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></>,
  logout: <><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/></>,
  globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></>,
  ball: <><circle cx="12" cy="12" r="9"/><path d="M12 3c-1.5 3-1.5 6 0 9s4.5 5 9 4.5"/><path d="M3.6 8.2c3.2-.4 6.2.7 8.4 3.8"/><path d="M8.2 20.4c-.6-3.3.6-6.3 3.8-8.4"/></>,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4v3h-4z"/></>,
  shirt: <><path d="M9 4 4 6.5 5.5 11 8 10v10h8V10l2.5 1L20 6.5 15 4a3 3 0 0 1-6 0Z"/></>,
  arena: <><path d="M3 9 12 4l9 5"/><path d="M5 9v10M19 9v10M3 19h18"/><rect x="9" y="13" width="6" height="6" rx="1"/></>,
  party: <><path d="m4 20 5-13 8 8Z"/><path d="M14 4v2M19 5l-1.5 1.5M20 10h-2M15 9l3-3"/></>,
  bus: <><rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 11h16M8 17v3M16 17v3"/><circle cx="8" cy="14" r=".6" fill="currentColor"/><circle cx="16" cy="14" r=".6" fill="currentColor"/></>,
  court: <><rect x="3" y="6" width="18" height="12" rx="1"/><path d="M12 6v12M3 12h18M7 6v12M17 6v12"/></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

/* Залитые силуэты — для активного и обычного пункта таб-бара (`Icon filled`). Тот же силуэт, что у
   контурной иконки, на сетке 24; внутренние линии — прорези (evenodd). Иконки без залитой версии
   в `filled` рисуются контуром 2.2. Новую залитую — рисовать по контурной, в том же стиле. */
export const ICONS_FILLED: Partial<Record<IconName, ReactNode>> = {
  home: <path d="M10.6 3.55a2.2 2.2 0 0 1 2.8 0l6.8 5.6c.5.42.8 1.04.8 1.7V19a2 2 0 0 1-2 2h-4.2v-4.6a2.8 2.8 0 0 0-5.6 0V21H5a2 2 0 0 1-2-2v-8.15c0-.66.3-1.28.8-1.7Z"/>,
  calendar: <path fillRule="evenodd" d="M8 2.2a1 1 0 0 1 1 1V4.5h6V3.2a1 1 0 1 1 2 0v1.3h2A2 2 0 0 1 21 6.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2h2V3.2a1 1 0 0 1 1-1ZM4.6 9.2v1.4h14.8V9.2Z"/>,
  ticket: <path fillRule="evenodd" d="M2.5 8a2.5 2.5 0 0 1 2.5-2.5h14A2.5 2.5 0 0 1 21.5 8v2.2a1.8 1.8 0 0 0 0 3.6V16a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 16v-2.2a1.8 1.8 0 0 0 0-3.6Zm9.5 1.1a.85.85 0 0 0-.85.85v4.1a.85.85 0 0 0 1.7 0V9.95a.85.85 0 0 0-.85-.85Z"/>,
  user: <><circle cx="12" cy="7.8" r="4.3"/><path d="M3.7 20.1C4.8 16.5 8 14.3 12 14.3s7.2 2.2 8.3 5.8a1.1 1.1 0 0 1-1.05 1.4H4.75a1.1 1.1 0 0 1-1.05-1.4Z"/></>,
  users: <><circle cx="9" cy="8" r="3.9"/><path d="M2.2 19.7C2.9 16.2 5.6 13.9 9 13.9s6.1 2.3 6.8 5.8a1.1 1.1 0 0 1-1.08 1.3H3.28a1.1 1.1 0 0 1-1.08-1.3Z"/><path d="M15.6 4.4a3.6 3.6 0 1 1 0 7.2 5.4 5.4 0 0 0 0-7.2Z"/><path d="M17.3 14.1c2.6.5 4.2 2.5 4.6 5.5a1.2 1.2 0 0 1-1.2 1.4h-3.1c.5-2.7-.1-5.1-1.6-6.9h1.3Z"/></>,
  wallet: <path fillRule="evenodd" d="M5 5.5h14a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7.5a2 2 0 0 1 2-2ZM3.8 9.3v1.4h16.4V9.3ZM16 13.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4Z"/>,
};
