'use client';

import { useEffect, useState } from 'react';
import { Button, Card, Chip, Dialog, EmptyState, Field, Menu, Segmented, Table, TextArea, useConfirm, useToast, type TableColumn } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useAdminAction, useAdminUsers, type AdminUser } from '../../_lib/api/admin';
import { AdminPage } from '../_components/AdminPage/AdminPage';
import { ADMIN_ROUTES, dateLabel } from '../admin.data';
import styles from '../Admin.module.css';

type Filter = 'all' | 'blocked';

/** Пользователи платформы — GET /admin/users: поиск по имени и нику, блокировка (заблокированному
 *  доступны только /me и выход) и разблокировка. */
export default function AdminUsersPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const list = useAdminUsers({ q: query, blocked: filter === 'blocked' ? true : undefined });
  const act = useAdminAction();
  const rows = list.data ?? [];
  const [blocking, setBlocking] = useState<AdminUser | null>(null);
  const [reason, setReason] = useState('');

  const unblock = async (u: AdminUser) => {
    const ok = await confirm({ title: `Разблокировать ${u.name}?`, confirmLabel: 'Разблокировать' });
    if (!ok) return;
    act.mutate({ kind: 'unblockUser', userId: u.id }, { onSuccess: () => toast(`${u.name} разблокирован`), onError: e => toast(errorText(e), { tone: 'danger' }) });
  };

  const block = () => {
    const u = blocking;
    if (!u || act.isPending) return false;
    act.mutate(
      { kind: 'blockUser', userId: u.id, reason: reason.trim() || null },
      {
        onSuccess: () => {
          toast(`${u.name} заблокирован`);
          setBlocking(null);
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
    return false;
  };

  const columns: TableColumn<AdminUser>[] = [
    {
      key: 'name',
      header: 'Пользователь',
      width: '2fr',
      render: u => (
        <div className={styles.cell}>
          <span className={styles.name}>{u.name}</span>
          <span className={styles.muted}>{u.tg ? `@${u.tg}` : 'без ника'} · tg {u.tgId}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Статус',
      width: '1.4fr',
      render: u => (
        <div className={styles.chips}>
          {u.isAdmin ? <Chip tone="solid">админ</Chip> : null}
          {u.blockedAt ? <Chip tone="rose">заблокирован</Chip> : null}
          {u.botBlocked ? <Chip tone="amber">бот остановлен</Chip> : null}
          {!u.isAdmin && !u.blockedAt && !u.botBlocked ? <span className={styles.muted}>—</span> : null}
        </div>
      ),
    },
    { key: 'created', header: 'С нами с', width: '120px', render: u => <span className={styles.muted}>{dateLabel(u.createdAt)}</span> },
    {
      key: 'menu',
      header: '',
      width: '40px',
      align: 'right',
      render: u => (
        <Menu
          align="right"
          label={`Действия: ${u.name}`}
          items={[
            { icon: 'clock', label: 'Действия в журнале', onSelect: () => void window.location.assign(`${ADMIN_ROUTES.audit}?actor=${u.id}`) },
            {
              icon: 'send',
              label: 'Написать в Telegram',
              disabled: !u.tg,
              onSelect: () => void window.open(`https://t.me/${u.tg}`, '_blank', 'noopener'),
            },
            'divider',
            u.blockedAt
              ? { icon: 'check', label: 'Разблокировать', onSelect: () => void unblock(u) }
              : {
                  icon: 'close',
                  tone: 'danger',
                  label: 'Заблокировать…',
                  disabled: u.isAdmin,
                  sub: u.isAdmin ? 'Админа не заблокировать' : undefined,
                  onSelect: () => {
                    setReason('');
                    setBlocking(u);
                  },
                },
          ]}
        />
      ),
    },
  ];

  return (
    <AdminPage title="Пользователи" sub="Все, кто входил через Telegram">
      <div className={styles.toolbar}>
        <Segmented
          aria-label="Пользователи"
          options={[
            { value: 'all', label: 'Все' },
            { value: 'blocked', label: 'Заблокированы' },
          ]}
          value={filter}
          onChange={v => setFilter(v as Filter)}
        />
        <Field size="sm" icon="search" aria-label="Поиск пользователя" placeholder="Имя или ник" value={q} onChange={e => setQ(e.target.value)} className={styles.search} />
      </div>
      {list.error && !list.data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="users"
            tone="rose"
            title="Не удалось загрузить пользователей"
            description={errorText(list.error)}
            actions={
              <Button size="sm" onClick={() => void list.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : (
        <Table
          variant="paper"
          aria-label="Пользователи"
          columns={columns}
          rows={rows}
          rowKey={u => u.id}
          dimRow={u => !!u.blockedAt}
          empty={list.isLoading ? 'Загружаем…' : 'Никого не нашлось'}
          minWidth={640}
        />
      )}

      <Dialog
        open={!!blocking}
        onClose={() => setBlocking(null)}
        title={`Заблокировать ${blocking?.name ?? ''}?`}
        description="Пользователь не сможет пользоваться кабинетом и Mini App — только увидит экран блокировки."
        confirmLabel="Заблокировать"
        danger
        onConfirm={block}
      >
        <TextArea label="Причина (необязательно)" maxLength={300} rows={2} value={reason} onChange={e => setReason(e.target.value)} />
      </Dialog>
    </AdminPage>
  );
}
