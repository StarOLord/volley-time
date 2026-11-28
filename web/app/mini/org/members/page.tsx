'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { brKop } from '../../../_lib/api/format';
import { Avatar, Button, Card, Chip, EmptyState, Field, IconButton, List, ListRow, Segmented, Stat, useActionSheet, useConfirm, useToast, type ActionSheetEntry } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { ROLE_LABEL, type Member } from '../../../cabinet/members/members.data';
import { useInviteLink, useMemberAction, useMembers, type MemberAction } from '../../../cabinet/members/members.api';
import { useCabinetOrgs, useCurrentOrgId } from '../../../cabinet/org.store';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import styles from './Members.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

type Seg = 'active' | 'request' | 'all';
const isSeg = (v: unknown): v is Seg => v === 'active' || v === 'request' || v === 'all';

/** useSearchParams требует Suspense при статической сборке. */
export default function OrgMembersPage() {
  return (
    <Suspense>
      <OrgMembers />
    </Suspense>
  );
}

/** Игроки группы (GET /orgs/:id/members): активные, заявки, все — те же участники и решения, что в кабинете.
 *  Сегмент — из адреса (`?seg=request` — ссылка из уведомления о заявке). */
function OrgMembers() {
  const toast = useToast();
  const confirm = useConfirm();
  const openSheet = useActionSheet();
  const params = useSearchParams();
  const orgId = useCurrentOrgId();
  const { current } = useCabinetOrgs();
  const segParam = params.get('seg');
  const [seg, setSeg] = useState<Seg>(isSeg(segParam) ? segParam : 'active');
  const [query, setQuery] = useState('');

  const list = useMembers(orgId, seg);
  const act = useMemberAction(orgId);
  const invite = useInviteLink(orgId);
  const counts = list.data?.counts ?? { all: 0, active: 0, request: 0, guest: 0, blocked: 0 };
  const rows = list.data?.items ?? [];
  const shown = rows.filter(m => m.name.toLowerCase().includes(query.trim().toLowerCase()));
  const nobody = list.isSuccess && counts.all + counts.blocked === 0;

  const run = (a: MemberAction, done: string) =>
    act.mutateAsync(a).then(
      () => toast(done),
      e => toast(errorText(e), { tone: 'danger' }),
    );

  const copyInvite = async () => {
    try {
      const link = await invite.get();
      navigator.clipboard?.writeText(link).catch(() => undefined);
      toast(`Ссылка-приглашение скопирована · ${link.replace(/^https:\/\//, '')}`);
    } catch (e) {
      toast(errorText(e), { tone: 'danger' });
    }
  };

  const askThen = async (m: Member, kind: 'block' | 'remove') => {
    const block = kind === 'block';
    const ok = await confirm({
      title: `${block ? 'Заблокировать' : 'Удалить'} ${m.name}?`,
      description: block ? 'Игрок не сможет вступить снова — ни со страницы группы, ни по ссылке-приглашению.' : 'Игрок потеряет доступ к событиям группы.',
      confirmLabel: block ? 'Заблокировать' : 'Удалить',
      danger: true,
    });
    if (ok) await run({ kind, member: m }, `${m.name} ${block ? 'заблокирован' : 'удалён'}`);
  };

  const memberMenu = (m: Member) => {
    const nextRole = m.role === 'organizer' ? 'player' : 'organizer';
    const items: ActionSheetEntry[] =
      m.status === 'blocked'
        ? [{ icon: 'check', label: 'Разблокировать', onSelect: () => void run({ kind: 'unblock', member: m }, `${m.name} разблокирован`) }]
        : [
            ...(m.tg ? [{ icon: 'send' as const, label: 'Написать в Telegram', onSelect: () => void window.open(`https://t.me/${m.tg}`, '_blank', 'noopener') }] : []),
            // Владельца не сменить, не заблокировать и не удалить
            ...(m.role === 'owner'
              ? []
              : ([
                  { icon: 'edit', label: 'Сменить роль', sub: `→ ${ROLE_LABEL[nextRole]}`, onSelect: () => void run({ kind: 'role', member: m, role: nextRole }, `Роль ${m.name} → ${ROLE_LABEL[nextRole]}`) },
                  'divider',
                  { icon: 'close', label: 'Заблокировать', tone: 'danger', onSelect: () => void askThen(m, 'block') },
                  { icon: 'logout', label: 'Удалить из группы', tone: 'danger', onSelect: () => void askThen(m, 'remove') },
                ] satisfies ActionSheetEntry[])),
          ];
    if (!items.length) return;
    openSheet({ title: m.name, sub: m.tg ? `@${m.tg}` : m.position, items });
  };

  const sub = (m: Member) =>
    m.status === 'request' ? `заявка ${m.lastSeen === 'только что' ? 'только что' : `${m.lastSeen} назад`} · ${m.position}` : m.joined ? `в группе с ${m.joined}` : m.position;

  return (
    <MiniPage title="Игроки" sub={current?.name} tabs="org" actions={<IconButton icon="plus" label="Пригласить" onClick={copyInvite} />}>
      {list.error && !list.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="users"
            tone="rose"
            title="Не удалось загрузить игроков"
            description={errorText(list.error)}
            actions={
              <Button size="sm" onClick={() => void list.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : !list.data ? (
        <ListSkeleton rows={6} label="Загружаем игроков" />
      ) : nobody ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="users"
            tone="flame"
            title="Игроков пока нет"
            description="Отправьте ссылку-приглашение в чат группы — игроки вступят через бота."
            actions={
              <Button size="sm" icon="plus" onClick={copyInvite}>
                Пригласить
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <Segmented
            aria-label="Игроки"
            fullWidth
            value={seg}
            onChange={setSeg}
            options={[
              { value: 'active', label: 'Активные', count: counts.active },
              { value: 'request', label: 'Заявки', count: counts.request },
              { value: 'all', label: 'Все', count: counts.all },
            ]}
          />

          {seg === 'request' ? (
            <>
              <p className={styles.lead}>Заявки со страницы группы и по ссылке-приглашению. Примите, чтобы открыть доступ к записи.</p>
              {shown.length ? (
                <List>
                  {shown.map(m => (
                    <ListRow
                      key={m.id}
                      lead={<Avatar tone={m.tone} src={m.photo}>{m.init}</Avatar>}
                      title={m.name}
                      sub={sub(m)}
                      meta={
                        <>
                          <IconButton icon="close" label={`Отклонить ${m.name}`} onClick={() => void run({ kind: 'decline', member: m }, `Заявка ${m.name} отклонена`)} />
                          <Button size="sm" onClick={() => void run({ kind: 'approve', member: m }, `${m.name} в группе`)}>
                            Принять
                          </Button>
                        </>
                      }
                    />
                  ))}
                </List>
              ) : (
                <Card variant="paper" className={styles.empty}>
                  <EmptyState size="sm" icon="check" tone="grass" title="Заявок нет" />
                </Card>
              )}
            </>
          ) : (
            <>
              {seg === 'active' ? (
                <div className={styles.stats}>
                  <Stat variant="paper" label="активных" value={counts.active} />
                  <Stat variant="paper" label="заявок" value={counts.request} tone={counts.request ? 'amber' : undefined} />
                  <Stat variant="paper" label="в блоке" value={counts.blocked} />
                </div>
              ) : null}
              <Field icon="search" aria-label="Поиск по имени" placeholder="Поиск по имени" value={query} onChange={e => setQuery(e.target.value)} className={styles.search} />
              {shown.length ? (
                <List>
                  {shown.map(m => (
                    <ListRow
                      key={m.id}
                      lead={<Avatar tone={m.tone} src={m.photo}>{m.init}</Avatar>}
                      title={m.name}
                      titleAside={m.status === 'request' ? <Chip tone="amber">Заявка</Chip> : m.status === 'blocked' ? <Chip tone="rose">В блоке</Chip> : undefined}
                      sub={sub(m)}
                      // Оплачено вперёд — оплаченная и отменённая игроком запись (26.11.2026)
                      meta={m.creditKop ? <Chip tone="grass">Оплачено вперёд · {brKop(m.creditKop)}</Chip> : undefined}
                      onClick={() => memberMenu(m)}
                    />
                  ))}
                </List>
              ) : (
                <Card variant="paper" className={styles.empty}>
                  <EmptyState size="sm" icon="search" tone="bone" title={query ? 'Никого не нашли' : 'Здесь пока никого'} />
                </Card>
              )}
            </>
          )}
        </>
      )}
    </MiniPage>
  );
}
