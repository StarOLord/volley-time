import { Card } from '@volley/design-system';
import { cx } from '../../../../_components/cx';
import styles from './PaymentSeats.module.css';

interface PaymentSeatsProps {
  /** Всего мест в составе. */
  total: number;
  paid: number;
  /** Оплачено абонементом. */
  subs: number;
  /** Ждут оплаты. */
  pending: number;
}

/** Оплаты события: полоса мест (оплачено / абонемент / ждут) и легенда (WebEventDetail макета). */
export function PaymentSeats({ total, paid, subs, pending }: PaymentSeatsProps) {
  const seatTone = (i: number) => (i < paid ? styles.paid : i < paid + subs ? styles.subs : styles.pending);
  return (
    <Card variant="paper" className={styles.card}>
      <div className={styles.head}>
        <h2 className={styles.title}>Оплаты</h2>
        <span className={styles.count}>
          {paid + subs} / {total} мест
        </span>
      </div>
      <div className={styles.strip} aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cx(styles.seat, seatTone(i))} />
        ))}
      </div>
      <ul className={styles.legend}>
        <li>
          <span className={cx(styles.dot, styles.paid)} aria-hidden /> Оплачено {paid}
        </li>
        {subs > 0 && (
          <li>
            <span className={cx(styles.dot, styles.subs)} aria-hidden /> Абон. {subs}
          </li>
        )}
        <li>
          <span className={cx(styles.dot, styles.pending)} aria-hidden /> Ждут {pending}
        </li>
      </ul>
    </Card>
  );
}
