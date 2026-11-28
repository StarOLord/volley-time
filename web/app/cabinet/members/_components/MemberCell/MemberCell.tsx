import { Avatar } from '@volley/design-system';
import type { Member } from '../../members.data';
import styles from './MemberCell.module.css';

interface MemberCellProps {
  member: Pick<Member, 'name' | 'init' | 'tone' | 'tg' | 'photo'>;
}

/** Ячейка «Игрок»: фото из Telegram или монограмма, имя и ник в Telegram (26.11.2026 — вместо «как вступил»:
 *  источник хранится в API, но в интерфейсе не показывается; отдельной колонки «Телеграм» нет).
 *  Ника нет — только имя. */
export function MemberCell({ member }: MemberCellProps) {
  return (
    <div className={styles.cell}>
      <Avatar size="md" tone={member.tone} src={member.photo} aria-hidden>
        {member.init}
      </Avatar>
      <div className={styles.text}>
        <div className={styles.name}>{member.name}</div>
        {member.tg ? <div className={styles.sub}>@{member.tg}</div> : null}
      </div>
    </div>
  );
}
