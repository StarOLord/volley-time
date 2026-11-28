'use client';

import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { VenuesPanel } from '../_components/VenuesPanel/VenuesPanel';

/** «Площадки» (25.11.2026): залы и площадки группы — отдельный раздел меню, переехал из настроек («?tab=venues» → сюда). */
export default function VenuesPage() {
  return (
    <CabinetPage title="Площадки" sub="Залы, где проходят тренировки: адрес для карты и аренда">
      <VenuesPanel />
    </CabinetPage>
  );
}
