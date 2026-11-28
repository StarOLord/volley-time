'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Heading, Icon, Stepper, useActionSheet, useConfirm, useToast } from '@volley/design-system';
import { errorText, isApiError } from '../../../../../_lib/api/client';
import { brKop } from '../../../../../_lib/api/format';
import { useBook, useJoinWaitlist, useMySubs } from '../../../../../_lib/api/player';
import type { ApiEvent } from '../../../../../_lib/api/events';
import { usePayFlow } from '../../../../_lib/pay';
import { useUnpaidGuard } from '../../../../_lib/unpaid';
import { dateLabel, seatsWord, sessionsLeftWord, timeRange } from '../../../../mini.data';
import { MINI_ROUTES } from '../../../../routes';
import styles from './BookFlow.module.css';

type Sub = { kind: string; sessionsLeft: number | null; sessionsTotal?: number | null; state: string; orgId: string };

/** Чем платится запись на n мест: бесплатно, абонементом (пакет — если сессий хватает, безлимит — одно место) или деньгами. */
export function bookingPrice(e: ApiEvent, sub: Sub | undefined, n: number) {
  const free = e.dto.priceKop <= 0;
  const covers = !free && !!sub && (sub.kind === 'unlimited' ? n === 1 : (sub.sessionsLeft ?? 0) >= n);
  const label = free ? 'бесплатно' : covers ? (sub!.kind === 'unlimited' ? 'по абонементу' : `${n} ${sessionsLeftWord(n)} абонемента`) : brKop(e.dto.priceKop * n);
  return { free, covers, label };
}

/** Активный абонемент игрока в группе события. */
export function useEventSub(e: ApiEvent | undefined) {
  const subs = useMySubs(e?.dto.orgId).data ?? [];
  return subs.find(s => s.orgId === e?.dto.orgId && (s.state === 'active' || s.state === 'expiring')) as Sub | undefined;
}

/** Запись без отдельного экрана (решение 25.11.2026): «Записаться» на экране события →
 *  в группе можно приводить игроков (maxSeatsPerPlayer > 1) — шторка «сколько мест», иначе запись сразу →
 *  шторка «Вы записаны»: итог, «Оплатить сейчас» (если нужно платить), «Оплачу позже» / «Готово» — на главную.
 *  Мест нет — лист ожидания: та же шторка мест (если можно несколько) и тост. */
export function useBookFlow(e: ApiEvent | undefined) {
  const openSheet = useActionSheet();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const unpaidGuard = useUnpaidGuard();
  const book = useBook();
  const join = useJoinWaitlist();
  const payFlow = usePayFlow(e?.dto.orgId);
  const sub = useEventSub(e);

  if (!e) return { start: () => undefined, busy: false };
  const d = e.dto;
  const waitlist = d.seatsFree <= 0;
  const many = d.maxSeatsPerPlayer > 1;
  const summary = `${dateLabel(e)} · ${timeRange(e)}${d.venue?.name ? ` · ${d.venue.name}` : ''}`;
  const title = `${e.m} · ${dateLabel(e)}`;

  const toWaitlist = (n: number) =>
    join.mutate(
      { eventId: e.id, seats: n },
      {
        onSuccess: r => toast(`В листе ожидания${n > 1 ? ` · ${n} ${seatsWord(n)}` : ''} · вы ${r.ahead + 1}-й`),
        onError: async err => {
          if (!(await unpaidGuard(err))) toast(errorText(err), { tone: 'danger' });
        },
      },
    );

  const done = (r: { id: string; seats: number; payStatus: string; amountKop: number }) => {
    const owes = r.payStatus === 'pending' && r.amountKop > 0;
    const payLine =
      r.payStatus === 'subscription'
        ? `Списано ${r.seats} ${sessionsLeftWord(r.seats)} с абонемента`
        : owes
          ? `${brKop(r.amountKop)} — оплатить до игры или после`
          : 'Оплата не нужна';
    openSheet({
      'aria-label': 'Вы записаны',
      cancelLabel: owes ? 'Оплачу позже' : 'Готово',
      // «Оплачу позже» / «Готово» / подложка — на главную; «Оплатить сейчас» — оплата, остаёмся в событии
      onDismiss: () => router.push(MINI_ROUTES.home),
      content: close => (
        <div className={styles.done}>
          <span className={styles.badge}>
            <Icon name="check" size={32} strokeWidth={2.4} />
          </span>
          <Heading as="h2" size="2xl" font="body" className={styles.doneTitle}>
            Вы записаны!
          </Heading>
          <p className={styles.doneSub}>
            {summary}
            {r.seats > 1 ? ` · ${r.seats} ${seatsWord(r.seats)}` : ''}
          </p>
          <div className={styles.doneList}>
            <span className={styles.doneRow}>
              <Icon name="wallet" size={16} className={styles.doneIcon} />
              {payLine}
            </span>
            <span className={styles.doneRow}>
              <Icon name="bell" size={16} className={styles.doneIcon} />
              Напомним в Telegram перед игрой
            </span>
          </div>
          {owes ? (
            <Button
              size="lg"
              fullWidth
              onClick={() => {
                close();
                payFlow({ bookingId: r.id, eventId: e.id, dueKop: r.amountKop, title, creditKop: e.dto.myCreditKop });
              }}
            >
              Оплатить сейчас · {brKop(r.amountKop)}
            </Button>
          ) : null}
        </div>
      ),
      items: [],
    });
  };

  const submit = (n: number) => {
    if (waitlist) return toWaitlist(n);
    book.mutate(
      { eventId: e.id, seats: n },
      {
        onSuccess: done,
        onError: async err => {
          if (await unpaidGuard(err)) return;
          const det = isApiError(err) ? (err.details as { waitlist?: boolean } | undefined) : undefined;
          if (isApiError(err, 409) && err.code === 'full' && det?.waitlist) {
            const ok = await confirm({
              title: 'Мест не хватило',
              description: `${errorText(err)}. Встать в лист ожидания на ${n} ${seatsWord(n)}? Оплата — только если получите место.`,
              confirmLabel: 'В лист ожидания',
              cancelLabel: 'Не нужно',
            });
            if (ok) toWaitlist(n);
            return;
          }
          toast(errorText(err), { tone: 'danger' });
        },
      },
    );
  };

  const start = () => {
    if (book.isPending || join.isPending) return;
    if (!many) return submit(1);
    openSheet({
      title: waitlist ? 'Лист ожидания' : 'Запись на тренировку',
      sub: summary,
      content: close => (
        <SeatsSheet
          event={e}
          sub={sub}
          waitlist={waitlist}
          onSubmit={n => {
            close();
            submit(n);
          }}
        />
      ),
      items: [],
    });
  };

  return { start, busy: book.isPending || join.isPending };
}

/** Шторка «сколько мест»: «Только я / Я и ещё N», сумма и кнопка записи. */
function SeatsSheet({ event: e, sub, waitlist, onSubmit }: { event: ApiEvent; sub: Sub | undefined; waitlist: boolean; onSubmit: (n: number) => void }) {
  const [seats, setSeats] = useState(1);
  const max = Math.max(1, e.dto.maxSeatsPerPlayer);
  const price = bookingPrice(e, sub, seats);
  const notEnough = !!sub && !price.free && !price.covers;
  return (
    <div className={styles.seats}>
      <Card variant="tone" className={styles.stepCard}>
        <Stepper
          label={
            <span className={styles.stepLabel}>
              <span className={styles.stepTitle}>{seats === 1 ? 'Только я' : `Я и ещё ${seats - 1}`}</span>
              <span className={styles.stepHint}>
                Можно занять до {max} {seatsWord(max)}
              </span>
            </span>
          }
          aria-label="Сколько мест"
          value={seats}
          onChange={setSeats}
          min={1}
          max={max}
        />
      </Card>
      {waitlist ? (
        <p className={styles.note}>Мест нет: встанете в очередь, бот напишет, когда место освободится. Оплата — только если получите место.</p>
      ) : (
        <>
          <div className={styles.total}>
            <span>{seats > 1 ? `За ${seats} ${seatsWord(seats)}` : 'К оплате'}</span>
            <span className={styles.totalValue}>{price.label}</span>
          </div>
          {notEnough ? (
            <p className={styles.note}>
              {sub!.kind === 'unlimited'
                ? 'Безлимит покрывает только одно место — за несколько мест оплата деньгами.'
                : `На абонементе ${sub!.sessionsLeft} ${sessionsLeftWord(sub!.sessionsLeft ?? 0)} — на ${seats} ${seatsWord(seats)} не хватит, оплата деньгами.`}
            </p>
          ) : null}
        </>
      )}
      <Button size="lg" fullWidth onClick={() => onSubmit(seats)}>
        {waitlist
          ? `Встать в лист ожидания${seats > 1 ? ` · ${seats} ${seatsWord(seats)}` : ''}`
          : `Записаться${seats > 1 ? ` · ${seats} ${seatsWord(seats)}` : ''} · ${price.label}`}
      </Button>
    </div>
  );
}
