'use client';

import { Stat } from '@volley/design-system';
import { plural } from '../cabinet.data';
import { useOrgEvents } from '../../_lib/api/events';
import { brKop } from '../../_lib/api/format';
import { useLedgerSummary, useSubscriptions } from '../../_lib/api/money';
import { useCurrentOrgId } from '../org.store';
import styles from './Dashboard.module.css';

interface KpiGridProps {
  /** Абонементы включены в настройках группы: показывается плитка «Активные абонементы». */
  subsOn: boolean;
}

const signedKop = (kop: number) => `${kop > 0 ? '+' : kop < 0 ? '−' : ''}${brKop(Math.abs(kop))}`;

/** KPI обзора: герой «Касса» (сводка кассы) + ближайшие события, записи на них и абонементы. */
export function KpiGrid({ subsOn }: KpiGridProps) {
  const orgId = useCurrentOrgId();
  const summary = useLedgerSummary(orgId).data;
  const upcoming = useOrgEvents(orgId, 'upcoming').data;
  const subs = useSubscriptions(subsOn ? orgId : undefined).data?.kpi;
  const events = upcoming?.items ?? [];
  const seats = events.reduce((s, e) => s + e.joinedCount, 0);
  const capacity = events.reduce((s, e) => s + e.capacity, 0);
  const week = summary?.week.netKop ?? 0;
  return (
    <section className={styles.kpi} aria-label="Ключевые показатели">
      <Stat
        variant="hero"
        size="xl"
        orb
        label="Касса"
        value={summary ? signedKop(summary.balanceKop) : '—'}
        delta={!summary ? 'загружаем…' : week ? `${signedKop(week)} за неделю` : 'за неделю движений нет'}
        className={styles.hero}
      />
      <Stat
        variant="warm"
        size="lg"
        label="Ближайших событий"
        value={upcoming ? String(upcoming.counts.upcoming) : '—'}
        delta={upcoming ? `открыта запись — ${upcoming.counts.open}` : ''}
        className={subsOn ? undefined : styles.wide}
      />
      <Stat
        variant="cool"
        size="lg"
        label="Записано мест"
        value={upcoming ? String(seats) : '—'}
        delta={capacity ? `${Math.round((seats / capacity) * 100)}% заполнение` : 'событий пока нет'}
        className={subsOn ? undefined : styles.wide}
      />
      {subsOn ? (
        <Stat
          variant="paper"
          size="lg"
          label="Активные абонементы"
          value={subs ? String(subs.active) : '—'}
          delta={subs ? (subs.expiringThisWeek ? `${subs.expiringThisWeek} ${plural(subs.expiringThisWeek, ['истекает', 'истекают', 'истекают'])} на неделе` : `у ${subs.players} ${plural(subs.players, ['игрока', 'игроков', 'игроков'])}`) : ''}
          className={styles.wide}
        />
      ) : null}
    </section>
  );
}
