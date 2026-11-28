'use client';

import { CoachesPanel } from '../../../cabinet/_components/CoachesPanel/CoachesPanel';
import { useCabinetOrgs } from '../../../cabinet/org.store';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { MINI_ROUTES } from '../../routes';
import styles from '../settings/Settings.module.css';

/** Тренеры группы в Mini App организатора (25.11.2026): тот же раздел, что в кабинете. */
export default function OrgCoachesPanelPage() {
  const { current } = useCabinetOrgs();
  return (
    <MiniPage title="Тренеры" sub={current?.name} back={MINI_ROUTES.org} tabs="org">
      <div className={styles.panel}>
        <CoachesPanel />
      </div>
    </MiniPage>
  );
}
