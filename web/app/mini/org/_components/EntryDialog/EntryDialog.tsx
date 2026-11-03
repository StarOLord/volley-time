'use client';

import { useId, useState } from 'react';
import { ChipButton, DatePicker, Dialog, Field, Segmented, toISODay, useToast } from '@volley/design-system';
import { CAT_LABEL, type LedgerCategory, type Method } from '../../../../cabinet/cabinet.data';
import { useCurrentOrgId } from '../../../../cabinet/org.store';
import { ENTRY_METHODS, EXPENSE_CATS, INCOME_CATS, type EntryKind } from '../../../../cabinet/ledger/ledger.data';
import { errorText } from '../../../../_lib/api/client';
import { brKop, kopOf } from '../../../../_lib/api/format';
import { useCreateLedgerEntry } from '../../../../_lib/api/money';
import styles from './EntryDialog.module.css';

/** Окно ручной записи кассы (POST /orgs/:id/ledger) — поля «Новой записи» кабинета: сумма, категория,
 *  способ (наличные / перевод), дата (не позже сегодня), комментарий. Открывается из «Кассы» и с «Обзора». */
export function EntryDialog({ kind, onClose }: { kind: EntryKind | null; onClose: () => void }) {
  const toast = useToast();
  const uid = useId();
  const create = useCreateLedgerEntry(useCurrentOrgId());
  const cats = kind === 'income' ? INCOME_CATS : EXPENSE_CATS;
  const today = toISODay(new Date());
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState<LedgerCategory | null>(null);
  const [method, setMethod] = useState<Method>('cash');
  const [date, setDate] = useState(today);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const kop = kopOf(amount);
  const error = !(kop > 0) ? 'Укажите сумму больше нуля' : undefined;
  const category = cat ?? cats[0].value;

  const reset = () => {
    setAmount('');
    setCat(null);
    setMethod('cash');
    setDate(toISODay(new Date()));
    setComment('');
    setSubmitted(false);
  };

  const save = () => {
    setSubmitted(true);
    if (error || !kind || !date || create.isPending) return false;
    // Запись за сегодня — текущим временем, за прошлый день — полднем того дня (как в кабинете)
    const occurredAt = date === today ? new Date().toISOString() : new Date(`${date}T12:00:00`).toISOString();
    create.mutate(
      { kind, category, amountKop: kop, method: method === 'cash' || method === 'transfer' ? method : null, occurredAt, comment: comment.trim() },
      {
        onSuccess: () => {
          toast(`${kind === 'income' ? 'Поступление' : 'Расход'} добавлен · ${CAT_LABEL[category]} · ${brKop(kop)}`);
          reset();
          onClose();
        },
        onError: e => toast(errorText(e), { tone: 'danger' }),
      },
    );
    return false;
  };

  return (
    <Dialog open={!!kind} onClose={onClose} title={kind === 'income' ? 'Поступление' : 'Расход'} confirmLabel="Сохранить" onConfirm={save}>
      <div className={styles.dialog}>
        <Field id={`${uid}-amount`} label="Сумма" inputMode="decimal" suffix="BYN" value={amount} onChange={e => setAmount(e.target.value)} error={submitted ? error : undefined} required />
        <div role="radiogroup" aria-label="Категория" className={styles.cats}>
          {cats.map(c => (
            <ChipButton key={c.value} role="radio" selected={category === c.value} onClick={() => setCat(c.value)}>
              {c.label}
            </ChipButton>
          ))}
        </div>
        <Segmented aria-label="Способ" fullWidth options={ENTRY_METHODS} value={method} onChange={setMethod} />
        <DatePicker label="Дата" value={date} onChange={setDate} max={today} error={submitted && !date ? 'Укажите дату' : undefined} />
        <Field label="Комментарий — необязательно" value={comment} onChange={e => setComment(e.target.value)} maxLength={200} />
      </div>
    </Dialog>
  );
}
