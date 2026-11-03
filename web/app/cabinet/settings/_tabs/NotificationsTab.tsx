'use client';

import { useState } from 'react';
import { Toggle, useToast } from '@volley/design-system';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import { NOTIFICATIONS } from '../settings.data';
import styles from './Tabs.module.css';

/** Уведомления бота: шесть тумблеров (SettingsToggle макета). */
export function NotificationsTab() {
  const toast = useToast();
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(NOTIFICATIONS.map(n => [n.id, n.on])));

  return (
    <SettingsCard title="Уведомления" sub="Что и когда бот присылает игрокам и организаторам.">
      <ul className={`${styles.radios} ${styles.plainList}`}>
        {NOTIFICATIONS.map(n => (
          <li key={n.id}>
            <Toggle
              label={n.label}
              description={n.sub}
              checked={on[n.id]}
              onChange={next => {
                setOn(s => ({ ...s, [n.id]: next }));
                toast(next ? `${n.label} · вкл` : `${n.label} · выкл`);
              }}
            />
          </li>
        ))}
      </ul>
    </SettingsCard>
  );
}
