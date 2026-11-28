'use client';

import { Fragment, useState } from 'react';
import { Button, Card, EmptyState, useConfirm, useToast } from '@volley/design-system';
import { CabinetPage } from '../../_components/CabinetPage/CabinetPage';
import { evDate, plural } from '../../cabinet.data';
import type { PayState, Person, RosterRow } from '../../cabinet.data';
import { errorText, isApiError } from '../../../_lib/api/client';
import { attendanceOf, useAttendance, useEvent, useEventAction, useRoster, type EventAction, type RosterDto } from '../../../_lib/api/events';
import { brKop, initialsOf, toneOf, whenLabel } from '../../../_lib/api/format';
import { useReceivePayment } from '../../../_lib/api/money';
import { useCreditsRequired } from '../../../_components/useCreditsRequired';
import { useCurrentOrgId } from '../../org.store';
import { CABINET_ROUTES } from '../../routes';
import { EventRoster } from '../_components/EventRoster/EventRoster';
import { EventTimeline } from '../_components/EventTimeline/EventTimeline';
import { PaymentSeats } from '../_components/PaymentSeats/PaymentSeats';
import { CoachNoteDialog } from '../_components/CoachNoteDialog/CoachNoteDialog';
import { eventLog } from '../events.data';
import styles from './event.module.css';
import { ListSkeleton, TextSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

const PAY: Record<string, PayState> = { paid: 'paid', subscription: 'subs', pending: 'pending', refunded: 'pending' };

const person = (p: { userId: string; name: string }): Person => ({ id: p.userId, name: p.name, init: initialsOf(p.name), tone: toneOf(p.userId) });

function rosterRows(r: RosterDto | undefined): RosterRow[] {
  return (r?.bookings ?? [])
    .filter(b => b.status !== 'cancelled')
    .map(b => ({ ...person(b), seats: b.seats, pay: PAY[b.payStatus] ?? 'pending', bookingId: b.bookingId, attendance: attendanceOf(b.status) }));
}

const seatsBy = (rows: RosterRow[], pay: PayState) => rows.filter(p => p.pay === pay).reduce((s, p) => s + p.seats, 0);

/** Карточка события: GET /events/:id + /roster. Состав с отметкой «пришёл / не пришёл», лист ожидания, оплаты мест,
 *  «Должны оплатить», журнал; организатор принимает оплату «ждёт оплаты» (деньги получил сам) — запись сразу
 *  попадает в кассу. Посещение и оплату отмечают до, во время и после игры. */
export default function EventPage({ params }: { params: { id: string } }) {
  const toast = useToast();
  const confirm = useConfirm();
  const orgId = useCurrentOrgId();
  const ev = useEvent(params.id);
  const roster = useRoster(params.id);
  const action = useEventAction();
  const creditsRequired = useCreditsRequired();
  const [coachNote, setCoachNote] = useState(false);
  const receive = useReceivePayment(orgId);
  const attendance = useAttendance();

  const back = { href: CABINET_ROUTES.events, label: 'К списку событий' };

  if (ev.error || !ev.data) {
    return (
      <CabinetPage back={back} title="Событие">
        {ev.error ? (
          <Card variant="paper" className={styles.params}>
            <EmptyState
              icon="calendar"
              tone="rose"
              title={isApiError(ev.error, 404) ? 'Событие не найдено' : 'Не удалось загрузить событие'}
              description={isApiError(ev.error, 404) ? 'Возможно, его удалили или оно принадлежит другой организации.' : errorText(ev.error)}
              actions={
                isApiError(ev.error, 404) ? (
                  <Button href={CABINET_ROUTES.events}>К событиям</Button>
                ) : (
                  <Button onClick={() => void ev.refetch()}>Повторить</Button>
                )
              }
            />
          </Card>
        ) : (
          <div className={styles.layout}>
            <ListSkeleton rows={6} label="Загружаем состав" />
            <Card variant="paper" className={styles.params}>
              <TextSkeleton lines={5} label="Загружаем параметры события" />
            </Card>
          </div>
        )}
      </CabinetPage>
    );
  }

  const e = ev.data;
  const d = e.dto;
  const tz = d.timezone;
  const rows = rosterRows(roster.data);
  const waitlist = (roster.data?.waitlist ?? []).map(person);
  const locked = e.past || e.cancelled;

  const run = (a: EventAction, done: string) =>
    action.mutate(
      { id: e.id, action: a },
      { onSuccess: () => toast(done), onError: err => creditsRequired(err) || toast(errorText(err), { tone: 'danger' }) },
    );

  const cancelEvent = async () => {
    const ok = await confirm({
      title: 'Отменить событие?',
      description: 'Все записи будут отменены, игроки получат уведомление, сессии абонементов вернутся. Оплату картой вернём автоматически, а наличные, переводы и ЕРИП останутся у вас — игрокам они засчитаются как оплата следующей тренировки.',
      confirmLabel: 'Отменить событие',
      danger: true,
    });
    if (ok) run('cancel', 'Событие отменено');
  };

  const markAttendance = (row: RosterRow, attended: boolean) =>
    row.bookingId &&
    attendance.mutate(
      { bookingId: row.bookingId, attended, eventId: e.id },
      { onSuccess: () => toast(`${row.name} · ${attended ? 'пришёл' : 'не пришёл'}`), onError: err => toast(errorText(err), { tone: 'danger' }) },
    );
  // Кто должен оплатить: записи без оплаты и абонемента — и пришедшие, и неявки (неявка — игра сыграна)
  const debtors = rows.filter(r => r.pay === 'pending');
  const debtKop = debtors.reduce((s, r) => s + d.priceKop * r.seats, 0);

  const pay = async (row: RosterRow) => {
    if (!row.bookingId) return;
    const amount = brKop(d.priceKop * row.seats);
    const ok = await confirm({
      title: `Принять оплату от ${row.name}?`,
      description: `${amount} наличными за ${row.seats} ${plural(row.seats, ['место', 'места', 'мест'])}. Приход сразу попадёт в кассу.`,
      confirmLabel: 'Деньги получены',
    });
    if (!ok) return;
    receive.mutate(
      { bookingId: row.bookingId, method: 'cash' },
      { onSuccess: () => toast(`Оплата ${amount} принята · в кассе`), onError: err => toast(errorText(err), { tone: 'danger' }) },
    );
  };

  return (
    <CabinetPage
      back={back}
      title={`${e.m} · ${evDate(e)}`}
      sub={`${e.t}–${e.endT} · ${e.venue} · ${brKop(d.priceKop)} · ${e.st}`}
      actions={
        locked ? undefined : (
          <>
            {e.draft ? (
              <Button icon="send" onClick={() => run('publish', 'Событие опубликовано')}>
                Опубликовать
              </Button>
            ) : d.status === 'closed' ? (
              <Button variant="ghost" icon="check" onClick={() => run('reopen', 'Запись открыта')}>
                Открыть запись
              </Button>
            ) : (
              <Button variant="ghost" icon="close" onClick={() => run('close', 'Запись закрыта')}>
                Закрыть запись
              </Button>
            )}
            <Button variant="danger-ghost" onClick={() => void cancelEvent()}>
              Отменить
            </Button>
          </>
        )
      }
    >
      <div className={styles.layout}>
        <EventRoster
          rows={rows}
          headCount={e.joinedCount}
          capacity={e.capacity}
          meter={e.meter}
          perSeat={d.priceKop / 100}
          waitlist={waitlist}
          isPast={locked}
          // Оплату принимают и после игры — часть игроков платит в конце тренировки
          onPay={e.cancelled ? undefined : pay}
          onAttendance={e.cancelled ? undefined : markAttendance}
        />

        <div className={styles.side}>
          <Card variant="paper" className={styles.params}>
            <div className={styles.titleRow}>
              <h2 className={styles.title}>Параметры</h2>
              {!locked ? (
                <Button variant="ghost" size="sm" icon="edit" onClick={() => setCoachNote(true)}>
                  Тренер и заметка
                </Button>
              ) : null}
            </div>
            <dl className={styles.dl}>
              <dt>Тренер</dt>
              <dd>{d.coach?.name ?? 'Без тренера'}</dd>
              {d.note ? (
                <>
                  <dt>Заметка</dt>
                  <dd className={styles.note}>{d.note}</dd>
                </>
              ) : null}
              <dt>Цена за место</dt>
              <dd className={styles.num}>{brKop(d.priceKop)}</dd>
              <dt>Запись закроется</dt>
              <dd>{locked || d.booking === 'closed' ? 'закрыта' : whenLabel(d.bookingClosesAt, tz)}</dd>
              {d.bookingOpensAt && d.booking === 'not_open' && (
                <>
                  <dt>Запись откроется</dt>
                  <dd>{whenLabel(d.bookingOpensAt, tz)}</dd>
                </>
              )}
              <dt>Отмена игроком</dt>
              <dd>{d.cancelCutoffMin ? `до ${whenLabel(d.cancelUntil, tz)}` : 'в любое время'}</dd>
              <dt>Состав</dt>
              <dd>
                {e.capacity} {plural(e.capacity, ['место', 'места', 'мест'])}
                {locked ? '' : ' + лист ожидания'}
              </dd>
              <dt>Мест на игрока</dt>
              <dd>до {d.maxSeatsPerPlayer}</dd>
              {d.cancelReason && (
                <>
                  <dt>Причина отмены</dt>
                  <dd>{d.cancelReason}</dd>
                </>
              )}
            </dl>
          </Card>

          {!e.cancelled && debtors.length ? (
            <Card variant="paper" className={styles.params}>
              <h2 className={styles.title}>
                Должны оплатить · {debtors.length} · <span className={styles.num}>{brKop(debtKop)}</span>
              </h2>
              <dl className={styles.dl}>
                {debtors.map(r => (
                  <Fragment key={r.id}>
                    <dt>
                      {r.name}
                      {r.attendance === 'no_show' ? ' · не пришёл' : ''}
                    </dt>
                    <dd className={styles.num}>{brKop(d.priceKop * r.seats)}</dd>
                  </Fragment>
                ))}
              </dl>
              <p className={styles.hint}>Неявка считается сыгранной игрой — оплата за неё остаётся. Деньги получили — «ждёт оплаты» в составе.</p>
            </Card>
          ) : null}

          <PaymentSeats total={e.joinedCount} paid={seatsBy(rows, 'paid')} subs={seatsBy(rows, 'subs')} pending={seatsBy(rows, 'pending')} />

          {roster.data && roster.data.log.length > 0 && <EventTimeline entries={eventLog(roster.data.log, tz)} />}
        </div>
      </div>
      <CoachNoteDialog open={coachNote} onClose={() => setCoachNote(false)} eventId={e.id} coachId={d.coach?.id ?? null} note={d.note} orgId={orgId} />
    </CabinetPage>
  );
}
