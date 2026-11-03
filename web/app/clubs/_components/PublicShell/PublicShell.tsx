'use client';

import type { ReactNode } from 'react';
import { OverlayProvider } from '@volley/design-system';
import { SiteNav } from '../../../_components/SiteNav/SiteNav';
import { SiteFooter } from '../../../_sections/SiteFooter';
import { PLAYER_FOOTER } from '../../../players/players.data';
import { LINKS } from '../../../landing.data';
import { CLUBS_ROUTES } from '../../clubs.data';
import styles from '../../../Landing.module.css';

const NAV = [
  { href: CLUBS_ROUTES.players, label: 'Игрокам' },
  { href: CLUBS_ROUTES.catalog, label: 'Каталог групп' },
  { href: CLUBS_ROUTES.organizers, label: 'Организаторам' },
];

const FOOTER = PLAYER_FOOTER.map(col =>
  col.title === 'Игрокам'
    ? { ...col, links: [{ href: CLUBS_ROUTES.catalog, label: 'Каталог групп' }, { href: CLUBS_ROUTES.players, label: 'Как это работает' }] }
    : col,
);

interface PublicShellProps {
  current?: string;
  /** Шапка с навигацией игроков; false — без шапки (политика конфиденциальности, пример группы). */
  nav?: boolean;
  /** Подвал: игроков со ссылками (по умолчанию) или короткий — логотип на лендинг организаторов,
   *  подпись и копирайт, без каталога и ссылок (пример группы с лендинга, /demo). */
  footer?: 'players' | 'short';
  /** Подпись под логотипом в коротком подвале. */
  footerNote?: string;
  children: ReactNode;
}

/** Оболочка публичных страниц для игроков (каталог, страница группы): шапка и подвал лендинга, тосты и подтверждения. */
export function PublicShell({ current, nav = true, footer = 'players', footerNote, children }: PublicShellProps) {
  return (
    <OverlayProvider>
    <div className={styles.page}>
      {nav ? <SiteNav links={NAV} current={current} logoHref={CLUBS_ROUTES.players} startHref={LINKS.start} /> : null}
      <main id="top">{children}</main>
      {footer === 'short' ? (
        <SiteFooter columns={[]} logoHref={CLUBS_ROUTES.organizers} note={footerNote} />
      ) : (
        <SiteFooter columns={FOOTER} logoHref={CLUBS_ROUTES.players} note="Волейбольные группы вашего города: поиск, запись и оплата в Telegram." />
      )}
    </div>
    </OverlayProvider>
  );
}
