import type { ReactNode } from 'react';
import { DateBadge, ListRow, Meter } from '@volley/design-system';
import type { VtEvent } from '../../../cabinet/cabinet.data';
import styles from './EventRow.module.css';

/** Строка события: плашка даты, название, время и зал, места — числом и шкалой; статус справа. */
export function EventRow({ event: e, status, onClick }: { event: VtEvent; status?: ReactNode; onClick: () => void }) {
  return (
    <ListRow
      lead={<DateBadge dow={e.dow} day={e.dnum} label={`${e.dow} ${e.dnum} ${e.month}`} />}
      title={e.m}
      sub={
        <span className={styles.sub}>
          <span>
            {e.t} · {e.venue}
          </span>
          <span className={styles.seats}>
            <Meter value={e.meter} tone="capacity" label="Занято мест" className={styles.meter} />
            <span className={styles.count}>{e.main}</span>
          </span>
        </span>
      }
      meta={status}
      onClick={onClick}
    />
  );
}
