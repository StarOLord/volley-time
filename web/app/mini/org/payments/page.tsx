'use client';

import { useState } from 'react';
import { Avatar, Button, Card, Chip, ChipButton, EmptyState, IconButton, List, ListRow, useActionSheet, useConfirm, useToast } from '@volley/design-system';
import { ReceiptDialog, type ReceiptPayment } from '../../../_components/ReceiptDialog/ReceiptDialog';
import { METHOD_LABEL, type Method } from '../../../cabinet/cabinet.data';
import { useCurrentOrgId } from '../../../cabinet/org.store';
import { paymentPurpose } from '../../../cabinet/_dashboard/PendingPayments';
import { errorText } from '../../../_lib/api/client';
import { agoLabel, brKop, initialsOf, toneOf } from '../../../_lib/api/format';
import { usePaymentDecision, usePayments, type PaymentItem } from '../../../_lib/api/money';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { MINI_ROUTES } from '../../routes';
import styles from './Payments.module.css';
import { CardsSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

/** Оплаты на подтверждение (GET /orgs/:id/payments?status=pending): получил деньги — подтвердить
 *  (POST /payments/:id/confirm → касса), не получил — отклонить. Ниже — «Вернуть» (оплаченные места
 *  отменённых событий, ?status=refund_due → POST /payments/:id/refund) и недавно подтверждённые. */
export default function OrgPaymentsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const openSheet = useActionSheet();
  const orgId = useCurrentOrgId();
  const pendingQ = usePayments(orgId, 'pending');
  const recent = (usePayments(orgId, 'succeeded').data ?? []).filter(p => !p.refundDueAt).slice(0, 5);
  const refunds = usePayments(orgId, 'refund_due').data ?? [];
  const decide = usePaymentDecision(orgId);
  const items = pendingQ.data ?? [];
  const total = items.reduce((s, p) => s + p.amountKop, 0);
  const fail = (e: unknown) => toast(errorText(e), { tone: 'danger' });
  const [receipt, setReceipt] = useState<ReceiptPayment | null>(null);
  const receiptOf = (p: PaymentItem): ReceiptPayment => ({ id: p.id, name: p.user.name, amountKop: p.amountKop, what: paymentPurpose(p) });

  const accept = (p: PaymentItem) =>
    decide.mutate({ kind: 'confirm', id: p.id }, { onSuccess: () => toast(`Подтверждено · ${p.user.name} · +${brKop(p.amountKop)}`), onError: fail });
  const reject = async (p: PaymentItem) => {
    const ok = await confirm({ title: 'Отклонить платёж?', description: `${p.user.name} получит уведомление, что оплата не подтверждена, и сможет отметить её снова.`, confirmLabel: 'Отклонить', danger: true });
    if (!ok) return;
    decide.mutate({ kind: 'reject', id: p.id, reason: 'Деньги не получены' }, { onSuccess: () => toast(`Отклонён · ${p.user.name}`, { tone: 'danger' }), onError: fail });
  };
  const refund = async (p: PaymentItem) => {
    const ok = await confirm({
      title: 'Вы вернули деньги?',
      description: `${p.user.name} · ${brKop(p.amountKop)} за «${paymentPurpose(p)}». В кассе появится сторно.`,
      confirmLabel: 'Да, вернул',
      cancelLabel: 'Ещё нет',
    });
    if (!ok) return;
    decide.mutate({ kind: 'refund', id: p.id, comment: 'Событие отменено' }, { onSuccess: () => toast(`Возврат отмечен · −${brKop(p.amountKop)}`), onError: fail });
  };
  const acceptAll = async () => {
    for (const p of items) await decide.mutateAsync({ kind: 'confirm', id: p.id }).catch(fail);
    toast(`Подтверждено · +${brKop(total)} в кассу`);
  };

  return (
    <MiniPage
      title="Ждут подтверждения"
      sub={items.length ? `${items.length} · на сумму ${brKop(total)}` : 'всё подтверждено'}
      back={MINI_ROUTES.orgLedger}
      tabs="org"
      actions={
        items.length ? (
          <IconButton
            icon="more"
            label="Действия"
            onClick={() => openSheet({ title: 'Платежи', items: [{ icon: 'check', label: 'Подтвердить все', onSelect: () => void acceptAll() }] })}
          />
        ) : undefined
      }
    >
      {pendingQ.error && !pendingQ.data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState icon="wallet" tone="rose" title="Не удалось загрузить платежи" description={errorText(pendingQ.error)} actions={<Button size="sm" onClick={() => void pendingQ.refetch()}>Повторить</Button>} />
        </Card>
      ) : !pendingQ.data ? (
        <CardsSkeleton count={2} label="Загружаем платежи" />
      ) : items.length === 0 ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState icon="check" tone="grass" title="Всё подтверждено" description="Новые оплаты наличными и переводом появятся здесь." />
        </Card>
      ) : (
        <div className={styles.list}>
          {items.map(p => (
            <Card key={p.id} variant="paper" className={styles.card}>
              <div className={styles.top}>
                <Avatar tone={toneOf(p.userId)} src={p.user.photoUrl ?? undefined}>
                  {initialsOf(p.user.name)}
                </Avatar>
                <div className={styles.text}>
                  <span className={styles.name}>{p.user.name}</span>
                  <span className={styles.event}>{paymentPurpose(p)}</span>
                </div>
                <span className={styles.amount}>{brKop(p.amountKop)}</span>
              </div>
              <div className={styles.chips}>
                <Chip>{METHOD_LABEL[p.method as Method]}</Chip>
                {p.purpose === 'subscription' ? <Chip tone="state">абонемент</Chip> : null}
                {p.hasReceipt ? (
                  <ChipButton icon="paperclip" onClick={() => setReceipt(receiptOf(p))}>
                    чек
                  </ChipButton>
                ) : null}
                <span className={styles.ago}>{agoLabel(p.createdAt)} назад</span>
              </div>
              <div className={styles.actions}>
                <Button variant="ghost" onClick={() => void reject(p)} className={styles.reject}>
                  Отклонить
                </Button>
                {/* С чеком — сначала окно чека: подтверждают, посмотрев его */}
                <Button icon="check" onClick={() => (p.hasReceipt ? setReceipt(receiptOf(p)) : accept(p))} className={styles.accept} disabled={decide.isPending}>
                  Деньги получены
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {refunds.length ? (
        <Section title="Вернуть">
          <List>
            {refunds.map(r => (
              <ListRow
                key={r.id}
                size="sm"
                title={r.user.name}
                sub={`${paymentPurpose(r)} · событие отменено`}
                meta={<span className={styles.out}>−{brKop(r.amountKop)}</span>}
                onClick={() => void refund(r)}
                aria-label={`Вернул: ${r.user.name}, ${brKop(r.amountKop)}`}
              />
            ))}
          </List>
        </Section>
      ) : null}

      {recent.length ? (
        <Section title="Недавно подтверждено">
          <List>
            {recent.map(r => (
              <ListRow key={r.id} size="sm" title={r.user.name} sub={paymentPurpose(r)} meta={<span className={styles.in}>+{brKop(r.amountKop)}</span>} />
            ))}
          </List>
        </Section>
      ) : null}
      <ReceiptDialog
        payment={receipt}
        onClose={() => setReceipt(null)}
        onConfirm={r => {
          const p = items.find(x => x.id === r.id);
          if (p) accept(p);
        }}
      />
    </MiniPage>
  );
}
