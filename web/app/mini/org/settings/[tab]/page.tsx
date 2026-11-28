'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, EmptyState } from '@volley/design-system';
import { AccessTab } from '../../../../cabinet/settings/_tabs/AccessTab';
import { BookingTab } from '../../../../cabinet/settings/_tabs/BookingTab';
import { NotificationsTab } from '../../../../cabinet/settings/_tabs/NotificationsTab';
import { PaymentsTab } from '../../../../cabinet/settings/_tabs/PaymentsTab';
import { ProfileTab } from '../../../../cabinet/settings/_tabs/ProfileTab';
import { ScheduleTab } from '../../../../cabinet/settings/_tabs/ScheduleTab';
import { MiniPage } from '../../../_components/MiniPage/MiniPage';
import { MINI_ROUTES } from '../../../routes';
import { MINI_SETTINGS_TABS, isMiniSettingsTab } from '../settings';
import styles from '../Settings.module.css';

const REQUESTS = `${MINI_ROUTES.orgMembers}?seg=request`;

const PANELS: Partial<Record<string, () => JSX.Element>> = {
  profile: ProfileTab,
  access: () => <AccessTab requestsHref={REQUESTS} />,
  schedule: ScheduleTab,
  booking: BookingTab,
  payments: PaymentsTab,
  notifications: NotificationsTab,
};

/** Раздел настроек — тот же раздел, что в кабинете (те же запросы и правила), на экране Mini App. */
export default function OrgSettingsTabPage() {
  const { tab } = useParams<{ tab: string }>();
  const router = useRouter();
  // «Залы и площадки» переехали в раздел «Площадки» (25.11.2026) — старый адрес ведёт туда
  useEffect(() => {
    if (tab === 'venues') router.replace(MINI_ROUTES.orgVenues);
  }, [tab, router]);
  const meta = MINI_SETTINGS_TABS.find(t => t.id === tab);
  const Panel = isMiniSettingsTab(tab) ? PANELS[tab] : undefined;
  return (
    <MiniPage title={meta?.label ?? 'Настройки'} back={MINI_ROUTES.orgSettings} tabs="org">
      {Panel ? (
        <div className={styles.panel}>
          <Panel />
        </div>
      ) : (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="settings" title="Такого раздела нет" />
        </Card>
      )}
    </MiniPage>
  );
}
