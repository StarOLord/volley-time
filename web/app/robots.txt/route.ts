import { headers } from 'next/headers';
import { PRIVATE_PATHS, SITE_URL, isIndexableHost } from '../_lib/site';

/** robots.txt — по хосту запроса: боевой домен открыт (кроме служебных разделов), staging и остальные закрыты.
 *  Свой обработчик вместо robots.ts: нужен Clean-param для Яндекса (фильтры каталога — не отдельные страницы). */
export const dynamic = 'force-dynamic';

export function GET() {
  const body = isIndexableHost(headers().get('host'))
    ? [
        'User-agent: *',
        'Allow: /',
        ...PRIVATE_PATHS.map(p => `Disallow: ${p}`),
        '',
        'User-agent: Yandex',
        'Allow: /',
        ...PRIVATE_PATHS.map(p => `Disallow: ${p}`),
        'Clean-param: city&q&open /clubs',
        '',
        `Sitemap: ${SITE_URL}/sitemap.xml`,
      ]
    : ['User-agent: *', 'Disallow: /'];
  return new Response(`${body.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
