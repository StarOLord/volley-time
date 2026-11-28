'use client';

import { useState } from 'react';
import { ReceiptDialog, type ReceiptPayment } from '../../../../_components/ReceiptDialog/ReceiptDialog';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Avatar, Button, Caption, Card, Chip, EmptyState, Icon, IconButton, List, ListRow, Segmented, Stat, useActionSheet, useConfirm, useToast, type ActionSheetEntry } from '@volley/design-system';
import type { PayState, RosterRow } from '../../../../cabinet/cabinet.data';
import { useCurrentOrgId } from '../../../../cabinet/org.store';
import { errorText, isApiError } from '../../../../_lib/api/client';
import { attendanceOf, useAttendance, useEvent, useEventAction, useRoster } from '../../../../_lib/api/events';
import { brKop, initialsOf, toneOf } from '../../../../_lib/api/format';
import { usePaymentDecision, usePayments, useReceivePayment } from '../../../../_lib/api/money';
import { useCreditsRequired } from '../../../../_components/useCreditsRequired';
import { Hint } from '../../../_components/Hint/Hint';
import { MiniPage } from '../../../_components/MiniPage/MiniPage';
import { Section } from '../../../_components/Section/Section';
import { dateLabel, seatsWord } from '../../../mini.data';
import { MINI_ROUTES, orgEventBack } from '../../../routes';
import styles from './OrgEvent.module.css';
import { EventSkeleton } from '../../../_components/EventSkeleton/EventSkeleton';
import { CoachNoteDialog } from '../../../../cabinet/events/_components/CoachNoteDialog/CoachNoteDialog';

type Tab = 'roster' | 'payments';

const PAY: Record<string, PayState> = { paid: 'paid', subscription: 'subs', pending: 'pending', refunded: 'pending' };

/** Событие организатора (GET /events/:id + /roster): состав и лист ожидания, оплаты — подтвердить отмеченную
 *  игроком (POST /payments/:id/confirm) или принять деньги самому (POST /bookings/:id/payments { received }). */
export default function OrgEventPage() {
  const { id } = useParams<{ id: string }>();
  // «Назад» — во «Все события» или «Уведомления», если открыли оттуда; иначе на «Обзор»
  const back = orgEventBack(useSearchParams().get('from'));
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const openSheet = useActionSheet();
  const orgId = useCurrentOrgId();
  const q = useEvent(id);
  const rosterQ = useRoster(id);
  const payments = usePayments(orgId, 'pending').data ?? [];
  const decide = usePaymentDecision(orgId);
  const receive = useReceivePayment(orgId);
  const action = useEventAction();
  const attendance = useAttendance();
  const creditsRequired = useCreditsRequired('mini');
  const [tab, setTab] = useState<Tab>('roster');
  const [receipt, setReceipt] = useState<(ReceiptPayment & { row: RosterRow }) | null>(null);
  const [coachNote, setCoachNote] = useState(false);

  if (q.error || !q.data) {
    return (
      <MiniPage title="Событие" back={back}>
        {q.error ? (
          <Card variant="paper" className={styles.card}>
            <EmptyState icon="calendar" title="Событие не найдено" description={isApiError(q.error, 404) ? 'В этой организации его нет — возможно, вы переключили организацию.' : errorText(q.error)} />
          </Card>
        ) : (
          <EventSkeleton />
        )}
      </MiniPage>
    );
  }

  const e = q.data;
  const price = e.dto.priceKop;
  const roster: RosterRow[] = (rosterQ.data?.bookings ?? [])
    .filter(b => b.status !== 'cancelled')
    .map(b => ({ id: b.userId, name: b.name, init: initialsOf(b.name), tone: toneOf(b.userId), seats: b.seats, pay: PAY[b.payStatus] ?? 'pending', bookingId: b.bookingId, attendance: attendanceOf(b.status) }));
  const waitlist = (rosterQ.data?.waitlist ?? []).map(w => ({ id: w.userId, name: w.name, init: initialsOf(w.name) }));
  const pending = roster.filter(p => p.pay === 'pending');
  const paid = roster.filter(p => p.pay !== 'pending');
  /** Платёж, который игрок уже отметил («оплатил»), — по записи. */
  const markedOf = (p: RosterRow) => payments.find(x => x.bookingId === p.bookingId);
  const fail = (err: unknown) => toast(errorText(err), { tone: 'danger' });

  const confirmPay = (p: RosterRow) => {
    const marked = markedOf(p);
    const done = () => toast(`Подтверждено · ${p.name} · +${brKop(marked?.amountKop ?? price * p.seats)}`);
    if (marked) decide.mutate({ kind: 'confirm', id: marked.id }, { onSuccess: done, onError: fail });
    else if (p.bookingId) receive.mutate({ bookingId: p.bookingId, method: 'cash' }, { onSuccess: done, onError: fail });
  };

  const mark = (p: RosterRow, attended: boolean) =>
    p.bookingId &&
    attendance.mutate({ bookingId: p.bookingId, attended, eventId: e.id }, { onSuccess: () => toast(`${p.name} · ${attended ? 'пришёл' : 'не пришёл'}`), onError: fail });

  /** Шторка игрока: посещение (до, во время и после игры) и приём оплаты. */
  const playerSheet = (p: RosterRow) =>
    openSheet({
      title: p.name,
      sub: `${p.seats > 1 ? `${p.seats} ${seatsWord(p.seats)} · ` : ''}${p.pay === 'pending' ? 'ждёт оплаты' : p.pay === 'subs' ? 'абонемент' : 'оплачено'}`,
      items: [
        ...(e.cancelled
          ? []
          : [
              { icon: 'check' as const, label: 'Пришёл', checked: p.attendance === 'attended', onSelect: () => mark(p, true) },
              { icon: 'close' as const, label: 'Не пришёл', sub: 'игра всё равно считается сыгранной', checked: p.attendance === 'no_show', onSelect: () => mark(p, false) },
            ]),
        ...(p.pay === 'pending' && !e.cancelled
          ? [
              'divider' as const,
              { icon: 'wallet' as const, label: markedOf(p) ? 'Подтвердить оплату' : 'Деньги получены', sub: brKop(price * p.seats), onSelect: () => confirmPay(p) },
            ]
          : []),
      ],
    });
  const came = roster.filter(p => p.attendance === 'attended').length;
  const debtKop = pending.reduce((s, p) => s + price * p.seats, 0);

  const locked = e.past || e.cancelled;
  const cancelEvent = async () => {
    const ok = await confirm({
      title: 'Отменить событие?',
      description: 'Все записи будут отменены, игроки получат уведомление, сессии абонементов вернутся. Оплату картой вернём автоматически, а наличные, переводы и ЕРИП останутся у вас — игрокам они засчитаются как оплата следующей тренировки.',
      confirmLabel: 'Отменить событие',
      cancelLabel: 'Не отменять',
      danger: true,
    });
    if (!ok) return;
    action.mutate({ id: e.id, action: 'cancel' }, { onSuccess: () => { toast('Событие отменено'); router.push(MINI_ROUTES.org); }, onError: fail });
  };
  // Те же действия, что в меню строки кабинета: черновик — опубликовать, иначе закрыть / открыть запись; отменить
  const entries: ActionSheetEntry[] = [
    e.dto.status === 'draft'
      ? { icon: 'globe', label: 'Опубликовать', onSelect: () => action.mutate({ id: e.id, action: 'publish' }, { onSuccess: () => toast('Событие опубликовано · запись открыта'), onError: err => creditsRequired(err) || fail(err) }) }
      : e.dto.status === 'closed'
        ? { icon: 'check', label: 'Открыть запись', onSelect: () => action.mutate({ id: e.id, action: 'reopen' }, { onSuccess: () => toast('Запись открыта'), onError: fail }) }
        : { icon: 'close', label: 'Закрыть запись', onSelect: () => action.mutate({ id: e.id, action: 'close' }, { onSuccess: () => toast('Запись закрыта'), onError: fail }) },
    { icon: 'user', label: 'Тренер и заметка', onSelect: () => setCoachNote(true) },
    'divider',
    { icon: 'close', label: 'Отменить событие', tone: 'danger', onSelect: cancelEvent },
  ];
  const more = () => openSheet({ title: e.m, sub: `${dateLabel(e)} · ${e.t}`, items: entries });

  return (
    <MiniPage
      title={e.m}
      sub={`${dateLabel(e)} · ${e.t} · ${e.venue}`}
      back={back}
      actions={locked ? undefined : <IconButton icon="more" label="Действия с событием" onClick={more} />}
    >
      <Segmented
        aria-label="Раздел события"
        fullWidth
        value={tab}
        onChange={setTab}
        options={[
          { value: 'roster', label: 'Состав' },
          { value: 'payments', label: 'Оплаты', count: pending.length || undefined },
        ]}
      />

      {tab === 'roster' ? (
        <>
          {/* Тренер и заметка (25.11.2026) — что видят игроки; правка — «⋯» → «Тренер и заметка» */}
          <List variant="paper" className={styles.coachNote}>
            <ListRow size="sm" lead={<Icon name="user" size={16} />} title={e.dto.coach?.name ?? 'Без тренера'} sub="Тренер" />
            {e.dto.note ? <ListRow size="sm" lead={<Icon name="chat" size={16} />} title={e.dto.note} sub="Заметка для игроков" /> : null}
          </List>
          <div className={styles.stats}>
            <Stat variant="paper" label="мест занято" value={e.joinedCount} />
            <Stat variant="paper" label="пришли" value={roster.length ? `${came}/${roster.length}` : '0'} tone={came ? 'grass' : 'default'} />
            <Stat variant="paper" label="должны оплатить" value={pending.length} tone={pending.length ? 'amber' : 'default'} />
          </div>

          <Section
            title={`Основной состав · ${e.main}`}
          >
            {roster.length && !e.cancelled ? <p className={styles.note}>Нажмите на игрока, чтобы отметить, пришёл ли он, и принять оплату.</p> : null}
            <List>
              {roster.map((p, i) => (
                <ListRow
                  key={p.id}
                  size="sm"
                  lead={
                    <span className={styles.lead}>
                      <span className={styles.pos}>{i + 1}</span>
                      <Avatar size="sm" tone={p.tone}>
                        {p.init}
                      </Avatar>
                    </span>
                  }
                  title={p.name}
                  titleAside={p.seats > 1 ? <Chip tone="flame">+{p.seats - 1}</Chip> : undefined}
                  sub={[p.attendance === 'attended' ? 'пришёл' : p.attendance === 'no_show' ? 'не пришёл' : null, p.seats > 1 ? `${p.seats} ${seatsWord(p.seats)} · ${brKop(price * p.seats)}` : null].filter(Boolean).join(' · ') || undefined}
                  meta={
                    p.pay === 'pending' ? (
                      <Chip tone="amber">ждёт оплаты</Chip>
                    ) : p.pay === 'subs' ? (
                      <Chip tone="state">абонемент</Chip>
                    ) : (
                      <Icon name="check" size={16} strokeWidth={2.2} className={styles.ok} aria-label="Оплачено" />
                    )
                  }
                  onClick={() => playerSheet(p)}
                />
              ))}
            </List>
          </Section>

          {waitlist.length ? (
            <Section title="Лист ожидания · войдут при отмене">
              <List>
                {waitlist.map((p, i) => (
                  <ListRow
                    key={p.id}
                    size="sm"
                    lead={
                      <span className={styles.lead}>
                        <span className={styles.pos}>{i + 1}</span>
                        <Avatar size="sm" tone="neutral">
                          {p.init}
                        </Avatar>
                      </span>
                    }
                    title={p.name}
                  />
                ))}
              </List>
            </Section>
          ) : null}
        </>
      ) : tab === 'payments' ? (
        <>
          <Hint className={styles.hint}>
            Должны оплатить все записавшиеся без оплаты и абонемента — и пришедшие, и неявки (неявка считается сыгранной игрой). Деньги получили — «Получено», сумма попадёт в кассу.
          </Hint>
          {pending.length ? (
            <Section title={`Должны оплатить · ${pending.length} · ${brKop(debtKop)}`}>
              <List>
                {pending.map(p => (
                  <ListRow
                    key={p.id}
                    lead={
                      <Avatar tone={p.tone}>
                        {p.init}
                      </Avatar>
                    }
                    title={p.name}
                    sub={`${markedOf(p) ? ({ transfer: 'отметил перевод', erip: 'отметил ЕРИП' }[markedOf(p)!.method as string] ?? 'отметил наличные') : 'ещё не платил'}${p.attendance === 'no_show' ? ' · не пришёл' : ''} · ${brKop(price * p.seats)}${p.seats > 1 ? ` · ${p.seats} ${seatsWord(p.seats)}` : ''}`}
                    meta={
                      // Игрок прикрепил чек (ЕРИП) — «Получено» открывает чек, подтверждение — из окна
                      <Button
                        size="sm"
                        icon={markedOf(p)?.hasReceipt ? 'paperclip' : 'check'}
                        onClick={() => {
                          const m = markedOf(p);
                          if (m?.hasReceipt) setReceipt({ id: m.id, name: p.name, amountKop: m.amountKop, what: `${e.m} · ${dateLabel(e)}`, row: p });
                          else confirmPay(p);
                        }}
                        disabled={decide.isPending || receive.isPending}
                      >
                        {markedOf(p)?.hasReceipt ? 'Чек' : 'Получено'}
                      </Button>
                    }
                  />
                ))}
              </List>
            </Section>
          ) : null}
          <Section title={`Оплачено · ${paid.length}`}>
            <List>
              {paid.map(p => (
                <ListRow
                  key={p.id}
                  size="sm"
                  lead={<Icon name="check" size={14} strokeWidth={2.4} className={styles.ok} />}
                  title={p.name}
                  sub={p.pay === 'subs' ? 'абонемент' : p.seats > 1 ? `${p.seats} ${seatsWord(p.seats)}` : undefined}
                  meta={<span className={styles.sum}>{p.pay === 'subs' ? `−${p.seats} сесс.` : `+${brKop(price * p.seats)}`}</span>}
                />
              ))}
            </List>
          </Section>
        </>
      ) : null}
      <ReceiptDialog payment={receipt} onClose={() => setReceipt(null)} onConfirm={() => receipt && confirmPay(receipt.row)} />
      <CoachNoteDialog open={coachNote} onClose={() => setCoachNote(false)} eventId={e.id} coachId={e.dto.coach?.id ?? null} note={e.dto.note} />
    </MiniPage>
  );
}
