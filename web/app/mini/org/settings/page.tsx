'use client';

import { useRouter } from 'next/navigation';
import { Icon, List, ListRow } from '@volley/design-system';
import { useCabinetOrgs } from '../../../cabinet/org.store';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { MINI_ROUTES, orgSettingsRoute } from '../../routes';
import { MINI_SETTINGS_TABS } from './settings';
import styles from './Settings.module.css';

/** Настройки группы в Mini App: список разделов кабинета (`?tab=`), каждый — своим экраном. */
export default function OrgSettingsPage() {
  const router = useRouter();
  const { current } = useCabinetOrgs();
  return (
    <MiniPage title="Настройки группы" sub={current?.name} back={MINI_ROUTES.org} tabs="org">
      <List className={styles.list}>
        {MINI_SETTINGS_TABS.map(t => (
          <ListRow key={t.id} lead={<Icon name={t.icon} size={16} />} title={t.label} sub={t.sub} chevron onClick={() => router.push(orgSettingsRoute(t.id))} />
        ))}
      </List>
    </MiniPage>
  );
}
