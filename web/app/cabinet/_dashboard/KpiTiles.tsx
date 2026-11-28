'use client';

import { Stat } from '@volley/design-system';
import { brKop } from '../../_lib/api/format';
import { useLedgerSummary, usePayments } from '../../_lib/api/money';
import { useCabinetOrgs, useCurrentOrgId } from '../org.store';
import { useMembers } from '../members/members.api';
import { useWeek } from './week';
import styles from './Dashboard.module.css';

const signedKop = (kop: number) => `${kop > 0 ? '+' : kop < 0 ? '−' : ''}${brKop(Math.abs(kop))}`;

/** Четыре белые плитки обзора: касса, места на 7 дней, оплаты на подтверждение, игроки. */
export function KpiTiles() {
  const orgId = useCurrentOrgId();
  const summary = useLedgerSummary(orgId).data;
  const pending = usePayments(orgId, 'pending').data;
  const members = useMembers(orgId, 'any').data;
  const fallbackPlayers = useCabinetOrgs().current?.players;
  const week = useWeek();

  const pendingKop = (pending ?? []).reduce((a, p) => a + p.amountKop, 0);
  const active = members?.items.filter(m => m.status === 'active') ?? [];
  const now = new Date();
  const joinedMonth = active.filter(m => {
    if (!m.joinedAt) return false;
    const d = new Date(m.joinedAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;
  const players = members ? active.length : fallbackPlayers;
  const net = summary?.week.netKop ?? 0;

  return (
    <section className={styles.kpi} aria-label="Ключевые показатели">
      <Stat
        variant="paper"
        label="Касса"
        loading={!summary}
        value={summary ? signedKop(summary.balanceKop) : undefined}
        tone={summary && summary.balanceKop < 0 ? 'rose' : 'grass'}
        delta={net ? `${signedKop(net)} за неделю` : 'за неделю движений нет'}
      />
      <Stat
        variant="paper"
        label="Мест на неделе"
        loading={!week.ready}
        value={week.ready ? `${week.seats}/${week.capacity}` : undefined}
        delta={week.capacity ? `${Math.round((week.seats / week.capacity) * 100)}% заполнение` : 'тренировок нет'}
      />
      <Stat
        variant="paper"
        label="Ждут оплаты"
        loading={!pending}
        value={pending ? String(pending.length) : undefined}
        tone={pending?.length ? 'amber' : 'default'}
        delta={pending?.length ? brKop(pendingKop) : 'всё подтверждено'}
      />
      <Stat
        variant="paper"
        label="Игроков"
        loading={players === undefined}
        value={players === undefined ? undefined : String(players)}
        delta={joinedMonth ? `+${joinedMonth} за месяц` : members ? 'новых в этом месяце нет' : ''}
      />
    </section>
  );
}
