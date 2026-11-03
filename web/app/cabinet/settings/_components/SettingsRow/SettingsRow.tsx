import type { ReactNode } from 'react';
import { cx } from '../../../../_components/cx';
import styles from './SettingsRow.module.css';

interface SettingsRowProps {
  /** Слева: чип дня, плитка-иконка зала. */
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  /** Справа: меню действий, кнопка. */
  trail?: ReactNode;
  /** filled — заливка --vt-bone-2 (слоты расписания); plain — без заливки (залы, опасная зона). */
  tone?: 'filled' | 'plain';
  /** compact — однострочная строка слота (10 × 14); иначе 14. */
  compact?: boolean;
  className?: string;
}

/** Строка списка настроек: [lead] заголовок / пояснение [trail]. Слоты расписания, залы, опасная зона. */
export function SettingsRow({ lead, title, sub, trail, tone = 'plain', compact, className }: SettingsRowProps) {
  return (
    <li className={cx(styles.row, tone === 'filled' && styles.filled, compact && styles.compact, className)}>
      {lead}
      <div className={styles.text}>
        <div className={cx(styles.title, compact && styles.titleCompact)}>{title}</div>
        {sub ? <div className={styles.sub}>{sub}</div> : null}
      </div>
      {trail ? <div className={styles.trail}>{trail}</div> : null}
    </li>
  );
}

/** Список строк (ul без маркеров, gap по макету). */
export function SettingsList({ gap = 'md', children, className }: { gap?: 'sm' | 'md' | 'lg'; children: ReactNode; className?: string }) {
  return <ul className={cx(styles.list, styles[`gap_${gap}`], className)}>{children}</ul>;
}
