'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Caption, Card, EmptyState, IconButton, List, ListRow, Numeral, ToneIcon, useActionSheet, useConfirm, useToast, Skeleton } from '@volley/design-system';
import { CAT_LABEL, type LedgerCategory } from '../../../cabinet/cabinet.data';
import { useCurrentOrgId } from '../../../cabinet/org.store';
import type { EntryKind } from '../../../cabinet/ledger/ledger.data';
import { errorText } from '../../../_lib/api/client';
import { brKop, dayLabel, whenLabel, zoned } from '../../../_lib/api/format';
import { useLedger, useLedgerSummary, useReverseLedgerEntry, type LedgerItem } from '../../../_lib/api/money';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { EntryDialog } from '../_components/EntryDialog/EntryDialog';
import { Section } from '../../_components/Section/Section';
import { MINI_ROUTES } from '../../routes';
import styles from './Ledger.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

const signed = (kop: number) => `${kop < 0 ? '−' : '+'}${brKop(Math.abs(kop))}`;
const text = (e: LedgerItem) =>
  e.reversesId ? 'Сторно' : e.comment || [e.user?.name, e.event ? `${e.event.title} ${dayLabel(e.event.startsAt)}` : null].filter(Boolean).join(' · ') || CAT_LABEL[e.category as LedgerCategory];

/** Касса (GET /orgs/:id/ledger): баланс и итоги месяца, ручной расход и поступление, журнал по дням, сторно. */
export default function OrgLedgerPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const openSheet = useActionSheet();
  const orgId = useCurrentOrgId();
  const ledgerQ = useLedger(orgId, { view: 'all', sort: 'new' });
  const summary = useLedgerSummary(orgId).data;
  const reverse = useReverseLedgerEntry(orgId);
  const [dialog, setDialog] = useState<EntryKind | null>(null);
  const data = ledgerQ.data;
  const items = data?.items ?? [];
  const dayOf = (e: LedgerItem) => whenLabel(e.occurredAt).replace(/ \d\d:\d\d$/, '');
  const days = Array.from(new Set(items.map(dayOf)));
  const month = new Date().toLocaleDateString('ru-RU', { month: 'long' });

  const entryMenu = (e: LedgerItem) =>
    openSheet({
      title: text(e),
      sub: whenLabel(e.occurredAt),
      items:
        e.reversed || e.reversesId
          ? [{ label: e.reversed ? 'Запись сторнирована' : 'Это сторно другой записи' }]
          : [
              {
                icon: 'close',
                label: 'Сторнировать',
                tone: 'danger',
                onSelect: async () => {
                  const ok = await confirm({ title: 'Сторнировать запись?', description: `Добавится обратная запись на ${brKop(e.amountKop)} — баланс вернётся, история останется.`, confirmLabel: 'Сторно', danger: true });
                  if (ok) reverse.mutate({ id: e.id }, { onSuccess: () => toast('Запись сторнирована'), onError: err => toast(errorText(err), { tone: 'danger' }) });
                },
              },
            ],
    });

  return (
    <MiniPage
      title="Касса"
      sub={`${month} · текущий месяц`}
      tabs="org"
      actions={<IconButton icon="chart" label="Отчёт за месяц" onClick={() => router.push(MINI_ROUTES.orgReports)} />}
    >
      <Card variant="hero" className={styles.hero}>
        <Caption tone="onHero">Баланс кассы</Caption>
        {data ? (
          <Numeral as="div" size="4xl">
            {signed(data.balanceKop)}
          </Numeral>
        ) : (
          <Skeleton shape="block" width={140} height={34} className={styles.skValue} />
        )}
        <div className={styles.flow}>
          <span>
            <Caption tone="onHero">поступило</Caption>
            <span className={styles.flowIn}>{data ? signed(data.totals.incomeKop) : <Skeleton width={64} />}</span>
          </span>
          <span>
            <Caption tone="onHero">списано</Caption>
            <span className={styles.flowOut}>{data ? signed(-data.totals.expenseKop) : <Skeleton width={64} />}</span>
          </span>
        </div>
      </Card>

      <div className={styles.actions}>
        <Button variant="ghost" icon="arrowU" onClick={() => setDialog('expense')}>
          Расход
        </Button>
        <Button variant="ghost" icon="arrowD" onClick={() => setDialog('income')}>
          Поступление
        </Button>
      </div>

      {summary?.pendingPayments ? (
        <List className={styles.pending}>
          <ListRow
            lead={<ToneIcon icon="wallet" tone="amber" />}
            title={`Ждут подтверждения: ${summary.pendingPayments}`}
            sub="наличные и переводы"
            chevron
            onClick={() => router.push(MINI_ROUTES.orgPayments)}
          />
        </List>
      ) : null}

      {ledgerQ.error && !data ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="wallet" tone="rose" title="Не удалось загрузить кассу" description={errorText(ledgerQ.error)} />
        </Card>
      ) : !data ? (
        <ListSkeleton rows={5} value label="Загружаем журнал кассы" />
      ) : items.length === 0 ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="wallet" tone="grass" title="Движений пока нет" description="Подтверждённые оплаты, абонементы и расходы появятся здесь." />
        </Card>
      ) : (
        days.map(day => (
          <Section key={day} title={day}>
            <List>
              {items
                .filter(e => dayOf(e) === day)
                .map(e => (
                  <ListRow
                    key={e.id}
                    size="sm"
                    lead={<ToneIcon icon={e.kind === 'income' ? 'arrowD' : 'arrowU'} tone={e.kind === 'income' ? 'grass' : 'rose'} size="xs" />}
                    title={text(e)}
                    sub={`${zoned(e.occurredAt).time} · ${e.reversed ? 'сторнирована' : CAT_LABEL[e.category as LedgerCategory]}`}
                    meta={<span className={e.kind === 'income' ? styles.in : styles.out}>{signed(e.kind === 'income' ? e.amountKop : -e.amountKop)}</span>}
                    onClick={() => entryMenu(e)}
                  />
                ))}
            </List>
          </Section>
        ))
      )}
      <EntryDialog kind={dialog} onClose={() => setDialog(null)} />
    </MiniPage>
  );
}
