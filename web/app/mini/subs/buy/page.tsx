'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Button, Card, EmptyState, Heading, Icon, Numeral, ToneIcon, useActionSheet, useToast,
  type ActionSheetItem, type IconName, type ToneIconTone,
} from '@volley/design-system';
import { errorText } from '../../../_lib/api/client';
import { brKop } from '../../../_lib/api/format';
import { usePurchaseOnline } from '../../../_lib/api/online';
import { useGroupPlans, usePurchasePlan } from '../../../_lib/api/player';
import { planFromDto, type Plan } from '../../../cabinet/plans/plans.data';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { useAfterCheckout, useOrgPayMethods } from '../../_lib/pay';
import { perSession, plural, validLabel } from '../../mini.data';
import { useGroup } from '../../mini.store';
import { MINI_ROUTES, eripPayRoute } from '../../routes';
import styles from './Buy.module.css';

type Pay = 'card' | 'erip' | 'cash' | 'transfer';
type PayOption = { value: Pay; icon: IconName; tone: ToneIconTone; label: string; description: string };

const PAY_OPTIONS: PayOption[] = [
  { value: 'card', icon: 'card', tone: 'flame', label: 'Картой онлайн', description: 'Через bePaid — действует сразу' },
  { value: 'erip', icon: 'qr', tone: 'cool', label: 'Через ЕРИП', description: 'В приложении банка — после подтверждения' },
  { value: 'cash', icon: 'wallet', tone: 'grass', label: 'Наличными организатору', description: 'На тренировке — после подтверждения' },
  { value: 'transfer', icon: 'send', tone: 'orange', label: 'Переводом на карту', description: 'Реквизиты — у организатора' },
];

const DONE_TEXT: Record<'cash' | 'transfer', string> = {
  cash: 'Отдайте деньги организатору на тренировке. Он подтвердит — абонемент появится в «Моих абонементах».',
  transfer: 'Переведите деньги по реквизитам организатора. Он подтвердит — абонемент появится в «Моих абонементах».',
};

const br = (v: number) => `${v.toFixed(2).replace('.', ',')} Br`;
/** Число на плитке и слово под ним: «8» · «сессий»; безлимит — «∞» · «безлимит». */
const bigNum = (p: Plan) => (p.sessions ? String(p.sessions) : '∞');
const bigWord = (p: Plan) => (p.sessions ? plural(p.sessions, ['сессия', 'сессии', 'сессий']) : 'безлимит');

/** Условия выбранного абонемента — мелким серым, как «условия записи» на экране события. */
const termsOf = (p: Plan): { icon: IconName; text: string }[] => [
  p.sessions
    ? { icon: 'ticket', text: 'Сессия списывается при записи на тренировку' }
    : { icon: 'ticket', text: 'Записывайтесь на любые тренировки группы' },
  p.sessions ? { icon: 'close', text: 'Отменили запись — сессия вернётся' } : { icon: 'close', text: 'Отмена записи ничего не списывает' },
  { icon: 'clock', text: p.valid === null ? 'Без срока — сессии не сгорают' : `Срок действия — ${validLabel(p.valid)}` },
];

/** Покупка абонемента (решение 26.11.2026, вариант «Плитки» из 5): на экране выбирается только абонемент —
 *  плитками (2–3 в ряд, 4–5 по два, нечётный последний во всю ширину; выбранный — синий). Над числом — выгода за сессию
 *  к самому дорогому за сессию плану группы. Способ оплаты — после «Купить за …»: шторка «Как оплатите?» со способами,
 *  которые включил организатор; способ один — без шторки, сразу дальше.
 *  Наличные / перевод → POST /orgs/:id/plans/:planId/purchase и шторка «Заявка отправлена» (абонемент активируется, когда
 *  организатор подтвердит оплату); ЕРИП — экран с реквизитами ЕРИП организации, «Я оплатил» → та же покупка с method: erip;
 *  карта → POST …/purchase/online, страница оплаты bePaid и экран «Оплата» — абонемент активируется сам. */
export default function BuyPage() {
  const router = useRouter();
  const toast = useToast();
  const openSheet = useActionSheet();
  const { group } = useGroup();
  const plansQ = useGroupPlans(group?.id);
  const purchase = usePurchasePlan();
  const online = usePurchaseOnline();
  const afterCheckout = useAfterCheckout();
  const pm = useOrgPayMethods(group?.id);
  const plans = (plansQ.data ?? []).filter(p => p.status === 'sale').map(planFromDto);
  const [picked, setPicked] = useState<string>();
  const plan = plans.find(p => p.id === picked) ?? plans.find(p => p.popular) ?? plans[0];
  const payOptions = PAY_OPTIONS.filter(o => pm[o.value]);
  const busy = purchase.isPending || online.isPending;

  // Выгода за сессию — к самому дорогому за сессию плану группы (цены разовой тренировки у группы нет)
  const maxPer = Math.max(0, ...plans.map(p => perSession(p) ?? 0));
  const saveOf = (p: Plan) => {
    const v = perSession(p);
    return v === null || !maxPer ? 0 : Math.round((1 - v / maxPer) * 100);
  };
  const cols = plans.length <= 3 ? plans.length : 2;

  const done = (p: Plan, method: 'cash' | 'transfer') =>
    openSheet({
      'aria-label': 'Заявка отправлена',
      cancelLabel: 'Готово',
      onDismiss: () => router.push(MINI_ROUTES.subs),
      items: [],
      content: (
        <div className={styles.done}>
          <span className={styles.badge}>
            <Icon name="check" size={32} strokeWidth={2.4} />
          </span>
          <Heading as="h2" size="2xl" font="body" className={styles.doneTitle}>
            Заявка отправлена
          </Heading>
          <p className={styles.doneSub}>
            «{p.name}» · {brKop(p.price * 100)}
          </p>
          <p className={styles.doneText}>{DONE_TEXT[method]}</p>
        </div>
      ),
    });

  const payWith = (p: Plan, method: Pay) => {
    if (!group || busy) return;
    if (method === 'erip') {
      router.push(eripPayRoute({ org: group.id, amountKop: p.price * 100, title: p.name, plan: p.id }));
      return;
    }
    if (method === 'card') {
      online.mutate({ orgId: group.id, planId: p.id, method }, { onSuccess: afterCheckout, onError: e => toast(errorText(e), { tone: 'danger' }) });
      return;
    }
    purchase.mutate(
      { orgId: group.id, planId: p.id, method },
      { onSuccess: () => done(p, method), onError: e => toast(errorText(e), { tone: 'danger' }) },
    );
  };

  const buy = () => {
    if (!plan || busy) return;
    if (payOptions.length === 0) return void toast('Организатор пока не включил способы оплаты', { tone: 'danger' });
    // Способ один — выбирать нечего, сразу дальше (решение 26.11.2026)
    if (pm.known && payOptions.length === 1) return payWith(plan, payOptions[0].value);
    const items: ActionSheetItem[] = payOptions.map(o => ({
      label: o.label,
      description: o.description,
      lead: <ToneIcon icon={o.icon} tone={o.tone} size="sm" />,
      onSelect: () => payWith(plan, o.value),
    }));
    openSheet({ title: 'Как оплатите?', sub: `«${plan.name}» · ${brKop(plan.price * 100)}`, items });
  };

  return (
    <MiniPage
      title="Купить абонемент"
      back={MINI_ROUTES.subs}
      floatingFooter={
        plan ? (
          <Button size="lg" fullWidth onClick={buy} disabled={busy}>
            Купить за {brKop(plan.price * 100)}
          </Button>
        ) : undefined
      }
    >
      {plansQ.data && plans.length === 0 ? (
        <Card variant="paper">
          <EmptyState icon="ticket" tone="orange" title="Абонементы не продаются" description="Организатор пока не открыл продажу абонементов в этой группе." />
        </Card>
      ) : plan ? (
        <>
          <p className={styles.lead}>Чем больше сессий — тем дешевле каждая. Сессия списывается при записи и возвращается при отмене.</p>

          <Section title="Абонемент">
            <div role="radiogroup" aria-label="Абонемент" className={[styles.grid, cols === 3 ? styles.cols3 : styles.cols2].join(' ')}>
              {plans.map(p => {
                const on = p.id === plan.id;
                const save = saveOf(p);
                const per = perSession(p);
                return (
                  <Card
                    key={p.id}
                    as="button"
                    type="button"
                    role="radio"
                    aria-checked={on}
                    variant={on ? 'hero' : 'paper'}
                    radius="tile"
                    className={styles.tile}
                    onClick={() => setPicked(p.id)}
                  >
                    <span className={on ? styles.topOn : styles.top}>
                      {save > 0 ? `−${save}%` : validLabel(p.valid)}
                      {p.popular ? ' · хит' : ''}
                    </span>
                    <Numeral size="4xl">{bigNum(p)}</Numeral>
                    <span className={on ? styles.unitOn : styles.unit}>{bigWord(p)}</span>
                    <span className={styles.price}>{brKop(p.price * 100)}</span>
                    <span className={on ? styles.unitOn : styles.unit}>{per !== null ? `по ${br(per)}` : 'все тренировки'}</span>
                  </Card>
                );
              })}
            </div>
          </Section>

          <Card variant="paper" radius="tile" className={styles.terms}>
            {termsOf(plan).map(t => (
              <span key={t.text} className={styles.term}>
                <Icon name={t.icon} size={14} className={styles.termIcon} />
                {t.text}
              </span>
            ))}
          </Card>
        </>
      ) : null}
    </MiniPage>
  );
}
