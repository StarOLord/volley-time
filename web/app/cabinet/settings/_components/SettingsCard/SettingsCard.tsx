import type { ReactNode } from 'react';
import { Card } from '@volley/design-system';
import { cx } from '../../../../_components/cx';
import styles from './SettingsCard.module.css';

interface SettingsCardProps {
  title: ReactNode;
  /** Пояснение под заголовком (--fs-sm, --vt-mute-2). */
  sub?: ReactNode;
  /** Справа от заголовка: чип («глобально») или действие («Добавить зал»). */
  aside?: ReactNode;
  /** Заголовок тоном --vt-rose (карточка «Опасная зона»). */
  danger?: boolean;
  /** Уровень заголовка; по умолчанию h2 (h1 — в TopBar). */
  as?: 'h2' | 'h3';
  /** Кнопки внизу справа (Отмена / Сохранить). */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/** Карточка-раздел настроек (vt-card с h3 --fs-md, подзаголовком, чипом справа и кнопками внизу). */
export function SettingsCard({ title, sub, aside, danger, as: H = 'h2', footer, children, className }: SettingsCardProps) {
  return (
    <Card variant="paper" outline={danger ? 'danger' : undefined} className={cx(styles.card, className)}>
      <div className={styles.head}>
        <div className={styles.titles}>
          <H className={cx(styles.title, danger && styles.danger)}>{title}</H>
          {sub ? <p className={styles.sub}>{sub}</p> : null}
        </div>
        {aside ? <div className={styles.aside}>{aside}</div> : null}
      </div>
      {children}
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </Card>
  );
}

/** Подзаголовок внутри карточки (после Divider): «Шаблоны расписания», «Invite-ссылка». */
export function SettingsSubhead({ title, sub, size = 'md' }: { title: ReactNode; sub?: ReactNode; size?: 'md' | 'base' }) {
  return (
    <div className={styles.titles}>
      <h3 className={cx(styles.title, size === 'base' && styles.titleBase)}>{title}</h3>
      {sub ? <p className={styles.sub}>{sub}</p> : null}
    </div>
  );
}
