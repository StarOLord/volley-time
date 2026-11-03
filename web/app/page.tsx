import type { Metadata } from 'next';
import { JsonLd, SITE_NAME, SITE_URL, absolute, faqLd, organizationLd, websiteLd } from './_lib/seo';
import { FAQ } from './landing.data';
import { OrganizerLanding } from './OrganizerLanding';

/** Лендинг организаторов. Запросы, под которые он собран, — pages/seo.md → «Организаторы». */
const TITLE = 'Volley Time — сервис записи на волейбол в Telegram для организаторов';
const DESCRIPTION =
  'Запись игроков на тренировки и игры в Telegram за два тапа: лист ожидания, оплата через ЕРИП и картой, ' +
  'абонементы, касса и своя страница группы. Бесплатно для организаторов.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/' },
};

const appLd = {
  '@type': 'SoftwareApplication',
  name: SITE_NAME,
  url: SITE_URL,
  description: DESCRIPTION,
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'Запись на спортивные тренировки',
  operatingSystem: 'Telegram (iOS, Android, Windows, macOS, Web)',
  inLanguage: 'ru',
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'BYN' },
  featureList: [
    'Запись на тренировки и игры в Telegram',
    'Лист ожидания',
    'Оплата через ЕРИП и картой',
    'Абонементы',
    'Касса и отчёты',
    'Публичная страница группы и каталог',
    'Напоминания игрокам в боте',
  ],
  publisher: { '@id': `${SITE_URL}/#org` },
};

export default function Page() {
  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd(), { ...appLd, '@id': absolute('/#app') }, faqLd(FAQ)]} />
      <OrganizerLanding />
    </>
  );
}
