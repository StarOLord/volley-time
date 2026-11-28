'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Avatar, Button, Card, ChipButton, EmptyState, IconButton, useConfirm, useToast } from '@volley/design-system';
import { ReceiptDialog, type ReceiptPayment } from '../../_components/ReceiptDialog/ReceiptDialog';
import { plural } from '../cabinet.data';
import { errorText } from '../../_lib/api/client';
import { agoLabel, brKop, dayLabel, initialsOf, toneOf } from '../../_lib/api/format';
import { usePaymentDecision, usePayments, type PaymentItem } from '../../_lib/api/money';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES } from '../routes';
import styles from './Dashboard.module.css';
import { ListSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

interface PendingPaymentsProps {
  /** Ссылка «Все» на кассу; на самой кассе не нужна. */
  showAll?: boolean;
}

const METHOD: Record<string, string> = { cash: 'наличными', transfer: 'переводом', erip: 'через ЕРИП', card: 'картой' };

/** За что платёж: «Основа · 28 мая · 2 места» или «Абонемент 8 сессий». */
export function paymentPurpose(p: PaymentItem) {
  if (p.event) {
    const seats = p.event.seats > 1 ? ` · ${p.event.seats} ${plural(p.event.seats, ['место', 'места', 'мест'])}` : '';
    return `${p.event.title} · ${dayLabel(p.event.startsAt)}${seats}`;
  }
  if (p.subscription) return `Абонемент · ${p.subscription.name}`;
  return 'Оплата';
}

/** Платежи, ждущие подтверждения (GET /orgs/:id/payments?status=pending): игрок отметил «оплатил»
 *  наличными или переводом. «Получено» → «Игрок точно отдал деньги?» → POST /payments/:id/confirm,
 *  сумма — в кассу; крестик — «Отклонить» (деньги не пришли). С чеком — сначала окно чека. */
export function PendingPayments({ showAll = true }: PendingPaymentsProps) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();
  const orgId = useCurrentOrgId();
  const list = usePayments(orgId, 'pending');
  const decide = usePaymentDecision(orgId);
  const [busy, setBusy] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<ReceiptPayment | null>(null);
  const pending = list.data ?? [];
  const receiptOf = (p: PaymentItem): ReceiptPayment => ({ id: p.id, name: p.user.name, amountKop: p.amountKop, what: paymentPurpose(p) });

  /** Подтверждение без вопроса — из окна чека: организатор только что его посмотрел. */
  const confirmNow = (p: PaymentItem) => {
    setBusy(ids => [...ids, p.id]);
    decide.mutate(
      { kind: 'confirm', id: p.id },
      {
        onSuccess: () => toast(`Оплата получена · +${brKop(p.amountKop)} в кассу`),
        onError: e => toast(errorText(e), { tone: 'danger' }),
        onSettled: () => setBusy(ids => ids.filter(x => x !== p.id)),
      },
    );
  };

  const confirm = async (p: PaymentItem) => {
    const ok = await ask({
      title: 'Игрок точно отдал деньги?',
      description: `${p.user.name} · ${brKop(p.amountKop)} ${METHOD[p.method] ?? ''} за «${paymentPurpose(p)}». Подтверждайте, только если деньги уже у вас: сумма сразу попадёт в кассу.`,
      confirmLabel: 'Да, деньги получены',
      cancelLabel: 'Отмена',
    });
    if (!ok) return;
    setBusy(ids => [...ids, p.id]);
    decide.mutate(
      { kind: 'confirm', id: p.id },
      {
        onSuccess: () => toast(`Оплата получена · +${brKop(p.amountKop)} в кассу`),
        onError: e => toast(errorText(e), { tone: 'danger' }),
        onSettled: () => setBusy(ids => ids.filter(x => x !== p.id)),
      },
    );
  };

  const reject = async (p: PaymentItem) => {
    const ok = await ask({
      title: 'Отклонить оплату?',
      description: `${p.user.name} получит уведомление, что оплата ${brKop(p.amountKop)} не подтверждена, и сможет отметить её снова.`,
      confirmLabel: 'Отклонить',
      danger: true,
    });
    if (!ok) return;
    decide.mutate(
      { kind: 'reject', id: p.id, reason: 'Деньги не получены' },
      { onSuccess: () => toast('Оплата отклонена'), onError: e => toast(errorText(e), { tone: 'danger' }) },
    );
  };

  return (
    <Card variant="paper" as="section" className={styles.panel} aria-labelledby="dash-payments">
      <div className={styles.head}>
        <h2 id="dash-payments" className={styles.h}>
          Платежи
          {pending.length ? <span className={styles.count}>{pending.length} ждут</span> : null}
        </h2>
        {showAll && (
          <Button
            variant="ghost"
            size="sm"
            href={CABINET_ROUTES.ledger}
            onClick={e => {
              e.preventDefault();
              router.push(CABINET_ROUTES.ledger);
            }}
            aria-label="Касса"
          >
            Все
          </Button>
        )}
      </div>

      {list.error && !list.data ? (
        <p className={styles.empty}>{errorText(list.error)}</p>
      ) : !list.data ? (
        <ListSkeleton rows={3} value className={styles.skList} label="Загружаем платежи" />
      ) : pending.length ? (
        <>
          <p className={styles.hint}>«Получено» — деньги у вас, крестик — не пришли.</p>
          <ul className={styles.payments}>
            {pending.map(p => (
              <li key={p.id} className={styles.payment}>
                <Avatar size="sm" tone={toneOf(p.userId)} src={p.user.photoUrl ?? undefined} aria-hidden>
                  {initialsOf(p.user.name)}
                </Avatar>
                <div className={styles.payBody}>
                  <div className={styles.payName}>{p.user.name}</div>
                  <div className={styles.payMeta}>
                    {paymentPurpose(p)} · {METHOD[p.method]} · {agoLabel(p.createdAt)}
                  </div>
                </div>
                <div className={styles.payDue}>+{brKop(p.amountKop)}</div>
                {p.hasReceipt ? (
                  <ChipButton size="md" icon="receipt" onClick={() => setReceipt(receiptOf(p))} aria-label={`Чек об оплате: ${p.user.name}`}>
                    Чек
                  </ChipButton>
                ) : null}
                <IconButton
                  icon="close"
                  label={`Деньги не пришли — отклонить: ${p.user.name}`}
                  variant="ghost"
                  size="sm"
                  disabled={busy.includes(p.id)}
                  onClick={() => void reject(p)}
                />
                <Button
                  variant="primary"
                  size="sm"
                  icon="check"
                  disabled={busy.includes(p.id)}
                  onClick={() => (p.hasReceipt ? setReceipt(receiptOf(p)) : void confirm(p))}
                  aria-label={`Деньги получены: ${p.user.name}, ${brKop(p.amountKop)}`}
                >
                  Получено
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          size="sm"
          titleAs="h3"
          icon="wallet"
          tone="amber"
          title="Все платежи подтверждены"
          description="Здесь появятся оплаты наличными и переводом, которые отметят игроки, — подтвердите, когда получите деньги."
          className={styles.emptyState}
        />
      )}
      <ReceiptDialog
        payment={receipt}
        onClose={() => setReceipt(null)}
        onConfirm={r => {
          const p = pending.find(x => x.id === r.id);
          if (p) confirmNow(p);
        }}
      />
    </Card>
  );
}
