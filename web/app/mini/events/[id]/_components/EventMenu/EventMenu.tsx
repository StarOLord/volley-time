'use client';

import { Card, ToneIcon, type IconName, type ToneIconTone } from '@volley/design-system';
import styles from './EventMenu.module.css';

export interface EventMenuAction {
  key: string;
  icon: IconName;
  label: string;
  tone: ToneIconTone;
  /** Опасное действие (отмена записи, выход из очереди) — подпись --vt-rose. */
  danger?: boolean;
  onSelect: () => void;
}

export interface EventMenuProps {
  /** Название события — «Основа». */
  title: string;
  /** «Пн, 30 ноября · 20:00». */
  sub: string;
  actions: EventMenuAction[];
  /** Закрыть шторку перед действием. */
  onClose: () => void;
}

/** Меню «⋯» события игрока (25.11.2026) — по образцу «Меню группы»: шапка (иконка, название, дата · время)
 *  и серые плитки действий в ряд — цветная иконка сверху, подпись под ней. Встаёт в ActionSheet через `content`. */
export function EventMenu({ title, sub, actions, onClose }: EventMenuProps) {
  return (
    <div className={styles.menu}>
      <div className={styles.head}>
        <ToneIcon icon="calendar" tone="flame" size="md" />
        <span className={styles.text}>
          <span className={styles.name}>{title}</span>
          <span className={styles.sub}>{sub}</span>
        </span>
      </div>
      {actions.length ? (
        <div className={styles.grid}>
          {actions.map(a => (
            <Card
              key={a.key}
              as="button"
              type="button"
              radius="tile"
              className={styles.tile}
              onClick={() => {
                onClose();
                a.onSelect();
              }}
            >
              <ToneIcon icon={a.icon} tone={a.tone} size="sm" />
              <span className={[styles.label, a.danger ? styles.danger : ''].filter(Boolean).join(' ')}>{a.label}</span>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}
