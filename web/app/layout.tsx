import type { Metadata } from 'next';
import type { ReactNode } from 'react';
// Глобальные стили дизайн-системы (токены + шрифты/reset) — единожды на всё приложение.
import '@volley/design-system/styles/tokens.css';
import '@volley/design-system/styles/global.css';
import { QueryProvider } from './_lib/api/QueryProvider';
import { SITE_NAME, SITE_URL } from './_lib/site';

/** Общее для всех страниц: относительные адреса canonical и og:url считаются от боевого домена.
 *  Заголовок, описание и canonical каждая публичная страница задаёт сама (pages/seo.md). */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Volley Time — запись на волейбол в Telegram',
  description: 'Волейбольные группы в Telegram: поиск группы, запись на игры, лист ожидания и оплата.',
  applicationName: SITE_NAME,
  openGraph: { siteName: SITE_NAME, locale: 'ru_RU', type: 'website' },
  twitter: { card: 'summary' },
  formatDetection: { telephone: false },
};

/** Тёмной темы пока нет: только светлая. <meta name="color-scheme" content="light"> не даёт браузеру
    затемнять страницу сам. Включить позже — data-theme="dark" на <html> (токены готовы). */
export const viewport = {
  colorScheme: 'light',
};

/** Ставит класс js до первой отрисовки: появление блоков по скроллу (Reveal)
    прячет их только при работающем скрипте — без JS страница видна целиком. */
const jsFlagScript = `document.documentElement.classList.add('js');`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: инлайн-скрипт ниже добавляет класс до гидратации.
    <html lang="ru" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: jsFlagScript }} />
      </head>
      <body>
        {/* Кеш запросов к API (TanStack Query) — на всё приложение. */}
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
