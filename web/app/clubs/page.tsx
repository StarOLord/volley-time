import type { Metadata } from 'next';
import { CLUBS_REVALIDATE, fetchCatalogClubs } from './clubs.api';
import { Catalog } from './Catalog';

/** Каталог групп (описание — pages/clubs.md): GET /api/v1/clubs, ISR — пересборка раз в CLUBS_REVALIDATE секунд.
 *  Скрытые организатором группы бэкенд в каталог не отдаёт.
 *  Фильтры (?city=&q=&open=) — не отдельные страницы: canonical на /clubs, для города — страница /players/<город>. */
export const revalidate = CLUBS_REVALIDATE;

const TITLE = 'Каталог волейбольных групп — расписание, цены, запись · Volley Time';
const DESCRIPTION =
  'Любительские волейбольные группы Беларуси и России в одном каталоге: город, уровень, дни игр и цена. ' +
  'Вступайте и записывайтесь на игры через Telegram.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/clubs' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/clubs' },
};

export default async function ClubsPage() {
  return <Catalog clubs={await fetchCatalogClubs()} />;
}
