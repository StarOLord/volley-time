'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@volley/design-system';
import { CabinetPage } from './_components/CabinetPage/CabinetPage';
import { useGroupSettings } from './cabinet.settings';
import { CABINET_ROUTES } from './routes';
import { useCabinetOrgs } from './org.store';
import { plural } from './cabinet.data';
import { dashboardTitle } from './_dashboard/dashboard.data';
import { KpiGrid } from './_dashboard/KpiGrid';
import { UpcomingEvents } from './_dashboard/UpcomingEvents';
import { PendingPayments } from './_dashboard/PendingPayments';
import { RefundsDue } from './_dashboard/RefundsDue';
import { CashChart } from './_dashboard/CashChart';
import { AccessNotice } from './_components/AccessNotice/AccessNotice';
import styles from './_dashboard/Dashboard.module.css';

/** Обзор кабинета (WebDashboard): KPI, ближайшие события, платежи на подтверждение, касса за 4 недели. */
export default function DashboardPage() {
  const router = useRouter();
  const [{ subsOn }] = useGroupSettings();
  const players = useCabinetOrgs().current?.players ?? 0;

  return (
    <CabinetPage
      title={dashboardTitle()}
      sub={`${players} ${plural(players, ['игрок', 'игрока', 'игроков'])} в группе`}
      actions={
        <Button
          variant="primary"
          size="sm"
          icon="plus"
          href={CABINET_ROUTES.eventNew}
          onClick={e => {
            e.preventDefault();
            router.push(CABINET_ROUTES.eventNew);
          }}
        >
          Новое событие
        </Button>
      }
    >
      <AccessNotice className={styles.notice} />
      <KpiGrid subsOn={subsOn} />
      <div className={styles.main}>
        <UpcomingEvents />
        <div className={styles.side}>
          <RefundsDue />
          <PendingPayments />
          <CashChart />
        </div>
      </div>
    </CabinetPage>
  );
}
