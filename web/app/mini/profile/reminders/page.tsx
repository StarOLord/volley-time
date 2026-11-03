'use client';

import { Button, Card, EmptyState, Notice, Toggle, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { useNotificationSettings, useSetReminder, type ReminderKind } from '../../../_lib/api/player';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Hint } from '../../_components/Hint/Hint';
import { MINI_ROUTES } from '../../routes';
import styles from './Reminders.module.css';

const KINDS: { kind: ReminderKind; label: string; description: string }[] = [
  { kind: '24h', label: 'За 24 часа', description: 'Накануне: что, когда и где' },
  { kind: '2h', label: 'За 2 часа', description: 'Перед началом — с кнопками «Подтверждаю» и «Не смогу»' },
];

/** Напоминания о записи в бот (GET / PATCH /me/notification-settings → reminders): за 24 ч и за 2 ч до начала.
 *  Приходят только по играм, на которые игрок записан; в ленте уведомлений остаются всегда. */
export default function RemindersPage() {
  const toast = useToast();
  const settings = useNotificationSettings();
  const set = useSetReminder();
  const r = settings.data?.reminders;

  const toggle = (kind: ReminderKind, on: boolean) =>
    set.mutate({ kind, on }, { onError: e => toast(errorText(e), { tone: 'danger' }) });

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
      ) : !r ? null : (
        <>
          {settings.data?.botBlocked ? (
            <Notice tone="amber" icon="tg" title="Бот заблокирован" className={styles.notice}>
              Напоминания не дойдут, пока бот Volley Time в Telegram заблокирован. Разблокируйте его в чате с ботом.
            </Notice>
          ) : null}
          <Card variant="paper" className={styles.card}>
            {KINDS.map(k => (
              <Toggle key={k.kind} icon="bell" label={k.label} description={k.description} checked={r[k.kind]} onChange={on => toggle(k.kind, on)} />
            ))}
          </Card>
          <Hint className={styles.hint}>Бот напоминает только об играх, на которые вы записаны. В уведомлениях Mini App напоминания видны всегда.</Hint>
        </>
      )}
    </MiniPage>
  );
}
