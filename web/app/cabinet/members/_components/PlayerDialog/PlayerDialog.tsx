'use client';

import { useState, type ReactNode } from 'react';
import {
  Avatar,
  Button,
  Chip,
  DateBadge,
  Dialog,
  IconButton,
  List,
  ListRow,
  Segmented,
  Stat,
  ToneIcon,
  type ChipTone,
  type IconName,
  type StatTone,
  type ToneIconTone,
} from '@volley/design-system';
import type { PaymentItem, SubItem } from '../../../../_lib/api/money';
import { brKop, dayLabel, dowUpper, monthGen, zoned } from '../../../../_lib/api/format';
import { paymentPurpose } from '../../../_dashboard/PendingPayments';
import { plural } from '../../../cabinet.data';
import type { MemberBooking } from '../../members.api';
import { ROLE_LABEL, ROLE_TONE, type Member } from '../../members.data';
import { ListSkeleton } from '../../../../_components/LoadingBlocks/LoadingBlocks';
import styles from './PlayerDialog.module.css';

type Tab = 'bookings' | 'payments' | 'subs';

const BOOKING: Record<MemberBooking['status'], { label: string; tone: ChipTone }> = {
  attended: { label: 'Был', tone: 'grass' },
  no_show: { label: 'Не пришёл', tone: 'rose' },
  cancelled: { label: 'Отменил', tone: 'neutral' },
  active: { label: 'Записан', tone: 'flame' },
};
const PAY: Record<MemberBooking['payStatus'], string> = {
  pending: 'не оплачено',
  paid: 'оплачено',
  subscription: 'по абонементу',
  refunded: 'деньги возвращены',
};
const PAYMENT: Record<PaymentItem['status'], { label: string; tone: ChipTone }> = {
  created: { label: 'Создан', tone: 'neutral' },
  pending: { label: 'Ждёт', tone: 'amber' },
  succeeded: { label: 'Получен', tone: 'grass' },
  failed: { label: 'Отклонён', tone: 'rose' },
  refunded: { label: 'Возвращён', tone: 'neutral' },
};
const METHOD: Record<PaymentItem['method'], { label: string; icon: IconName }> = {
  cash: { label: 'Наличные', icon: 'wallet' },
  transfer: { label: 'Перевод', icon: 'send' },
  erip: { label: 'ЕРИП', icon: 'building' },
  card: { label: 'Карта', icon: 'card' },
  balance: { label: 'С предоплаты', icon: 'wallet' },
};
const PAY_ICON_TONE: Record<PaymentItem['status'], ToneIconTone> = {
  created: 'bone',
  pending: 'amber',
  succeeded: 'grass',
  failed: 'rose',
  refunded: 'bone',
};
const SUB: Record<SubItem['state'], { label: string; tone: ChipTone }> = {
  active: { label: 'Действует', tone: 'grass' },
  expiring: { label: 'Истекает', tone: 'amber' },
  queued: { label: 'Следующий', tone: 'flame' },
  pending: { label: 'Ждёт оплаты', tone: 'amber' },
  expired: { label: 'Закончился', tone: 'neutral' },
  cancelled: { label: 'Аннулирован', tone: 'neutral' },
};

export interface PlayerDialogProps {
  /** Игрок; null — окно закрыто. */
  member: Member | null;
  onClose: () => void;
  /** Записи на события группы; undefined — грузятся. */
  bookings?: MemberBooking[];
  /** Платежи игрока; undefined — грузятся. */
  payments?: PaymentItem[];
  /** Абонементы игрока; undefined — грузятся. */
  subs?: SubItem[];
  /** Открыть чек платежа (ReceiptDialog). */
  onReceipt: (p: PaymentItem) => void;
  /** «Начислить абонемент» — окно начисления. */
  onIssue: (m: Member) => void;
}

/** Содержимое вкладки: болванки, пусто или список строк на белом (разделители между строками). */
function Rows({ loading, empty, children }: { loading: boolean; empty: string; children: ReactNode[] }) {
  if (loading) return <ListSkeleton rows={4} label="Загружаем" />;
  if (!children.length) return <p className={styles.empty}>{empty}</p>;
  return <List>{children}</List>;
}

/** Окно игрока (26.11.2026, переверстано): всё, что известно о нём в группе.
 *  Шапка — аватар рядом с именем (`Dialog lead`), под именем бейдж роли, ник и с какого дня в группе.
 *  Сводка — четыре `Stat`: тренировки, неявки, абонемент, баланс. Ниже — вкладки «Тренировки» (дата плашкой,
 *  отметка и оплата), «Платежи» (способ иконкой, сумма и статус справа, чек — скрепкой), «Абонементы».
 *  Высота окна постоянна: область вкладок фиксированной высоты, длинный список прокручивается внутри. */
export function PlayerDialog({ member: m, onClose, bookings, payments, subs, onReceipt, onIssue }: PlayerDialogProps) {
  const [tab, setTab] = useState<Tab>('bookings');
  if (!m) return null;

  const attended = bookings?.filter(b => b.status === 'attended').length ?? 0;
  const noShow = bookings?.filter(b => b.status === 'no_show').length ?? 0;
  const current = subs?.find(s => s.state === 'active' || s.state === 'expiring');
  const balance: { value: string; tone: StatTone } =
    m.debt > 0 ? { value: `−${m.debt} Br`, tone: 'rose' } : m.creditKop ? { value: `+${brKop(m.creditKop)}`, tone: 'grass' } : { value: '0 Br', tone: 'default' };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      closeButton
      lead={
        <Avatar size="lg" tone={m.tone} src={m.photo} aria-hidden>
          {m.init}
        </Avatar>
      }
      title={m.name}
      description={
        <span className={styles.desc}>
          {m.status === 'blocked' ? <Chip tone="rose">Заблокирован</Chip> : <Chip tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Chip>}
          <span>{[m.tg ? `@${m.tg}` : null, m.joinedAt ? `в группе с ${dayLabel(m.joinedAt)}` : null].filter(Boolean).join(' · ')}</span>
        </span>
      }
      actions={
        <>
          <Button variant="ghost" icon="ticket" onClick={() => onIssue(m)} disabled={m.status !== 'active'}>
            Начислить абонемент
          </Button>
          <Button variant="telegram" icon="tg" href={m.tg ? `https://t.me/${m.tg}` : undefined} target="_blank" rel="noopener" disabled={!m.tg}>
            Написать в Telegram
          </Button>
        </>
      }
    >
      <div className={styles.stats}>
        <Stat label="Тренировок" value={attended} loading={!bookings} />
        <Stat label="Неявок" value={noShow} tone={noShow ? 'rose' : 'default'} loading={!bookings} />
        <Stat
          label="Абонемент"
          value={current ? (current.kind === 'sessions' ? `${current.sessionsLeft ?? 0}/${current.sessionsTotal ?? 0}` : '∞') : 'Нет'}
          tone={current?.state === 'expiring' ? 'amber' : 'default'}
          loading={!subs}
        />
        <Stat label="Баланс" value={balance.value} tone={balance.tone} />
      </div>

      <Segmented
        aria-label="Раздел"
        fullWidth
        className={styles.tabs}
        value={tab}
        onChange={setTab}
        // Без счётчиков: на телефоне три сегмента с числами не помещаются; главные числа — в сводке выше
        options={[
          { value: 'bookings', label: 'Тренировки' },
          { value: 'payments', label: 'Платежи' },
          { value: 'subs', label: 'Абонементы' },
        ]}
      />

      <div className={styles.panel}>
        {tab === 'bookings' ? (
          <Rows loading={!bookings} empty="Записей на тренировки пока нет">
            {(bookings ?? []).map(b => {
              const z = zoned(b.startsAt);
              return (
                <ListRow
                  key={b.id}
                  size="sm"
                  lead={<DateBadge dow={dowUpper(z.weekday)} day={z.day} label={`${dowUpper(z.weekday)} ${z.day} ${monthGen(z.month)}`} />}
                  title={b.title}
                  sub={[`${z.day} ${monthGen(z.month)}, ${z.time}`, b.seats > 1 ? `${b.seats} ${plural(b.seats, ['место', 'места', 'мест'])}` : null, b.status === 'cancelled' ? null : PAY[b.payStatus]]
                    .filter(Boolean)
                    .join(' · ')}
                  meta={b.eventCancelled ? <Chip>Событие отменено</Chip> : <Chip tone={BOOKING[b.status].tone}>{BOOKING[b.status].label}</Chip>}
                />
              );
            })}
          </Rows>
        ) : null}

        {tab === 'payments' ? (
          <Rows loading={!payments} empty="Платежей пока нет">
            {(payments ?? []).map(p => {
              const refund = Boolean(p.refundDueAt) && p.status === 'succeeded';
              return (
                <ListRow
                  key={p.id}
                  size="sm"
                  lead={<ToneIcon icon={METHOD[p.method].icon} tone={refund ? 'amber' : PAY_ICON_TONE[p.status]} size="xs" />}
                  title={paymentPurpose(p)}
                  sub={`${dayLabel(p.createdAt)} · ${METHOD[p.method].label}`}
                  meta={
                    <span className={styles.meta}>
                      {p.hasReceipt ? (
                        <IconButton icon="paperclip" variant="plain" size="sm" label={`Чек: ${brKop(p.amountKop)}, ${dayLabel(p.createdAt)}`} onClick={() => onReceipt(p)} />
                      ) : null}
                      <span className={styles.amount}>
                        <span className={styles.sum}>{brKop(p.amountKop)}</span>
                        <Chip size="sm" tone={refund ? 'amber' : PAYMENT[p.status].tone}>
                          {refund ? 'К возврату' : PAYMENT[p.status].label}
                        </Chip>
                      </span>
                    </span>
                  }
                />
              );
            })}
          </Rows>
        ) : null}

        {tab === 'subs' ? (
          <Rows loading={!subs} empty="Абонементов не было">
            {(subs ?? []).map(s => (
              <ListRow
                key={s.id}
                size="sm"
                lead={<ToneIcon icon="ticket" tone={s.state === 'active' || s.state === 'expiring' ? 'grass' : 'bone'} size="xs" />}
                title={s.name}
                sub={[
                  s.kind === 'sessions' ? `осталось ${s.sessionsLeft ?? 0} из ${s.sessionsTotal ?? 0}` : 'безлимит',
                  s.expiresAt ? `до ${dayLabel(s.expiresAt)}` : s.startsAt ? 'без срока' : null,
                  brKop(s.priceKop),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                meta={<Chip tone={SUB[s.state].tone}>{SUB[s.state].label}</Chip>}
              />
            ))}
          </Rows>
        ) : null}
      </div>
    </Dialog>
  );
}
