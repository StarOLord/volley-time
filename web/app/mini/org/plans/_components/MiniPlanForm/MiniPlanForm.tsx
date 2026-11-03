'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, ChipButton, Field, Stepper, Toggle, useToast } from '@volley/design-system';
import { useCurrentOrgId } from '../../../../../cabinet/org.store';
import { perSession, planName, type Plan, type PlanKind } from '../../../../../cabinet/plans/plans.data';
import { errorText } from '../../../../../_lib/api/client';
import { kopOf } from '../../../../../_lib/api/format';
import { useSavePlan } from '../../../../../_lib/api/money';
import { MiniPage } from '../../../../_components/MiniPage/MiniPage';
import { Section } from '../../../../_components/Section/Section';
import { byn, plural } from '../../../../mini.data';
import { MINI_ROUTES } from '../../../../routes';
import styles from './MiniPlanForm.module.css';

const KINDS: { value: PlanKind; label: string }[] = [
  { value: 'sessions', label: 'Пакет сессий' },
  { value: 'unlimited', label: 'Безлимит' },
];

/** Пределы формы — как у формы кабинета. */
const LIMITS = { sessions: { min: 1, max: 50 }, valid: { min: 1, max: 365 } };
const DEFAULT_VALID = 45;

const toNum = (s: string) => (s.trim() === '' ? Number.NaN : Number(s.replace(',', '.').replace(/\s/g, '')));

/** План абонемента в Mini App (POST / PATCH /orgs/:id/plans) — поля и правила формы кабинета:
 *  тип, сессии, цена, срок (пакет может быть несгораемым), «сразу в продаже», «популярный».
 *  Название не вводится — следует из параметров (planName). */
export function MiniPlanForm({ plan }: { plan?: Plan }) {
  const router = useRouter();
  const toast = useToast();
  const editing = Boolean(plan);
  const [kind, setKind] = useState<PlanKind>(plan?.kind ?? 'sessions');
  const [sessions, setSessions] = useState(plan?.sessions ?? 8);
  const [price, setPrice] = useState(String(plan?.price ?? 110));
  const [noExpiry, setNoExpiry] = useState(plan ? plan.valid === null : false);
  const [valid, setValid] = useState(String(plan?.valid ?? DEFAULT_VALID));
  const [visible, setVisible] = useState(plan ? plan.status !== 'draft' : true);
  const [popular, setPopular] = useState(plan?.popular ?? false);
  const [submitted, setSubmitted] = useState(false);
  const save = useSavePlan(useCurrentOrgId());

  // Безлимит без срока не бывает: несгораемым может быть только пакет сессий
  const expires = kind === 'unlimited' || !noExpiry;
  const priceNum = toNum(price);
  const validNum = toNum(valid);
  const planSessions = kind === 'sessions' ? sessions : null;
  const per = perSession({ sessions: planSessions, price: priceNum > 0 ? priceNum : 0 });
  const name = planName(kind, planSessions, expires && validNum > 0 ? validNum : null);

  const errors: Partial<Record<'valid' | 'price', string>> = {};
  if (expires && (!Number.isInteger(validNum) || validNum < LIMITS.valid.min || validNum > LIMITS.valid.max))
    errors.valid = `Целое число дней от ${LIMITS.valid.min} до ${LIMITS.valid.max}`;
  if (!(priceNum > 0)) errors.price = 'Укажите цену больше нуля';
  const shown = submitted ? errors : {};

  const submit = () => {
    setSubmitted(true);
    if (Object.keys(errors).length) {
      toast('Проверьте поля формы', { tone: 'danger' });
      return;
    }
    if (save.isPending) return;
    save.mutate(
      {
        id: plan?.id,
        kind,
        sessions: planSessions,
        priceKop: kopOf(price),
        validDays: expires ? validNum : null,
        // Скрытый план при правке остаётся скрытым; «видимый» — в продаже, иначе черновик
        status: visible ? (plan?.status === 'hidden' ? 'hidden' : 'sale') : 'draft',
        popular,
      },
      {
        onSuccess: p => {
          toast(editing ? `План «${p.name}» сохранён` : visible ? `План «${p.name}» создан` : `План «${p.name}» сохранён черновиком`);
          router.push(MINI_ROUTES.orgPlans);
        },
        onError: err => toast(errorText(err), { tone: 'danger' }),
      },
    );
  };

  return (
    <MiniPage
      title={editing ? `План «${plan?.name}»` : 'Новый план'}
      sub="Тариф, по которому игроки покупают абонемент"
      back={MINI_ROUTES.orgPlans}
      footer={
        <Button size="lg" fullWidth onClick={submit} disabled={save.isPending}>
          {editing ? 'Сохранить' : 'Создать план'}
        </Button>
      }
    >
      <div role="radiogroup" aria-label="Тип абонемента" className={styles.kinds}>
        {KINDS.map(k => (
          <ChipButton key={k.value} size="md" role="radio" selected={kind === k.value} onClick={() => setKind(k.value)}>
            {k.label}
          </ChipButton>
        ))}
      </div>
      <p className={styles.note}>
        {kind === 'sessions'
          ? 'Списывается 1 сессия при записи на тренировку. Возвращается при отмене.'
          : 'Безлимитный доступ ко всем тренировкам в течение срока действия.'}
      </p>

      <div className={styles.form}>
        {kind === 'sessions' ? (
          <Card variant="paper" className={styles.card}>
            <Stepper
              label="Количество сессий"
              aria-label="Количество сессий"
              unit={plural(sessions, ['сессия', 'сессии', 'сессий'])}
              value={sessions}
              onChange={setSessions}
              min={LIMITS.sessions.min}
              max={LIMITS.sessions.max}
            />
          </Card>
        ) : null}
        <Field label="Цена" inputMode="decimal" suffix="BYN" value={price} onChange={e => setPrice(e.target.value)} error={shown.price} required />
        {expires ? (
          <Field label="Срок действия, дней" inputMode="numeric" value={valid} onChange={e => setValid(e.target.value)} error={shown.valid} required />
        ) : (
          <Field label="Срок действия" value="Без срока" readOnly />
        )}
        {kind === 'sessions' ? (
          <Toggle label="Несгораемый" description="Сессии не сгорают: абонемент действует, пока не закончатся." checked={noExpiry} onChange={setNoExpiry} />
        ) : null}
        <p className={styles.note} aria-live="polite">
          Игроки увидят план как <b>«{name}»</b>
          {per ? <> · сессия выходит в <b>{byn(per)}</b></> : null}.
        </p>
      </div>

      <Section title="Доступность">
        <div className={styles.toggles}>
          <Toggle label="Сразу в продаже" description="Игроки увидят план в Mini App. Иначе — черновик." checked={visible} onChange={setVisible} />
          <Toggle label="Отметить «Популярный»" description="Выделяется бейджем при покупке." checked={popular} onChange={setPopular} />
        </div>
      </Section>
    </MiniPage>
  );
}
