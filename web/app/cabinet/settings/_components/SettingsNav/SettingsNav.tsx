import Link from 'next/link';
import { cx } from '../../../../_components/cx';
import styles from './SettingsNav.module.css';

export interface SettingsNavItem {
  id: string;
  label: string;
  /** Раздел необратимых действий — подпись тоном --vt-rose. */
  danger?: boolean;
}

interface SettingsNavProps {
  items: readonly SettingsNavItem[];
  active: string;
  /** Адрес раздела (обычно `?tab=<id>`). */
  hrefOf: (id: string) => string;
  /** id панели содержимого — для aria-controls. */
  panelId?: string;
  className?: string;
}

/** Боковое меню настроек (макет WebSettings, «Side menu»): вертикальный список ссылок-разделов.
 *  Активный — фон --vt-bone-2 и 600, «Опасная зона» — --vt-rose. Переход заменяет запись истории. */
export function SettingsNav({ items, active, hrefOf, panelId, className }: SettingsNavProps) {
  return (
    <nav aria-label="Разделы настроек" className={cx(styles.nav, className)}>
      <ul className={styles.list}>
        {items.map(it => {
          const current = it.id === active;
          return (
            <li key={it.id}>
              <Link
                href={hrefOf(it.id)}
                replace
                scroll={false}
                aria-current={current ? 'page' : undefined}
                aria-controls={panelId}
                className={cx(styles.item, current && styles.active, it.danger && styles.danger)}
              >
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
