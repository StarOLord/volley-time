'use client';

import { useState } from 'react';
import { Button, Caption, Card, Chip, Dialog, EmptyState, Numeral, RadioCard, useConfirm, useToast } from '@volley/design-system';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { AccessNotice } from '../_components/AccessNotice/AccessNotice';
import { BarChart } from '../_components/BarChart/BarChart';
import { plural } from '../cabinet.data';
import { useCabinetOrgs, useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES } from '../routes';
import { cx } from '../../_components/cx';
import { useCreditsSaleSoon } from '../../_components/useCreditsSaleSoon';
import { errorText } from '../../_lib/api/client';
import {
  fmtDate,
  useBilling,
  useBillingEnabled,
  useCancelPurchase,
  useCreditsSaleEnabled,
  usePurchaseCredits,
  type BillingDto,
  type CreditPurchase,
  type PurchaseResult,
} from '../../_lib/api/billing';
import { brKop, brShort, dayLabel } from '../../_lib/api/format';
import { BILLING_SUMMARY, CREDIT_OP_LABEL, spendRange } from './billing.data';
import styles from './Billing.module.css';
import { CardsSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

const eventsWord = (n: number) => plural(n, ['событие', 'события', 'событий']);
const daysWord = (n: number) => plural(n, ['день', 'дня', 'дней']);

/** Credits & биллинг — GET /orgs/:id/billing. Баланс (или ∞ в бесплатный период), расход по неделям,
 *  счета, ждущие оплаты, реквизиты и история операций. Покупка пакета — счёт VT-… с реквизитами;
 *  credits начисляются, когда админ платформы подтвердит оплату. Над всем — баннер доступа
 *  (запросить бесплатный период / запрос отправлен). Продажа закрыта (CREDITS_SALE_ENABLED=false) —
 *  «Купить credits» показывает окно «появится позже» вместо выбора пакета. Биллинг на платформе выключен (запуск бесплатно) —
 *  раздела нет в меню, по прямой ссылке — «Сейчас Volley Time бесплатен». */
export default function BillingPage() {
  const orgId = useCurrentOrgId();
  const billing = useBilling(orgId);
  const billingEnabled = useBillingEnabled();
  const [buyOpen, setBuyOpen] = useState(false);
  const isOwner = useCabinetOrgs().current?.role === 'owner';
  const saleSoon = useCreditsSaleSoon(orgId);
  const [invoice, setInvoice] = useState<PurchaseResult | null>(null);
  const b = billing.data;

  if (b && !b.billingEnabled) {
    return (
      <CabinetPage title="Биллинг">
        <Card variant="paper" className={styles.request}>
          <EmptyState
            icon="gift"
            tone="grass"
            title={BILLING_SUMMARY.free}
            description={BILLING_SUMMARY.freeNote}
            actions={
              <Button size="sm" href={CABINET_ROUTES.dashboard}>
                На обзор
              </Button>
            }
          />
        </Card>
      </CabinetPage>
    );
  }

  return (
    <CabinetPage title="Credits & биллинг" sub={billingEnabled ? BILLING_SUMMARY.rule : undefined}>
      {billing.error && !b ? (
        <Card variant="paper" className={styles.request}>
          <EmptyState
            icon="card"
            tone="rose"
            title="Не удалось загрузить биллинг"
            description={errorText(billing.error)}
            actions={
              <Button size="sm" onClick={() => void billing.refetch()}>
                Повторить
              </Button>
            }
          />
        </Card>
      ) : !b ? (
        <CardsSkeleton count={3} columns={3} label="Загружаем биллинг" />
      ) : (
        <>
          <AccessNotice onBilling className={styles.notice} />
          <div className={styles.grid}>
            <div className={styles.left}>
              {b.access.unlimited && b.access.trialUntil ? (
                <TrialBalance until={b.access.trialUntil} daysLeft={b.access.daysLeft} bonus={b.trialBonusCredits} balance={b.balance} />
              ) : (
                <Balance balance={b.balance} low={b.balance <= b.lowThreshold} onBuy={() => saleSoon({ access: b.access, isOwner }) || setBuyOpen(true)} />
              )}
              {b.pendingPurchases.length ? <Invoices billing={b} /> : null}
              <Spend billing={b} />
            </div>
            <History billing={b} />
          </div>
          <BuyDialog
            open={buyOpen}
            billing={b}
            onClose={() => setBuyOpen(false)}
            onCreated={r => {
              setBuyOpen(false);
              setInvoice(r);
            }}
          />
          <InvoiceDialog result={invoice} onClose={() => setInvoice(null)} />
        </>
      )}
    </CabinetPage>
  );
}

/** Обычная модель: баланс и покупка. Мало credits — подпись янтарём. */
function Balance({ balance, low, onBuy }: { balance: number; low: boolean; onBuy: () => void }) {
  const saleEnabled = useCreditsSaleEnabled();
  return (
    <Card as="section" variant="hero" className={styles.balance} aria-labelledby="billing-balance">
      <span className={styles.orb} aria-hidden />
      <Caption tone="onHero" id="billing-balance">
        Баланс credits
      </Caption>
      <Numeral as="div" size="6xl" className={styles.balanceValue}>
        {balance}
      </Numeral>
      <p className={styles.rule}>{!low ? BILLING_SUMMARY.refund : saleEnabled ? BILLING_SUMMARY.low : BILLING_SUMMARY.lowNoSale}</p>
      <Button variant="accent" fullWidth onClick={onBuy} className={styles.buy}>
        Купить credits
      </Button>
    </Card>
  );
}

/** Бесплатный период: безлимит (∞), срок окончания и бонус после него. Покупать нечего. */
function TrialBalance({ until, daysLeft, bonus, balance }: { until: string; daysLeft: number; bonus: number; balance: number }) {
  return (
    <Card as="section" variant="hero" className={styles.balance} aria-labelledby="billing-balance">
      <span className={styles.orb} aria-hidden />
      <Caption tone="onHero" id="billing-balance">
        Баланс credits
      </Caption>
      {/* У знака ∞ в Oswald высота строчной буквы — кегль крупнее, чтобы встать вровень с цифрами баланса */}
      <Numeral as="div" size="8xl" className={styles.infinity} aria-label="Без ограничений">
        ∞
      </Numeral>
      <p className={styles.rule}>Бесплатный период — события публикуются без списания credits.</p>
      <div className={styles.period}>
        <span className={styles.periodDate}>до {fmtDate(until)}</span>
        <Chip tone="solid">
          осталось {daysLeft} {daysWord(daysLeft)}
        </Chip>
      </div>
      <p className={styles.rule}>
        После окончания начислим {bonus} бонусных credits{balance > 0 ? ` — к ${balance} на балансе` : ''}.
      </p>
    </Card>
  );
}

/** Счета, которые ждут оплаты: номер, сумма, отмена. */
function Invoices({ billing }: { billing: BillingDto }) {
  const toast = useToast();
  const confirm = useConfirm();
  const cancel = useCancelPurchase(useCurrentOrgId());
  const drop = async (p: CreditPurchase) => {
    const ok = await confirm({
      title: `Отменить счёт ${p.invoiceNumber}?`,
      description: 'Если вы уже оплатили его — не отменяйте: напишите в поддержку, мы найдём платёж.',
      confirmLabel: 'Отменить счёт',
      danger: true,
    });
    if (!ok) return;
    cancel.mutate(p.id, {
      onSuccess: () => toast(`Счёт ${p.invoiceNumber} отменён`),
      onError: e => toast(errorText(e), { tone: 'danger' }),
    });
  };
  return (
    <Card variant="paper" as="section" className={styles.spend} aria-labelledby="billing-invoices">
      <div className={styles.head}>
        <h2 id="billing-invoices" className={styles.hSm}>
          Ждут оплаты
        </h2>
        <span className={styles.note}>credits — после подтверждения</span>
      </div>
      <ul className={styles.invoices} role="list">
        {billing.pendingPurchases.map(p => (
          <li key={p.id} className={styles.invoice}>
            <span className={styles.invoiceText}>
              <span className={styles.invoiceNum}>{p.invoiceNumber}</span>
              <span className={styles.note}>
                {p.credits} credits · {brShort(p.priceKop)} · от {dayLabel(p.createdAt)}
              </span>
            </span>
            <Button variant="ghost" size="sm" onClick={() => void drop(p)} disabled={cancel.isPending}>
              Отменить
            </Button>
          </li>
        ))}
      </ul>
      <p className={cx(styles.note, styles.details)}>{billing.paymentDetails}</p>
    </Card>
  );
}

/** Расход по неделям (последние 4): 1 опубликованное событие = 1 credit. */
function Spend({ billing }: { billing: BillingDto }) {
  const weeks = billing.spend;
  const max = Math.max(1, ...weeks.map(w => w.credits));
  const noSpend = weeks.every(w => w.credits === 0);
  const bars = weeks.map((w, i) => ({
    label: `Н${i + 1}`,
    value: Math.round((w.credits / max) * 100),
    highlight: i === weeks.length - 1,
    tip: `${spendRange(w.from, w.to)} · ${w.credits} ${eventsWord(w.credits)} · −${w.credits} credits`,
  }));
  return (
    <Card variant="paper" as="section" className={styles.spend} aria-labelledby="billing-spend">
      <div className={styles.head}>
        <h2 id="billing-spend" className={styles.hSm}>
          Расход
        </h2>
        <span className={styles.note}>
          за месяц — {billing.monthSpend} credits
        </span>
      </div>
      {noSpend ? (
        <EmptyState
          size="sm"
          titleAs="h3"
          title="Расхода пока нет"
          description={billing.access.unlimited ? 'В бесплатный период credits не списываются.' : '1 credit списывается за каждое опубликованное событие.'}
          className={styles.spendChart}
        />
      ) : (
        <BarChart bars={bars} size="sm" tone="flame" aria-label="Расход credits по неделям" className={styles.spendChart} />
      )}
    </Card>
  );
}

/** История операций: покупки, списания за события, возвраты, начисления платформы. */
function History({ billing }: { billing: BillingDto }) {
  return (
    <Card variant="paper" as="section" className={styles.historyCard} aria-labelledby="billing-history">
      <h2 id="billing-history" className={styles.h}>
        История
      </h2>
      {billing.history.length === 0 ? (
        <EmptyState
          size="sm"
          titleAs="h3"
          icon="card"
          tone="bone"
          title="Операций пока нет"
          description="Покупки пакетов, списания за события и возвраты появятся здесь."
          className={styles.historyEmpty}
        />
      ) : (
        <ul className={styles.history} role="list">
          {billing.history.map(op => {
            const kind = CREDIT_OP_LABEL[op.kind];
            const text = op.event
              ? `${op.kind === 'refund' ? 'Возврат · ' : ''}«${op.event.title}» · ${dayLabel(op.event.startsAt)}`
              : op.purchase
                ? `Пакет ${op.delta} credits · ${op.purchase.invoiceNumber}`
                : op.comment || kind.label;
            return (
              <li key={op.id} className={styles.op}>
                <span className={styles.opDate}>{dayLabel(op.at)}</span>
                <span className={styles.opText}>{text}</span>
                <Chip tone={kind.tone}>{kind.label}</Chip>
                {op.purchase ? <span className={styles.opPaid}>{brShort(op.purchase.priceKop)}</span> : null}
                <span className={cx(styles.opDelta, op.delta > 0 && styles.plus)}>
                  {op.delta > 0 ? `+${op.delta}` : `−${Math.abs(op.delta)}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/** Выбор пакета → счёт (POST /orgs/:id/credits/purchase). */
function BuyDialog({
  open,
  billing,
  onClose,
  onCreated,
}: {
  open: boolean;
  billing: BillingDto;
  onClose: () => void;
  onCreated: (r: PurchaseResult) => void;
}) {
  const toast = useToast();
  const purchase = usePurchaseCredits(useCurrentOrgId());
  const packs = billing.packages;
  const [picked, setPicked] = useState<string | null>(null);
  const pack = packs.find(p => p.id === picked) ?? packs.find(p => p.featured) ?? packs[0];
  if (!pack) return null;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="md"
      title="Купить credits"
      description={BILLING_SUMMARY.packagesNote}
      confirmLabel={purchase.isPending ? 'Создаём счёт…' : `Счёт на ${brShort(pack.priceKop)}`}
      onConfirm={() => {
        if (purchase.isPending) return false;
        purchase.mutate(pack.id, {
          onSuccess: onCreated,
          onError: e => toast(errorText(e), { tone: 'danger' }),
        });
        return false;
      }}
    >
      <div role="radiogroup" aria-label="Пакет credits" className={styles.packs}>
        {packs.map(p => (
          <RadioCard
            key={p.id}
            value={p.id}
            checked={p.id === pack.id}
            onChange={() => setPicked(p.id)}
            label={
              <span className={styles.packLabel}>
                {p.credits} credits
                {p.badge ? <Chip tone={p.featured ? 'solid' : 'neutral'}>{p.badge}</Chip> : null}
              </span>
            }
            description={`${brShort(p.priceKop)} · ${brKop(p.perCreditKop)} / credit`}
          />
        ))}
      </div>
      <p className={cx(styles.note, styles.paymentNote)}>{BILLING_SUMMARY.paymentNote}</p>
    </Dialog>
  );
}

/** Счёт создан: номер для назначения платежа и реквизиты. */
function InvoiceDialog({ result, onClose }: { result: PurchaseResult | null; onClose: () => void }) {
  const toast = useToast();
  const p = result?.purchase;
  return (
    <Dialog
      open={!!result}
      onClose={onClose}
      size="md"
      title={p ? `Счёт ${p.invoiceNumber}` : 'Счёт'}
      description={p ? `${p.credits} credits · ${brKop(p.priceKop)}. Укажите номер счёта в назначении платежа — credits начислим после подтверждения оплаты.` : undefined}
      confirmLabel="Скопировать номер"
      cancelLabel="Готово"
      onConfirm={() => {
        if (!p) return;
        navigator.clipboard?.writeText(p.invoiceNumber).catch(() => undefined);
        toast(`Номер ${p.invoiceNumber} скопирован`);
        return false;
      }}
    >
      {result ? (
        <Card variant="tone" radius="tile" className={styles.detailsCard}>
          <Caption tone="mute">Реквизиты</Caption>
          <p className={styles.detailsText}>{result.paymentDetails}</p>
        </Card>
      ) : null}
    </Dialog>
  );
}
