import type { ReactNode } from 'react';
import { Card, Icon, type IconName } from '@volley/design-system';
import styles from './Hint.module.css';

/** Справка под формой или блоком: иконка и одна-две фразы. cool — пояснение, warm — внимание (цена, срок). */
export function Hint({ icon = 'bell', tone = 'cool', children, className }: { icon?: IconName; tone?: 'cool' | 'warm'; children: ReactNode; className?: string }) {
  return (
    <Card variant={tone} radius="btn" className={[styles.hint, className].filter(Boolean).join(' ')}>
      <Icon name={icon} size={16} className={tone === 'warm' ? styles.iconWarm : styles.icon} />
      <div className={styles.text}>{children}</div>
    </Card>
  );
}
