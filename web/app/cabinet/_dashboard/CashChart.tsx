'use client';

import { Card, EmptyState } from '@volley/design-system';
import { useLedgerSummary } from '../../_lib/api/money';
import { brKop, dayLabel } from '../../_lib/api/format';
import { useCurrentOrgId } from '../org.store';
import { BarChart } from '../_components/BarChart/BarChart';
import styles from './Dashboard.module.css';

/** Касса за 4 недели (поступления по неделям из сводки кассы), текущая — синим. */
export function CashChart() {
  const summary = useLedgerSummary(useCurrentOrgId()).data;
  const weeks = summary?.weeks ?? [];
  const max = Math.max(1, ...weeks.map(w => w.incomeKop));
  const empty = weeks.every(w => w.incomeKop === 0);
  const last = weeks[weeks.length - 1];
  const bars = weeks.map((w, i) => ({
    label: `Н${i + 1}`,
    value: Math.round((w.incomeKop / max) * 100),
    highlight: i === weeks.length - 1,
    tip: `${dayLabel(w.from)} — ${dayLabel(new Date(new Date(w.to).getTime() - 1).toISOString())} · +${brKop(w.incomeKop)}`,
  }));
  return (
    <Card variant="paper" as="section" className={styles.panel} aria-labelledby="dash-cash">
      <div className={styles.head}>
        <h2 id="dash-cash" className={styles.h}>
          Касса за 4 недели
        </h2>
        {empty || !last ? null : <span className={styles.sum}>+{brKop(last.incomeKop)}</span>}
      </div>
      {!summary ? null : empty ? (
        <EmptyState
          size="sm"
          titleAs="h3"
          icon="chart"
          tone="grass"
          title="Поступлений пока нет"
          description="Оплаты за события и абонементы появятся здесь по неделям, когда вы их подтвердите."
          className={styles.emptyState}
        />
      ) : (
        <BarChart
          bars={bars}
          size="md"
          aria-label={`Поступления по неделям, последняя неделя +${brKop(last?.incomeKop ?? 0)}`}
          className={styles.chart}
        />
      )}
    </Card>
  );
}
