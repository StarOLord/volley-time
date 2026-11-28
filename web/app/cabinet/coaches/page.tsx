'use client';

import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { CoachesPanel } from '../_components/CoachesPanel/CoachesPanel';

/** «Тренеры» (25.11.2026): справочник тренеров группы — выбираются в событии, игроки видят их в расписании. */
export default function CoachesPage() {
  return (
    <CabinetPage title="Тренеры" sub="Кто ведёт тренировки — игроки видят тренера в расписании">
      <CoachesPanel />
    </CabinetPage>
  );
}
