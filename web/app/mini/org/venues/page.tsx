'use client';

import { VenuesPanel } from '../../../cabinet/_components/VenuesPanel/VenuesPanel';
import { useCabinetOrgs } from '../../../cabinet/org.store';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { MINI_ROUTES } from '../../routes';
import styles from '../settings/Settings.module.css';

/** Площадки группы в Mini App организатора (25.11.2026): тот же раздел, что в кабинете (переехал из настроек). */
export default function OrgVenuesPanelPage() {
  const { current } = useCabinetOrgs();
  return (
    <MiniPage title="Площадки" sub={current?.name} back={MINI_ROUTES.org} tabs="org">
      <div className={styles.panel}>
        <VenuesPanel />
      </div>
    </MiniPage>
  );
}
