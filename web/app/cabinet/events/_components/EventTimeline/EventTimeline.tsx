import { Card } from '@volley/design-system';
import type { LogEntry } from '../../events.data';
import styles from './EventTimeline.module.css';

/** Журнал события: время и действие с маркером (WebEventDetail макета). */
export function EventTimeline({ entries }: { entries: LogEntry[] }) {
  return (
    <Card variant="paper" className={styles.card}>
      <h2 className={styles.title}>Журнал</h2>
      <ol className={styles.list}>
        {entries.map(e => (
          <li key={e.at + e.text} className={styles.item}>
            <span className={styles.dot} aria-hidden />
            <div>
              <div className={styles.at}>{e.at}</div>
              <div className={styles.text}>{e.text}</div>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
