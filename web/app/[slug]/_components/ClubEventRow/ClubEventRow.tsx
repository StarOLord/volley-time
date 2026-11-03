import { Button, Caption, Chip, Meter, Numeral } from '@volley/design-system';
import { br, miniAppLink, seatsLeft, type ClubEvent } from '../../../clubs/clubs.data';
import styles from './ClubEventRow.module.css';

interface ClubEventRowProps {
  event: ClubEvent;
  slug: string;
  /** Игрок в группе: справа — запись в Mini App. Иначе — только информация. */
  member: boolean;
}

/** Строка расписания на странице группы: дата, игра, заполненность, цена, запись. */
export function ClubEventRow({ event: e, slug, member }: ClubEventRowProps) {
  const left = seatsLeft(e);
  const pct = (e.taken / e.capacity) * 100;
  return (
    <li className={styles.row}>
      <div className={styles.date}>
        <Numeral as="div" size="4xl">{e.day}</Numeral>
        <Caption as="div">{e.dow} · {e.month}</Caption>
      </div>
      <div className={styles.main}>
        <div className={styles.title}>{e.title}</div>
        <div className={styles.meta}>{e.time} · {e.venue}</div>
        <div className={styles.seats}>
          <Meter value={pct} tone="capacity" label={`Занято ${e.taken} из ${e.capacity}`} className={styles.meter} />
          <span className={styles.seatsText}>
            {e.closed ? 'запись закрыта' : left ? `свободно ${left} из ${e.capacity}` : `мест нет${e.wait ? ` · в очереди ${e.wait}` : ''}`}
          </span>
        </div>
      </div>
      <div className={styles.side}>
        <Numeral size="2xl">{br(e.price)}</Numeral>
        {e.closed ? (
          <Chip size="sm">закрыта</Chip>
        ) : member ? (
          <Button variant={left ? 'ink' : 'ghost'} size="sm" href={miniAppLink(slug)} target="_blank" rel="noreferrer">
            {left ? 'Записаться' : 'В лист ожидания'}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
