'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MiniHeader, MiniScreen, TabBar, useActionSheet, type TabBarItem } from '@volley/design-system';
import { initialsOf, toneOf } from '../../../_lib/api/format';
import { useMe } from '../../../_lib/api/me';
import { useSubsVisible } from '../../_lib/subs';
import { useOrgSwitch } from '../../org/_lib/org';
import { GroupMenu } from '../GroupMenu/GroupMenu';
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
  /** Парящая кнопка действия над контентом (экран события) — MiniScreen floatingFooter. */
  floatingFooter?: ReactNode;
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
  // Профиль — фото пользователя из Telegram; нет фото — монограмма его цветом
  const me = useMe().data;
  const name = me ? [me.user.firstName, me.user.lastName].filter(Boolean).join(' ') : '';
  const avatar = { src: me?.user.photoUrl ?? undefined, initials: initialsOf(name), tone: me ? toneOf(me.user.id) : ('neutral' as const) };
  const subsTab = useSubsVisible();
  const items: TabBarItem[] = [
    { key: 'home', label: 'Главная', icon: 'home', href: MINI_ROUTES.home, active: isActive(MINI_ROUTES.home, true) || pathname.startsWith('/mini/events') || isActive(MINI_ROUTES.notifications) },
    ...(subsTab ? [{ key: 'subs', label: 'Абонементы', icon: 'ticket' as const, href: MINI_ROUTES.subs, active: isActive(MINI_ROUTES.subs) }] : []),
    { key: 'me', label: 'Профиль', avatar, href: MINI_ROUTES.profile, active: isActive(MINI_ROUTES.profile) || isActive(MINI_ROUTES.bookings) },
  ];
  return <TabBar compact items={items} linkAs={Link} />;
}

function OrgTabs() {
  const isActive = useActive();
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const openSheet = useActionSheet();
  const switchOrg = useOrgSwitch();

  // «Меню группы» (решение 25.11.2026, вариант 5): шапка группы и плитки — GroupMenu в content шторки,
  // под ними — «Перейти в режим игрока» серой строкой (как «Управление группой» в «Моих группах» игрока)
  const menu = () =>
    openSheet({
      'aria-label': 'Меню группы',
      cancelLabel: 'Закрыть',
      content: close => <GroupMenu onClose={close} onSwitch={switchOrg} />,
      items: [{ variant: 'link', icon: 'user', label: 'Перейти в режим игрока', onSelect: () => router.push(MINI_ROUTES.home) }],
    });

  const items: TabBarItem[] = [
    // Первая вкладка — «Обзор» (главная организатора: касса, оплаты, события), а не «События»
    { key: 'home', label: 'Обзор', icon: 'home', href: MINI_ROUTES.org, active: isActive(MINI_ROUTES.org, true) || pathname.startsWith('/mini/org/events') || isActive(MINI_ROUTES.orgNotifications) || isActive(MINI_ROUTES.orgReports) },
    { key: 'members', label: 'Игроки', icon: 'users', href: MINI_ROUTES.orgMembers, active: isActive(MINI_ROUTES.orgMembers) },
    { key: 'cash', label: 'Касса', icon: 'wallet', href: MINI_ROUTES.orgLedger, active: isActive(MINI_ROUTES.orgLedger) || isActive(MINI_ROUTES.orgPayments) },
    { key: 'menu', label: 'Меню', icon: 'menu', onSelect: menu },
  ];
  return <TabBar items={items} linkAs={Link} />;
}

/** Экран Mini App: MiniScreen + MiniHeader + таб-бар роли. «Назад» ведёт на родительский экран. */
export function MiniPage({ title, sub, lead, back, actions, footer, floatingFooter, tabs, padding, children }: MiniPageProps) {
  const router = useRouter();
  const onBack = back ? () => router.push(back) : undefined;
  useTelegramBack(onBack);
  return (
    <MiniScreen
      header={title || lead || onBack || actions ? <MiniHeader title={title} sub={sub} lead={lead} onBack={onBack} actions={actions} /> : undefined}
      footer={footer}
      floatingFooter={floatingFooter}
      tabBar={tabs === 'player' ? <PlayerTabs /> : tabs === 'org' ? <OrgTabs /> : undefined}
      padding={padding}
    >
      {children}
    </MiniScreen>
  );
}
