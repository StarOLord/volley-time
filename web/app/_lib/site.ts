/* ============================================================
   Адрес сайта и индексация по хосту — общие для страниц, robots.txt и middleware.
   Разметка schema.org — seo.tsx; правила — pages/seo.md.
   ============================================================ */

/** Боевой адрес: canonical, sitemap и разметка всегда ссылаются на него — и со staging тоже. */
export const SITE_URL = 'https://volleytime.app';
export const SITE_NAME = 'Volley Time';
const SITE_HOST = new URL(SITE_URL).host;

/** Индексировать можно только боевой домен: staging, localhost и прямые адреса контейнеров — нет. */
export const isIndexableHost = (host: string | null | undefined) => (host ?? '').split(':')[0] === SITE_HOST;

/** Разделы без пользы для поиска: кабинет, вход, Mini App, оплата, API. */
export const PRIVATE_PATHS = ['/cabinet', '/admin', '/login', '/mini', '/pay', '/api/'];

export const absolute = (path: string) => `${SITE_URL}${path === '/' ? '' : path}`;

/** Адрес этого окружения для ссылок, которые люди копируют и пересылают (страница группы): на staging —
 *  staging.volleytime.app, иначе группа со staging откроется на проде как 404. Вшивается при сборке
 *  (NEXT_PUBLIC_SITE_URL, deploy.yml); не задан — боевой. Canonical и разметка — всегда SITE_URL. */
export const PUBLIC_URL = process.env.NEXT_PUBLIC_SITE_URL || SITE_URL;
/** «volleytime.app» / «staging.volleytime.app» — для подписей и префикса поля короткой ссылки. */
export const PUBLIC_HOST = new URL(PUBLIC_URL).host;

/** Основной бот этого окружения (на staging — тестовый): ссылки «вступить» и «открыть в Mini App». */
export const BOT_USERNAME = process.env.NEXT_PUBLIC_TG_BOT_USERNAME || 'volleytime_bot';

/** Бот Volley Time — единственная «соцсеть» продукта. */
export const BOT_URL = 'https://t.me/volleytime_bot';
