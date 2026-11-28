'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Avatar,
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  Icon,
  Menu,
  Meter,
  Segmented,
  Select,
  Stat,
  Table,
  useConfirm,
  useToast,
  type MenuEntry,
  type TableColumn,
} from '@volley/design-system';
import { CabinetPage } from '../_components/CabinetPage/CabinetPage';
import { useGroupSettings } from '../cabinet.settings';
import { plural } from '../cabinet.data';
import { errorText } from '../../_lib/api/client';
import { brShort } from '../../_lib/api/format';
import { useIssueSubscription, usePatchPlan, usePlans, useSavePlan, useSubscriptions, type OfflineMethod } from '../../_lib/api/money';
import { useMembers } from '../members/members.api';
import { useCurrentOrgId } from '../org.store';
import { CABINET_ROUTES, planEditRoute } from '../routes';
import { PlanCard } from './_components/PlanCard/PlanCard';
import { PLANS, PLAN_STATS, planFromDto, subFromDto, type Plan, type Subscription } from './plans.data';
import styles from './Plans.module.css';
import { CardsSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

type Seg = 'plans' | 'active';

const SUB_STATE = {
  active: <Chip tone="grass" dot>активен</Chip>,
  expiring: <Chip tone="amber" dot>истекает</Chip>,
  expired: <Chip tone="rose">истёк</Chip>,
  pending: <Chip tone="amber">ждёт оплаты</Chip>,
  queued: <Chip tone="flame">следующий</Chip>,
  cancelled: <Chip>аннулирован</Chip>,
};

const METHODS: { value: OfflineMethod; label: string }[] = [
  { value: 'cash', label: 'Наличные' },
  { value: 'transfer', label: 'Перевод' },
];

/** Окно «Выдать абонемент»: игрок, план в продаже, способ оплаты — деньги уже у организатора. */
function IssueDialog({ open, onClose, plans }: { open: boolean; onClose: () => void; plans: Plan[] }) {
  const toast = useToast();
  const uid = useId();
  const orgId = useCurrentOrgId();
  const members = useMembers(open ? orgId : undefined, 'active').data?.items ?? [];
  const issue = useIssueSubscription(orgId);
  const [userId, setUserId] = useState('');
  const [planId, setPlanId] = useState('');
  const [method, setMethod] = useState<OfflineMethod>('cash');
  const [submitted, setSubmitted] = useState(false);
  const sale = plans.filter(p => p.status === 'sale');
  const plan = sale.find(p => p.id === planId);

  const confirm = () => {
    setSubmitted(true);
    if (!userId || !planId || issue.isPending) return false;
    issue.mutate(
      { userId, planId, method },
      {
        onSuccess: () => {
          toast(`Абонемент «${plan?.name}» выдан · +${brShort((plan?.price ?? 0) * 100)} в кассу`);
          setUserId('');
          setPlanId('');
          setSubmitted(false);
          onClose();
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
    return false;
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Выдать абонемент"
      description="Игрок отдал деньги вам: абонемент активируется сразу, оплата попадёт в кассу."
      confirmLabel="Выдать"
      onConfirm={confirm}
    >
      <div className={styles.dialogFields}>
        <Select
          id={`${uid}-user`}
          label="Игрок"
          icon="user"
          placeholder="Выберите игрока"
          options={members.map(m => ({ value: m.id, label: m.name }))}
          value={userId}
          onChange={setUserId}
          error={submitted && !userId ? 'Выберите игрока' : undefined}
        />
        <Select
          id={`${uid}-plan`}
          label="План"
          icon="ticket"
          placeholder="Выберите план"
          options={sale.map(p => ({ value: p.id, label: p.name, sub: brShort(p.price * 100) }))}
          value={planId}
          onChange={setPlanId}
          error={submitted && !planId ? (sale.length ? 'Выберите план' : 'Нет планов в продаже') : undefined}
        />
        <Segmented aria-label="Способ оплаты" options={METHODS} value={method} onChange={setMethod} />
      </div>
    </Dialog>
  );
}

/** Абонементы: KPI и абонементы игроков (GET /orgs/:id/subscriptions), планы (GET /orgs/:id/plans).
 *  Организатор создаёт и меняет планы, снимает с продажи и выдаёт абонемент игроку. */
export default function PlansPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [{ subsOn: subsSetting }, setGroupSetting, settingsLoaded] = useGroupSettings();
  // Пока настройки грузятся — раскладка включённого модуля с болванками, а не карточка «Абонементы выключены»
  const subsOn = subsSetting || !settingsLoaded;
  const [seg, setSeg] = useState<Seg>('plans');
  const [issueOpen, setIssueOpen] = useState(false);
  const orgId = useCurrentOrgId();
  const plansQ = usePlans(subsSetting ? orgId : undefined);
  const subsQ = useSubscriptions(subsSetting ? orgId : undefined, 'all');
  const savePlan = useSavePlan(orgId);
  const patchPlan = usePatchPlan(orgId);
  const plans = (plansQ.data ?? []).map(planFromDto);
  const SUBSCRIPTIONS = (subsQ.data?.items ?? []).map(subFromDto);
  const kpi = subsQ.data?.kpi;
  const planStats = [
    { label: 'Активных абонементов', value: kpi ? String(kpi.active) : '—', delta: kpi ? `у ${kpi.players} ${plural(kpi.players, ['игрока', 'игроков', 'игроков'])}` : undefined },
    { label: 'Продано за месяц', value: kpi ? String(kpi.soldThisMonth) : '—', delta: kpi?.pending ? `${kpi.pending} ждут оплаты` : undefined, tone: 'grass' as const },
    { label: 'Доход с абонементов', value: kpi ? `+${brShort(kpi.revenueThisMonthKop)}` : '—', delta: 'за месяц', tone: 'grass' as const },
    { label: 'Истекают на неделе', value: kpi ? String(kpi.expiringThisWeek) : '—', tone: 'amber' as const },
  ];
  const fail = (e: unknown) => toast(errorText(e), { tone: 'danger' });

  const planMenu = (p: Plan): MenuEntry[] => [
    { icon: 'edit', label: 'Редактировать план', onSelect: () => router.push(planEditRoute(p.id)) },
    {
      icon: 'copy',
      label: 'Дублировать',
      onSelect: () =>
        savePlan.mutate(
          { kind: p.kind, sessions: p.sessions, priceKop: Math.round(p.price * 100), validDays: p.valid, status: 'draft', popular: false },
          { onSuccess: () => toast('План дублирован · черновик'), onError: fail },
        ),
    },
    {
      icon: 'globe',
      label: p.status === 'sale' ? 'Снять с продажи' : 'Включить продажу',
      onSelect: () => {
        const next = p.status === 'sale' ? 'hidden' : 'sale';
        patchPlan.mutate({ id: p.id, status: next }, { onSuccess: () => toast(next === 'sale' ? 'План в продаже' : 'План скрыт'), onError: fail });
      },
    },
    {
      icon: 'star',
      label: p.popular ? 'Убрать «популярный»' : 'Отметить «популярный»',
      onSelect: () => patchPlan.mutate({ id: p.id, popular: !p.popular }, { onError: fail }),
    },
  ];

  const columns: TableColumn<Subscription>[] = [
    {
      key: 'player',
      header: 'Игрок',
      width: '2fr',
      render: m => (
        <span className={styles.player}>
          <Avatar size="sm" tone={m.tone} aria-hidden>
            {m.init}
          </Avatar>
          <span className={styles.playerName}>{m.name}</span>
        </span>
      ),
    },
    { key: 'plan', header: 'План', width: '1.3fr', render: m => <span className={styles.cellText}>{m.plan}</span> },
    {
      key: 'left',
      header: 'Остаток',
      width: '1fr',
      render: m =>
        m.unlimited ? (
          <span className={styles.cellText}>безлимит</span>
        ) : (
        <span className={styles.left}>
          <Meter
            value={(m.left / m.total) * 100}
            tone={m.left === 0 ? 'rose' : 'flame'}
            label={`Осталось ${m.left} из ${m.total}`}
            className={styles.meter}
          />
          <span className={styles.num}>
            {m.left}/{m.total}
          </span>
        </span>
      ),
    },
    {
      key: 'until',
      header: 'Действует до',
      width: '1.2fr',
      render: m => <span className={m.state === 'expired' ? styles.untilExpired : styles.until}>{m.until}</span>,
    },
    { key: 'state', header: 'Статус', width: '100px', render: m => SUB_STATE[m.state] },
  ];

  return (
    <CabinetPage
      title="Абонементы"
      sub="Планы абонементов и активные подписки игроков"
      fill={subsOn && seg === 'active'}
      toolbar={
        subsOn ? (
          <Segmented
            options={[
              { value: 'plans', label: 'Планы' },
              { value: 'active', label: 'Активные абонементы' },
            ]}
            value={seg}
            onChange={setSeg}
            aria-label="Раздел абонементов"
          />
        ) : null
      }
      actions={
        subsOn ? (
          <>
            <Button variant="ghost" icon="ticket" onClick={() => setIssueOpen(true)}>
              Выдать абонемент
            </Button>
            <Button icon="plus" onClick={() => router.push(CABINET_ROUTES.planNew)}>
              Новый план
            </Button>
          </>
        ) : null
      }
    >
      {subsOn ? (
        <>
          <div className={styles.stats}>
            {planStats.map(s => (
              <Stat variant="paper" key={s.label} label={s.label} loading={!kpi} value={s.value} delta={s.delta} tone={s.tone} />
            ))}
          </div>

          {seg === 'plans' ? (
            <div className={styles.grid}>
              {plansQ.error && !plansQ.data ? <p className={styles.cellText}>{errorText(plansQ.error)}</p> : null}
              {!plansQ.data && !plansQ.error ? <CardsSkeleton inline count={2} label="Загружаем планы" /> : null}
              {plans.map(p => (
                <PlanCard key={p.id} plan={p} menu={planMenu(p)} />
              ))}
              <Link href={CABINET_ROUTES.planNew} className={styles.newLink}>
                <Card variant="paper" as="span" className={styles.newCard}>
                  <span className={styles.newInner}>
                    <Icon name="plus" size={24} />
                    <span className={styles.newLabel}>Новый план</span>
                  </span>
                </Card>
              </Link>
            </div>
          ) : (
            <Table variant="paper"
              aria-label="Активные абонементы"
              columns={columns}
              rows={SUBSCRIPTIONS}
              rowKey={m => m.id}
              dimRow={m => m.state === 'expired' || m.state === 'cancelled'}
              loading={!subsQ.data}
              empty="Абонементов пока нет — выдайте первый или дождитесь покупки в Mini App"
              search={{ text: m => `${m.name} ${m.plan}` }}
              pageSize="fill"
              countLabel={n => `${n} ${plural(n, ['абонемент', 'абонемента', 'абонементов'])}`}
            />
          )}
        </>
      ) : (
        // Модуль выключен: размытое превью раздела («как будто данные есть») и карточка «Включить» поверх
        <div className={styles.locked}>
          <div className={styles.preview} aria-hidden>
            <div className={styles.stats}>
              {PLAN_STATS.map(s => (
                <Stat variant="paper" key={s.label} label={s.label} value={s.value} delta={s.delta} tone={s.tone} />
              ))}
            </div>
            <div className={styles.grid}>
              {PLANS.map(p => (
                <PlanCard key={p.id} plan={p} />
              ))}
            </div>
          </div>
          <Card variant="raised" className={styles.off}>
            <EmptyState
              icon="ticket"
              title="Абонементы выключены"
              description="Игроки платят за каждую тренировку отдельно. Включите абонементы, чтобы продавать пакеты сессий со скидкой и видеть остатки игроков здесь."
              actions={
                <>
                  <Button
                    size="sm"
                    icon="check"
                    onClick={() => {
                      setGroupSetting('subsOn', true);
                      toast('Абонементы включены');
                    }}
                  >
                    Включить абонементы
                  </Button>
                  <Button variant="ghost" size="sm" icon="settings" onClick={() => router.push(`${CABINET_ROUTES.settings}?tab=booking`)}>
                    Настройки записи и оплаты
                  </Button>
                </>
              }
            />
          </Card>
        </div>
      )}
      <IssueDialog open={issueOpen} onClose={() => setIssueOpen(false)} plans={plans} />
    </CabinetPage>
  );
}
