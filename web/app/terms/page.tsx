import type { Metadata } from 'next';
import { LegalPage } from '../_components/LegalPage/LegalPage';
import { EDITION, TERMS_SECTIONS } from './terms.data';

/** Условия использования (описание — pages/terms.md). Статическая страница: текст — terms.data.ts, вёрстка — LegalPage. */
export const metadata: Metadata = {
  title: 'Условия использования — Volley Time',
  description: 'Правила сервиса Volley Time для игроков и организаторов: вход, запись, оплата, возвраты, каталог групп.',
};

export default function TermsPage() {
  return (
    <LegalPage
      title={<>Условия<br />использования</>}
      edition={EDITION}
      sections={TERMS_SECTIONS}
      tocLabel="Разделы условий"
    />
  );
}
