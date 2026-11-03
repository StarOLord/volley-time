import { brKop } from '../../../../_lib/api/format';
import styles from './CashFlowChart.module.css';

export interface CashFlowPoint {
  label: string;
  incomeKop: number;
  expenseKop: number;
}

interface CashFlowChartProps {
  points: CashFlowPoint[];
  /** Подпись графика для скринридера («Касса по неделям»). */
  title: string;
}

/** Касса по неделям / месяцам (series отчёта): столбец поступлений над столбцом расходов + легенда.
 *  BarChart кабинета рисует один ряд — здесь два ряда в одном столбце, поэтому график локальный. */
export function CashFlowChart({ points, title }: CashFlowChartProps) {
  // Высота — от самого большого столбца (поступления + расходы), чтобы столбец не вылез за график.
  const max = Math.max(1, ...points.map(p => p.incomeKop + p.expenseKop));
  const summary = points.map(p => `${p.label}: поступления ${brKop(p.incomeKop)}, расходы ${brKop(p.expenseKop)}`).join('; ');
  return (
    <div>
      <div className={styles.chart} role="img" aria-label={`${title}. ${summary}`}>
        {points.map(p => (
          <div key={p.label} className={styles.col}>
            <div className={styles.track}>
              <div className={styles.income} style={{ height: `${(p.incomeKop / max) * 100}%` }} />
              <div className={styles.expense} style={{ height: `${(p.expenseKop / max) * 100}%` }} />
            </div>
            <span className={styles.label} aria-hidden>
              {p.label}
            </span>
          </div>
        ))}
      </div>
      <div className={styles.legend} aria-hidden>
        <span className={styles.key}>
          <span className={`${styles.swatch} ${styles.swIncome}`} /> Поступления
        </span>
        <span className={styles.key}>
          <span className={`${styles.swatch} ${styles.swExpense}`} /> Расходы
        </span>
      </div>
    </div>
  );
}
