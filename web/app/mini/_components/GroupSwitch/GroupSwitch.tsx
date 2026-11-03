'use client';

import type { ReactNode } from 'react';
import { Card, Icon } from '@volley/design-system';
import { OrgAvatar, type OrgAvatarData } from '../../../_components/OrgAvatar/OrgAvatar';
import styles from './GroupSwitch.module.css';

/** Шапка главной: логотип группы, название с шевроном, подпись. Нажатие — шторка выбора группы. */
export function GroupSwitch({ org, sub, onClick }: { org: OrgAvatarData; sub: ReactNode; onClick: () => void }) {
  return (
    <Card as="button" type="button" variant="paper" radius="btn" className={styles.switch} onClick={onClick} aria-haspopup="dialog">
      <OrgAvatar org={org} size="md" label={false} />
      <span className={styles.text}>
        <span className={styles.name}>
          <span className={styles.nameText}>{org.name}</span>
          <Icon name="chevronD" size={14} className={styles.chevron} />
        </span>
        <span className={styles.sub}>{sub}</span>
      </span>
    </Card>
  );
}
