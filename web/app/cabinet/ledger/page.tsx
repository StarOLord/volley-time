'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Button,
  Card,
  Chip,
  ChipButton,
  EmptyState,
  Menu,
  Select,
  Stat,
  Table,
  useConfirm,
  useToast,
  type TableColumn,
} from '@volley/design-system';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { CABINET_ROUTES } from '../routes';
import { CAT_LABEL, METHOD_LABEL, plural, type LedgerCategory, type Method } from '../cabinet.data';
import { errorText } from '../../_lib/api/client';
import { brKop, dayLabel, whenLabel } from '../../_lib/api/format';
import { useLedger, useLedgerSummary, useReverseLedgerEntry, type LedgerItem } from '../../_lib/api/money';
import { useCurrentOrgId } from '../org.store';
import { PendingPayments } from '../_dashboard/PendingPayments';
import { RefundsDue } from '../_dashboard/RefundsDue';
import { SORTS, VIEWS, periods, type LedgerSort, type LedgerView } from './ledger.data';
import styles from './Ledger.module.css';

type LedgerGroup = NonNullable<ReturnType<typeof useLedger>['data']>['groups'][number];

const money = (kop: number) => `${kop > 0 ? '+' : kop < 0 ? '−' : ''}${brKop(Math.abs(kop))}`;
const signed = (e: LedgerItem) => (e.kind === 'income' ? e.amountKop : -e.amountKop);

/** Описание строки: комментарий; нет — игрок и событие («Артём · Основа 28 мая»). */
function entryText(e: LedgerItem) {
  const about = [e.user?.name, e.event ? `${e.event.title} ${dayLabel(e.event.startsAt)}` : null].filter(Boolean).join(' · ');
  if (e.reversesId) return `Сторно${e.comment ? ` · ${e.comment}` : ''}`;
  return e.comment || about || CAT_LABEL[e.category as LedgerCategory];
}

/** Касса: баланс и итоги месяца (GET /orgs/:id/ledger), платежи на подтверждение, журнал движений.
 *  Поступления от подтверждённых оплат пишутся сами; ручные записи — «Добавить запись»;
 *  исправление — сторно (POST /ledger/:id/reverse), удаления нет. */
export default function LedgerPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const orgId = useCurrentOrgId();

  const PERIODS = useMemo(() => periods(), []);
  const [period, setPeriod] = useState(PERIODS[0].value);
  const [view, setView] = useState<LedgerView>('all');
  const [sort, setSort] = useState<LedgerSort>('new');
  const ledger = useLedger(orgId, { view, period, sort });
  const summary = useLedgerSummary(orgId).data;
  const reverse = useReverseLedgerEntry(orgId);

  const periodLabel = PERIODS.find(p => p.value === period)?.label ?? '';
  const data = ledger.data;
  const grouped = view === 'players' || view === 'categories';

  const newEntry = (e: { preventDefault(): void }) => {
    e.preventDefault();
    router.push(CABINET_ROUTES.ledgerNew);
  };

  const reverseEntry = async (e: LedgerItem) => {
    const ok = await confirm({
      title: 'Сторнировать запись?',
      description: `В журнал добавится обратная запись на ${brKop(e.amountKop)} — баланс вернётся, история останется. Оплаты игроков возвращайте через «Платежи».`,
      confirmLabel: 'Сторно',
      danger: true,
    });
    if (!ok) return;
    reverse.mutate(
      { id: e.id, comment: 'Исправление' },
      { onSuccess: () => toast('Запись сторнирована'), onError: err => toast(errorText(err), { tone: 'danger' }) },
    );
  };

  const columns: TableColumn<LedgerItem>[] = [
    { key: 'date', header: 'Дата', width: '130px', render: e => <span className={styles.date}>{whenLabel(e.occurredAt)}</span> },
    { key: 'text', header: 'Описание', width: '1fr', render: e => <span className={styles.text}>{entryText(e)}</span> },
    {
      key: 'cat',
      header: 'Категория',
      width: '140px',
      render: e => (e.reversed ? <Chip tone="rose">сторнирована</Chip> : <Chip>{CAT_LABEL[e.category as LedgerCategory]}</Chip>),
    },
    {
      key: 'method',
      header: 'Способ',
      width: '120px',
      render: e => <span className={styles.muted}>{e.method ? METHOD_LABEL[e.method as Method] : '—'}</span>,
    },
    {
      key: 'sum',
      header: 'Сумма',
      width: '130px',
      render: e => <span className={e.kind === 'income' ? styles.sumIn : styles.sumOut}>{money(signed(e))}</span>,
    },
    {
      key: 'menu',
      header: '',
      width: '40px',
      align: 'right',
      render: e =>
        e.reversed || e.reversesId ? null : (
          <Menu
            align="right"
            label={`Действия: ${entryText(e)}`}
            items={[{ icon: 'close', tone: 'danger', label: 'Сторнировать', onSelect: () => void reverseEntry(e) }]}
          />
        ),
    },
  ];

  const groupColumns: TableColumn<LedgerGroup>[] = [
    { key: 'label', header: view === 'players' ? 'Игрок' : 'Категория', width: '1fr', render: g => <span className={styles.text}>{view === 'categories' ? (CAT_LABEL[g.key as LedgerCategory] ?? g.label) : g.label}</span> },
    {
      key: 'count',
      header: 'Записей',
      width: '120px',
      render: g => <span className={styles.muted}>{g.count} {plural(g.count, ['запись', 'записи', 'записей'])}</span>,
    },
    { key: 'in', header: 'Поступило', width: '140px', render: g => <span className={g.incomeKop ? styles.sumIn : styles.mutedNum}>{g.incomeKop ? money(g.incomeKop) : '—'}</span> },
    { key: 'out', header: 'Списано', width: '140px', render: g => <span className={g.expenseKop ? styles.sumOut : styles.mutedNum}>{g.expenseKop ? money(-g.expenseKop) : '—'}</span> },
    {
      key: 'net',
      header: 'Итого',
      width: '140px',
      align: 'right',
      render: g => <span className={styles.net}>{money(g.incomeKop - g.expenseKop)}</span>,
    },
  ];

  /* Фильтры журнала — слева над таблицей, поиск — справа (28.11.2026) */
  const filters = (
    <div className={styles.filters}>
      <Select size="sm" icon="calendar" aria-label="Период" options={PERIODS} value={period} onChange={setPeriod} />
      <div role="radiogroup" aria-label="Вид журнала" className={styles.views}>
        {VIEWS.map(v => (
          <ChipButton key={v.value} role="radio" size="md" selected={view === v.value} onClick={() => setView(v.value)}>
            {v.label}
          </ChipButton>
        ))}
      </div>
      {!grouped && <Select size="sm" aria-label="Сортировка" options={SORTS} value={sort} onChange={v => setSort(v as LedgerSort)} />}
    </div>
  );

  const nothing = data && data.balanceKop === 0 && data.items.length === 0 && data.groups.length === 0 && period === PERIODS[0].value && view === 'all';

  return (
    <CabinetPage
      title="Касса"
      fill
      sub={`${periodLabel} · полный журнал движений`}
    >
      <div className={styles.stats}>
        <Stat
          className={styles.hero}
          variant="hero"
          size="lg"
          label="Баланс кассы"
          loading={!data}
          value={data ? money(data.balanceKop) : undefined}
          delta={summary ? `за неделю ${money(summary.week.netKop)}` : undefined}
          action={
            <Button variant="white" icon="plus" href={CABINET_ROUTES.ledgerNew} onClick={newEntry}>
              Добавить запись
            </Button>
          }
        />
        <Stat variant="paper" label={`Поступило · ${periodLabel}`} loading={!data} value={data ? money(data.totals.incomeKop) : undefined} tone="grass" />
        <Stat variant="paper" label="Списано" loading={!data} value={data ? money(-data.totals.expenseKop) : undefined} tone="rose" />
        <Stat
          variant="paper"
          label="Долги"
          loading={!summary}
          value={summary ? brKop(summary.debtsKop) : undefined}
          delta={summary?.debtors ? `${summary.debtors} ${plural(summary.debtors, ['игрок', 'игрока', 'игроков'])}` : undefined}
          tone="amber"
        />
      </div>

      <RefundsDue className={styles.pending} />
      {summary?.pendingPayments ? (
        <div className={styles.pending}>
          <PendingPayments showAll={false} />
        </div>
      ) : null}

      {ledger.error && !data ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="wallet"
            tone="rose"
            title="Не удалось загрузить кассу"
            description={errorText(ledger.error)}
            actions={<Button size="sm" onClick={() => void ledger.refetch()}>Повторить</Button>}
          />
        </Card>
      ) : nothing ? (
        <Card variant="paper" className={styles.emptyCard}>
          <EmptyState
            icon="wallet"
            tone="grass"
            title="Движений по кассе пока нет"
            description="Оплаты за события попадут сюда сами, когда вы их подтвердите. Аренду зала, мячи и другие расходы добавьте записью."
            actions={
              <Button size="sm" icon="plus" href={CABINET_ROUTES.ledgerNew} onClick={newEntry}>
                Добавить запись
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          {grouped ? (
            <Table
              variant="paper"
              aria-label={view === 'players' ? 'Касса по игрокам' : 'Касса по категориям'}
              columns={groupColumns}
              rows={data?.groups ?? []}
              rowKey={g => g.key}
              loading={!data}
              empty={`Нет записей за ${periodLabel}`}
              toolbar={filters}
              search={{ text: g => g.label }}
              pageSize="fill"
              countLabel={n => `${n} ${plural(n, ['строка', 'строки', 'строк'])}`}
            />
          ) : (
            <Table
              variant="paper"
              aria-label="Журнал кассы"
              columns={columns}
              rows={data?.items ?? []}
              rowKey={e => e.id}
              dimRow={e => e.reversed}
              loading={!data}
              empty={`Нет записей за ${periodLabel}`}
              toolbar={filters}
              search={{ text: e => entryText(e) }}
              pageSize="fill"
              countLabel={n => `${n} ${plural(n, ['запись', 'записи', 'записей'])}`}
            />
          )}
        </>
      )}
    </CabinetPage>
  );
}
