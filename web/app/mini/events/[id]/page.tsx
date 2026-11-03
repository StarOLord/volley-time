'use client';

import { useParams, useRouter } from 'next/navigation';
import { Button, Caption, Card, Chip, Divider, EmptyState, Icon, IconButton, Meter, Numeral, useActionSheet, useConfirm, useToast } from '@volley/design-system';
import { errorText, isApiError } from '../../../_lib/api/client';
import { useEvent } from '../../../_lib/api/events';
import { brKop, whenLabel } from '../../../_lib/api/format';
import { useAcceptWaitlist, useCancelBooking, useLeaveWaitlist } from '../../../_lib/api/player';
import { MiniPage } from '../../_components/MiniPage/MiniPage';
import { Section } from '../../_components/Section/Section';
import { usePayFlow } from '../../_lib/pay';
import { useUnpaidGuard } from '../../_lib/unpaid';
import { playerStatus } from '../../_lib/status';
import { dateLabel, duration, isFull, seatsWord, timeRange, untilLabel, venueLine } from '../../mini.data';
import { MINI_ROUTES, bookRoute } from '../../routes';
import styles from './Event.module.css';

const PAY_LABEL: Record<string, string> = { paid: 'Оплачено', subscription: 'С абонемента', pending: 'Ждёт оплаты', refunded: 'Возврат' };

/** Событие глазами игрока (GET /events/:id): место и время, цена, заполненность, моя запись и оплата;
 *  запись или лист ожидания, «Хочу войти» на предложенное место, «Оплатить тренировку» (способ — в шторке), отмена (409 cutoff_passed — тост). */
export default function PlayerEventPage() {
  const { id } = useParams<{ id: string }>();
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

  if (q.error || !q.data) {
    return (
      <MiniPage title="Событие" back={MINI_ROUTES.home}>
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
        ) : null}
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

  const pay = () => b && payFlow({ bookingId: b.id, eventId: e.id, dueKop: b.dueKop, title });

  const more = () =>
    openSheet({
      title: e.m,
      sub: `${dateLabel(e)} · ${e.t}`,
      items: [
        ...(d.venue?.address
          ? [
              {
                icon: 'pin' as const,
                label: 'Открыть на карте',
                onSelect: () => window.open(`https://yandex.ru/maps/?text=${encodeURIComponent(`${d.venue?.name}, ${d.venue?.address}`)}`, '_blank', 'noopener,noreferrer'),
              },
            ]
          : []),
        ...(canCancel ? [{ icon: 'close' as const, label: 'Отменить запись', tone: 'danger' as const, onSelect: () => void cancel() }] : []),
        ...(w ? [{ icon: 'close' as const, label: 'Выйти из листа ожидания', tone: 'danger' as const, onSelect: () => void leaveQueue() }] : []),
      ],
    });

  const footer = b ? (
    b.dueKop > 0 && !b.paymentPending && !e.cancelled ? (
      <Button size="lg" fullWidth onClick={pay}>
        Оплатить тренировку · {brKop(b.dueKop)}
      </Button>
    ) : canCancel ? (
      <Button variant="ghost" size="lg" fullWidth onClick={() => void cancel()} disabled={cancelBooking.isPending}>
        Отменить запись{b.payStatus === 'subscription' ? ' · сессии вернутся' : ''}
      </Button>
    ) : undefined
  ) : offered ? (
    <Button size="lg" fullWidth onClick={takeSpot} disabled={accept.isPending}>
      Хочу войти · {brKop(d.priceKop * (w?.seats ?? 1))}
    </Button>
  ) : w ? (
    <Button variant="ghost" size="lg" fullWidth onClick={() => void leaveQueue()}>
      Выйти из листа ожидания · вы {w.ahead + 1}-й
    </Button>
  ) : bookingClosed ? undefined : (
    <Button size="lg" fullWidth onClick={() => router.push(bookRoute(e.id))}>
      {full ? 'Встать в лист ожидания · без оплаты' : `Записаться · ${brKop(d.priceKop)}`}
    </Button>
  );

  return (
    <MiniPage
      title={e.m}
      sub={`${dateLabel(e)} · ${timeRange(e)}`}
      back={MINI_ROUTES.home}
      actions={<IconButton icon="more" label="Действия с событием" onClick={more} />}
      footer={footer}
    >
      <Card variant="paper" className={styles.card}>
        <div className={styles.top}>
          <div className={styles.facts}>
            <span className={styles.fact}>
              <Icon name="pin" size={14} />
              {venueLine(e)}
            </span>
            <span className={styles.fact}>
              <Icon name="clock" size={14} />
              {e.cancelled
                ? `Событие отменено${d.cancelReason ? ` · ${d.cancelReason}` : ''}`
                : e.past
                  ? 'Игра прошла'
                  : d.booking === 'closed'
                    ? 'Запись закрыта · состав финальный'
                    : d.booking === 'not_open' && d.bookingOpensAt
                      ? `Запись откроется ${untilLabel(d.bookingOpensAt)}`
                      : `Запись закроется ${untilLabel(d.bookingClosesAt)}`}
            </span>
          </div>
          <div className={styles.chips}>{playerStatus(e)}</div>
        </div>
        <Divider className={styles.divider} />
        <div className={styles.params}>
          <div>
            <Caption tone="mute">Цена</Caption>
            <Numeral as="div" size="lg" className={styles.param}>
              {brKop(d.priceKop)}
            </Numeral>
          </div>
          <div>
            <Caption tone="mute">Длительность</Caption>
            <Numeral as="div" size="lg" className={styles.param}>
              {duration(e)}
            </Numeral>
          </div>
          <div>
            <Caption tone="mute">Мест</Caption>
            <Numeral as="div" size="lg" className={styles.param}>
              {e.capacity}
            </Numeral>
          </div>
        </div>
      </Card>

      {b ? (
        <Card variant="paper" className={styles.closed}>
          <Icon name="check" size={18} className={styles.closedIcon} />
          <div>
            <div className={styles.closedTitle}>
              Вы записаны{b.seats > 1 ? ` · ${b.seats} ${seatsWord(b.seats)}` : ''}
            </div>
            <div className={styles.closedText}>
              {b.payStatus === 'subscription'
                ? 'Оплачено абонементом.'
                : b.dueKop <= 0
                  ? `${PAY_LABEL[b.payStatus] ?? 'Оплачено'} · ${brKop(b.amountKop)}.`
                  : b.paymentPending
                    ? `Оплата ${brKop(b.dueKop)} отмечена — ждёт подтверждения организатора.`
                    : `К оплате ${brKop(b.dueKop)} — до игры или после, как удобно: «Оплатить тренировку» внизу.`}{' '}
              {canCancel ? `Отменить можно до ${whenLabel(d.cancelUntil, d.timezone)}.` : e.past || e.cancelled ? '' : 'Срок отмены прошёл — напишите организатору.'}
            </div>
          </div>
        </Card>
      ) : offered && w?.offerExpiresAt ? (
        <Card variant="paper" className={styles.closed}>
          <Icon name="bell" size={18} className={styles.closedIcon} />
          <div>
            <div className={styles.closedTitle}>Освободилось место — оно ваше</div>
            <div className={styles.closedText}>Подтвердите до {whenLabel(w.offerExpiresAt, d.timezone).replace(/^Сегодня /, '')}, иначе место уйдёт следующему в очереди.</div>
          </div>
        </Card>
      ) : null}

      <Section title="Основной состав" aside={<span className={styles.count}>{e.main}</span>}>
        <Meter value={e.meter} tone="capacity" label="Основной состав" />
        <p className={styles.note}>
          <Icon name="users" size={12} />
          {full ? 'Мест нет' : `Свободно ${d.seatsFree} ${seatsWord(d.seatsFree)}`}
          {d.waitlist ? ` · в листе ожидания ${d.waitlist}` : ''}
          {d.maxSeatsPerPlayer > 1 ? ` · до ${d.maxSeatsPerPlayer} мест на игрока` : ''}
        </p>
        {e.cancelled ? <Chip tone="rose">Событие отменено</Chip> : null}
      </Section>
    </MiniPage>
  );
}
