'use client';

import { useState } from 'react';
import { Button, Menu, ToneIcon, useConfirm, useToast } from '@volley/design-system';
import { VenueDialog } from '../VenueDialog/VenueDialog';
import { errorText } from '../../../_lib/api/client';
import { useCabinetOrgs } from '../../org.store';
import { useRemoveVenue, useVenues, venueMapUrl, venueRate, type Venue } from '../../venues.store';
import { SettingsCard } from '../../settings/_components/SettingsCard/SettingsCard';
import { SettingsList, SettingsRow } from '../../settings/_components/SettingsRow/SettingsRow';
import styles from './VenuesPanel.module.css';

/** Залы и площадки организации (раздел «Площадки» кабинета и Mini App, 25.11.2026 — переехал из настроек):
 *  добавление и правка — окном, «На карте» — Яндекс Карты. */
export function VenuesPanel() {
  const city = useCabinetOrgs().current?.city;
  const toast = useToast();
  const confirm = useConfirm();
  const venues = useVenues();
  const removeVenue = useRemoveVenue();
  // undefined — окно закрыто; null — новый зал; Venue — правка.
  const [editing, setEditing] = useState<Venue | null | undefined>(undefined);

  const remove = async (v: Venue) => {
    const ok = await confirm({
      title: `Удалить зал «${v.name}»?`,
      description: 'Прошедшие и запланированные события останутся с этим залом; в новых его не будет.',
      confirmLabel: 'Удалить',
      danger: true,
    });
    if (!ok) return;
    removeVenue.mutate(v.id, {
      onSuccess: () => toast(`Зал «${v.name}» удалён`),
      onError: e => toast(errorText(e), { tone: 'danger' }),
    });
  };

  return (
    <SettingsCard
      title="Залы и площадки"
      aside={
        <Button variant="ghost" size="sm" icon="plus" onClick={() => setEditing(null)}>
          Добавить зал
        </Button>
      }
    >
      {venues.length ? (
        <SettingsList className={styles.list}>
          {venues.map(v => (
            <SettingsRow
              key={v.id}
              lead={<ToneIcon icon="pin" tone="bone" />}
              title={v.name}
              sub={[v.address, venueRate(v)].filter(Boolean).join(' · ')}
              trail={
                <Menu
                  label={`Действия с залом ${v.name}`}
                  items={[
                    { icon: 'edit', label: 'Редактировать', onSelect: () => setEditing(v) },
                    { icon: 'pin', label: 'На карте', onSelect: () => window.open(venueMapUrl(v, city), '_blank', 'noopener,noreferrer') },
                    'divider',
                    { icon: 'trash', tone: 'danger', label: 'Удалить', onSelect: () => void remove(v) },
                  ]}
                />
              }
            />
          ))}
        </SettingsList>
      ) : (
        <p className={styles.hint}>Залов пока нет — добавьте первый, чтобы создавать события.</p>
      )}

      <VenueDialog open={editing !== undefined} venue={editing ?? undefined} onClose={() => setEditing(undefined)} />
    </SettingsCard>
  );
}
