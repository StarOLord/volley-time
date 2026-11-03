import { headers } from 'next/headers';
import { isIndexableHost } from '../_lib/site';

/** Файл ключа IndexNow: Яндекс и Bing сверяют его с ключом в пинге бэкенда (keyLocation — этот адрес).
 *  Ключ — INDEXNOW_KEY окружения web, тот же, что у api. Только боевой домен и только с ключом — иначе 404.
 *  Фиксированный путь, а не /<ключ>.txt: такой адрес занят страницами групп [slug]. Описание — pages/seo.md. */
export const dynamic = 'force-dynamic';

export function GET() {
  const key = process.env.INDEXNOW_KEY;
  if (!key || !isIndexableHost(headers().get('host'))) return new Response('Not found', { status: 404 });
  return new Response(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
