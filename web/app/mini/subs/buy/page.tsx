'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, RadioCard, useToast } from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { brKop } from '../../../_lib/api/format';
import { usePurchaseOnline } from '../../../_lib/api/online';
import { useGroupPlans, usePurchasePlan } from '../../../_lib/api/player';
import { planFromDto } from '../../../cabinet/plans/plans.data';
import { Hint } from '../../_components/Hint/Hint';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { useAfterCheckout, useOrgPayMethods } from '../../_lib/pay';
import { perSessionLabel, validLabel } from '../../mini.data';
import { useGroup } from '../../mini.store';
import { MINI_ROUTES, eripPayRoute } from '../../routes';
import styles from './Buy.module.css';

type Pay = 'card' | 'erip' | 'cash' | 'transfer';

/** Покупка абонемента: планы группы в продаже (GET /orgs/:id/plans), способ оплаты — только включённые у группы.
 *  Наличные / перевод → POST /orgs/:id/plans/:planId/purchase, абонемент активируется, когда организатор подтвердит оплату;
 *  ЕРИП — экран с реквизитами ЕРИП организации, «Я оплатил» → та же покупка с method: erip;
 *  карта → POST …/purchase/online, страница оплаты bePaid и экран «Оплата» — абонемент активируется сам. */
export default function BuyPage() {
  const router = useRouter();
  const toast = useToast();
  const { group } = useGroup();
  const plansQ = useGroupPlans(group?.id);
  const purchase = usePurchasePlan();
  const online = usePurchaseOnline();
  const afterCheckout = useAfterCheckout();
  const pm = useOrgPayMethods(group?.id);
  const plans = (plansQ.data ?? []).filter(p => p.status === 'sale').map(planFromDto);
  const [picked, setPicked] = useState<string>();
  const [payPicked, setPay] = useState<Pay>();
  const plan = plans.find(p => p.id === picked) ?? plans.find(p => p.popular) ?? plans[0];
  const payOptions: { value: Pay; label: string; description: string }[] = [
    ...(pm.card ? [{ value: 'card' as const, label: 'Картой онлайн', description: 'Через bePaid — абонемент начнёт действовать сразу после оплаты' }] : []),
    ...(pm.erip ? [{ value: 'erip' as const, label: 'Через ЕРИП', description: 'В приложении банка — абонемент начнёт действовать после подтверждения' }] : []),
    ...(pm.cash ? [{ value: 'cash' as const, label: 'Наличными организатору', description: 'Абонемент начнёт действовать после подтверждения' }] : []),
    ...(pm.transfer ? [{ value: 'transfer' as const, label: 'Переводом на карту', description: 'Реквизиты — у организатора' }] : []),
  ];
  const pay: Pay | undefined = payPicked && payOptions.some(o => o.value === payPicked) ? payPicked : payOptions[0]?.value;
  const busy = purchase.isPending || online.isPending;

  const buy = () => {
    if (!plan || !group || !pay || busy) return;
    if (pay === 'erip') {
      router.push(eripPayRoute({ org: group.id, amountKop: plan.price * 100, title: plan.name, plan: plan.id }));
      return;
    }
    if (pay === 'card') {
      online.mutate({ orgId: group.id, planId: plan.id, method: pay }, { onSuccess: afterCheckout, onError: e => toast(errorText(e), { tone: 'danger' }) });
      return;
    }
    purchase.mutate(
      { orgId: group.id, planId: plan.id, method: pay },
      {
        onSuccess: () => {
          toast(`Заявка на «${plan.name}» · ${brKop(plan.price * 100)} · ждёт подтверждения оплаты`);
          router.push(MINI_ROUTES.subs);
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
  };

  return (
    <MiniPage
      title="Купить абонемент"
      back={MINI_ROUTES.subs}
      footer={
        plan ? (
          <Button size="lg" fullWidth onClick={buy} disabled={busy || !pay}>
            Купить «{plan.name}» · {brKop(plan.price * 100)}
          </Button>
        ) : undefined
      }
    >
      {plansQ.data && plans.length === 0 ? (
        <Card variant="paper">
          <EmptyState icon="ticket" tone="orange" title="Абонементы не продаются" description="Организатор пока не открыл продажу абонементов в этой группе." />
        </Card>
      ) : (
        <>
          <p className={styles.lead}>Чем больше сессий — тем дешевле каждая. Сессия списывается при записи и возвращается при отмене.</p>

          <Section title="План">
            <div role="radiogroup" aria-label="План" className={styles.group}>
              {plans.map(p => (
                <RadioCard
                  key={p.id}
                  value={p.id}
                  checked={plan?.id === p.id}
                  onChange={() => setPicked(p.id)}
                  label={p.popular ? `${p.name} · популярный` : p.name}
                  description={[validLabel(p.valid), perSessionLabel(p)].filter(Boolean).join(' · ')}
                  meta={brKop(p.price * 100)}
                />
              ))}
            </div>
          </Section>

          <Section title="Способ оплаты">
            <div role="radiogroup" aria-label="Способ оплаты" className={styles.group}>
              {payOptions.map(o => (
                <RadioCard key={o.value} value={o.value} checked={pay === o.value} onChange={() => setPay(o.value)} label={o.label} description={o.description} />
              ))}
            </div>
            <Hint className={styles.hint}>
              {pay === 'card'
                ? 'Деньги идут на счёт организатора в bePaid. Как только оплата пройдёт, абонемент появится в «Моих абонементах».'
                : 'Деньги идут напрямую организатору. Он подтвердит оплату — абонемент появится в «Моих абонементах».'}
            </Hint>
          </Section>
        </>
      )}
    </MiniPage>
  );
}
