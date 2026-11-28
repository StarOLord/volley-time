'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, EmptyState, IconButton, useToast } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useIssueSubscription, usePlans, useSubscriptions } from '../../_lib/api/money';
import { ReceiptDialog, type ReceiptPayment } from '../../_components/ReceiptDialog/ReceiptDialog';
import { paymentPurpose } from '../_dashboard/PendingPayments';
import { plural } from '../cabinet.data';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES } from '../routes';
import { InviteDialog } from './_components/InviteDialog/InviteDialog';
import { IssueSubDialog, MemberConfirmDialog, type IssuePlan, type MemberConfirmKind } from './_components/MemberDialogs/MemberDialogs';
import { MemberRequests } from './_components/MemberRequests/MemberRequests';
import { MemberTabs } from './_components/MemberTabs/MemberTabs';
import { MembersTable } from './_components/MembersTable/MembersTable';
import { PlayerDialog } from './_components/PlayerDialog/PlayerDialog';
import { useInviteLink, useMemberAction, useMemberBookings, useMemberPayments, useMembers, type MemberAction } from './members.api';
import { ROLE_LABEL, inMemberTab, isMemberTab, memberCounts, type Member, type MemberTab } from './members.data';
import { memberMenu } from './members.menu';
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
 *  Весь видимый состав — одним запросом (`tab=any`), делится здесь: заявки — карточкой над вкладками,
 *  в таблице — участники и заблокированные (внизу «Всех»). Вкладка — в адресе (`?tab=active|blocked`);
 *  старые ссылки `?tab=request` открывают «Все» — заявки и так наверху. Решение уходит игроку уведомлением от бота. */
function Members() {
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const orgId = useCurrentOrgId();

  const tabParam = params.get('tab');
  const tab: MemberTab = isMemberTab(tabParam) ? tabParam : 'all';
  const setTab = (t: MemberTab) => router.replace(t === 'all' ? pathname : `${pathname}?tab=${t}`, { scroll: false });

  const list = useMembers(orgId, 'any');
  const act = useMemberAction(orgId);
  const invite = useInviteLink(orgId);
  const items = useMemo(() => list.data?.items ?? [], [list.data]);
  const requestRows = useMemo(() => items.filter(m => m.status === 'request'), [items]);
  const rows = useMemo(() => items.filter(m => inMemberTab(m, tab)), [items, tab]);
  const counts = useMemo(() => memberCounts(items), [items]);

  // Новая заявка, пока экран открыт (список перечитывается сам) — тост: карточка заявок наверху
  const requests = useRef<number | null>(null);
  useEffect(() => {
    if (!list.data) return;
    const n = requestRows.length;
    if (requests.current !== null && n > requests.current) toast('Новая заявка на вступление — вверху страницы');
    requests.current = n;
  }, [list.data, requestRows, toast]);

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
      toast('Ссылка-приглашение скопирована');
    } catch (e) {
      toast(errorText(e), { tone: 'danger' });
    }
  };

  const [inviteOpen, setInviteOpen] = useState(false);
  const { link: inviteLink, get: getInvite } = invite;
  useEffect(() => {
    // Ссылка нужна в окне приглашения — создаём заранее, если её ещё нет. Один раз на открытие:
    // зависимости стабильны, ошибка — тостом, без повторов
    if (inviteOpen && !inviteLink) getInvite().catch(e => toast(errorText(e), { tone: 'danger' }));
  }, [inviteOpen, inviteLink, getInvite, toast]);

  // Подтверждение блокировки / удаления / отклонения заявки
  const [confirmOf, setConfirmOf] = useState<{ member: Member; kind: MemberConfirmKind } | null>(null);
  const DONE: Record<MemberConfirmKind, (m: Member) => string> = {
    block: m => `${m.name} заблокирован`,
    remove: m => `${m.name} удалён из группы`,
    decline: m => `Заявка ${m.name} отклонена`,
  };
  const confirmed = () => {
    if (!confirmOf) return;
    const { member: m, kind } = confirmOf;
    void run({ kind, member: m }, DONE[kind](m));
  };

  // Начисление абонемента: планы в продаже грузятся, когда окно открыто
  const [issueFor, setIssueFor] = useState<Member | null>(null);
  const plansQuery = usePlans(issueFor ? orgId : undefined);
  const plans = useMemo<IssuePlan[]>(
    () =>
      (plansQuery.data ?? [])
        .filter(p => p.status === 'sale')
        .map(p => ({ id: p.id, name: p.name, price: p.priceKop / 100, sessions: p.sessions, valid: p.validDays })),
    [plansQuery.data],
  );
  const issue = useIssueSubscription(orgId);
  // Без способа оплаты — абонемент начисляется без платежа и записи в кассе (26.11.2026)
  const issueSub = (planId: string) => {
    const m = issueFor;
    const plan = plans.find(p => p.id === planId);
    if (!m) return Promise.reject();
    return issue.mutateAsync({ userId: m.id, planId }).then(
      () => toast(`${m.name}: начислен абонемент «${plan?.name}»`),
      e => {
        toast(errorText(e), { tone: 'danger' });
        throw e;
      },
    );
  };

  // «Принять все» — по одной заявке подряд (группового запроса в API нет); итог — одним тостом
  const [approvingAll, setApprovingAll] = useState(false);
  const approveAll = async () => {
    const list = requestRows;
    setApprovingAll(true);
    let ok = 0;
    for (const m of list) {
      try {
        await act.mutateAsync({ kind: 'approve', member: m });
        ok++;
      } catch (e) {
        toast(errorText(e), { tone: 'danger' });
        break;
      }
    }
    setApprovingAll(false);
    if (ok) toast(`${ok === list.length ? 'Приняты все' : 'Приняты'} ${ok} ${plural(ok, ['заявка', 'заявки', 'заявок'])}`);
  };

  // Окно игрока: его записи, платежи и абонементы грузятся, только пока окно открыто
  const [playerId, setPlayerId] = useState<string | null>(null);
  const player = items.find(m => m.id === playerId) ?? null;
  const playerBookings = useMemberBookings(orgId, player?.id).data;
  const playerPayments = useMemberPayments(orgId, player?.id).data;
  const allSubs = useSubscriptions(player ? orgId : undefined, 'all').data?.items;
  const playerSubs = useMemo(() => (player && allSubs ? allSubs.filter(s => s.userId === player.id) : undefined), [player, allSubs]);
  const [receipt, setReceipt] = useState<ReceiptPayment | null>(null);

  const menuFor = (m: Member) =>
    memberMenu(m, {
      open: x => setPlayerId(x.id),
      unblock: x => void run({ kind: 'unblock', member: x }, `${x.name} разблокирован`),
      issue: setIssueFor,
      role: (x, role) => void run({ kind: 'role', member: x, role }, `${x.name} — ${ROLE_LABEL[role].toLowerCase()}`),
      confirm: (x, kind) => setConfirmOf({ member: x, kind }),
    });

  const nobody = list.isSuccess && items.length === 0;
  return (
    <CabinetPage
      title="Игроки"
      fill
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
      ) : nobody ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="users"
            tone="flame"
            title="Игроков пока нет"
            description="Отправьте ссылку-приглашение в чат группы — игроки вступят через бота и появятся здесь."
            actions={
              <Button size="sm" icon="plus" onClick={() => setInviteOpen(true)}>
                Пригласить
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <MemberRequests
            requests={requestRows}
            onApproveAll={() => void approveAll()}
            approvingAll={approvingAll}
            onApprove={m => void run({ kind: 'approve', member: m }, `${m.name} в группе`)}
            onDecline={m => setConfirmOf({ member: m, kind: 'decline' })}
            className={styles.requests}
          />
          <MembersTable
            rows={rows}
            loading={!list.data}
            menuFor={menuFor}
            onOpen={m => setPlayerId(m.id)}
            toolbar={list.data ? <MemberTabs value={tab} counts={counts} onChange={setTab} /> : null}
            actions={<IconButton variant="primary" size="sm" icon="plus" label="Пригласить" onClick={() => setInviteOpen(true)} />}
          />
        </>
      )}

      <PlayerDialog
        member={player}
        onClose={() => setPlayerId(null)}
        bookings={playerBookings}
        payments={playerPayments}
        subs={playerSubs}
        onReceipt={p => setReceipt({ id: p.id, name: p.user.name, amountKop: p.amountKop, what: paymentPurpose(p) })}
        onIssue={m => {
          setPlayerId(null);
          setIssueFor(m);
        }}
      />
      <ReceiptDialog payment={receipt} onClose={() => setReceipt(null)} />
      <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} link={invite.link} onCopy={() => void copyInvite()} />
      <MemberConfirmDialog kind={confirmOf?.kind ?? null} member={confirmOf?.member ?? null} onClose={() => setConfirmOf(null)} onConfirm={confirmed} />
      <IssueSubDialog
        open={Boolean(issueFor)}
        onClose={() => setIssueFor(null)}
        member={issueFor}
        plans={plans}
        plansHref={CABINET_ROUTES.plans}
        onIssue={issueSub}
      />
    </CabinetPage>
  );
}
