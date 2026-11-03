'use client';

import { useId, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, ChipButton, DatePicker, Divider, Field, Icon, Numeral, Segmented, Select, TextArea, useToast } from '@volley/design-system';
import { CabinetPage } from '../../../../_components/CabinetPage/CabinetPage';
import { CABINET_ROUTES } from '../../../../routes';
import { byn, evDate, type LedgerCategory, type Method } from '../../../../cabinet.data';
import { errorText } from '../../../../../_lib/api/client';
import { useOrgEvents, type ApiEvent } from '../../../../../_lib/api/events';
import { kopOf } from '../../../../../_lib/api/format';
import { useCreateLedgerEntry, useLedgerSummary } from '../../../../../_lib/api/money';
import { useMembers } from '../../../../members/members.api';
import type { Member } from '../../../../members/members.data';
import { useCurrentOrgId } from '../../../../org.store';
import {
  DEFAULT_AMOUNT,
  ENTRY_METHODS,
  EXPENSE_CATS,
  INCOME_CATS,
  parseKind,
  type EntryKind,
} from '../../../ledger.data';
import styles from './LedgerEntryForm.module.css';

const KIND_OPTIONS: { value: EntryKind; label: JSX.Element }[] = [
  { value: 'income', label: <><Icon name="arrowD" size={14} aria-hidden /> Поступление</> },
  { value: 'expense', label: <><Icon name="arrowU" size={14} aria-hidden /> Расход</> },
];

const NONE = 'none';
const playerOptions = (people: Member[]) => [{ value: NONE, label: 'Не привязывать' }, ...people.map(p => ({ value: p.id, label: p.name }))];
const eventOptions = (events: ApiEvent[]) => [
  { value: NONE, label: 'Не привязывать' },
  ...events.map(e => ({ value: e.id, label: `${e.m} · ${e.dnum} ${e.month}`, sub: `${evDate(e)}, ${e.t}` })),
];

/** «15», «15,5», «15.50» → 15.5; пусто или мусор → NaN. */
const parseAmount = (v: string) => (/^\d+([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : NaN);

function amountError(v: string): string | undefined {
  if (!v.trim()) return 'Укажите сумму';
  const n = parseAmount(v);
  if (Number.isNaN(n)) return 'Только число, до двух знаков после запятой: 15 или 15,50';
  if (n <= 0) return 'Сумма должна быть больше нуля';
  if (n > 100000) return 'Слишком большая сумма для одной записи';
  return undefined;
}

/** Сегодня — «2026-10-15» (локальная дата). */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Ручная запись в кассу (POST /orgs/:id/ledger): поступление или расход.
 *  Открывается сразу по «Добавить запись» (по умолчанию — расход, тип переключается вверху формы).
 *  Баланс после записи и кнопки «Отмена» / «Сохранить» — внизу карточки формы. */
export function LedgerEntryForm() {
  const orgId = useCurrentOrgId();
  const people = useMembers(orgId, 'active').data?.items ?? [];
  const events = useOrgEvents(orgId, 'all').data?.items ?? [];
  const balanceKop = useLedgerSummary(orgId).data?.balanceKop ?? 0;
  const create = useCreateLedgerEntry(orgId);
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const ids = useId();

  const [kind, setKind] = useState<EntryKind>(() => parseKind(params.get('kind')));
  const isIncome = kind === 'income';
  const cats = isIncome ? INCOME_CATS : EXPENSE_CATS;

  const [amount, setAmount] = useState(DEFAULT_AMOUNT[kind]);
  const [touched, setTouched] = useState(false);
  const [cat, setCat] = useState<LedgerCategory>(cats[0].value);
  const [method, setMethod] = useState<Method>('cash');
  const [date, setDate] = useState(today);
  const [player, setPlayer] = useState(NONE);
  const [event, setEvent] = useState(NONE);
  const [comment, setComment] = useState('');

  const switchKind = (k: EntryKind) => {
    setKind(k);
    setCat((k === 'income' ? INCOME_CATS : EXPENSE_CATS)[0].value);
    if (!touched) setAmount(DEFAULT_AMOUNT[k]);
    router.replace(`${CABINET_ROUTES.ledgerNew}?kind=${k}`, { scroll: false });
  };

  const error = amountError(amount);
  const value = error ? 0 : parseAmount(amount);
  const after = balanceKop / 100 + (isIncome ? value : -value);

  const save = (e?: FormEvent) => {
    e?.preventDefault();
    setTouched(true);
    if (error || !date || create.isPending) return;
    // Запись за сегодня — текущим временем, за прошлый день — полднем того дня
    const occurredAt = date === today() ? new Date().toISOString() : new Date(`${date}T12:00:00`).toISOString();
    create.mutate(
      {
        kind,
        category: cat,
        amountKop: kopOf(amount),
        method: method === 'cash' || method === 'transfer' ? method : null,
        occurredAt,
        comment: comment.trim(),
        userId: isIncome && player !== NONE ? player : null,
        eventId: isIncome && event !== NONE ? event : null,
      },
      {
        onSuccess: () => {
          toast(isIncome ? `Поступление добавлено · +${byn(value)}` : `Расход добавлен · −${byn(value)}`);
          router.push(CABINET_ROUTES.ledger);
        },
        onError: err => toast(errorText(err), { tone: 'danger' }),
      },
    );
  };

  const formId = `${ids}-form`;
  const catLabel = `${ids}-cat`;
  const methodLabel = `${ids}-method`;

  return (
    <CabinetPage
      title={isIncome ? 'Новое поступление' : 'Новый расход'}
      sub="Ручная запись в кассу организации"
      back={{ href: CABINET_ROUTES.ledger, label: 'Назад в кассу' }}
    >
      <form id={formId} className={styles.form} onSubmit={save} noValidate>
        <Segmented aria-label="Тип записи" options={KIND_OPTIONS} value={kind} onChange={switchKind} className={styles.kind} />

        <Card variant="paper" className={styles.card}>
          <Field
            label="Сумма, BYN"
            prefix={isIncome ? '+' : '−'}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            onBlur={() => setTouched(true)}
            error={touched ? error : undefined}
            required
          />

          <div className={styles.cols}>
            <div>
              <div id={catLabel} className={styles.label}>
                Категория
              </div>
              <div role="radiogroup" aria-labelledby={catLabel} className={styles.chips}>
                {cats.map(c => (
                  <ChipButton key={c.value} role="radio" selected={cat === c.value} onClick={() => setCat(c.value)}>
                    {c.label}
                  </ChipButton>
                ))}
              </div>
            </div>
            <div className={styles.stack}>
              <DatePicker
                label="Дата"
                value={date}
                max={today()}
                onChange={setDate}
                error={touched && !date ? 'Укажите дату' : undefined}
                name="date"
              />
              <div>
                <div id={methodLabel} className={styles.label}>
                  Способ
                </div>
                <div role="radiogroup" aria-labelledby={methodLabel} className={styles.methods}>
                  {ENTRY_METHODS.map(m => (
                    <ChipButton
                      key={m.value}
                      role="radio"
                      size="md"
                      selected={method === m.value}
                      onClick={() => setMethod(m.value)}
                      className={styles.method}
                    >
                      {m.label}
                    </ChipButton>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {isIncome && (
            <div className={styles.cols}>
              <Select label="Игрок (необязательно)" icon="user" options={playerOptions(people)} value={player} onChange={setPlayer} />
              <Select label="Событие (необязательно)" icon="calendar" options={eventOptions(events)} value={event} onChange={setEvent} />
            </div>
          )}

          <TextArea
            label="Комментарий"
            rows={2}
            className={styles.comment}
            value={comment}
            onChange={e => setComment(e.target.value)}
            placeholder={isIncome ? 'Например: доплата за гостя' : 'Например: аренда Школа №24, 2 часа'}
          />

          <Divider className={styles.divider} />

          <div className={styles.footer}>
            <div className={styles.summary} aria-live="polite">
              <span className={styles.summaryLabel}>Баланс кассы после записи</span>
              <Numeral size="md">
                {after >= 0 ? '+' : '−'}
                {byn(Math.abs(after))}
              </Numeral>
            </div>
            <div className={styles.actions}>
              <Button variant="ghost" href={CABINET_ROUTES.ledger}>
                Отмена
              </Button>
              <Button variant="primary" icon="check" type="submit" disabled={create.isPending}>
                Сохранить
              </Button>
            </div>
          </div>
        </Card>
      </form>
    </CabinetPage>
  );
}
