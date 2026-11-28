'use client';

import type { ReactNode } from 'react';
import { Card, Icon } from '@volley/design-system';
import { OrgAvatar, type OrgAvatarData } from '../../../_components/OrgAvatar/OrgAvatar';
import styles from './GroupSwitch.module.css';

/** Шапка главной: логотип группы, название и подпись, шеврон справа по центру. Нажатие — шторка выбора группы.
 *  Высота 48; кнопка рядом в шапке — `IconButton size="lg"`. */
export function GroupSwitch({ org, sub, onClick }: { org: OrgAvatarData; sub: ReactNode; onClick: () => void }) {
  return (
    <Card as="button" type="button" variant="paper" radius="tile" className={styles.switch} onClick={onClick} aria-haspopup="dialog">
      <OrgAvatar org={org} size="md" label={false} />
      <span className={styles.text}>
        <span className={styles.name}>
          <span className={styles.nameText}>{org.name}</span>
        </span>
        <span className={styles.sub}>{sub}</span>
      </span>
      <Icon name="chevronD" size={18} className={styles.chevron} />
    </Card>
  );
}
