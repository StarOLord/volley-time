import { Avatar, Button, Caption, Card, Chip, ChipButton, Icon, Menu, Meter } from '@volley/design-system';
import { byn, plural } from '../../../cabinet.data';
import type { Person, RosterRow } from '../../../cabinet.data';
import styles from './EventRoster.module.css';

const SEATS: [string, string, string] = ['место', 'места', 'мест'];

interface EventRosterProps {
  rows: RosterRow[];
  /** Занято мест. */
  headCount: number;
  capacity: number;
  /** Заполненность, %. */
  meter: number;
  /** Цена места — для подписи игрока с несколькими местами. */
  perSeat: number;
  waitlist: Person[];
  /** Прошедшее событие: состав зафиксирован, листа ожидания нет. */
  isPast: boolean;
  /** Добавить игрока в состав; нет — кнопки нет. */
  onAdd?: () => void;
  /** Принять оплату игрока, который ждёт оплаты; нет — только метка. */
  onPay?: (row: RosterRow) => void;
  /** Отметить «пришёл / не пришёл»; нет — посещение только показывается. */
  onAttendance?: (row: RosterRow, attended: boolean) => void;
}

const ATTENDANCE_LABEL = { attended: 'пришёл', no_show: 'не пришёл' } as const;

/** Посещение игрока: меню «Пришёл / Не пришёл» на чипе с текущей отметкой. */
function AttendanceControl({ row, onAttendance }: { row: RosterRow; onAttendance?: (row: RosterRow, attended: boolean) => void }) {
  const a = row.attendance ?? null;
  if (!onAttendance) return a ? <Chip tone={a === 'attended' ? 'grass' : 'rose'}>{ATTENDANCE_LABEL[a]}</Chip> : null;
  return (
    <Menu
      align="right"
      trigger={
        <ChipButton size="sm" selected={a === 'attended'} aria-label={`${row.name}: ${a ? ATTENDANCE_LABEL[a] : 'посещение не отмечено'} — изменить`}>
          {a ? ATTENDANCE_LABEL[a] : 'отметить'}
        </ChipButton>
      }
      items={[
        { icon: 'check', label: 'Пришёл', checked: a === 'attended', onSelect: () => onAttendance(row, true) },
        { icon: 'close', label: 'Не пришёл', checked: a === 'no_show', onSelect: () => onAttendance(row, false) },
      ]}
    />
  );
}

/** Состав события: шкала мест, сетка игроков в 2 колонки, посещение и оплата у каждого, лист ожидания (WebEventDetail макета). */
export function EventRoster({ rows, headCount, capacity, meter, perSeat, waitlist, isPast, onAdd, onPay, onAttendance }: EventRosterProps) {
  return (
    <Card variant="paper" className={styles.card}>
      <div className={styles.head}>
        <h2 className={styles.title}>Состав</h2>
        <div className={styles.fill}>
          <Meter value={meter} tone="capacity" label={`Заполнено ${meter}%`} className={styles.meter} />
          <span className={styles.num}>
            {headCount} / {capacity} {plural(capacity, SEATS)}
          </span>
          {rows.length !== headCount && (
            <span className={styles.players}>
              · {rows.length} {plural(rows.length, ['игрок', 'игрока', 'игроков'])}
            </span>
          )}
        </div>
        {onAdd && (
          <Button variant="ghost" size="sm" icon="plus" className={styles.add} onClick={onAdd}>
            Добавить
          </Button>
        )}
      </div>

      <ol className={styles.grid}>
        {rows.map((p, i) => (
          <li key={p.id ?? p.name} className={styles.row}>
            <span className={styles.index}>{i + 1}</span>
            <Avatar size="sm" tone={p.tone} aria-hidden>
              {p.init}
            </Avatar>
            <div className={styles.who}>
              <div className={styles.name}>
                {p.name}
                {p.seats > 1 && (
                  <Chip tone="flame" aria-label={`ещё ${p.seats - 1} ${plural(p.seats - 1, SEATS)}`}>
                    +{p.seats - 1}
                  </Chip>
                )}
              </div>
              {p.seats > 1 ? (
                <div className={styles.meta}>{`${p.seats} ${plural(p.seats, SEATS)} · ${byn(perSeat * p.seats)}`}</div>
              ) : null}
            </div>
            <AttendanceControl row={p} onAttendance={onAttendance} />
            {p.pay === 'pending' && onPay ? (
              <ChipButton size="sm" aria-label={`${p.name} ждёт оплаты — принять оплату`} onClick={() => onPay(p)}>
                ждёт оплаты
              </ChipButton>
            ) : p.pay === 'pending' ? (
              <Chip tone="amber">ждёт оплаты</Chip>
            ) : p.pay === 'subs' ? (
              <Chip>абон.</Chip>
            ) : (
              <span className={styles.ok} role="img" aria-label="оплачено">
                <Icon name="check" size={14} strokeWidth={2.2} />
              </span>
            )}
          </li>
        ))}
      </ol>

      <div className={styles.foot}>
        <Caption>{isPast ? 'Состав зафиксирован' : `Лист ожидания · ${waitlist.length}`}</Caption>
        {rows.length === 0 && !isPast && <p className={styles.meta}>Записей пока нет — игроки записываются в Mini App.</p>}
        {waitlist.length > 0 && (
          <ul className={styles.wait}>
            {waitlist.map(p => (
              <li key={p.id ?? p.name} className={styles.waitItem}>
                <Avatar size="sm" tone={p.tone} aria-hidden>
                  {p.init}
                </Avatar>
                <span>{p.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
