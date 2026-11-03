import { Avatar } from '@volley/design-system';
import type { Member } from '../../members.data';
import styles from './MemberCell.module.css';

interface MemberCellProps {
  member: Pick<Member, 'name' | 'init' | 'tone' | 'position' | 'photo'>;
}

/** Ячейка «Игрок» таблицы участников: фото из Telegram или монограмма, имя, подпись (амплуа / как вступил). Уровень пока скрыт (решение продукта). */
export function MemberCell({ member }: MemberCellProps) {
  return (
    <div className={styles.cell}>
      <Avatar size="md" tone={member.tone} src={member.photo} aria-hidden>
        {member.init}
      </Avatar>
      <div className={styles.text}>
        <div className={styles.name}>{member.name}</div>
        <div className={styles.sub}>
          {member.position}
        </div>
      </div>
    </div>
  );
}
