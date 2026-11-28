'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  Avatar,
  Button,
  Card,
  Chip,
  ChipButton,
  Heading,
  Icon,
  IconButton,
  ToneIcon,
  useConfirm,
  useToast,
  type AvatarTone,
  type ChipTone,
  type IconName,
  type ToneIconTone,
} from '@volley/design-system';
import { ReceiptDialog, type ReceiptPayment } from '../../_components/ReceiptDialog/ReceiptDialog';
import { ListSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';
import { cx } from '../../_components/cx';
import { errorText } from '../../_lib/api/client';
import { agoLabel, brKop, initialsOf, toneOf } from '../../_lib/api/format';
import { usePaymentDecision, usePayments, type PaymentItem } from '../../_lib/api/money';
import { plural } from '../cabinet.data';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES } from '../routes';
import { useMemberAction, useMembers } from '../members/members.api';
import type { Member } from '../members/members.data';
import { paymentPurpose } from './PendingPayments';
import { LEAVE_MS, useLeaveAnimation } from './useLeave';
import styles from './Dashboard.module.css';

/* «N дел на сегодня» — главный блок обзора (решение 27.11.2026, pages/cabinet.md → «Обзор»).
   Группы: оплаты на подтверждение, деньги к возврату, заявки в группу. Долги и заканчивающиеся абонементы
   сюда не выводятся: игрокам о них напоминает бот (Настройки → Уведомления). Каждое дело закрывается прямо в строке; сделанное уходит с анимацией (useLeaveAnimation),
   опустевшая группа — тоже. Блок по высоте содержимого, но не ниже окна: дальше прокрутка внутри. */

type Kind = 'payments' | 'refunds' | 'requests';

const GROUP: Record<Kind, { icon: IconName; tone: ToneIconTone; chip: ChipTone; title: string }> = {
  payments: { icon: 'wallet', tone: 'amber', chip: 'amber', title: 'Подтвердите оплату' },
  refunds: { icon: 'arrowD', tone: 'rose', chip: 'rose', title: 'Верните деньги' },
  requests: { icon: 'users', tone: 'cool', chip: 'flame', title: 'Заявки в группу' },
};

const METHOD: Record<string, string> = { cash: 'наличными', transfer: 'переводом', erip: 'ЕРИП', card: 'картой' };

interface Row {
  id: string;
  avatar?: { initials: string; tone: AvatarTone; src?: string };
  title: string;
  sub: ReactNode;
  actions?: ReactNode;
}

interface Group {
  kind: Kind;
  rows: Row[];
  total?: string;
  link?: { label: string; href: string };
}

export function TodayTasks() {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const orgId = useCurrentOrgId();

  const pending = usePayments(orgId, 'pending');
  const refunds = usePayments(orgId, 'refund_due');
  const members = useMembers(orgId, 'any');
  const decide = usePaymentDecision(orgId);
  const memberAct = useMemberAction(orgId);

  // Сделанное: строка уходит (leaving), по окончании анимации прячется (hidden), пока список не перечитается
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [tally, setTally] = useState({ payments: 0, requests: 0, refunds: 0 });
  const [receipt, setReceipt] = useState<ReceiptPayment | null>(null);

  const edit = (set: typeof setLeaving, id: string, on: boolean) =>
    set(prev => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /** Дело сделано: строка уходит сразу, запрос — параллельно. Ошибка — строка возвращается, тост. */
  const run = (id: string, kind: keyof typeof tally, request: () => Promise<unknown>, done: string) => {
    edit(setLeaving, id, true);
    const timer = window.setTimeout(() => {
      edit(setHidden, id, true);
      edit(setLeaving, id, false);
    }, LEAVE_MS);
    request().then(
      () => {
        setTally(t => ({ ...t, [kind]: t[kind] + 1 }));
        toast(done);
      },
      e => {
        window.clearTimeout(timer);
        edit(setLeaving, id, false);
        edit(setHidden, id, false);
        toast(errorText(e), { tone: 'danger' });
      },
    );
  };

  const confirmPayment = (p: PaymentItem) =>
    run(p.id, 'payments', () => decide.mutateAsync({ kind: 'confirm', id: p.id }), `Оплата получена · +${brKop(p.amountKop)} в кассу`);

  const received = async (p: PaymentItem) => {
    if (p.hasReceipt) return setReceipt({ id: p.id, name: p.user.name, amountKop: p.amountKop, what: paymentPurpose(p) });
    const ok = await ask({
      title: 'Игрок точно отдал деньги?',
      description: `${p.user.name} · ${brKop(p.amountKop)} ${METHOD[p.method] ?? ''} за «${paymentPurpose(p)}». Подтверждайте, только если деньги уже у вас: сумма сразу попадёт в кассу.`,
      confirmLabel: 'Да, деньги получены',
      cancelLabel: 'Отмена',
    });
    if (ok) confirmPayment(p);
  };

  const reject = async (p: PaymentItem) => {
    const ok = await ask({
      title: 'Отклонить оплату?',
      description: `${p.user.name} получит уведомление, что оплата ${brKop(p.amountKop)} не подтверждена, и сможет отметить её снова.`,
      confirmLabel: 'Отклонить',
      danger: true,
    });
    if (ok) run(p.id, 'payments', () => decide.mutateAsync({ kind: 'reject', id: p.id, reason: 'Деньги не получены' }), 'Оплата отклонена');
  };

  const refund = async (p: PaymentItem) => {
    const ok = await ask({
      title: p.online ? 'Вернуть через bePaid?' : 'Вы вернули деньги игроку?',
      description: p.online
        ? `${brKop(p.amountKop)} вернутся ${p.user.name} на карту через bePaid, в кассе — сторно.`
        : `${p.user.name} · ${brKop(p.amountKop)} за «${paymentPurpose(p)}». Отмечайте, когда деньги уже у игрока: в кассе появится сторно.`,
      confirmLabel: p.online ? 'Вернуть' : 'Да, вернул',
    });
    if (ok) run(p.id, 'refunds', () => decide.mutateAsync({ kind: 'refund', id: p.id, comment: 'Событие отменено' }), `Возврат отмечен · −${brKop(p.amountKop)} из кассы`);
  };

  const decideMember = (m: Member, kind: 'approve' | 'decline') =>
    run(m.id, 'requests', () => memberAct.mutateAsync({ kind, member: m }), kind === 'approve' ? `${m.name} в группе` : `Заявка ${m.name} отклонена`);

  const visible = <T extends { id: string }>(xs: T[] | undefined) => (xs ?? []).filter(x => !hidden.has(x.id));
  const person = (id: string, name: string, src?: string | null) => ({ initials: initialsOf(name), tone: toneOf(id), src: src ?? undefined });

  const payRows = visible(pending.data);
  const refundRows = visible(refunds.data);
  const requestRows = visible(members.data?.items.filter(m => m.status === 'request'));

  const groups: Group[] = [
    {
      kind: 'payments' as const,
      total: payRows.length ? `+${brKop(payRows.reduce((a, p) => a + p.amountKop, 0))}` : undefined,
      rows: payRows.map(p => ({
        id: p.id,
        avatar: person(p.userId, p.user.name, p.user.photoUrl),
        title: p.user.name,
        sub: (
          <>
            <b className={styles.amount}>+{brKop(p.amountKop)}</b> · {METHOD[p.method] ?? p.method} · {paymentPurpose(p)} · {agoLabel(p.createdAt)}
          </>
        ),
        actions: (
          <>
            {p.hasReceipt ? (
              <ChipButton size="md" icon="receipt" onClick={() => setReceipt({ id: p.id, name: p.user.name, amountKop: p.amountKop, what: paymentPurpose(p) })} aria-label={`Чек об оплате: ${p.user.name}`}>
                Чек
              </ChipButton>
            ) : null}
            <IconButton icon="close" label={`Деньги не пришли — отклонить: ${p.user.name}`} variant="ghost" size="sm" onClick={() => void reject(p)} />
            <Button variant="primary" size="sm" icon="check" onClick={() => void received(p)} aria-label={`Деньги получены: ${p.user.name}, ${brKop(p.amountKop)}`}>
              Получено
            </Button>
          </>
        ),
      })),
    },
    {
      kind: 'refunds' as const,
      total: refundRows.length ? `−${brKop(refundRows.reduce((a, p) => a + p.amountKop, 0))}` : undefined,
      rows: refundRows.map(p => ({
        id: p.id,
        avatar: person(p.userId, p.user.name, p.user.photoUrl),
        title: p.user.name,
        sub: (
          <>
            <b className={styles.amount}>−{brKop(p.amountKop)}</b> · {paymentPurpose(p)} · событие отменено
          </>
        ),
        actions: (
          <Button variant="ghost" size="sm" onClick={() => void refund(p)} aria-label={`Вернул: ${p.user.name}, ${brKop(p.amountKop)}`}>
            Вернул
          </Button>
        ),
      })),
    },
    {
      kind: 'requests' as const,
      rows: requestRows.map(m => ({
        id: m.id,
        avatar: { initials: m.init, tone: m.tone, src: m.photo },
        title: m.name,
        sub: `${m.position} · ${m.lastSeen === '—' ? 'недавно' : `${m.lastSeen} назад`}`,
        actions: (
          <>
            <IconButton icon="close" label={`Отклонить заявку: ${m.name}`} variant="danger" size="sm" onClick={() => decideMember(m, 'decline')} />
            <IconButton icon="check" label={`Принять в группу: ${m.name}`} variant="success" size="sm" onClick={() => decideMember(m, 'approve')} />
          </>
        ),
      })),
      link: { label: 'Игроки', href: `${CABINET_ROUTES.members}?tab=request` },
    },
  ].filter(g => g.rows.length || g.rows.some(r => leaving.has(r.id)));

  const n = groups.reduce((a, g) => a + g.rows.filter(r => !leaving.has(r.id)).length, 0);
  const loading = !pending.data && !pending.error;

  return (
    <Card variant="paper" as="section" className={styles.tasks} aria-labelledby="dash-tasks">
      <div className={styles.tasksHead}>
        <Heading as="h2" id="dash-tasks" size="xl" font="body">
          {loading ? 'Дела' : n ? `${n} ${plural(n, ['дело', 'дела', 'дел'])} на сегодня` : 'Дела'}
        </Heading>
        {n ? <p className={styles.lead}>Разберите — и можно идти на тренировку.</p> : null}
      </div>
      <div className={styles.tasksBody}>
        {loading ? (
          <ListSkeleton rows={4} label="Загружаем дела" className={styles.skList} />
        ) : groups.length ? (
          <div className={styles.groups}>
            {groups.map(g => (
              <TaskGroup key={g.kind} group={g} leaving={leaving} go={href => router.push(href)} />
            ))}
          </div>
        ) : (
          <AllClear tally={tally} />
        )}
      </div>
      <ReceiptDialog
        payment={receipt}
        onClose={() => setReceipt(null)}
        onConfirm={r => {
          const p = payRows.find(x => x.id === r.id);
          if (p) confirmPayment(p);
        }}
      />
    </Card>
  );
}

/** Группа дел одного вида: серая подложка, шапка с количеством и итогом, белые строки. */
function TaskGroup({ group: g, leaving, go }: { group: Group; leaving: ReadonlySet<string>; go: (href: string) => void }) {
  const left = g.rows.filter(r => !leaving.has(r.id)).length;
  const ref = useLeaveAnimation<HTMLElement>(left === 0);
  const meta = GROUP[g.kind];
  return (
    <Card ref={ref} as="section" variant="tone" radius="tile" className={styles.group} aria-label={meta.title}>
      <div className={styles.groupHead}>
        <ToneIcon icon={meta.icon} tone={meta.tone} size="sm" />
        <h3 className={styles.groupTitle}>{meta.title}</h3>
        <Chip tone={meta.chip}>{left}</Chip>
        <span className={styles.groupAside}>
          {g.total ? <span className={styles.groupSum}>{g.total}</span> : null}
          {g.link ? (
            <Button
              variant="ghost"
              size="sm"
              icon="chevronR"
              iconPosition="right"
              href={g.link.href}
              onClick={e => {
                e.preventDefault();
                go(g.link!.href);
              }}
            >
              {g.link.label}
            </Button>
          ) : null}
        </span>
      </div>
      <ul className={styles.groupList}>
        {g.rows.map(r => (
          <TaskRow key={r.id} row={r} leaving={leaving.has(r.id)} />
        ))}
      </ul>
    </Card>
  );
}

function TaskRow({ row: r, leaving }: { row: Row; leaving: boolean }) {
  const ref = useLeaveAnimation<HTMLLIElement>(leaving);
  return (
    <li ref={ref} className={cx(styles.row, leaving && styles.leaving)}>
      {r.avatar ? (
        <Avatar size="sm" tone={r.avatar.tone} src={r.avatar.src} aria-hidden>
          {r.avatar.initials}
        </Avatar>
      ) : null}
      <span className={styles.grow}>
        <span className={styles.rowTitle}>{r.title}</span>
        <span className={styles.rowSub}>{r.sub}</span>
      </span>
      {r.actions ? <span className={styles.rowActions}>{r.actions}</span> : null}
    </li>
  );
}

/** Дел нет: мяч в пунктирном круге (всё серое, чуть покачивается) и итог — что успели разобрать на этом экране. */
function AllClear({ tally }: { tally: { payments: number; requests: number; refunds: number } }) {
  const done = [
    tally.payments ? `разобрали ${tally.payments} ${plural(tally.payments, ['оплату', 'оплаты', 'оплат'])}` : '',
    tally.requests ? `${tally.requests} ${plural(tally.requests, ['заявку', 'заявки', 'заявок'])}` : '',
    tally.refunds ? `отметили ${tally.refunds} ${plural(tally.refunds, ['возврат', 'возврата', 'возвратов'])}` : '',
  ].filter(Boolean);
  return (
    <div className={styles.clear}>
      <span className={styles.clearArt} aria-hidden>
        <span className={styles.clearRing} />
        <Icon name="ball" size={36} className={styles.clearBall} />
        <span className={styles.clearBadge}>
          <Icon name="check" size={14} />
        </span>
      </span>
      <h3 className={styles.clearTitle}>Всё разобрано</h3>
      <p className={styles.clearText}>Новые оплаты и заявки появятся здесь.</p>
      {done.length ? <p className={styles.clearTally}>Вы {done.join(', ').replace(/, ([^,]*)$/, ' и $1')}.</p> : null}
    </div>
  );
}
