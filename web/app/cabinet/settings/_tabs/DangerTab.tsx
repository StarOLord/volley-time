'use client';

import { Button, useConfirm, useToast } from '@volley/design-system';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import { SettingsList, SettingsRow } from '../_components/SettingsRow/SettingsRow';
import { DANGER_ACTIONS } from '../settings.data';
import styles from './Tabs.module.css';

/** Опасная зона: необратимые действия с подтверждением. */
export function DangerTab() {
  const toast = useToast();
  const confirm = useConfirm();

  return (
    <SettingsCard title="Опасная зона" sub="Необратимые действия. Будьте осторожны." danger>
      <SettingsList gap="lg" className={styles.block}>
        {DANGER_ACTIONS.map(a => (
          <SettingsRow
            key={a.id}
            title={a.title}
            sub={a.sub}
            trail={
              <Button
                variant="danger-ghost"
                size="sm"
                onClick={async () => {
                  const ok = await confirm({ title: `${a.title}?`, description: a.sub, confirmLabel: a.action, danger: true });
                  if (ok) toast(`${a.action} · выполнено`);
                }}
              >
                {a.action}
              </Button>
            }
          />
        ))}
      </SettingsList>
    </SettingsCard>
  );
}
