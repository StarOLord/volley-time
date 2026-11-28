'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, Chip, EmptyState, Icon, IconButton, List, ListRow, ToneIcon, useActionSheet, useConfirm, useToast } from '@volley/design-system';
import { errorText, isApiError } from '../../../_lib/api/client';
import { useEvent } from '../../../_lib/api/events';
import { brKop, whenLabel } from '../../../_lib/api/format';
import { useAcceptWaitlist, useCancelBooking, useGroupPlans, useLeaveWaitlist } from '../../../_lib/api/player';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { usePayFlow } from '../../_lib/pay';
import { useUnpaidGuard } from '../../_lib/unpaid';
import { dateLabel, duration, isFull, plural, seatsWord, timeRange, untilLabel, venueLine } from '../../mini.data';
import { MINI_ROUTES, eventBack } from '../../routes';
import { bookingPrice, useBookFlow, useEventSub } from './_components/BookFlow/BookFlow';
import { EventFacts, type EventFact } from './_components/EventFacts/EventFacts';
import { EventMenu, type EventMenuAction } from './_components/EventMenu/EventMenu';
import { EventPlayers } from './_components/EventPlayers/EventPlayers';
import styles from './Event.module.css';
import { EventSkeleton } from '../../_components/EventSkeleton/EventSkeleton';

const PAY_LABEL: Record<string, string> = { paid: 'Оплачено', subscription: 'С абонемента', pending: 'Ждёт оплаты', refunded: 'Возврат' };

/** Событие глазами игрока (GET /events/:id): место и время, цена, заполненность, моя запись и оплата;
 *  запись или лист ожидания, «Хочу войти» на предложенное место, «Оплатить тренировку» (способ — в шторке), отмена (409 cutoff_passed — тост). */
export default function PlayerEventPage() {
  const { id } = useParams<{ id: string }>();
  // «Назад» — туда, откуда открыли игру (расписание, мои записи, уведомления), иначе на главную
  const from = useSearchParams().get('from');
  const back = eventBack(from);
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const openSheet = useActionSheet();
  const q = useEvent(id);
  const cancelBooking = useCancelBooking();
  const leave = useLeaveWaitlist();
  const accept = useAcceptWaitlist();
  const payFlow = usePayFlow(q.data?.dto.orgId);
  const unpaidGuard = useUnpaidGuard();
  const bookFlow = useBookFlow(q.data);
  const sub = useEventSub(q.data);
  const plansOnSale = (useGroupPlans(q.data?.dto.orgId).data ?? []).some(p => p.status === 'sale');

  if (q.error || !q.data) {
    return (
      <MiniPage title="Событие" back={back}>
        {q.error ? (
          <Card variant="paper" className={styles.card}>
            <EmptyState
              icon="calendar"
              tone={isApiError(q.error, 404) ? undefined : 'rose'}
              title={isApiError(q.error, 404) ? 'Событие не найдено' : 'Не удалось загрузить событие'}
              description={isApiError(q.error, 404) ? 'Возможно, его отменили. Расписание — на главной.' : errorText(q.error)}
              actions={isApiError(q.error, 404) ? undefined : <Button size="sm" onClick={() => void q.refetch()}>Повторить</Button>}
            />
          </Card>
        ) : (
          <EventSkeleton />
        )}
      </MiniPage>
    );
  }

  const e = q.data;
  const d = e.dto;
  const b = d.myBooking;
  const w = d.myWaitlist;
  const offered = w?.status === 'offered';
  const full = isFull(e);
  const bookingClosed = e.cancelled || e.past || d.booking !== 'open';
  const canCancel = !!b && new Date(d.cancelUntil).getTime() > Date.now() && !e.past && !e.cancelled;
  const title = `${e.m} · ${dateLabel(e)}`;
  const fail = (err: unknown) => toast(errorText(err), { tone: 'danger' });

  const cancel = async () => {
    if (!b) return;
    const ok = await confirm({
      title: 'Отменить запись?',
      description: b.payStatus === 'subscription' ? 'Сессии абонемента вернутся. Место уйдёт первому из листа ожидания.' : 'Место уйдёт первому из листа ожидания.',
      confirmLabel: 'Отменить запись',
      cancelLabel: 'Оставить',
      danger: true,
    });
    if (!ok) return;
    cancelBooking.mutate(
      { bookingId: b.id, eventId: e.id },
      {
        onSuccess: () => toast(b.payStatus === 'subscription' ? 'Запись отменена · сессии вернулись на абонемент' : 'Запись отменена'),
        onError: fail,
      },
    );
  };

  const leaveQueue = async () => {
    if (!w) return;
    const ok = await confirm({
      title: 'Выйти из листа ожидания?',
      description: `Вы ${w.ahead + 1}-й в очереди на «${e.m}». Место в очереди не сохранится.`,
      confirmLabel: 'Выйти',
      cancelLabel: 'Остаться',
      danger: true,
    });
    if (!ok) return;
    leave.mutate({ entryId: w.id, eventId: e.id }, { onSuccess: () => toast('Вы вышли из листа ожидания'), onError: fail });
  };

  const takeSpot = () =>
    w &&
    accept.mutate(
      { entryId: w.id, eventId: e.id },
      { onSuccess: () => toast('Вы в составе!'), onError: async err => void ((await unpaidGuard(err)) || fail(err)) },
    );

  const pay = () => b && payFlow({ bookingId: b.id, eventId: e.id, dueKop: b.dueKop, title, creditKop: d.myCreditKop });

  const mapUrl = d.venue?.address ? `https://yandex.ru/maps/?text=${encodeURIComponent(`${d.venue.name}, ${d.venue.address}`)}` : null;
  const openMap = () => mapUrl && window.open(mapUrl, '_blank', 'noopener,noreferrer');

  /* Стоимость (плитка всегда, решение 25.11.2026): бесплатно; абонемент покрывает — сколько сессий спишется;
     иначе цена и «С абонементом дешевле» (только если у группы есть абонементы в продаже) или «Оплата до или после». */
  const price = bookingPrice(e, sub, 1);
  const ctaPrice = price.free ? 'бесплатно' : price.covers ? (sub!.kind === 'unlimited' ? 'по абонементу' : '1 сессия абонемента') : brKop(d.priceKop);
  const priceFact: EventFact = price.free
    ? { icon: 'wallet', label: 'Стоимость', value: 'Бесплатно', sub: 'Оплата не нужна' }
    : price.covers
      ? {
          icon: 'wallet',
          label: 'Стоимость',
          value: sub!.kind === 'unlimited' ? 'Безлимит' : '1 сессия',
          sub: sub!.kind === 'unlimited' ? 'По абонементу' : `Останется ${(sub!.sessionsLeft ?? 1) - 1}${sub!.sessionsTotal ? ` из ${sub!.sessionsTotal}` : ''}`,
        }
      : plansOnSale
        ? { icon: 'wallet', label: 'Стоимость', value: brKop(d.priceKop), sub: 'С абонементом дешевле', subLink: true, onClick: () => router.push(MINI_ROUTES.subs) }
        : { icon: 'wallet', label: 'Стоимость', value: brKop(d.priceKop), sub: 'Оплата до или после' };

  /* Прошедшая тренировка (решение продукта 04.11.2026): с первого взгляда «прошла», дальше — только итог для игрока
     (посещение и оплата). Цена/длительность/места, состав, «Иду», меню «⋯» и отмена здесь не нужны. */
  if (e.past && !e.cancelled) {
    const owes = !!b && b.dueKop > 0 && !b.paymentPending;
    const payChip = !b
      ? null
      : b.payStatus === 'subscription'
        ? <Chip tone="grass">С абонемента</Chip>
        : b.dueKop <= 0
          ? <Chip tone="grass">{PAY_LABEL[b.payStatus] ?? 'Оплачено'} · {brKop(b.amountKop)}</Chip>
          : b.paymentPending
            ? <Chip tone="amber">Ждёт подтверждения</Chip>
            : <Chip tone="rose">Не оплачено · {brKop(b.dueKop)}</Chip>;
    return (
      <MiniPage
        title={e.m}
        sub={`${dateLabel(e)} · ${timeRange(e)}`}
        back={back}
        footer={owes ? (
          <Button size="lg" fullWidth onClick={pay}>
            Оплатить тренировку · {brKop(b.dueKop)}
          </Button>
        ) : undefined}
      >
        <List>
          <ListRow lead={<ToneIcon icon="flag" tone="bone" />} title="Тренировка прошла" sub={venueLine(e)} />
        </List>
        {b ? (
          <Section title="Итог">
            <List>
              {b.attendance ? (
                <ListRow
                  lead={<Icon name={b.attendance === 'attended' ? 'check' : 'close'} size={16} />}
                  title="Посещение"
                  meta={b.attendance === 'attended' ? <Chip tone="state">Были на игре</Chip> : <Chip tone="rose">Не пришли</Chip>}
                />
              ) : null}
              <ListRow
                lead={<Icon name="wallet" size={16} />}
                title="Оплата"
                sub={b.paymentPending ? `${brKop(b.dueKop)} отмечено — ждёт организатора` : b.seats > 1 ? `${b.seats} ${seatsWord(b.seats)}` : undefined}
                meta={payChip}
              />
            </List>
          </Section>
        ) : null}
      </MiniPage>
    );
  }

  /* «⋯» — по образцу «Меню группы» (25.11.2026): шапка события и плитки действий в ряд */
  const menuActions: EventMenuAction[] = [
    ...(mapUrl ? [{ key: 'map', icon: 'pin' as const, label: 'Открыть на карте', tone: 'orange' as const, onSelect: openMap }] : []),
    ...(canCancel ? [{ key: 'cancel', icon: 'close' as const, label: 'Отменить запись', tone: 'rose' as const, danger: true, onSelect: () => void cancel() }] : []),
    ...(w ? [{ key: 'queue', icon: 'close' as const, label: 'Выйти из листа ожидания', tone: 'rose' as const, danger: true, onSelect: () => void leaveQueue() }] : []),
  ];
  const more = () =>
    openSheet({
      'aria-label': `${e.m}, ${dateLabel(e)} · ${e.t}`,
      items: [],
      content: close => <EventMenu title={e.m} sub={`${dateLabel(e)} · ${e.t}`} actions={menuActions} onClose={close} />,
    });

  /* Внизу: главное действие парит над контентом (floatingFooter, как таб-бар); вторичное (отмена, выход из очереди) —
     обычной панелью. «Записаться» — без отдельного экрана: шторка мест и «Вы записаны» (useBookFlow). */
  const primary = b ? (
    b.dueKop > 0 && !b.paymentPending && !e.cancelled ? (
      <Button size="lg" fullWidth onClick={pay}>
        Оплатить тренировку · {brKop(b.dueKop)}
      </Button>
    ) : undefined
  ) : offered ? (
    <Button size="lg" fullWidth onClick={takeSpot} disabled={accept.isPending}>
      Хочу войти · {brKop(d.priceKop * (w?.seats ?? 1))}
    </Button>
  ) : w || bookingClosed ? undefined : (
    <Button size="lg" fullWidth onClick={bookFlow.start} disabled={bookFlow.busy}>
      {full ? 'Встать в лист ожидания · без оплаты' : `Записаться · ${ctaPrice}`}
    </Button>
  );
  const secondary = primary ? undefined : b && canCancel ? (
    <Button variant="ghost" size="lg" fullWidth onClick={() => void cancel()} disabled={cancelBooking.isPending}>
      Отменить запись{b.payStatus === 'subscription' ? ' · сессии вернутся' : ''}
    </Button>
  ) : w && !offered ? (
    <Button variant="ghost" size="lg" fullWidth onClick={() => void leaveQueue()}>
      Выйти из листа ожидания · вы {w.ahead + 1}-й
    </Button>
  ) : undefined;

  const bookingLine = e.cancelled
    ? `Событие отменено${d.cancelReason ? ` · ${d.cancelReason}` : ''}`
    : d.booking === 'closed'
      ? 'Запись закрыта · состав финальный'
      : d.booking === 'not_open' && d.bookingOpensAt
        ? `Запись откроется ${untilLabel(d.bookingOpensAt)}`
        : `Запись закроется ${untilLabel(d.bookingClosesAt)}`;

  return (
    <MiniPage
      title={e.m}
      sub={`${dateLabel(e)} · ${timeRange(e)}`}
      back={back}
      actions={<IconButton icon="more" label="Действия с событием" onClick={more} />}
      floatingFooter={primary}
      footer={secondary}
    >
      {b ? (
        <Card variant="paper" className={styles.status}>
          <ToneIcon icon="check" tone="grass" size="sm" />
          <div className={styles.statusText}>
            <div className={styles.statusTitle}>
              Вы записаны{b.seats > 1 ? ` · ${b.seats} ${seatsWord(b.seats)}` : ''}
            </div>
            <div className={styles.statusSub}>
              {b.payStatus === 'subscription'
                ? 'Оплачено абонементом.'
                : b.dueKop <= 0
                  ? `${PAY_LABEL[b.payStatus] ?? 'Оплачено'} · ${brKop(b.amountKop)}.`
                  : b.paymentPending
                    ? `Оплата ${brKop(b.dueKop)} отмечена — ждёт подтверждения организатора.`
                    : `К оплате ${brKop(b.dueKop)} — до игры или после.`}
            </div>
          </div>
        </Card>
      ) : offered && w?.offerExpiresAt ? (
        <Card variant="paper" className={styles.status}>
          <ToneIcon icon="bell" tone="amber" size="sm" />
          <div className={styles.statusText}>
            <div className={styles.statusTitle}>Освободилось место — оно ваше</div>
            <div className={styles.statusSub}>Подтвердите до {whenLabel(w.offerExpiresAt, d.timezone).replace(/^Сегодня /, '')}, иначе место уйдёт следующему в очереди.</div>
          </div>
        </Card>
      ) : w ? (
        <Card variant="paper" className={styles.status}>
          <ToneIcon icon="users" tone="cool" size="sm" />
          <div className={styles.statusText}>
            <div className={styles.statusTitle}>Вы в листе ожидания · {w.ahead + 1}-й</div>
            <div className={styles.statusSub}>Бот напишет, когда освободится место. Оплата — только если получите место.</div>
          </div>
        </Card>
      ) : null}

      <EventFacts
        facts={[
          {
            icon: 'pin',
            label: 'Зал',
            value: d.venue?.name ?? e.venue,
            sub: d.venue?.address || undefined,
            action: mapUrl ? 'Карта' : undefined,
            onClick: mapUrl ? openMap : undefined,
          },
          { icon: 'clock', label: 'Время', value: timeRange(e), sub: duration(e) },
          { icon: 'user', label: 'Тренер', value: d.coach?.name ?? 'Без тренера' },
          priceFact,
        ]}
      />

      {d.note ? (
        <Card variant="cool" className={styles.note}>
          <Icon name="chat" size={16} className={styles.noteIcon} />
          <span className={styles.noteText}>{d.note}</span>
        </Card>
      ) : null}

      {e.cancelled ? (
        <div className={styles.cancelled}>
          <Chip tone="rose">Событие отменено</Chip>
        </div>
      ) : null}

      <EventPlayers event={e} />

      <Card variant="paper" className={styles.terms}>
        <span className={styles.term}>
          <Icon name="clock" size={14} className={styles.termIcon} />
          {bookingLine}
        </span>
        {!e.cancelled && (b || d.booking !== 'closed') ? (
          <span className={styles.term}>
            <Icon name="close" size={14} className={styles.termIcon} />
            {new Date(d.cancelUntil).getTime() > Date.now() ? `Отменить запись можно до ${whenLabel(d.cancelUntil, d.timezone).toLowerCase()}` : 'Срок отмены прошёл — напишите организатору'}
          </span>
        ) : null}
        {d.maxSeatsPerPlayer > 1 && d.booking !== 'closed' && !e.cancelled ? (
          <span className={styles.term}>
            <Icon name="users" size={14} className={styles.termIcon} />
            Можно привести до {d.maxSeatsPerPlayer - 1} {plural(d.maxSeatsPerPlayer - 1, ['гостя', 'гостей', 'гостей'])}
          </span>
        ) : null}
      </Card>
    </MiniPage>
  );
}
