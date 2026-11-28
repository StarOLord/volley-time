'use client';

import type { Schemas } from '@volley/api-client';
import { Chip, Icon, Toggle, useToast } from '@volley/design-system';
import { useOrgSettings, useSaveOrgSettings } from '../../cabinet.settings';
import { useCurrentOrgId } from '../../org.store';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import styles from './Tabs.module.css';

type NotifyKey = keyof Schemas['OrgSettingsDto']['notify'];

interface Row {
  label: string;
  sub: string;
  /** Ключ настройки группы (`settings.notify`); нет — уведомление не выключается. */
  key?: NotifyKey;
}

/* Что бот присылает (решение продукта 04.11.2026; напоминания об абонементе и долге — 27.11.2026). Не показаны и не отправляются вовсе: «игрок записался»,
   «игрок отменил запись» организатору и напоминание за 24 ч. Заявки и оплаты на подтверждение — всегда. */
const PLAYERS: Row[] = [
  { key: 'newEvent', label: 'Новая тренировка', sub: 'Игрокам группы — когда вы публикуете тренировку или серию (серия — одним сообщением).' },
  { key: 'reminder2h', label: 'Напоминание за 2 часа', sub: 'Записанным игрокам — с кнопками «Подтверждаю» и «Не смогу». Игрок может выключить его у себя.' },
  { label: 'Освободилось место', sub: 'Первому в листе ожидания — всегда: место держится ограниченное время, игрок должен успеть ответить.' },
  {
    key: 'subLastSession',
    label: 'Осталась одна тренировка в абонементе',
    sub: 'Через 2 часа после записи, когда в абонементе остаётся одна тренировка, а следующего абонемента нет. Один раз.',
  },
  { key: 'debtReminder', label: 'Тренировка не оплачена', sub: 'Через сутки после начала тренировки, если игрок её не оплатил и не отметил оплату. Один раз.' },
];

const ORGANIZERS: Row[] = [
  { key: 'memberJoined', label: 'Новый игрок в группе', sub: 'Кто-то вступил по приглашению или при свободном входе.' },
  { key: 'eventSummary', label: 'Итог тренировки', sub: 'После события: сколько пришло, кто не оплатил.' },
  { key: 'weeklyReport', label: 'Еженедельный отчёт', sub: 'По понедельникам: игры, записи, заполняемость и касса за неделю.' },
];

/** Уведомления бота (PATCH /orgs/:id/settings → notify): две карточки — игрокам и организаторам.
 *  Выключенное не уходит в бот, в ленте уведомлений остаётся. */
export function NotificationsTab() {
  const toast = useToast();
  const orgId = useCurrentOrgId();
  const q = useOrgSettings(orgId);
  const save = useSaveOrgSettings(orgId);
  const notify = q.data?.notify;

  const set = (row: Row & { key: NotifyKey }, next: boolean) => {
    if (!notify) return;
    save.mutate({ notify: { ...notify, [row.key]: next } }, { onSuccess: () => toast(next ? `${row.label} · вкл` : `${row.label} · выкл`) });
  };

  const list = (rows: Row[]) => (
    <ul className={`${styles.radios} ${styles.plainList}`}>
      {rows.map(r => (
        <li key={r.label}>
          {r.key ? (
            <Toggle label={r.label} description={r.sub} checked={notify?.[r.key] ?? true} disabled={!notify} onChange={next => set(r as Row & { key: NotifyKey }, next)} />
          ) : (
            <Toggle label={r.label} description={r.sub} checked disabled onChange={() => undefined} />
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div className={styles.stack}>
      <SettingsCard title="Игрокам" sub="Что бот присылает игрокам группы." aside={<Chip size="sm">в Telegram</Chip>}>
        {list(PLAYERS)}
      </SettingsCard>
      <SettingsCard title="Организаторам" sub="Что бот присылает владельцу и организаторам группы." aside={<Chip size="sm">в Telegram</Chip>}>
        {list(ORGANIZERS)}
        <p className={styles.note}>
          <Icon name="bell" size={14} className={styles.noteIcon} />
          <span>Заявки на вступление и оплаты на подтверждение приходят всегда — на них нужно ответить. О записях и отменах записи бот не пишет: состав виден в карточке события.</span>
        </p>
      </SettingsCard>
      <p className={styles.note}>
        <Icon name="bell" size={14} className={styles.noteIcon} />
        <span>Выключенное уведомление не приходит в бот, но остаётся в ленте «Уведомления».</span>
      </p>
    </div>
  );
}
