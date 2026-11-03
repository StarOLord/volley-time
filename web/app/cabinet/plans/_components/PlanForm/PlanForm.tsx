'use client';

import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, ChipButton, Divider, Field, Icon, Stepper, Toggle, useToast } from '@volley/design-system';
import { CabinetPage } from '../../../_components/CabinetPage/CabinetPage';
import { byn, plural } from '../../../cabinet.data';
import { CABINET_ROUTES } from '../../../routes';
import { errorText } from '../../../../_lib/api/client';
import { kopOf } from '../../../../_lib/api/format';
import { useSavePlan } from '../../../../_lib/api/money';
import { useCurrentOrgId } from '../../../org.store';
import { perSession, planName, type Plan, type PlanKind } from '../../plans.data';
import styles from './PlanForm.module.css';

const FORM_ID = 'plan-form';

const KINDS: { value: PlanKind; label: string }[] = [
  { value: 'sessions', label: 'Пакет сессий' },
  { value: 'unlimited', label: 'Безлимит на период' },
];

/** Пределы формы. */
const LIMITS = { sessions: { min: 1, max: 50 }, valid: { min: 1, max: 365 } };
/** Срок по умолчанию, когда «несгораемый» выключают. */
const DEFAULT_VALID = 45;

const toNum = (s: string) => (s.trim() === '' ? Number.NaN : Number(s.replace(',', '.').replace(/\s/g, '')));

type Errors = Partial<Record<'valid' | 'price', string>>;

interface PlanFormProps {
  /** Редактирование существующего плана; без него — создание. */
  plan?: Plan;
}

/** Форма плана абонемента (WebPlanCreate): создание и редактирование.
 *  Название не вводится — следует из количества сессий (planName). Превью карточки убрано.
 *  Пакет сессий может быть несгораемым — без срока действия. Валюта — внутри поля цены. */
export function PlanForm({ plan }: PlanFormProps) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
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

  // Безлимит без срока не бывает: несгораемым может быть только пакет сессий.
  const expires = kind === 'unlimited' || !noExpiry;
  const priceNum = toNum(price);
  const validNum = toNum(valid);
  const planSessions = kind === 'sessions' ? sessions : null;
  const per = perSession({ sessions: planSessions, price: priceNum > 0 ? priceNum : 0 });
  const name = planName(kind, planSessions, expires && validNum > 0 ? validNum : null);

  const errors: Errors = {};
  if (expires && (!Number.isInteger(validNum) || validNum < LIMITS.valid.min || validNum > LIMITS.valid.max))
    errors.valid = `Целое число дней от ${LIMITS.valid.min} до ${LIMITS.valid.max}`;
  if (!(priceNum > 0)) errors.price = 'Укажите цену больше нуля';
  const shown: Errors = submitted ? errors : {};

  const cancel = () => {
    if (window.history.length > 1) router.back();
    else router.push(CABINET_ROUTES.plans);
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
    const first = Object.keys(errors)[0];
    if (first) {
      document.getElementById(`${uid}-${first}`)?.focus();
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
          router.push(CABINET_ROUTES.plans);
        },
        onError: err => toast(errorText(err), { tone: 'danger' }),
      },
    );
  };

  return (
    <CabinetPage
      back={{ href: CABINET_ROUTES.plans, label: 'К абонементам' }}
      title={editing ? `План «${plan?.name}»` : 'Новый план абонемента'}
      sub="Тариф, по которому игроки покупают абонементы"
      actions={
        <>
          <Button variant="ghost" size="sm" onClick={cancel}>
            Отмена
          </Button>
          <Button type="submit" form={FORM_ID} size="sm" icon="check" disabled={save.isPending}>
            {editing ? 'Сохранить' : 'Создать план'}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={submit} className={styles.layout}>
        <Card variant="paper" className={styles.main}>
          <h2 className={styles.sectionTitle}>Параметры плана</h2>

          <div className={styles.block}>
            <span id={`${uid}-kind`} className={styles.label}>
              Тип абонемента
            </span>
            <div role="radiogroup" aria-labelledby={`${uid}-kind`} className={styles.modes}>
              {KINDS.map(k => (
                <ChipButton
                  key={k.value}
                  size="md"
                  role="radio"
                  selected={kind === k.value}
                  onClick={() => setKind(k.value)}
                  className={styles.mode}
                >
                  {k.label}
                </ChipButton>
              ))}
            </div>
            <p className={styles.note}>
              <Icon name="ticket" size={14} className={styles.noteIcon} />
              {kind === 'sessions'
                ? 'Списывается 1 сессия при записи на тренировку. Возвращается при отмене.'
                : 'Безлимитный доступ ко всем тренировкам в течение срока действия.'}
            </p>
          </div>

          <div className={styles.grid}>
            {kind === 'sessions' ? (
              <Stepper
                label="Количество сессий"
                unit={plural(sessions, ['сессия', 'сессии', 'сессий'])}
                value={sessions}
                onChange={setSessions}
                min={LIMITS.sessions.min}
                max={LIMITS.sessions.max}
                className={styles.wide}
              />
            ) : null}
            <Field
              id={`${uid}-price`}
              label="Цена"
              inputMode="decimal"
              suffix="BYN"
              value={price}
              onChange={e => setPrice(e.target.value)}
              error={shown.price}
              required
            />
            {expires ? (
              <Field
                id={`${uid}-valid`}
                label="Срок действия, дней"
                inputMode="numeric"
                value={valid}
                onChange={e => setValid(e.target.value)}
                error={shown.valid}
                required
              />
            ) : (
              <Field label="Срок действия" value="Без срока" readOnly />
            )}
          </div>
          {kind === 'sessions' ? (
            <Toggle
              label="Несгораемый"
              description="Сессии не сгорают: абонемент действует, пока не закончатся."
              checked={noExpiry}
              onChange={setNoExpiry}
              className={styles.block}
            />
          ) : null}

          <p className={styles.hint} aria-live="polite">
            Игроки увидят план как <b>«{name}»</b>
            {per ? (
              <>
                {' '}· сессия выходит в <b className={styles.num}>{byn(per)}</b>
              </>
            ) : null}
            .
          </p>

          <Divider className={styles.divider} />
          <span className={styles.label}>Доступность</span>
          <div className={styles.toggles}>
            <Toggle
              label="Сразу в продаже"
              description="Игроки увидят план в Mini App. Иначе — черновик."
              checked={visible}
              onChange={setVisible}
            />
            <Toggle label="Отметить «Популярный»" description="Выделяется бейджем при покупке." checked={popular} onChange={setPopular} />
          </div>
        </Card>
      </form>
    </CabinetPage>
  );
}
