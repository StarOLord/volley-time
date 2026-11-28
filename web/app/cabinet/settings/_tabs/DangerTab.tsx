'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Dialog, Field, Icon, Select, useConfirm, useToast } from '@volley/design-system';
import { api, errorText, unwrap } from '../../../_lib/api/client';
import { ME_KEY } from '../../../_lib/api/me';
import { useMembers } from '../../members/members.api';
import { useCabinetOrgs } from '../../org.store';
import { CABINET_ROUTES } from '../../routes';
import { SettingsCard } from '../_components/SettingsCard/SettingsCard';
import { SettingsList, SettingsRow } from '../_components/SettingsRow/SettingsRow';
import { DANGER_ACTIONS } from '../settings.data';
import styles from './Tabs.module.css';

type ActionId = (typeof DANGER_ACTIONS)[number]['id'];

/** Опасная зона: архив, передача владения, удаление — только владелец. Сервер не даёт закрыть группу,
 *  пока есть будущие тренировки с записями, оплаты на проверке или невыполненные возвраты — текст ошибки в тосте. */
export function DangerTab() {
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const qc = useQueryClient();
  const org = useCabinetOrgs().current;
  const isOwner = org?.role === 'owner';
  const [open, setOpen] = useState<'transfer' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);

  /** Группы больше нет у пользователя — /me перечитать и уйти на обзор (кабинет выберет другую или вход). */
  const leave = async (text: string) => {
    toast(text);
    await qc.invalidateQueries({ queryKey: ME_KEY });
    router.push(CABINET_ROUTES.dashboard);
  };

  const run = async (fn: () => Promise<unknown>, done: () => Promise<void> | void) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      await done();
      return true;
    } catch (e) {
      toast(errorText(e), { tone: 'danger' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const onAction = async (id: ActionId) => {
    if (!org) return;
    if (id !== 'archive') return setOpen(id);
    const a = DANGER_ACTIONS[0];
    const ok = await confirm({ title: `${a.title}?`, description: a.sub, confirmLabel: a.action, danger: true });
    if (ok) await run(() => unwrap(api.POST('/api/v1/orgs/{id}/archive', { params: { path: { id: org.id } } })), () => leave(`«${org.name}» в архиве`));
  };

  return (
    <SettingsCard title="Опасная зона" sub="Необратимые действия. Будьте осторожны." danger>
      <SettingsList gap="lg" className={styles.block}>
        {DANGER_ACTIONS.map(a => (
          <SettingsRow
            key={a.id}
            title={a.title}
            sub={a.sub}
            trail={
              <Button variant="danger-ghost" size="sm" disabled={!isOwner || busy} onClick={() => void onAction(a.id)}>
                {a.action}
              </Button>
            }
          />
        ))}
      </SettingsList>
      {org && !isOwner ? (
        <p className={styles.note}>
          <Icon name="user" size={14} className={styles.noteIcon} />
          <span>Эти действия доступны только владельцу группы.</span>
        </p>
      ) : null}
      {org && isOwner ? (
        <>
          <TransferDialog open={open === 'transfer'} onClose={() => setOpen(null)} orgId={org.id} run={run} />
          <DeleteDialog open={open === 'delete'} onClose={() => setOpen(null)} org={org} run={run} onDeleted={() => leave(`«${org.name}» удалена`)} />
        </>
      ) : null}
    </SettingsCard>
  );
}

type Run = (fn: () => Promise<unknown>, done: () => Promise<void> | void) => Promise<boolean>;

/** Передать владение: выбор из активных игроков и организаторов группы. */
function TransferDialog({ open, onClose, orgId, run }: { open: boolean; onClose: () => void; orgId: string; run: Run }) {
  const toast = useToast();
  const qc = useQueryClient();
  const members = useMembers(open ? orgId : undefined, 'active');
  const [userId, setUserId] = useState('');
  const [error, setError] = useState<string>();
  const options = (members.data?.items ?? [])
    .filter(m => m.role === 'organizer' || m.role === 'player')
    .map(m => ({ value: m.id!, label: m.name, sub: m.role === 'organizer' ? 'организатор' : 'игрок' }));

  const confirm = () => {
    if (!userId) {
      setError('Выберите, кому передать группу');
      return false;
    }
    const name = options.find(o => o.value === userId)?.label;
    void run(
      () => unwrap(api.POST('/api/v1/orgs/{id}/transfer', { params: { path: { id: orgId } }, body: { userId } })),
      async () => {
        toast(`Владелец теперь — ${name}`);
        await qc.invalidateQueries({ queryKey: ME_KEY });
        await qc.invalidateQueries({ queryKey: ['org', orgId] });
        onClose();
      },
    );
    return false;
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Передать владение"
      description="Новый владелец получит все права, включая архив и удаление группы. Вы станете организатором."
      confirmLabel="Передать"
      danger
      onConfirm={confirm}
    >
      <Select
        label="Новый владелец"
        placeholder={members.isLoading ? 'Загружаем…' : options.length ? 'Выберите участника' : 'В группе пока нет участников'}
        options={options}
        value={userId}
        onChange={v => {
          setUserId(v);
          setError(undefined);
        }}
        error={error}
      />
    </Dialog>
  );
}

/** Удалить организацию: подтверждение короткой ссылкой группы. */
function DeleteDialog({ open, onClose, org, run, onDeleted }: { open: boolean; onClose: () => void; org: { id: string; slug: string }; run: Run; onDeleted: () => Promise<void> }) {
  const [slug, setSlug] = useState('');
  const [error, setError] = useState<string>();

  const confirm = () => {
    if (slug.trim() !== org.slug) {
      setError(`Введите «${org.slug}» — короткую ссылку группы`);
      return false;
    }
    void run(() => unwrap(api.DELETE('/api/v1/orgs/{id}', { params: { path: { id: org.id } }, body: { confirmSlug: org.slug } })), onDeleted);
    return false;
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Удалить организацию?"
      description="События, касса, абонементы и записи удалятся навсегда. Это нельзя отменить."
      confirmLabel="Удалить навсегда"
      danger
      onConfirm={confirm}
    >
      <Field
        label={`Для подтверждения введите «${org.slug}»`}
        value={slug}
        onChange={e => {
          setSlug(e.target.value);
          setError(undefined);
        }}
        error={error}
        autoComplete="off"
      />
    </Dialog>
  );
}
