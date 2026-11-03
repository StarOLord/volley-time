import type { MetadataRoute } from 'next';
import { MIN_GROUPS_TO_INDEX, cityOf } from './_lib/cities';
import { absolute } from './_lib/site';
import { fetchCatalogClubs } from './clubs/clubs.api';

/** sitemap.xml: лендинги, каталог, страницы городов с группами и страницы групп из каталога.
 *  Скрытые из каталога группы и города без групп сюда не попадают (они noindex). */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const clubs = (await fetchCatalogClubs()) ?? [];
  const now = new Date();
  const counts = new Map<string, number>();
  clubs.forEach(c => {
    const slug = cityOf(c.city).slug;
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  });
  const cities = [...counts].filter(([, n]) => n >= MIN_GROUPS_TO_INDEX).map(([slug]) => slug);

  return [
    { url: absolute('/'), lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: absolute('/players'), lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    ...cities.map(slug => ({ url: absolute(`/players/${slug}`), lastModified: now, changeFrequency: 'daily' as const, priority: 0.9 })),
    { url: absolute('/clubs'), lastModified: now, changeFrequency: 'daily', priority: 0.7 },
    ...clubs.map(c => ({ url: absolute(`/${c.slug}`), lastModified: now, changeFrequency: 'daily' as const, priority: 0.6 })),
    { url: absolute('/privacy'), changeFrequency: 'yearly', priority: 0.1 },
    { url: absolute('/terms'), changeFrequency: 'yearly', priority: 0.1 },
  ];
}
