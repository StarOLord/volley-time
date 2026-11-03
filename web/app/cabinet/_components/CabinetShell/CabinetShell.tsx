'use client';

import { Fragment, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Button,
  Caption,
  Card,
  Chip,
  Icon,
  Logo,
  Menu,
  Numeral,
  OverlayProvider,
  SideNav,
  WebShell,
  type SideNavSection,
} from '@volley/design-system';
import { OrgAvatar } from '../../../_components/OrgAvatar/OrgAvatar';
import { isApiError } from '../../../_lib/api/client';
import { unreadOf, useFeed } from '../../../_lib/api/feed';
import type { MeOrg } from '../../../_lib/api/me';
import { useOrgData } from '../../org.data';
import { useBilling, useBillingEnabled } from '../../../_lib/api/billing';
import { setCurrentOrg, useCabinetOrgs, useCurrentOrgId, useOrgRef } from '../../org.store';
import { CABINET_ROUTES } from '../../routes';
import styles from './CabinetShell.module.css';

/** Разделы сайдбара. «Абонементы» видны всегда: выключенный модуль открывается размытым превью с кнопкой «Включить». */
function useSections(): SideNavSection[] {
  const pathname = usePathname() ?? '';
  // Непрочитанные уведомления текущей организации (лента организатора) — счётчик у пункта «Уведомления»
  const unread = unreadOf(useFeed('organizer', useCurrentOrgId()).data?.items).length;
  // Биллинг выключен (запуск бесплатно) — раздела «Credits & биллинг» нет
  const billingEnabled = useBillingEnabled();
  const isActive = (href: string) =>
    href === CABINET_ROUTES.dashboard ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  const item = (key: keyof typeof CABINET_ROUTES, label: string, icon: SideNavSection['items'][number]['icon']) => ({
    key,
    label,
    icon,
    href: CABINET_ROUTES[key],
    active: isActive(CABINET_ROUTES[key]),
  });
  return [
    {
      title: 'Организация',
      items: [
        item('dashboard', 'Обзор', 'home'),
        item('events', 'События', 'calendar'),
        item('members', 'Игроки', 'users'),
        item('plans', 'Абонементы', 'ticket'),
        item('ledger', 'Касса', 'wallet'),
        item('reports', 'Отчёты', 'chart'),
      ],
    },
    {
      title: 'Платформа',
      items: [
        { ...item('notifications', 'Уведомления', 'bell'), badge: unread ? <Chip size="sm" tone="solid">{unread}</Chip> : undefined },
        ...(billingEnabled ? [item('billing', 'Credits & биллинг', 'card')] : []),
        item('settings', 'Настройки', 'settings'),
      ],
    },
  ];
}

const ROLE_WORD: Record<string, string> = { owner: 'Owner', organizer: 'Organizer' };

/** «Owner · 14 игр.» — подпись организации в переключателе. */
const orgSub = (o: MeOrg) => `${ROLE_WORD[o.role] ?? o.role} · ${o.players ? `${o.players} игр.` : 'новая'}`;
const avatarOf = (o: MeOrg) => ({ id: o.id, name: o.name, logo: o.logoUrl ?? undefined });

/** Переключатель организации (организации — из GET /me): выбор меняет данные всего кабинета и ведёт
 *  на обзор (открытое событие или игрок другой организации там не существуют). */
function OrgSwitch() {
  const router = useRouter();
  const { orgs, current } = useCabinetOrgs();
  const { org } = useOrgData();
  return (
    <Menu
      align="left"
      label="Сменить организацию"
      className={styles.orgMenu}
      items={[
        ...orgs.map(o => ({
          label: o.name,
          sub: orgSub(o),
          checked: o.id === current?.id,
          lead: <OrgAvatar org={avatarOf(o)} label={false} />,
          onSelect: () => {
            if (o.id === current?.id) return;
            setCurrentOrg(o);
            router.push(CABINET_ROUTES.dashboard);
          },
        })),
        'divider',
        { label: 'Создать новую', icon: 'plus', onSelect: () => router.push(CABINET_ROUTES.organizationNew) },
      ]}
      trigger={
        <Card as="button" {...{ type: "button" }} variant="tone" radius="btn" className={styles.orgSwitch}>
          <OrgAvatar org={current ? avatarOf(current) : org} label={false} />
          <span className={styles.orgText}>
            <span className={styles.orgName}>{current?.name ?? org.name}</span>
            <span className={styles.orgSub}>{current ? orgSub(current) : '…'}</span>
          </span>
          <Icon name="chevronD" size={14} className={styles.orgChevron} />
        </Card>
      }
    />
  );
}

function Sidebar() {
  const sections = useSections();
  const billingEnabled = useBillingEnabled();
  const billing = useBilling(useCurrentOrgId()).data;
  const access = billing?.access;
  const unlimited = !!access?.unlimited;
  return (
    <>
      <div className={styles.brand}>
        <Logo href={CABINET_ROUTES.dashboard} />
      </div>
      <OrgSwitch />
      <SideNav sections={sections} linkAs={Link} aria-label="Разделы кабинета" />
      {/* Серая плитка: баланс не должен спорить с навигацией. Баланс и доступ — GET /orgs/:id/billing.
          Биллинг выключен (запуск бесплатно) — плитки нет. */}
      {billingEnabled ? (
        <Card variant="tone" radius="tile" className={styles.credits}>
          <Caption tone="mute">Credits</Caption>
          <div className={styles.creditsRow}>
            <Numeral size="lg" aria-label={unlimited ? 'Без ограничений' : undefined}>
              {!billing ? '—' : unlimited ? '∞' : billing.balance}
            </Numeral>
            <Caption tone="mute">{unlimited && access ? `ещё ${access.daysLeft} дн.` : 'осталось'}</Caption>
          </div>
          {/* Бесплатный период: покупать нечего. Не запрошен / ждёт — ведём к запросу. */}
          {unlimited || !billing ? null : (
            <Button variant="accent" size="sm" fullWidth href={CABINET_ROUTES.billing} className={styles.creditsBtn}>
              {access?.kind === 'none' && access.canRequestTrial ? 'Бесплатный период' : access?.kind === 'requested' ? 'Запрос отправлен' : 'Пополнить'}
            </Button>
          )}
        </Card>
      ) : null}
    </>
  );
}

/** Сессия и организация кабинета. Нет сессии (401) — на вход; управлять нечем (игрок, блокировка) —
 *  тоже на вход: там экраны «Нет доступа» / «Доступ приостановлен». `?org=<id>` (выбор на экране входа)
 *  открывает эту организацию и убирается из адреса. Выбранная организация запоминается. */
function useCabinetSession() {
  const { orgs, current, isLoading, error } = useCabinetOrgs();
  const ref = useOrgRef();

  useEffect(() => {
    if (isLoading) return;
    // Неудачное перечитывание /me (429, сеть, 5xx) при уже загруженных данных — не повод выходить:
    // на вход только без сессии (401) или когда управлять нечем
    if (isApiError(error, 401) || !orgs.length) {
      const back = window.location.pathname + window.location.search;
      window.location.replace(isApiError(error, 401) ? `/login?next=${encodeURIComponent(back)}` : '/login');
      return;
    }
    const url = new URL(window.location.href);
    const fromLink = orgs.find(o => o.id === url.searchParams.get('org'));
    if (url.searchParams.has('org')) {
      url.searchParams.delete('org');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    const pick = fromLink ?? current;
    if (pick && (pick.id !== ref?.id || pick.slug !== ref?.slug)) setCurrentOrg(pick);
  }, [isLoading, error, orgs, current, ref]);

  // Экран рисуется, когда выбранная организация совпала с сохранённой — данные не мигают чужой организацией.
  return current && current.id === ref?.id ? current : undefined;
}

/** Оболочка кабинета: сайдбар + основная колонка; оверлеи (тосты, подтверждения, шторки) — на весь кабинет. */
export function CabinetShell({ children }: { children: ReactNode }) {
  // Смена организации пересоздаёт страницу: её состояние (списки, формы) заново берётся из данных новой организации
  const org = useCabinetSession();
  return (
    <OverlayProvider>
      <WebShell sidebar={<Sidebar />} sidebarLabel="Навигация кабинета" compactBrand={<Logo href={CABINET_ROUTES.dashboard} />}>
        {org ? <Fragment key={org.id}>{children}</Fragment> : null}
      </WebShell>
    </OverlayProvider>
  );
}
