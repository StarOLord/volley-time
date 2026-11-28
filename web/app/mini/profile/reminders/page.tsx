'use client';

import { Button, Card, EmptyState, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { useNotificationSettings, useSetReminder, type ReminderLead } from '../../../_lib/api/player';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { MINI_ROUTES } from '../../routes';
import { RemindersView } from './_components/RemindersView/RemindersView';
import styles from './Reminders.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

/** Напоминание о записи в бот (GET / PATCH /me/notification-settings → reminders): вкл / выкл и за сколько — за 2 ч
 *  (по умолчанию) или за 1 ч (25.11.2026). Приходит только по играм, на которые игрок записан; в ленте уведомлений —
 *  всегда. Бот заблокирован — только предупреждение; флаг снимается, когда игрок разблокирует бота. */
export default function RemindersPage() {
  const toast = useToast();
  const settings = useNotificationSettings();
  const set = useSetReminder();
  const r = settings.data?.reminders;

  const save = (patch: { on?: boolean; lead?: ReminderLead }) => set.mutate(patch, { onError: e => toast(errorText(e), { tone: 'danger' }) });

  return (
    <MiniPage title="Напоминания" back={MINI_ROUTES.profile} tabs="player">
      {settings.error && !settings.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="bell"
            tone="rose"
            title="Не удалось загрузить настройки"
            description={errorText(settings.error)}
            actions={<Button size="sm" onClick={() => void settings.refetch()}>Повторить</Button>}
          />
        </Card>
      ) : !r ? (
        <ListSkeleton lead="none" rows={2} label="Загружаем настройки" />
      ) : (
        <RemindersView
          on={r.on}
          lead={r.lead}
          botBlocked={settings.data?.botBlocked}
          onToggle={on => save({ on })}
          onLead={lead => save({ lead })}
        />
      )}
    </MiniPage>
  );
}
