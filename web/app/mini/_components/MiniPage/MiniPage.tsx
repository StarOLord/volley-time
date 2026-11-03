'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MiniHeader, MiniScreen, TabBar, useActionSheet, useToast, type TabBarItem } from '@volley/design-system';
import { useBilling, useBillingEnabled } from '../../../_lib/api/billing';
import { useCreditsSaleSoon } from '../../../_components/useCreditsSaleSoon';
import { useGroupSettings } from '../../../cabinet/cabinet.settings';
import { useCurrentOrgId } from '../../../cabinet/org.store';
import { useOrgSwitch } from '../../org/_lib/org';
import { useTelegramBack } from '../../_lib/telegram';
import { MINI_ROUTES } from '../../routes';

export interface MiniPageProps {
  /** Заголовок экрана. Нет ни заголовка, ни lead, ни «назад», ни действий — шапки нет. */
  title?: ReactNode;
  sub?: ReactNode;
  /** Вместо заголовка — свой блок (переключатель группы на главной). */
  lead?: ReactNode;
  /** Родительский экран: есть — в шапке «назад» (и системная кнопка Telegram). */
  back?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  /** Таб-бар раздела: игрока или организатора. */
  tabs?: 'player' | 'org';
  padding?: 'md' | 'none';
  children?: ReactNode;
}

/** Активная вкладка — по адресу: раздел и всё вложенное в него. */
function useActive() {
  const pathname = usePathname() ?? '';
  return (href: string, exact = false) => (exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
}

function PlayerTabs() {
  const isActive = useActive();
  const pathname = usePathname() ?? '';
  const items: TabBarItem[] = [
    { key: 'home', label: 'Главная', icon: 'home', href: MINI_ROUTES.home, active: isActive(MINI_ROUTES.home, true) || pathname.startsWith('/mini/events') || isActive(MINI_ROUTES.notifications) },
    { key: 'subs', label: 'Абонементы', icon: 'ticket', href: MINI_ROUTES.subs, active: isActive(MINI_ROUTES.subs) },
    { key: 'me', label: 'Профиль', icon: 'user', href: MINI_ROUTES.profile, active: isActive(MINI_ROUTES.profile) || isActive(MINI_ROUTES.bookings) },
  ];
  return <TabBar items={items} linkAs={Link} />;
}

function OrgTabs() {
  const isActive = useActive();
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const toast = useToast();
  const openSheet = useActionSheet();

  const switchOrg = useOrgSwitch();
  // Биллинг выключен (запуск бесплатно) — пункта «Купить credits» нет
  const billingEnabled = useBillingEnabled();
  // Продажа credits закрыта — вместо «в веб-кабинете» окно «покупка появится позже»
  const orgId = useCurrentOrgId();
  const access = useBilling(billingEnabled ? orgId : undefined).data?.access;
  const saleSoon = useCreditsSaleSoon(orgId, 'mini');
  // Абонементы выключены — пункт остаётся (как в сайдбаре кабинета) и ведёт на «Включить абонементы»
  const [{ subsOn }] = useGroupSettings();

  const menu = () =>
    openSheet({
      title: 'Меню организации',
      items: [
        { icon: 'plus', label: 'Создать тренировку', onSelect: () => router.push(MINI_ROUTES.orgEventNew) },
        { icon: 'calendar', label: 'Все события', onSelect: () => router.push(MINI_ROUTES.orgEvents) },
        { icon: 'ticket', label: 'Абонементы', sub: subsOn ? undefined : 'выключены', onSelect: () => router.push(MINI_ROUTES.orgPlans) },
        { icon: 'chart', label: 'Отчёт за месяц', onSelect: () => router.push(MINI_ROUTES.orgReports) },
        { icon: 'bell', label: 'Уведомления', onSelect: () => router.push(MINI_ROUTES.orgNotifications) },
        ...(billingEnabled ? [{ icon: 'card' as const, label: 'Купить credits', onSelect: () => saleSoon({ access }) || toast('Покупка credits — в веб-кабинете') }] : []),
        { icon: 'settings', label: 'Настройки группы', onSelect: () => router.push(MINI_ROUTES.orgSettings) },
        'divider',
        { icon: 'building', label: 'Сменить организацию', onSelect: switchOrg },
        { icon: 'user', label: 'Перейти в режим игрока', onSelect: () => router.push(MINI_ROUTES.home) },
      ],
    });

  const items: TabBarItem[] = [
    { key: 'home', label: 'События', icon: 'calendar', href: MINI_ROUTES.org, active: isActive(MINI_ROUTES.org, true) || pathname.startsWith('/mini/org/events') || isActive(MINI_ROUTES.orgNotifications) || isActive(MINI_ROUTES.orgReports) },
    { key: 'members', label: 'Игроки', icon: 'users', href: MINI_ROUTES.orgMembers, active: isActive(MINI_ROUTES.orgMembers) },
    { key: 'cash', label: 'Касса', icon: 'wallet', href: MINI_ROUTES.orgLedger, active: isActive(MINI_ROUTES.orgLedger) || isActive(MINI_ROUTES.orgPayments) },
    { key: 'menu', label: 'Меню', icon: 'menu', onSelect: menu },
  ];
  return <TabBar items={items} linkAs={Link} />;
}

/** Экран Mini App: MiniScreen + MiniHeader + таб-бар роли. «Назад» ведёт на родительский экран. */
export function MiniPage({ title, sub, lead, back, actions, footer, tabs, padding, children }: MiniPageProps) {
  const router = useRouter();
  const onBack = back ? () => router.push(back) : undefined;
  useTelegramBack(onBack);
  return (
    <MiniScreen
      header={title || lead || onBack || actions ? <MiniHeader title={title} sub={sub} lead={lead} onBack={onBack} actions={actions} /> : undefined}
      footer={footer}
      tabBar={tabs === 'player' ? <PlayerTabs /> : tabs === 'org' ? <OrgTabs /> : undefined}
      padding={padding}
    >
      {children}
    </MiniScreen>
  );
}
