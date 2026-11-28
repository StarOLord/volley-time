import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cityOf } from '../_lib/cities';
import { JsonLd, absolute, breadcrumbsLd, nameVariants } from '../_lib/seo';
import { CLUBS_REVALIDATE, fetchCatalogClubs, fetchClubPage, type ClubPageDto } from '../clubs/clubs.api';
import { ClubPage } from './ClubPage';

/** Публичная страница группы — короткая ссылка организации: volleytime.app/<slug>.
 *  Данные — GET /api/v1/clubs/:slug, ISR: страница пересобирается раз в CLUBS_REVALIDATE секунд;
 *  статус игрока и свежая приватность дочитываются в браузере (clubs.store.ts).
 *  Статичные адреса (cabinet, login, mini, clubs, players) у Next в приоритете — slug-и с ними не пересекаются
 *  (служебные адреса заняты на бэкенде — RESERVED_SLUGS в backend/src/shared/slug.ts; новый раздел добавить туда).
 *  Скрытая из каталога группа открывается по ссылке, но в поиск не попадает (pages/seo.md). */
export const revalidate = CLUBS_REVALIDATE;

/** Группы каталога собираются заранее; скрытые из каталога — при первом заходе по ссылке. */
export async function generateStaticParams() {
  const clubs = await fetchCatalogClubs().catch(() => null);
  return (clubs ?? []).map(c => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const club = await fetchClubPage(params.slug).catch(() => null);
  if (!club) return {};
  const city = cityOf(club.city);
  const tagline = club.description.split('\n')[0];
  const title = `${club.name} — волейбол ${city.in} · Volley Time`;
  // Название — в начале описания: по запросу «гомельволей» поисковик подсветит его в сниппете
  const description = `${club.name} — волейбольная группа ${city.in}. ${tagline ? `${tagline.replace(/[.\s]+$/, '')}. ` : ''}Расписание игр, цены и запись через Telegram.`;
  const url = `/${club.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, ...(club.logoUrl ? { images: [{ url: club.logoUrl }] } : {}) },
    robots: club.listed ? undefined : { index: false, follow: false },
  };
}

/** Группа и её ближайшие игры для поиска: SportsOrganization + SportsEvent (с залом и ценой). */
function clubLd(club: ClubPageDto) {
  const city = cityOf(club.city);
  const url = absolute(`/${club.slug}`);
  const locality = { addressLocality: city.name, ...(city.country ? { addressCountry: city.country } : {}) };
  const place = (name: string | null) => {
    const venue = club.venues.find(v => v.name === name);
    return venue
      ? { '@type': 'Place', name: venue.name, address: { '@type': 'PostalAddress', streetAddress: venue.address, ...locality } }
      : null;
  };
  const events = club.events.flatMap(e => {
    const location = place(e.venue);
    // Без адреса зала событие поисковику бесполезно
    if (!location) return [];
    const end = new Date(new Date(e.startsAt).getTime() + e.durationMin * 60_000).toISOString();
    return [
      {
        '@type': 'SportsEvent',
        name: `${e.title} — волейбол ${city.in}`,
        startDate: e.startsAt,
        endDate: end,
        eventStatus: 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        sport: 'Волейбол',
        location,
        organizer: { '@id': `${url}#club` },
        url,
        offers: {
          '@type': 'Offer',
          price: e.priceKop / 100,
          priceCurrency: 'BYN',
          url,
          availability: e.closed || e.taken >= e.capacity ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
        },
      },
    ];
  });
  return [
    breadcrumbsLd([
      ['Игрокам', '/players'],
      [`Волейбол ${city.in}`, `/players/${city.slug}`],
      [club.name, `/${club.slug}`],
    ]),
    {
      '@type': 'SportsOrganization',
      '@id': `${url}#club`,
      name: club.name,
      alternateName: nameVariants(club.name),
      url,
      sport: 'Волейбол',
      description: club.description || undefined,
      ...(club.logoUrl ? { logo: club.logoUrl } : {}),
      address: { '@type': 'PostalAddress', ...locality },
      ...(club.venues.length
        ? { location: club.venues.map(v => ({ '@type': 'Place', name: v.name, address: { '@type': 'PostalAddress', streetAddress: v.address, ...locality } })) }
        : {}),
    },
    ...events,
  ];
}

export default async function Page({ params }: { params: { slug: string } }) {
  const club = await fetchClubPage(params.slug);
  if (!club) notFound();
  return (
    <>
      {club.listed ? <JsonLd data={clubLd(club)} /> : null}
      <ClubPage initial={club} />
    </>
  );
}
