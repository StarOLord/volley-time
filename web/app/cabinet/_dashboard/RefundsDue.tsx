'use client';

import { useState } from 'react';
import { Avatar, Button, Card, useConfirm, useToast } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { brKop, initialsOf, toneOf } from '../../_lib/api/format';
import { usePaymentDecision, usePayments, type PaymentItem } from '../../_lib/api/money';
import { useCurrentOrgId } from '../org.store';
import { paymentPurpose } from './PendingPayments';
import styles from './Dashboard.module.css';

const METHOD: Record<string, string> = { cash: 'наличными', transfer: 'переводом', erip: 'через ЕРИП', card: 'картой' };

/** Деньги к возврату (GET /orgs/:id/payments?status=refund_due): организатор отменил событие, а места
 *  были оплачены. Онлайн-оплату бэкенд возвращает сам — сюда она попадает, только если bePaid отказал.
 *  «Вернул» → подтверждение → POST /payments/:id/refund: платёж «возвращён», сторно в кассе.
 *  Пусто — панели нет. */
export function RefundsDue({ className }: { className?: string }) {
  const toast = useToast();
  const ask = useConfirm();
  const orgId = useCurrentOrgId();
  const list = usePayments(orgId, 'refund_due');
  const decide = usePaymentDecision(orgId);
  const [busy, setBusy] = useState<string[]>([]);
  const due = list.data ?? [];
  if (!due.length) return null;

  const refund = async (p: PaymentItem) => {
    const online = p.online;
    const ok = await ask({
      title: online ? 'Вернуть через bePaid?' : 'Вы вернули деньги игроку?',
      description: online
        ? `${brKop(p.amountKop)} вернутся ${p.user.name} на карту через bePaid, в кассе — сторно.`
        : `${p.user.name} · ${brKop(p.amountKop)} ${METHOD[p.method] ?? ''} за «${paymentPurpose(p)}». Отмечайте, когда деньги уже у игрока: в кассе появится сторно.`,
      confirmLabel: online ? 'Вернуть' : 'Да, вернул',
    });
    if (!ok) return;
    setBusy(ids => [...ids, p.id]);
    decide.mutate(
      { kind: 'refund', id: p.id, comment: 'Событие отменено' },
      {
        onSuccess: () => toast(`Возврат отмечен · −${brKop(p.amountKop)} из кассы`),
        onError: e => toast(errorText(e), { tone: 'danger' }),
        onSettled: () => setBusy(ids => ids.filter(x => x !== p.id)),
      },
    );
  };

  return (
    <Card variant="paper" as="section" className={className ? `${styles.panel} ${className}` : styles.panel} aria-labelledby="dash-refunds">
      <div className={styles.head}>
        <h2 id="dash-refunds" className={styles.h}>
          Вернуть деньги
          <span className={styles.count}>{due.length}</span>
        </h2>
      </div>
      <p className={styles.hint}>События отменены, а места были оплачены. Верните деньги и отметьте здесь.</p>
      <ul className={styles.payments}>
        {due.map(p => (
          <li key={p.id} className={styles.payment}>
            <Avatar size="sm" tone={toneOf(p.userId)} src={p.user.photoUrl ?? undefined} aria-hidden>
              {initialsOf(p.user.name)}
            </Avatar>
            <div className={styles.payBody}>
              <div className={styles.payName}>{p.user.name}</div>
              <div className={styles.payMeta}>
                {paymentPurpose(p)} · {METHOD[p.method]}
              </div>
            </div>
            <div className={styles.payDue}>−{brKop(p.amountKop)}</div>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy.includes(p.id)}
              onClick={() => void refund(p)}
              aria-label={`Вернул: ${p.user.name}, ${brKop(p.amountKop)}`}
            >
              Вернул
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
