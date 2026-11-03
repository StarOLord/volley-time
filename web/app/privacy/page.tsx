import type { Metadata } from 'next';
import { LegalPage } from '../_components/LegalPage/LegalPage';
import { EDITION, PRIVACY_SECTIONS } from './privacy.data';

/** Политика конфиденциальности (описание — pages/privacy.md). Статическая страница: текст — privacy.data.ts, вёрстка — LegalPage. */
export const metadata: Metadata = {
  title: 'Политика конфиденциальности — Volley Time',
  description: 'Какие персональные данные обрабатывает Volley Time, зачем и как ими управлять.',
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title={<>Политика<br />конфиденциальности</>}
      edition={EDITION}
      sections={PRIVACY_SECTIONS}
      tocLabel="Разделы политики"
    />
  );
}
