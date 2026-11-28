'use client';

import { useState } from 'react';
import { Avatar, Button, Card, EmptyState, IconButton, List, ListRow, Meter, Stat, useActionSheet } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { brKop, initialsOf, toneOf } from '../../../_lib/api/format';
import { periodLabel, reportPeriods, useReport } from '../../../_lib/api/reports';
import { useCurrentOrgId } from '../../../cabinet/org.store';
import { hasCash, reportKpis, seriesTitle } from '../../../cabinet/reports/reports.data';
import { CABINET_ROUTES } from '../../../cabinet/routes';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { openExternal } from '../../_lib/telegram';
import { MINI_ROUTES } from '../../routes';
import styles from './Reports.module.css';

/** Отчёт организатора (GET /orgs/:id/reports): итог кассы, KPI со сравнением с прошлым периодом, касса по неделям
 *  (месяцам), самые активные, расходы. Период — этот / прошлый месяц, прошлый квартал, с начала года (шторка «⋯»).
 *  Выгрузка CSV / Excel — в веб-кабинете (файл скачивается по cookie-сессии сайта). */
export default function OrgReportsPage() {
  const openSheet = useActionSheet();
  const periods = reportPeriods();
  const [period, setPeriod] = useState(periods.current);
  const q = useReport(useCurrentOrgId(), period);
  const r = q.data;
  const kpis = r ? reportKpis(r) : [];
  const maxBar = Math.max(1, ...(r?.series ?? []).map(s => Math.max(s.incomeKop, s.expenseKop)));
  const toExport = () => openExternal(`${window.location.origin}${CABINET_ROUTES.reportsExport}?type=finance&period=${encodeURIComponent(period)}`);

  return (
    <MiniPage
      title={`Отчёт · ${periodLabel(period).toLowerCase()}`}
      back={MINI_ROUTES.org}
      tabs="org"
      actions={
        <IconButton
          icon="more"
          label="Действия с отчётом"
          onClick={() =>
            openSheet({
              title: 'Отчёт',
              items: [
                ...periods.quick
                  .filter(p => p.value !== period)
                  .map(p => ({ icon: 'calendar' as const, label: p.label, onSelect: () => setPeriod(p.value) })),
                { icon: 'arrowD', label: 'Выгрузить в кабинете', sub: 'CSV или Excel', onSelect: toExport },
              ],
            })
          }
        />
      }
    >
      {q.error && !r ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            size="sm"
            icon="chart"
            tone="rose"
            title="Не удалось загрузить отчёт"
            description={errorText(q.error)}
            actions={
              <Button size="sm" onClick={() => void q.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : null}

      {r ? (
        <div className={styles.kpis}>
          {kpis.map((k, i) => (
            <Stat
              key={k.label}
              variant={i === 0 ? 'hero' : 'paper'}
              label={k.label}
              value={k.value}
              delta={k.delta}
              tone={i === 0 ? 'default' : k.tone}
              className={i === 0 || (i === kpis.length - 1 && i % 2 === 1) ? styles.wide : undefined}
            />
          ))}
        </div>
      ) : !q.error ? (
        <div className={styles.kpis}>
          {/* Те же плитки, что придут из reportKpis: подписи известны заранее */}
          {['Чистая касса', 'Поступления', 'Расходы', 'Заполняемость'].map((label, i) => (
            <Stat key={label} variant={i === 0 ? 'hero' : 'paper'} label={label} loading className={i === 0 || i === 3 ? styles.wide : undefined} />
          ))}
        </div>
      ) : null}

      {r && !hasCash(r) && r.topPlayers.length === 0 ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="chart" title="Данных за период нет" description="Отчёт соберётся, когда пройдут тренировки и появятся движения по кассе." />
        </Card>
      ) : r ? (
        <>
          {hasCash(r) ? (
            <Section title={seriesTitle(r)}>
              <Card variant="paper" className={styles.chart}>
                <div className={styles.bars} role="img" aria-label={`${seriesTitle(r)}: ${r.series.map(s => `${s.label} +${brKop(s.incomeKop)} −${brKop(s.expenseKop)}`).join('; ')}`}>
                  {r.series.map((s, i) => (
                    <div key={s.label} className={styles.col}>
                      <div className={styles.barArea}>
                        <span className={i === r.series.length - 1 ? styles.barNow : styles.bar} style={{ height: `${(s.incomeKop / maxBar) * 100}%` }} />
                        <span className={styles.barOut} style={{ height: `${(s.expenseKop / maxBar) * 100}%` }} />
                      </div>
                      <span className={styles.week}>{s.label}</span>
                    </div>
                  ))}
                </div>
                <div className={styles.legend}>
                  <span className={styles.legendIn}>поступления</span>
                  <span className={styles.legendOut}>расходы</span>
                </div>
              </Card>
            </Section>
          ) : null}

          {r.topPlayers.length ? (
            <Section title="Самые активные">
              <List>
                {r.topPlayers.map((p, i) => (
                  <ListRow
                    key={p.userId}
                    size="sm"
                    lead={
                      <span className={styles.lead}>
                        <span className={i === 0 ? styles.first : styles.pos}>{i + 1}</span>
                        <Avatar size="sm" tone={toneOf(p.userId)}>
                          {initialsOf(p.name)}
                        </Avatar>
                      </span>
                    }
                    title={p.name}
                    meta={<span className={styles.num}>{p.visits} трен.</span>}
                  />
                ))}
              </List>
            </Section>
          ) : null}

          {r.expensesByCategory.length ? (
            <Section title="Расходы по категориям">
              <Card variant="paper" className={styles.expenses}>
                {r.expensesByCategory.map(x => (
                  <div key={x.category}>
                    <div className={styles.expRow}>
                      <span>{x.label}</span>
                      <span className={styles.num}>−{brKop(x.amountKop)}</span>
                    </div>
                    <Meter value={x.pct} tone="rose" label={x.label} />
                  </div>
                ))}
              </Card>
            </Section>
          ) : null}

          <div className={styles.download}>
            <Button variant="ink" size="lg" fullWidth icon="arrowD" onClick={toExport}>
              Выгрузить CSV / Excel
            </Button>
          </div>
        </>
      ) : null}
    </MiniPage>
  );
}
