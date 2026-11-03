'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Button,
  Card,
  Chip,
  ChipButton,
  Dialog,
  EmptyState,
  Field,
  Icon,
  Menu,
  Table,
  useConfirm,
  useToast,
  type MenuEntry,
  type TableColumn,
} from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { plural } from '../cabinet.data';
import { useCurrentOrgId } from '../org.store';
import { MemberCell } from './_components/MemberCell/MemberCell';
import { InviteQr } from './_components/InviteQr/InviteQr';
import { useInviteLink, useMemberAction, useMembers, type MemberAction } from './members.api';
import { MEMBER_TABS, ROLE_LABEL, isMemberTab, type Member, type MemberTab } from './members.data';
import styles from './Members.module.css';

/** useSearchParams требует Suspense при статической сборке. */
export default function MembersPage() {
  return (
    <Suspense>
      <Members />
    </Suspense>
  );
}

/** Игроки группы: вкладки-фильтры со счётчиками и таблица участников — /api/v1/orgs/:id/members.
 *  Вкладка — в адресе (`?tab=request` — ссылка из «Доступ и видимость»). Заявка, поданная на публичной
 *  странице группы, приходит сюда же; решение уходит игроку уведомлением от бота. */
function Members() {
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const orgId = useCurrentOrgId();

  const tabParam = params.get('tab');
  const tab: MemberTab = isMemberTab(tabParam) ? tabParam : 'all';
  const setTab = (t: MemberTab) => router.replace(t === 'all' ? pathname : `${pathname}?tab=${t}`, { scroll: false });

  const list = useMembers(orgId, tab);
  const act = useMemberAction(orgId);
  const invite = useInviteLink(orgId);
  const rows = list.data?.items ?? [];
  const counts = list.data?.counts ?? { all: 0, active: 0, request: 0, guest: 0, blocked: 0 };

  // Новая заявка, пока экран открыт (список перечитывается сам) — тост со ссылкой на вкладку
  const requests = useRef<number | null>(null);
  useEffect(() => {
    if (!list.data) return;
    const n = list.data.counts.request;
    if (requests.current !== null && n > requests.current) toast('Новая заявка на вступление — во вкладке «Заявки»');
    requests.current = n;
  }, [list.data, toast]);

  /** Действие над участником: тост после ответа API, ошибка — тостом. */
  const run = (a: MemberAction, done: string) =>
    act.mutateAsync(a).then(
      () => toast(done),
      e => toast(errorText(e), { tone: 'danger' }),
    );

  const copyInvite = async () => {
    try {
      const link = await invite.get();
      navigator.clipboard?.writeText(link).catch(() => undefined);
      toast(`Invite-link скопирован: ${link.replace(/^https:\/\//, '')}`);
    } catch (e) {
      toast(errorText(e), { tone: 'danger' });
    }
  };

  const [inviteOpen, setInviteOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const { link: inviteLink, get: getInvite } = invite;
  useEffect(() => {
    // Ссылка нужна в окне приглашения — создаём заранее, если её ещё нет. Один раз на открытие:
    // зависимости стабильны, ошибка — тостом, без повторов
    if (inviteOpen && !inviteLink) getInvite().catch(e => toast(errorText(e), { tone: 'danger' }));
  }, [inviteOpen, inviteLink, getInvite, toast]);

  const removeMember = async (m: Member) => {
    const ok = await confirm({
      title: `Удалить ${m.name}?`,
      description: 'Игрок не сможет видеть события группы и не получит уведомлений.',
      confirmLabel: 'Удалить',
      danger: true,
    });
    if (ok) await run({ kind: 'remove', member: m }, `${m.name} удалён`);
  };

  const blockMember = async (m: Member) => {
    const ok = await confirm({
      title: `Заблокировать ${m.name}?`,
      description: 'Игрок не сможет вступить снова — ни со страницы группы, ни по invite-ссылке. Разблокировать можно во вкладке «Заблокированы».',
      confirmLabel: 'Заблокировать',
      danger: true,
    });
    if (ok) await run({ kind: 'block', member: m }, `${m.name} заблокирован`);
  };

  const menuFor = (m: Member): MenuEntry[] => {
    if (m.status === 'request') {
      return [
        { icon: 'check', label: 'Принять в группу', onSelect: () => void run({ kind: 'approve', member: m }, `${m.name} в группе`) },
        'divider',
        { icon: 'close', tone: 'danger', label: 'Отклонить заявку', onSelect: () => void run({ kind: 'decline', member: m }, `Заявка ${m.name} отклонена`) },
      ];
    }
    if (m.status === 'blocked') {
      return [{ icon: 'check', label: 'Разблокировать', onSelect: () => void run({ kind: 'unblock', member: m }, `${m.name} разблокирован`) }];
    }
    const nextRole = m.role === 'organizer' ? 'player' : 'organizer';
    return [
      {
        icon: 'send',
        label: 'Написать в Telegram',
        disabled: !m.tg,
        sub: m.tg ? undefined : 'Нет ника в Telegram',
        onSelect: () => void window.open(`https://t.me/${m.tg}`, '_blank', 'noopener'),
      },
      {
        icon: 'edit',
        label: 'Сменить роль',
        sub: m.role === 'owner' ? 'Владельца не сменить' : `→ ${ROLE_LABEL[nextRole]}`,
        disabled: m.role === 'owner',
        onSelect: () => void run({ kind: 'role', member: m, role: nextRole }, `Роль ${m.name} → ${ROLE_LABEL[nextRole]}`),
      },
      'divider',
      { icon: 'close', tone: 'danger', label: 'Заблокировать', disabled: m.role === 'owner', onSelect: () => void blockMember(m) },
      { icon: 'logout', tone: 'danger', label: 'Удалить из группы', disabled: m.role === 'owner', onSelect: () => void removeMember(m) },
    ];
  };

  const columns: TableColumn<Member>[] = [
    { key: 'name', header: 'Игрок', width: '2fr', render: m => <MemberCell member={m} /> },
    {
      key: 'tg',
      header: 'Телеграм',
      width: '1fr',
      render: m =>
        m.tg ? (
          <span className={styles.tg}>
            <Icon name="tg" size={12} aria-hidden /> @{m.tg}
          </span>
        ) : (
          <span className={styles.numMuted}>—</span>
        ),
    },
    {
      // Роли пока не показываем (решение продукта) — только статус заявки и блокировки.
      key: 'status',
      header: 'Статус',
      width: '1fr',
      render: m =>
        m.status === 'request' ? (
          <Chip tone="amber">Заявка</Chip>
        ) : m.status === 'blocked' ? (
          <Chip tone="rose">Заблокирован</Chip>
        ) : (
          <span className={styles.numMuted}>—</span>
        ),
    },
    {
      key: 'activity',
      header: 'Активность',
      width: '130px',
      render: m =>
        m.status === 'request' ? (
          <div className={styles.muted}>{m.lastSeen === 'только что' ? 'заявка только что' : `заявка ${m.lastSeen} назад`}</div>
        ) : m.trainings > 0 ? (
          <div>
            <div className={styles.num}>{m.trainings} тр.</div>
            <div className={styles.muted}>посл. {m.lastSeen}</div>
          </div>
        ) : (
          <div className={styles.muted}>{m.joined ? `в группе с ${m.joined}` : '—'}</div>
        ),
    },
    {
      key: 'sub',
      header: 'Абонемент',
      width: '100px',
      render: m => <span className={m.sub ? styles.num : styles.numMuted}>{m.sub ?? '—'}</span>,
    },
    {
      key: 'debt',
      header: 'Задолж.',
      width: '100px',
      render: m => (m.debt > 0 ? <span className={styles.debt}>−{m.debt} Br</span> : <span className={styles.numMuted}>—</span>),
    },
    { key: 'menu', header: '', width: '40px', align: 'right', render: m => <Menu align="right" label={`Действия: ${m.name}`} items={menuFor(m)} /> },
  ];

  const active = counts.active;
  const nobody = list.isSuccess && counts.all + counts.blocked === 0;
  return (
    <CabinetPage
      title="Игроки"
      sub={nobody ? 'Пригласите первых игроков группы' : `${active} ${plural(active, ['активный', 'активных', 'активных'])} · ${counts.request} на модерации · ${counts.blocked} ${plural(counts.blocked, ['заблокирован', 'заблокированы', 'заблокированы'])}`}
      actions={
        <>
          <Button variant="ghost" size="sm" icon="copy" onClick={copyInvite}>
            Скопировать invite-link
          </Button>
          <Button variant="primary" size="sm" icon="plus" onClick={() => setInviteOpen(true)}>
            Пригласить
          </Button>
        </>
      }
    >
      {list.error && !list.data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="users"
            tone="rose"
            title="Не удалось загрузить игроков"
            description={errorText(list.error)}
            actions={<Button size="sm" onClick={() => void list.refetch()}>Повторить</Button>}
          />
        </Card>
      ) : !list.data ? null : nobody ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="users"
            tone="flame"
            title="Игроков пока нет"
            description="Отправьте ссылку-приглашение в чат группы — игроки вступят через бота и появятся здесь."
            actions={
              <>
                <Button size="sm" icon="plus" onClick={() => setInviteOpen(true)}>
                  Пригласить
                </Button>
                <Button variant="ghost" size="sm" icon="copy" onClick={copyInvite}>
                  Скопировать invite-link
                </Button>
              </>
            }
          />
        </Card>
      ) : (
        <>
          <div role="radiogroup" aria-label="Участники" className={styles.tabs}>
            {MEMBER_TABS.map(t => (
              <ChipButton
                key={t.value}
                role="radio"
                size="md"
                selected={tab === t.value}
                count={counts[t.value]}
                countTone={t.amber && counts[t.value] > 0 ? 'amber' : 'default'}
                onClick={() => setTab(t.value)}
              >
                {t.label}
              </ChipButton>
            ))}
          </div>

          <Table variant="paper"
            aria-label="Участники группы"
            columns={columns}
            rows={rows}
            rowKey={m => m.id}
            dimRow={m => m.status === 'blocked'}
            empty="В этой вкладке никого нет"
          />
        </>
      )}

      <Dialog
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
          setQrOpen(false);
        }}
        title="Пригласить игрока"
        description="Отправьте ссылку-приглашение в Telegram или покажите QR-код. По ссылке игрок попадёт в группу через бота."
        confirmLabel="Скопировать ссылку"
        cancelLabel="Закрыть"
        onConfirm={() => void copyInvite()}
      >
        <Field label="Ссылка-приглашение" value={invite.link ?? 'Создаём ссылку…'} readOnly className={styles.inviteField} />
        <div className={styles.inviteActions}>
          <Button
            variant="ghost"
            size="sm"
            icon="tg"
            href={invite.link ? `https://t.me/share/url?url=${encodeURIComponent(invite.link)}` : undefined}
            target="_blank"
            rel="noreferrer"
          >
            Отправить в Telegram
          </Button>
          <Button variant="ghost" size="sm" icon="qr" disabled={!invite.link} aria-expanded={qrOpen} onClick={() => setQrOpen(v => !v)}>
            {qrOpen ? 'Скрыть QR-код' : 'Показать QR-код'}
          </Button>
        </div>
        {qrOpen && invite.link ? (
          <div className={styles.inviteQr}>
            <InviteQr value={invite.link} />
          </div>
        ) : null}
      </Dialog>
    </CabinetPage>
  );
}
