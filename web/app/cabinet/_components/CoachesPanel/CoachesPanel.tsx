'use client';

import { useState } from 'react';
import { Avatar, Button, Menu, useConfirm, useToast } from '@volley/design-system';
import { CoachDialog } from '../CoachDialog/CoachDialog';
import { errorText } from '../../../_lib/api/client';
import { initialsOf, toneOf } from '../../../_lib/api/format';
import { useCoaches, useRemoveCoach, type Coach } from '../../coaches.store';
import { SettingsCard } from '../../settings/_components/SettingsCard/SettingsCard';
import { SettingsList, SettingsRow } from '../../settings/_components/SettingsRow/SettingsRow';
import styles from './CoachesPanel.module.css';

/** Тренеры группы (раздел «Тренеры» кабинета и Mini App, 25.11.2026): добавить, переименовать, удалить (архив —
 *  прошедшие события остаются со своим тренером). Тренер выбирается при создании события. */
export function CoachesPanel({ orgId }: { orgId?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const coaches = useCoaches(orgId);
  const removeCoach = useRemoveCoach(orgId);
  // undefined — окно закрыто; null — новый тренер; Coach — правка.
  const [editing, setEditing] = useState<Coach | null | undefined>(undefined);

  const remove = async (c: Coach) => {
    const ok = await confirm({
      title: `Удалить тренера «${c.name}»?`,
      description: 'Прошедшие и запланированные тренировки останутся с этим тренером; в новых его не будет.',
      confirmLabel: 'Удалить',
      danger: true,
    });
    if (!ok) return;
    removeCoach.mutate(c.id, {
      onSuccess: () => toast(`Тренер «${c.name}» удалён`),
      onError: e => toast(errorText(e), { tone: 'danger' }),
    });
  };

  return (
    <SettingsCard
      title="Тренеры"
      aside={
        <Button variant="ghost" size="sm" icon="plus" onClick={() => setEditing(null)}>
          Добавить тренера
        </Button>
      }
    >
      {coaches.length ? (
        <SettingsList className={styles.list}>
          {coaches.map(c => (
            <SettingsRow
              key={c.id}
              lead={
                <Avatar size="md" tone={toneOf(c.id)} src={c.photoUrl ?? undefined}>
                  {initialsOf(c.name)}
                </Avatar>
              }
              title={c.name}
              trail={
                <Menu
                  label={`Действия с тренером ${c.name}`}
                  items={[
                    { icon: 'edit', label: 'Переименовать', onSelect: () => setEditing(c) },
                    'divider',
                    { icon: 'trash', tone: 'danger', label: 'Удалить', onSelect: () => void remove(c) },
                  ]}
                />
              }
            />
          ))}
        </SettingsList>
      ) : (
        <p className={styles.hint}>Добавьте тренеров, чтобы игроки видели, кто ведёт тренировку.</p>
      )}

      <CoachDialog open={editing !== undefined} coach={editing ?? undefined} onClose={() => setEditing(undefined)} orgId={orgId} />
    </SettingsCard>
  );
}
