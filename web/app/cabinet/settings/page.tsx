'use client';

import { Suspense, useCallback, useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CABINET_ROUTES } from '../routes';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { SettingsNav } from './_components/SettingsNav/SettingsNav';
import { AccessTab } from './_tabs/AccessTab';
import { BookingTab } from './_tabs/BookingTab';
import { DangerTab } from './_tabs/DangerTab';
import { NotificationsTab } from './_tabs/NotificationsTab';
import { OnlineTab } from './_tabs/OnlineTab';
import { PaymentsTab } from './_tabs/PaymentsTab';
import { ProfileTab } from './_tabs/ProfileTab';
import { ScheduleTab } from './_tabs/ScheduleTab';
import { DEFAULT_SETTINGS_TAB, ONLINE_PAYMENTS_ENABLED, VISIBLE_SETTINGS_TABS, isSettingsTab, type SettingsTabId } from './settings.data';
import styles from './page.module.css';

const PANELS: Record<SettingsTabId, () => JSX.Element> = {
  profile: ProfileTab,
  access: AccessTab,
  schedule: ScheduleTab,
  booking: BookingTab,
  payments: PaymentsTab,
  online: OnlineTab,
  notifications: NotificationsTab,
  danger: DangerTab,
};

const PANEL_ID = 'settings-panel';

/** Настройки организации (макет WebSettings): боковое меню разделов + содержимое раздела.
 *  Раздел — в URL (`?tab=booking`), на него ссылаются другие экраны. */
function SettingsScreen() {
  const params = useSearchParams();
  const pathname = usePathname();
  const raw = params.get('tab');
  const router = useRouter();
  // «Залы и площадки» переехали в раздел «Площадки» (25.11.2026) — старый адрес ведёт туда
  useEffect(() => {
    if (raw === 'venues') router.replace(CABINET_ROUTES.venues);
  }, [raw, router]);
  const active: SettingsTabId = isSettingsTab(raw) ? raw : DEFAULT_SETTINGS_TAB;
  const current = VISIBLE_SETTINGS_TABS.find(t => t.id === active)!;

  const hrefOf = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params.toString());
      if (id === DEFAULT_SETTINGS_TAB) next.delete('tab');
      else next.set('tab', id);
      const qs = next.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [params, pathname],
  );

  const Panel = PANELS[active];
  return (
    <div className={styles.layout}>
      <SettingsNav items={VISIBLE_SETTINGS_TABS} active={active} hrefOf={hrefOf} panelId={PANEL_ID} />
      <section id={PANEL_ID} aria-label={current.label} className={styles.panel}>
        <Panel />
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <CabinetPage
      title="Настройки"
      sub={`Профиль, доступ, запись и оплата, ${ONLINE_PAYMENTS_ENABLED ? 'онлайн-оплата, ' : ''}уведомления`}
    >
      <Suspense fallback={null}>
        <SettingsScreen />
      </Suspense>
    </CabinetPage>
  );
}
