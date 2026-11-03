/* ============================================================
   SEO: разметка schema.org (JSON-LD). Адрес сайта и индексация — site.ts.
   Правила — pages/seo.md.
   ============================================================ */

import { slugify } from '../cabinet/organizations/organizations.data';
import { BOT_URL, SITE_NAME, SITE_URL, absolute } from './site';

export * from './site';

type Json = Record<string, unknown>;

/** Блок JSON-LD. «<» экранируется, чтобы текст из данных не закрыл тег script. */
export function JsonLd({ data }: { data: Json | Json[] }) {
  const graph = Array.isArray(data) ? { '@context': 'https://schema.org', '@graph': data } : { '@context': 'https://schema.org', ...data };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }} />;
}

export const organizationLd = (): Json => ({
  '@type': 'Organization',
  '@id': `${SITE_URL}/#org`,
  name: SITE_NAME,
  url: SITE_URL,
  logo: absolute('/icon.svg'),
  sameAs: [BOT_URL],
});

export const websiteLd = (): Json => ({
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#site`,
  name: SITE_NAME,
  url: SITE_URL,
  inLanguage: 'ru',
  publisher: { '@id': `${SITE_URL}/#org` },
});

/** Хлебные крошки: [[«Игрокам», «/players»], …]. */
export const breadcrumbsLd = (items: [string, string][]): Json => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(path) })),
});

export const faqLd = (items: { q: string; a: string }[]): Json => ({
  '@type': 'FAQPage',
  mainEntity: items.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

/** Как ещё ищут группу по названию: «МинскВолей · Воскресные» → «МинскВолей», «Минск Волей», «минскволей»,
 *  «minskvoley». Для alternateName в разметке — поисковик связывает эти написания со страницей группы. */
export function nameVariants(name: string): string[] {
  const base = name.split(/\s+[·|—–-]\s+|\s*\(/)[0].trim();
  const spaced = base.replace(/([a-zа-яё])([A-ZА-ЯЁ])/g, '$1 $2');
  const joined = spaced.replace(/[\s-]+/g, '');
  const latin = slugify(joined).replace(/-/g, '');
  const seen = new Set([name.toLowerCase()]);
  // Склейка латиницы с кириллицей («volleytimeминск») так не пишут — её нет
  const glued = /[a-z]/i.test(joined) && /[а-яё]/i.test(joined) ? '' : joined.toLowerCase();
  return [base, spaced, glued, latin].filter(v => {
    const key = v.toLowerCase();
    if (!v || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
