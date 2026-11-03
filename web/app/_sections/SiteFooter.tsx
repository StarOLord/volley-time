import { Caption, Logo } from '@volley/design-system';
import { SUPPORT_LABEL } from '../_lib/support';
import { CLUBS_ROUTES } from '../clubs/clubs.data';
import { LINKS, PRICING_ENABLED } from '../landing.data';
import styles from '../Landing.module.css';

export interface FooterColumn {
  title: string;
  links: { href: string; label: string; newTab?: boolean }[];
}

/** Колонки лендинга организаторов. */
const ORGANIZER_COLUMNS: FooterColumn[] = [
  {
    title: 'Продукт',
    links: [
      { href: '#features', label: 'Возможности' },
      ...(PRICING_ENABLED ? [{ href: '#pricing', label: 'Тарифы' }] : []),
      { href: LINKS.cabinet, label: 'Кабинет' },
      { href: CLUBS_ROUTES.players, label: 'Игрокам' },
    ],
  },
  {
    title: 'Помощь',
    links: [
      { href: '#faq', label: 'Вопросы' },
      { href: LINKS.help, label: SUPPORT_LABEL, newTab: true },
      { href: LINKS.privacy, label: 'Политика конфиденциальности', newTab: true },
      { href: LINKS.terms, label: 'Условия использования', newTab: true },
    ],
  },
];

interface SiteFooterProps {
  /** Колонки ссылок; по умолчанию — лендинга организаторов. */
  columns?: FooterColumn[];
  /** Строка под логотипом. */
  note?: string;
  logoHref?: string;
}

export function SiteFooter({
  columns = ORGANIZER_COLUMNS,
  note = 'Запись, оплаты и касса для волейбольных организаций и групп.',
  logoHref = '#top',
}: SiteFooterProps) {
  return (
    <footer className={styles.footer}>
      <div className={styles.wrap}>
        <div className={styles.foot}>
          <div>
            <Logo href={logoHref} />
            <p className={styles.footNote}>{note}</p>
          </div>
          <div className={styles.footCols}>
            {columns.map(col => (
              <div key={col.title} className={styles.footCol}>
                <Caption as="span">{col.title}</Caption>
                {col.links.map(l => (
                  <a
                    key={l.href + l.label}
                    href={l.href}
                    className={styles.footLink}
                    {...(l.newTab ? { target: '_blank', rel: 'noreferrer' } : {})}
                  >
                    {l.label}
                  </a>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.footBottom}>
          <span>© Volley Time 2026</span>
          <span>volleytime.app</span>
        </div>
      </div>
    </footer>
  );
}
