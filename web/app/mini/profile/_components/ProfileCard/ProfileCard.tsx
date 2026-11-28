import { Avatar, Card } from '@volley/design-system';
import type { AvatarTone } from '@volley/design-system';
import styles from './ProfileCard.module.css';

export interface ProfileCardProps {
  name: string;
  initials: string;
  tone: AvatarTone;
  photo?: string;
  username?: string;
}

/** Карточка игрока в «Профиле»: фото, имя и ник из Telegram. */
export function ProfileCard({ name, initials, tone, photo, username }: ProfileCardProps) {
  return (
    <Card variant="paper" className={styles.card}>
      <Avatar size="lg" tone={tone} src={photo}>
        {initials}
      </Avatar>
      <div className={styles.text}>
        <span className={styles.name}>{name}</span>
        {username ? <span className={styles.handle}>@{username}</span> : null}
      </div>
    </Card>
  );
}
