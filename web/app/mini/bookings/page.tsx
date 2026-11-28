'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Chip, DateBadge, EmptyState, List, ListRow, Segmented, useConfirm, useToast } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { brKop, dowUpper, monthGen, zoned } from '../../_lib/api/format';
import { useCancelBooking, useLeaveWaitlist, useMyBookings, type MyBooking } from '../../_lib/api/player';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { Section } from '../_components/Section/Section';
import { dowLabel, seatsWord } from '../mini.data';
import { MINI_ROUTES, eventRoute } from '../routes';
import styles from './Bookings.module.css';
import { ListSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

const PAY_CHIP: Record<MyBooking['payStatus'], JSX.Element> = {
  subscription: <Chip tone="state">абонемент</Chip>,
  pending: <Chip tone="amber">ждёт оплаты</Chip>,
  paid: <Chip tone="grass">оплачено</Chip>,
  refunded: <Chip>возврат</Chip>,
};

const STATE: Record<MyBooking['status'], string> = { active: 'записан', attended: 'пришёл', no_show: 'не пришёл', cancelled: 'отменил' };

/** Дата события в часовом поясе группы: плашка и подпись. */
function when(iso: string, tz: string) {
  const z = zoned(iso, tz);
  const dow = dowUpper(z.weekday);
  return { dow, day: z.day, time: z.time, label: `${dowLabel(dow)} ${z.day} ${monthGen(z.month)}`, short: `${z.day} ${monthGen(z.month)}` };
}

/** Мои записи (GET /me/bookings): предстоящие во всех группах с оплатой и отменой, лист ожидания, прошедшие. */
export default function BookingsPage() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [seg, setSeg] = useState<'up' | 'past'>('up');
  const upQ = useMyBookings('upcoming');
  const pastQ = useMyBookings('past');
  const cancelBooking = useCancelBooking();
  const leave = useLeaveWaitlist();

  const up = upQ.data?.bookings ?? [];
  const wait = upQ.data?.waitlist ?? [];
  const past = pastQ.data?.bookings ?? [];
  const fail = (e: unknown) => toast(errorText(e), { tone: 'danger' });

  const cancel = async (b: MyBooking) => {
    const w = when(b.event.startsAt, b.org.timezone);
    const ok = await confirm({
      title: 'Отменить запись?',
      description: `${b.event.title} · ${w.label}. Место уйдёт первому из листа ожидания.`,
      confirmLabel: 'Отменить запись',
      cancelLabel: 'Оставить',
      danger: true,
    });
    if (!ok) return;
    cancelBooking.mutate({ bookingId: b.id, eventId: b.eventId }, { onSuccess: () => toast('Запись отменена'), onError: fail });
  };

  const error = upQ.error && !upQ.data ? upQ.error : null;

  return (
    <MiniPage title="Мои записи" sub="Все группы" back={MINI_ROUTES.profile} tabs="player">
      <Segmented
        aria-label="Записи"
        fullWidth
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'up', label: 'Предстоящие', count: upQ.data ? up.length + wait.length : undefined },
          { value: 'past', label: 'Прошедшие', count: pastQ.data ? past.length : undefined },
        ]}
      />

      {error ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="calendar" tone="rose" title="Не удалось загрузить записи" description={errorText(error)} actions={<Button size="sm" onClick={() => void upQ.refetch()}>Повторить</Button>} />
        </Card>
      ) : seg === 'up' ? (
        !upQ.data ? (
          <ListSkeleton lead="badge" rows={3} label="Загружаем записи" />
        ) : up.length + wait.length === 0 ? (
          <Card variant="paper" className={styles.empty}>
            <EmptyState size="sm" icon="calendar" title="Записей нет" description="Запишитесь на тренировку на главной — она появится здесь." />
          </Card>
        ) : (
          <>
            <div className={styles.cards}>
              {up.map(b => {
                const w = when(b.event.startsAt, b.org.timezone);
                const canCancel = new Date(b.event.cancelUntil).getTime() > Date.now();
                return (
                  <Card key={b.id} variant="paper" className={styles.card}>
                    <ListRow
                      lead={<DateBadge dow={w.dow} day={w.day} label={w.label} />}
                      title={b.event.title}
                      sub={`${w.time} · ${b.event.venue?.name ?? b.org.name}`}
                      chevron
                      onClick={() => router.push(eventRoute(b.eventId, 'bookings'))}
                    />
                    <div className={styles.chips}>
                      {PAY_CHIP[b.payStatus]}
                      {b.seats > 1 ? <Chip tone="flame">{b.seats} {seatsWord(b.seats)}</Chip> : null}
                      {b.event.status === 'cancelled' ? <Chip tone="rose">событие отменено</Chip> : b.event.status === 'closed' ? <Chip tone="state">Запись закрыта</Chip> : null}
                    </div>
                    <div className={styles.actions}>
                      {b.payStatus === 'pending' ? (
                        <Button size="sm" onClick={() => router.push(eventRoute(b.eventId, 'bookings'))} className={styles.action}>
                          Оплатить {brKop(b.amountKop)}
                        </Button>
                      ) : null}
                      {canCancel ? (
                        <Button size="sm" variant="ghost" onClick={() => void cancel(b)} className={styles.action}>
                          Отменить
                        </Button>
                      ) : null}
                    </div>
                  </Card>
                );
              })}
            </div>

            {wait.length ? (
              <Section title="В листе ожидания">
                <List>
                  {wait.map(x => {
                    const w = when(x.event.startsAt, x.org.timezone);
                    return (
                      <ListRow
                        key={x.id}
                        lead={<DateBadge dow={w.dow} day={w.day} label={w.label} />}
                        title={x.event.title}
                        sub={x.status === 'offered' ? 'Освободилось место — подтвердите' : `Вы ${x.ahead + 1}-й в очереди · уведомим`}
                        onClick={() => router.push(eventRoute(x.eventId, 'bookings'))}
                        meta={
                          x.status === 'offered' ? (
                            <Button size="sm" onClick={() => router.push(eventRoute(x.eventId, 'bookings'))}>
                              Хочу войти
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => leave.mutate({ entryId: x.id, eventId: x.eventId }, { onSuccess: () => toast('Вы вышли из листа ожидания'), onError: fail })}
                            >
                              Выйти
                            </Button>
                          )
                        }
                      />
                    );
                  })}
                </List>
              </Section>
            ) : null}
          </>
        )
      ) : !pastQ.data ? (
        <ListSkeleton lead="badge" rows={3} label="Загружаем прошедшие" />
      ) : past.length === 0 ? (
        <Card variant="paper" className={styles.empty}>
          <EmptyState size="sm" icon="clock" title="Прошедших тренировок нет" />
        </Card>
      ) : (
        <List className={styles.past}>
          {past.map(b => (
            <ListRow
              key={b.id}
              lead={<span className={styles.date}>{when(b.event.startsAt, b.org.timezone).short}</span>}
              title={b.event.title}
              sub={<span className={b.status === 'cancelled' ? styles.cancelled : undefined}>{STATE[b.status]}</span>}
              meta={<span className={styles.num}>{b.payStatus === 'subscription' ? `−${b.seats} сесс.` : b.payStatus === 'refunded' ? 'возврат' : brKop(b.amountKop)}</span>}
            />
          ))}
        </List>
      )}
    </MiniPage>
  );
}
