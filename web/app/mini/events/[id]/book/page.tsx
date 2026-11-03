'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Button, Caption, Card, EmptyState, Icon, List, ListRow, Meter, Numeral, Stepper, useConfirm, useToast, type IconName } from '@volley/design-system';
import { errorText, isApiError } from '../../../../_lib/api/client';
import { useEvent } from '../../../../_lib/api/events';
import { brKop } from '../../../../_lib/api/format';
import { useBook, useJoinWaitlist, useMySubs } from '../../../../_lib/api/player';
import { Hint } from '../../../_components/Hint/Hint';
import { MiniPage } from '../../../_components/MiniPage/MiniPage';
import { useUnpaidGuard } from '../../../_lib/unpaid';
import { Section } from '../../../_components/Section/Section';
import { dateLabel, isFull, plural, seatsWord, sessionsLeftWord, timeRange } from '../../../mini.data';
import { MINI_ROUTES, eventRoute } from '../../../routes';
import styles from './Book.module.css';

const WAITLIST_STEPS: [IconName, string, string][] = [
  ['users', 'Вы встанете в очередь', 'Как только кто-то отменит запись, место предложат первому в очереди.'],
  ['bell', 'Придёт уведомление', 'Бот напишет в Telegram, когда место освободится.'],
  ['clock', 'Подтвердить за 30 минут', 'Не успеете — место уйдёт следующему в очереди.'],
  ['wallet', 'Оплата — потом', 'Сейчас ничего не списываем: оплатите, когда получите место.'],
];

/** Запись на событие: только сколько мест (до maxSeatsPerPlayer) и «Записаться» — способ оплаты выбирают потом,
 *  в событии («Оплатить тренировку»; решение продукта 22.10.2026). Абонемент списывается сам.
 *  POST /events/:id/bookings; 409 full — предложение встать в лист ожидания (POST /events/:id/waitlist). */
export default function BookPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const unpaidGuard = useUnpaidGuard();
  const q = useEvent(id);
  const subs = useMySubs(q.data?.dto.orgId).data ?? [];
  const book = useBook();
  const join = useJoinWaitlist();
  const [seats, setSeats] = useState(1);

  if (q.error || !q.data) {
    return (
      <MiniPage title="Запись" back={MINI_ROUTES.home}>
        {q.error ? (
          <Card variant="paper" className={styles.summary}>
            <EmptyState icon="calendar" title="Событие не найдено" description={isApiError(q.error, 404) ? 'Возможно, его отменили. Расписание — на главной.' : errorText(q.error)} />
          </Card>
        ) : null}
      </MiniPage>
    );
  }

  const e = q.data;
  const d = e.dto;
  const waitlist = isFull(e);
  const total = d.priceKop * seats;
  const busy = book.isPending || join.isPending;
  /* Абонемент группы: пакет покрывает запись, если сессий хватает на все места; безлимит — только одно место */
  const sub = subs.find(s => s.orgId === d.orgId && (s.state === 'active' || s.state === 'expiring'));
  const subCovers = !!sub && (sub.kind === 'unlimited' ? seats === 1 : (sub.sessionsLeft ?? 0) >= seats);
  const seatTxt = seats > 1 ? ` · ${seats} ${seatsWord(seats)}` : '';

  const toWaitlist = (n: number) =>
    join.mutate(
      { eventId: e.id, seats: n },
      {
        onSuccess: r => {
          toast(`В листе ожидания${n > 1 ? ` · ${n} ${seatsWord(n)}` : ''} · вы ${r.ahead + 1}-й`);
          router.push(eventRoute(e.id));
        },
        onError: async err => {
          if (!(await unpaidGuard(err))) toast(errorText(err), { tone: 'danger' });
        },
      },
    );

  const submit = () => {
    if (busy) return;
    if (waitlist) return toWaitlist(seats);
    book.mutate(
      { eventId: e.id, seats },
      {
        onSuccess: r => {
          toast(r.payStatus === 'subscription' ? `Вы записаны${seatTxt} · списано с абонемента` : `Вы записаны${seatTxt}`);
          router.push(eventRoute(e.id));
        },
        onError: async err => {
          if (await unpaidGuard(err)) return;
          const det = isApiError(err) ? (err.details as { available?: number; waitlist?: boolean } | undefined) : undefined;
          if (isApiError(err, 409) && err.code === 'full' && det?.waitlist) {
            const ok = await confirm({
              title: 'Мест не хватило',
              description: `${errorText(err)}. Встать в лист ожидания на ${seats} ${seatsWord(seats)}? Оплата — только если получите место.`,
              confirmLabel: 'В лист ожидания',
              cancelLabel: 'Не нужно',
            });
            if (ok) toWaitlist(seats);
            return;
          }
          toast(errorText(err), { tone: 'danger' });
        },
      },
    );
  };


  const cta = waitlist
    ? seats > 1
      ? `В лист ожидания · ${seats} ${seatsWord(seats)}`
      : 'Встать в лист ожидания'
    : `Записаться${seatTxt} · ${subCovers ? 'абонемент' : brKop(total)}`;

  return (
    <MiniPage
      title={waitlist ? 'Лист ожидания' : 'Запись'}
      sub={`${e.m} · ${dateLabel(e)}`}
      back={eventRoute(e.id)}
      footer={
        <Button size="lg" fullWidth onClick={submit} disabled={busy || d.booking !== 'open'}>
          {d.booking === 'open' ? cta : 'Запись закрыта'}
        </Button>
      }
    >
      <Card variant="paper" className={styles.summary}>
        <div className={styles.summaryTop}>
          <div className={styles.summaryText}>
            <span className={styles.title}>{e.m}</span>
            <span className={styles.sub}>
              {e.venue} · {timeRange(e)}
            </span>
          </div>
          <div className={styles.price}>
            <Numeral as="div" size="xl">
              {brKop(d.priceKop)}
            </Numeral>
            <Caption tone="mute">{waitlist ? 'если получите место' : 'цена места'}</Caption>
          </div>
        </div>
        <div className={styles.seats}>
          <Meter value={e.meter} tone="capacity" label="Занято мест" className={styles.meter} />
          <span className={styles.count}>{e.main}</span>
        </div>
      </Card>

      <Section title={waitlist ? 'Сколько мест резервируете' : 'Сколько мест'}>
        <Card variant="paper" className={styles.seatsCard}>
          <Stepper
            label={
              <span className={styles.stepLabel}>
                <span className={styles.stepTitle}>{seats === 1 ? 'Только я' : `Я и ещё ${seats - 1}`}</span>
                <span className={styles.stepHint}>
                  Можно занять до {d.maxSeatsPerPlayer} {seatsWord(d.maxSeatsPerPlayer)}
                </span>
              </span>
            }
            aria-label="Сколько мест"
            value={seats}
            onChange={setSeats}
            min={1}
            max={Math.max(1, d.maxSeatsPerPlayer)}
          />
          {seats > 1 && !waitlist ? (
            <div className={styles.total}>
              <span>За все места</span>
              <span className={styles.totalValue}>{subCovers ? `−${seats} сесс.` : brKop(total)}</span>
            </div>
          ) : null}
        </Card>
      </Section>

      {waitlist ? (
        <Section title="Как это работает">
          <List>
            {WAITLIST_STEPS.map(([icon, title, sub]) => (
              <ListRow key={title} lead={<Icon name={icon} size={16} className={styles.stepIcon} />} title={title} sub={sub} />
            ))}
          </List>
        </Section>
      ) : subCovers && sub ? (
        <Section title="Оплата">
          <Hint icon="ticket" tone="warm" className={styles.hint}>
            {sub.kind === 'unlimited'
              ? `Запись по безлимиту «${sub.name}» — платить не нужно.`
              : `Спишем ${seats} ${plural(seats, ['сессию', 'сессии', 'сессий'])} с «${sub.name}» — осталось ${sub.sessionsLeft}. При отмене сессии вернутся.`}
          </Hint>
        </Section>
      ) : sub ? (
        <Section title="Оплата">
          <Hint icon="ticket" tone="warm" className={styles.hint}>
            {sub.kind === 'unlimited'
              ? 'Безлимит покрывает запись только на одно место — за несколько мест оплата деньгами.'
              : `На абонементе осталось ${sub.sessionsLeft} ${sessionsLeftWord(sub.sessionsLeft ?? 0)} — на ${seats} ${seatsWord(seats)} не хватит, оплата деньгами.`}
          </Hint>
        </Section>
      ) : null}
    </MiniPage>
  );
}
