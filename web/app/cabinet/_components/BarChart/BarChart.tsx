import { Tooltip } from '@volley/design-system';
import { cx } from '../../../_components/cx';
import styles from './BarChart.module.css';

export interface Bar {
  label: string;
  /** Высота столбца, % от высоты графика (0–100). */
  value: number;
  /** Выделенный столбец (текущая неделя) — синим. */
  highlight?: boolean;
  /** Точные данные в подсказке на наведение и фокус («18–24 мая · +47,80 Br»). */
  tip?: string;
}

interface BarChartProps {
  bars: Bar[];
  /** Подпись для скринридера: что показывает график. */
  'aria-label': string;
  /** sm — 80px (биллинг), md — 90px (дашборд), lg — 160px (отчёты). */
  size?: 'sm' | 'md' | 'lg';
  /** flame — все столбцы синие (расход credits); muted — серые с выделенным синим. */
  tone?: 'muted' | 'flame';
  className?: string;
}

/** Мини-гистограмма по неделям (касса, расход credits). Подписи под столбцами.
 *  Со `tip` у столбцов — каждый столбец фокусируемый и показывает точные данные в Tooltip. */
export function BarChart({ bars, size = 'md', tone = 'muted', className, ...rest }: BarChartProps) {
  const interactive = bars.some(b => b.tip);
  return (
    <div
      className={cx(styles.chart, styles[size], className)}
      role={interactive ? 'group' : 'img'}
      aria-label={rest['aria-label']}
    >
      {bars.map(b => {
        const col = (
          <div
            className={cx(styles.col, b.tip && styles.focusable)}
            tabIndex={b.tip ? 0 : undefined}
            aria-label={b.tip ? `${b.label}: ${b.tip}` : undefined}
          >
            <div className={styles.track}>
              <div
                className={cx(styles.bar, tone === 'flame' || b.highlight ? styles.flame : styles.muted)}
                style={{ height: `${Math.max(0, Math.min(100, b.value))}%` }}
              />
            </div>
            <span className={styles.label} aria-hidden>
              {b.label}
            </span>
          </div>
        );
        return b.tip ? (
          <Tooltip key={b.label} content={b.tip} className={styles.tipWrap}>
            {col}
          </Tooltip>
        ) : (
          <div key={b.label} className={styles.slot}>
            {col}
          </div>
        );
      })}
    </div>
  );
}
