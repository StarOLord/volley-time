'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Avatar, Button, Card, ChipButton, EmptyState, Icon, Meter, Select, Stat, Skeleton, SkeletonGroup } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { brKop, initialsOf, toneOf } from '../../_lib/api/format';
import { periodLabel, reportPeriods, useReport } from '../../_lib/api/reports';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { useGroupSettings } from '../cabinet.settings';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES } from '../routes';
import { CashFlowChart } from './_components/CashFlowChart/CashFlowChart';
import { exportHref, hasCash, REPORT_TYPE_KEYS, REPORT_TYPES, reportKpis, seriesTitle, signedBr } from './reports.data';
import styles from './Reports.module.css';
import { ListSkeleton, TextSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

const KPI_LABELS = ['Чистая касса', 'Поступления', 'Расходы', 'Заполняемость'];

/** Отчёты (GET /orgs/:id/reports?period): период (чипы — быстрый выбор, Select — месяцы, кварталы, годы), KPI
 *  со сравнением с прошлым периодом, касса по неделям (месяц) или месяцам (квартал, год), расходы по категориям,
 *  самые активные, готовые отчёты → экспорт. */
export default function ReportsPage() {
  const [{ subsOn }] = useGroupSettings();
  const periods = reportPeriods();
  const [period, setPeriod] = useState(periods.current);
  const q = useReport(useCurrentOrgId(), period);
  const r = q.data;
  const ready = REPORT_TYPE_KEYS.filter(k => !REPORT_TYPES[k].needsSubs || subsOn);
  const options = periods.all.some(p => p.value === period) ? periods.all : [{ value: period, label: periodLabel(period) }, ...periods.all];
  const title = r ? seriesTitle(r) : 'Касса';

  return (
    <CabinetPage
      title="Отчёты"
      sub={r ? `Касса, события и игроки · ${r.period.label}` : 'Аналитика по кассе, событиям и игрокам'}
      toolbar={
        <div className={styles.periods}>
          <Select size="sm" icon="calendar" aria-label="Период" options={options} value={period} onChange={setPeriod} className={styles.periodSelect} />
          <div role="radiogroup" aria-label="Быстрый выбор периода" className={styles.chips}>
            {periods.quick.map(p => (
              <ChipButton key={p.value} size="md" role="radio" selected={period === p.value} onClick={() => setPeriod(p.value)}>
                {p.label}
              </ChipButton>
            ))}
          </div>
        </div>
      }
      actions={
        <Button icon="arrowD" href={exportHref(CABINET_ROUTES.reportsExport, 'finance', period)}>
          Экспорт
        </Button>
      }
    >
      {q.error && !r ? (
        <Card variant="paper" className={styles.panel}>
          <EmptyState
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
      ) : (
        <>
          <div className={styles.kpis} aria-busy={q.isFetching}>
            {r
              ? reportKpis(r).map(k => <Stat variant="paper" key={k.label} label={k.label} value={k.value} delta={k.delta} tone={k.tone} />)
              : KPI_LABELS.map(l => <Stat variant="paper" key={l} label={l} loading />)}
          </div>

          <div className={styles.grid}>
            <Card variant="paper" as="section" className={styles.trend} aria-labelledby="rep-cash">
              <div className={styles.head}>
                <h2 id="rep-cash" className={styles.h}>
                  {title}
                </h2>
                {r ? <span className={r.kpi.netKop < 0 ? styles.netNeg : styles.net}>{signedBr(r.kpi.netKop)} нетто</span> : null}
              </div>
              {r && !hasCash(r) ? (
                <EmptyState
                  size="sm"
                  titleAs="h3"
                  icon="chart"
                  tone="grass"
                  title="Движений за период нет"
                  description="Поступления и расходы появятся после первых оплат и записей в кассе."
                  className={styles.emptyState}
                />
              ) : r ? (
                <CashFlowChart title={title} points={r.series} />
              ) : (
                <SkeletonGroup label="Загружаем график кассы">
                  <Skeleton shape="block" height={220} className={styles.skChart} />
                </SkeletonGroup>
              )}
            </Card>

            <div className={styles.side}>
              <Card variant="paper" as="section" className={styles.panel} aria-labelledby="rep-exp">
                <h2 id="rep-exp" className={styles.hSm}>
                  Расходы по категориям
                </h2>
                {r && r.expensesByCategory.length === 0 ? (
                  <EmptyState size="sm" titleAs="h3" title="Расходов за период нет" description="Аренда, мячи и прочее — из записей кассы." className={styles.emptyState} />
                ) : !r ? (
                  <TextSkeleton title={false} lines={3} label="Загружаем расходы" />
                ) : (
                  <ul className={styles.expenses}>
                    {(r?.expensesByCategory ?? []).map(e => (
                      <li key={e.category}>
                        <div className={styles.expRow}>
                          <span>{e.label}</span>
                          <span className={styles.num}>−{brKop(e.amountKop)}</span>
                        </div>
                        <Meter value={e.pct} tone="rose" label={`${e.label}: ${e.pct}% расходов`} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card variant="paper" as="section" className={styles.panel} aria-labelledby="rep-top">
                <h2 id="rep-top" className={styles.hSm}>
                  Самые активные
                </h2>
                {r && r.topPlayers.length === 0 ? (
                  <EmptyState size="sm" titleAs="h3" title="Посещений за период нет" description="Здесь будут игроки, которые чаще всех ходят на тренировки." className={styles.emptyState} />
                ) : !r ? (
                  <ListSkeleton rows={4} value className={styles.skChart} label="Загружаем игроков" />
                ) : (
                  <ol className={styles.top}>
                    {(r?.topPlayers ?? []).map((p, i) => (
                      <li key={p.userId} className={styles.topRow}>
                        <span className={i === 0 ? styles.rankFirst : styles.rank}>{i + 1}</span>
                        <Avatar size="sm" tone={toneOf(p.userId)}>
                          {initialsOf(p.name)}
                        </Avatar>
                        <span className={styles.topName}>{p.name}</span>
                        <span className={styles.num}>{p.visits} трен.</span>
                      </li>
                    ))}
                  </ol>
                )}
                {r && (r.kpi.noShows || r.kpi.cancellations) ? (
                  <p className={styles.foot}>
                    Неявок: {r.kpi.noShows} · отмен: {r.kpi.cancellations}
                  </p>
                ) : null}
              </Card>
            </div>
          </div>
        </>
      )}

      <section aria-labelledby="rep-ready">
        <h2 id="rep-ready" className={`${styles.h} ${styles.readyTitle}`}>
          Готовые отчёты
        </h2>
        <div className={styles.ready}>
          {ready.map(k => {
            const t = REPORT_TYPES[k];
            return (
              <Link key={k} href={exportHref(CABINET_ROUTES.reportsExport, k, period)} className={styles.readyLink}>
                <Card variant="paper" className={styles.readyCard}>
                  <Icon name={t.icon} size={22} />
                  <div>
                    <div className={styles.readyName}>{t.title}</div>
                    <div className={styles.readyDesc}>{t.desc}</div>
                  </div>
                  <span className={styles.readyCta}>
                    CSV или Excel <Icon name="arrowD" size={12} />
                  </span>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </CabinetPage>
  );
}
