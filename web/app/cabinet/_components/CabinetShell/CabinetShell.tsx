'use client';

import { Fragment, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Avatar,
  Caption,
  Card,
  Icon,
  Logo,
  Menu,
  Numeral,
  OverlayProvider,
  SideNav,
  Skeleton,
  WebShell,
  type SideNavSection,
} from '@volley/design-system';
import { OrgAvatar } from '../../../_components/OrgAvatar/OrgAvatar';
import { isApiError } from '../../../_lib/api/client';
import type { MeOrg } from '../../../_lib/api/me';
import { useBilling, useBillingEnabled } from '../../../_lib/api/billing';
import { setCurrentOrg, useCabinetOrgs, useCurrentOrgId, useOrgRef } from '../../org.store';
import { CABINET_ROUTES } from '../../routes';
import { CabinetPage } from '../CabinetPage/CabinetPage';
import styles from './CabinetShell.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

/** Разделы сайдбара — один список без подписей секций, «Настройки» последним. «Абонементы» видны всегда:
 *  выключенный модуль открывается размытым превью с кнопкой «Включить». Уведомления — кнопка в шапке
 *  (CabinetPage), биллинг — плашка Credits внизу сайдбара (27.11.2026). */
function useSections(): SideNavSection[] {
  const pathname = usePathname() ?? '';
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
      items: [
        item('dashboard', 'Обзор', 'home'),
        item('events', 'События', 'calendar'),
        item('members', 'Игроки', 'users'),
        item('coaches', 'Тренеры', 'user'),
        item('venues', 'Площадки', 'pin'),
        item('plans', 'Абонементы', 'ticket'),
        item('ledger', 'Касса', 'wallet'),
        item('reports', 'Отчёты', 'chart'),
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
          {current ? <OrgAvatar org={avatarOf(current)} label={false} /> : <Avatar size="sm" tone="neutral" aria-hidden />}
          <span className={styles.orgText}>
            <span className={styles.orgName}>{current?.name ?? 'Загружаем…'}</span>
            <span className={styles.orgSub}>{current ? orgSub(current) : '…'}</span>
          </span>
          <Icon name="chevronD" size={14} className={styles.orgChevron} />
        </Card>
      }
    />
  );
}

/** Плашка Credits внизу сайдбара — ссылка на «Credits & биллинг» целиком: щеврон справа, под курсором темнеет.
 *  Бесплатный период — безлимит: «∞ · ещё N дн.». Баланс и доступ — GET /orgs/:id/billing. */
function CreditsTile() {
  const pathname = usePathname() ?? '';
  const billing = useBilling(useCurrentOrgId()).data;
  const access = billing?.access;
  const unlimited = !!access?.unlimited;
  const title = unlimited ? 'Бесплатный период' : 'Credits';
  const value = !billing ? '—' : unlimited ? '∞' : String(billing.balance);
  const sub = !billing
    ? '…'
    : unlimited && access
      ? `ещё ${access.daysLeft} дн.`
      : access?.kind === 'requested'
        ? 'запрос отправлен'
        : billing.balance > 0
          ? 'осталось'
          : 'закончились';
  return (
    <Card
      as={Link}
      {...{ href: CABINET_ROUTES.billing }}
      variant="tone"
      radius="tile"
      hover
      className={styles.credits}
      aria-current={pathname === CABINET_ROUTES.billing ? 'page' : undefined}
      aria-label={`${title}: ${unlimited ? 'без ограничений' : value}, ${sub}. Открыть «Credits и биллинг»`}
    >
      <span className={styles.creditsBody}>
        <Caption as="span" tone="mute">{title}</Caption>
        <span className={styles.creditsRow}>
          <Numeral size="lg">{value}</Numeral>
          <Caption as="span" tone="mute">{sub}</Caption>
        </span>
      </span>
      <Icon name="chevronR" size={16} className={styles.creditsChevron} />
    </Card>
  );
}

function Sidebar() {
  const sections = useSections();
  const billingEnabled = useBillingEnabled();
  return (
    <>
      <div className={styles.brand}>
        <Logo href={CABINET_ROUTES.dashboard} />
      </div>
      <OrgSwitch />
      <SideNav sections={sections} linkAs={Link} aria-label="Разделы кабинета" />
      {/* Серая плитка: баланс не должен спорить с навигацией. Биллинг выключен (запуск бесплатно) — плитки нет. */}
      {billingEnabled ? <CreditsTile /> : null}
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
        {org ? (
          <Fragment key={org.id}>{children}</Fragment>
        ) : (
          // Пока грузится /me и выбирается организация — болванка страницы, а не пустая колонка
          <CabinetPage title={<Skeleton size="xl" width={220} />}>
            <ListSkeleton rows={6} label="Загружаем кабинет" />
          </CabinetPage>
        )}
      </WebShell>
    </OverlayProvider>
  );
}
