'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Avatar,
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  IconButton,
  List,
  ListRow,
  Segmented,
  Select,
  Stat,
  useActionSheet,
  useToast,
} from '@volley/design-system';
import { useGroupSettings } from '../../../cabinet/cabinet.settings';
import { useMembers } from '../../../cabinet/members/members.api';
import { useCurrentOrgId } from '../../../cabinet/org.store';
import { planFromDto, subFromDto, validLabel, type Plan, type PlanStatus, type SubState } from '../../../cabinet/plans/plans.data';
import { errorText } from '../../../_lib/api/client';
import { brShort } from '../../../_lib/api/format';
import { useIssueSubscription, usePatchPlan, usePlans, useSavePlan, useSubscriptions, type OfflineMethod } from '../../../_lib/api/money';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { plural } from '../../mini.data';
import { MINI_ROUTES, orgPlanRoute } from '../../routes';
import styles from './Plans.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

type Seg = 'plans' | 'subs';

const PLAN_STATE: Record<PlanStatus, JSX.Element> = {
  sale: <Chip tone="grass">в продаже</Chip>,
  hidden: <Chip>скрыт</Chip>,
  draft: <Chip tone="amber">черновик</Chip>,
};

const SUB_STATE: Record<SubState, JSX.Element> = {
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

/** Окно «Выдать абонемент» (POST /orgs/:id/subscriptions): игрок, план в продаже, способ — деньги уже у организатора. */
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
      <div className={styles.dialog}>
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
        <Segmented aria-label="Способ оплаты" fullWidth options={METHODS} value={method} onChange={setMethod} />
      </div>
    </Dialog>
  );
}

/** Абонементы организатора — как раздел кабинета: KPI (GET /orgs/:id/subscriptions), планы (GET /orgs/:id/plans)
 *  с правкой, дублированием, снятием с продажи и «популярным»; абонементы игроков; «Выдать абонемент».
 *  Абонементы выключены в группе — карточка «Включить абонементы» (PATCH /orgs/:id/settings). */
export default function OrgPlansPage() {
  const router = useRouter();
  const toast = useToast();
  const openSheet = useActionSheet();
  const [{ subsOn: subsSetting }, setGroupSetting, settingsLoaded] = useGroupSettings();
  // Пока настройки грузятся — раскладка включённого модуля с болванками, а не «Абонементы выключены»
  const subsOn = subsSetting || !settingsLoaded;
  const [seg, setSeg] = useState<Seg>('plans');
  const [issueOpen, setIssueOpen] = useState(false);
  const orgId = useCurrentOrgId();
  const plansQ = usePlans(subsSetting ? orgId : undefined);
  const subsQ = useSubscriptions(subsSetting ? orgId : undefined, 'all');
  const savePlan = useSavePlan(orgId);
  const patchPlan = usePatchPlan(orgId);
  const plans = (plansQ.data ?? []).map(planFromDto);
  const subs = (subsQ.data?.items ?? []).map(subFromDto);
  const kpi = subsQ.data?.kpi;
  const fail = (e: unknown) => toast(errorText(e), { tone: 'danger' });

  const planMenu = (p: Plan) =>
    openSheet({
      title: p.name,
      sub: `${brShort(p.price * 100)} · ${validLabel(p.valid)}`,
      items: [
        { icon: 'edit', label: 'Редактировать план', onSelect: () => router.push(orgPlanRoute(p.id)) },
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
      ],
    });

  if (!subsOn) {
    return (
      <MiniPage title="Абонементы" back={MINI_ROUTES.org} tabs="org">
        <Card variant="paper" className={styles.empty}>
          <EmptyState
            icon="ticket"
            title="Абонементы выключены"
            description="Игроки платят за каждую тренировку отдельно. Включите абонементы, чтобы продавать пакеты сессий со скидкой и видеть остатки игроков."
            actions={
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
            }
          />
        </Card>
      </MiniPage>
    );
  }

  return (
    <MiniPage
      title="Абонементы"
      sub="Планы и абонементы игроков"
      back={MINI_ROUTES.org}
      tabs="org"
      actions={<IconButton icon="plus" label="Новый план" onClick={() => router.push(MINI_ROUTES.orgPlanNew)} />}
    >
      <div className={styles.stats}>
        <Stat variant="paper" label="активных" loading={!kpi} value={kpi ? String(kpi.active) : undefined} delta={kpi ? `у ${kpi.players} ${plural(kpi.players, ['игрока', 'игроков', 'игроков'])}` : undefined} />
        <Stat variant="paper" label="продано за месяц" loading={!kpi} value={kpi ? String(kpi.soldThisMonth) : undefined} delta={kpi?.pending ? `${kpi.pending} ждут оплаты` : undefined} tone="grass" />
        <Stat variant="paper" label="доход за месяц" loading={!kpi} value={kpi ? `+${brShort(kpi.revenueThisMonthKop)}` : undefined} tone="grass" />
        <Stat variant="paper" label="истекают на неделе" loading={!kpi} value={kpi ? String(kpi.expiringThisWeek) : undefined} tone="amber" />
      </div>

      <Button variant="ghost" icon="ticket" fullWidth onClick={() => setIssueOpen(true)} className={styles.issue}>
        Выдать абонемент
      </Button>

      <Segmented
        aria-label="Раздел абонементов"
        fullWidth
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'plans', label: 'Планы', count: plans.length || undefined },
          { value: 'subs', label: 'У игроков', count: kpi?.active || undefined },
        ]}
        className={styles.seg}
      />

      {seg === 'plans' ? (
        plansQ.error && !plansQ.data ? (
          <Card variant="paper" className={styles.empty}>
            <EmptyState size="sm" icon="ticket" tone="rose" title="Не удалось загрузить планы" description={errorText(plansQ.error)} />
          </Card>
        ) : !plansQ.data ? (
          <ListSkeleton rows={3} value label="Загружаем планы" />
        ) : plans.length ? (
          <List className={styles.list}>
            {plans.map(p => (
              <ListRow
                key={p.id}
                title={p.name}
                titleAside={p.popular ? <Chip tone="mine">популярный</Chip> : undefined}
                sub={`${brShort(p.price * 100)} · ${validLabel(p.valid)} · продано ${p.sold}`}
                meta={PLAN_STATE[p.status]}
                onClick={() => planMenu(p)}
              />
            ))}
          </List>
        ) : (
          <Card variant="paper" className={styles.empty}>
            <EmptyState
              size="sm"
              icon="ticket"
              title="Планов пока нет"
              description="Создайте первый план — игроки купят его в Mini App."
              actions={
                <Button size="sm" icon="plus" onClick={() => router.push(MINI_ROUTES.orgPlanNew)}>
                  Новый план
                </Button>
              }
            />
          </Card>
        )
      ) : !subsQ.data ? (
        <ListSkeleton rows={4} label="Загружаем абонементы" />
      ) : subs.length ? (
        <List className={styles.list}>
          {subs.map(s => (
            <ListRow
              key={s.id}
              lead={
                <Avatar size="sm" tone={s.tone} aria-hidden>
                  {s.init}
                </Avatar>
              }
              title={s.name}
              sub={`${s.plan} · ${s.unlimited ? 'безлимит' : `осталось ${s.left} из ${s.total}`} · до ${s.until}`}
              meta={SUB_STATE[s.state]}
            />
          ))}
        </List>
      ) : (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="ticket" title="Абонементов пока нет" description="Выдайте первый или дождитесь покупки в Mini App." />
        </Card>
      )}

      <IssueDialog open={issueOpen} onClose={() => setIssueOpen(false)} plans={plans} />
    </MiniPage>
  );
}
