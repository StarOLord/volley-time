'use client';

import { Segmented } from '@volley/design-system';
import { MEMBER_TABS, type MemberTab } from '../../members.data';
import styles from './MemberTabs.module.css';

interface MemberTabsProps {
  value: MemberTab;
  counts: Record<MemberTab, number>;
  onChange: (t: MemberTab) => void;
  /** Только раскладка: отступ до таблицы. */
  className?: string;
}

/** Вкладки-фильтры таблицы состава (26.11.2026): Все / Активные / Заблокированы со счётчиками.
 *  Заявки — отдельной карточкой над вкладками и на них не влияют. Узко — прокрутка по горизонтали. */
export function MemberTabs({ value, counts, onChange, className }: MemberTabsProps) {
  return (
    <div className={[styles.scroll, className].filter(Boolean).join(' ')}>
      <Segmented
        aria-label="Участники"
        value={value}
        onChange={onChange}
        options={MEMBER_TABS.map(t => ({ value: t.value, label: t.label, count: counts[t.value] }))}
      />
    </div>
  );
}
