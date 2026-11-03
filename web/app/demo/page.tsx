import type { Metadata } from 'next';
import { ClubPage } from '../[slug]/ClubPage';
import { demoClub } from './demo.data';

/** «Пример страницы группы» с лендинга: публичная страница группы на вымышленных данных,
 *  без обращения к API (demo). Нужна, чтобы показать заполненный вид, когда реальных групп ещё нет. */
export const metadata: Metadata = {
  title: 'Пример страницы группы — Volley Time',
  description: 'Как выглядит публичная страница волейбольной группы в Volley Time. Данные демонстрационные.',
  // Вымышленная группа не должна попадать в поиск как настоящая
  robots: { index: false, follow: true },
};

/** Даты игр считаются от текущего часа — пересобираем страницу раз в час, чтобы игры не уходили в прошлое. */
export const revalidate = 3600;

export default function DemoPage() {
  return <ClubPage initial={demoClub()} demo />;
}
