'use client';

import { useState } from 'react';
import { Button, Card, Chip, Dialog, EmptyState, Segmented, Table, TextArea, useConfirm, useToast, type TableColumn } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useAdminAction, useAdminPurchases, type AdminPurchase, type PurchaseStatus } from '../../_lib/api/admin';
import { brKop } from '../../_lib/api/format';
import { AdminPage } from '../_components/AdminPage/AdminPage';
import { dateTimeLabel } from '../admin.data';
import styles from '../Admin.module.css';

const STATUS: { value: PurchaseStatus; label: string }[] = [
  { value: 'pending', label: 'Ждут оплаты' },
  { value: 'paid', label: 'Оплачены' },
  { value: 'cancelled', label: 'Отменены' },
  { value: 'all', label: 'Все' },
];
const STATUS_CHIP = {
  pending: { label: 'ждёт оплаты', tone: 'amber' },
  paid: { label: 'оплачен', tone: 'grass' },
  cancelled: { label: 'отменён', tone: 'neutral' },
} as const;

/** Счета на пакеты credits — GET /admin/credit-purchases. Админ сверяет поступление по номеру счёта
 *  и подтверждает оплату (credits сразу на баланс группы) или отменяет счёт с комментарием. */
export default function AdminPurchasesPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<PurchaseStatus>('pending');
  const list = useAdminPurchases(status);
  const act = useAdminAction();
  const rows = list.data ?? [];
  const [cancelling, setCancelling] = useState<AdminPurchase | null>(null);
  const [comment, setComment] = useState('');

  const pay = async (p: AdminPurchase) => {
    const ok = await confirm({
      title: `Счёт ${p.invoiceNumber} оплачен?`,
      description: `«${p.org.name}» получит ${p.credits} credits. Подтверждайте, когда деньги (${brKop(p.priceKop)}) пришли на счёт.`,
      confirmLabel: 'Подтвердить оплату',
    });
    if (!ok) return;
    act.mutate(
      { kind: 'confirmPurchase', purchaseId: p.id },
      { onSuccess: () => toast(`${p.invoiceNumber} оплачен · +${p.credits} credits «${p.org.name}»`), onError: e => toast(errorText(e), { tone: 'danger' }) },
    );
  };

  const cancel = () => {
    const p = cancelling;
    if (!p || act.isPending) return false;
    act.mutate(
      { kind: 'cancelPurchase', purchaseId: p.id, comment: comment.trim() || null },
      {
        onSuccess: () => {
          toast(`Счёт ${p.invoiceNumber} отменён`);
          setCancelling(null);
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
    return false;
  };

  const columns: TableColumn<AdminPurchase>[] = [
    {
      key: 'invoice',
      header: 'Счёт',
      width: '1.2fr',
      render: p => (
        <div className={styles.cell}>
          <span className={styles.num}>{p.invoiceNumber}</span>
          <span className={styles.muted}>{dateTimeLabel(p.createdAt)}</span>
        </div>
      ),
    },
    {
      key: 'org',
      header: 'Организация',
      width: '1.6fr',
      render: p => (
        <div className={styles.cell}>
          <span className={styles.name}>{p.org.name}</span>
          <span className={styles.muted}>/{p.org.slug}</span>
        </div>
      ),
    },
    { key: 'credits', header: 'Пакет', width: '100px', align: 'right', render: p => <span className={styles.num}>{p.credits} cr.</span> },
    { key: 'sum', header: 'Сумма', width: '110px', align: 'right', render: p => <span className={styles.num}>{brKop(p.priceKop)}</span> },
    {
      key: 'status',
      header: 'Статус',
      width: '1.2fr',
      render: p => (
        <div className={styles.cell}>
          <Chip tone={STATUS_CHIP[p.status].tone}>{STATUS_CHIP[p.status].label}</Chip>
          {p.decidedAt ? <span className={styles.muted}>{dateTimeLabel(p.decidedAt)}{p.comment ? ` · ${p.comment}` : ''}</span> : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '230px',
      align: 'right',
      render: p =>
        p.status === 'pending' ? (
          <div className={styles.actions}>
            <Button size="sm" icon="check" onClick={() => void pay(p)} disabled={act.isPending}>
              Оплачен
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setComment('');
                setCancelling(p);
              }}
              disabled={act.isPending}
            >
              Отменить
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <AdminPage fill title="Счета" sub="Пакеты credits: оплата переводом по номеру счёта">
      {list.error && !list.data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="card"
            tone="rose"
            title="Не удалось загрузить счета"
            description={errorText(list.error)}
            actions={
              <Button size="sm" onClick={() => void list.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : (
        <Table
          variant="paper"
          aria-label="Счета на пакеты credits"
          columns={columns}
          rows={rows}
          rowKey={p => p.id}
          dimRow={p => p.status === 'cancelled'}
          loading={list.isLoading}
          empty={status === 'pending' ? 'Неоплаченных счетов нет' : 'Счетов нет'}
          minWidth={900}
          toolbar={<Segmented aria-label="Статус счетов" options={STATUS} value={status} onChange={v => setStatus(v as PurchaseStatus)} />}
          search={{ text: p => `${p.invoiceNumber} ${p.org.name} ${p.org.slug}` }}
          pageSize="fill"
        />
      )}

      <Dialog
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        title={`Отменить счёт ${cancelling?.invoiceNumber ?? ''}?`}
        description={`«${cancelling?.org.name}» увидит, что счёт отменён. Credits не начислятся.`}
        confirmLabel="Отменить счёт"
        cancelLabel="Не отменять"
        danger
        onConfirm={cancel}
      >
        <TextArea label="Комментарий (необязательно)" maxLength={300} rows={2} value={comment} onChange={e => setComment(e.target.value)} />
      </Dialog>
    </AdminPage>
  );
}
