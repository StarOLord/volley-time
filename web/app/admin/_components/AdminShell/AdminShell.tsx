'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button, Caption, Card, Chip, EmptyState, Logo, OverlayProvider, SideNav, WebShell, type SideNavSection } from '@volley/design-system';
import { errorText, isApiError } from '../../../_lib/api/client';
import { useAdminPurchases, useAdminOrgs, useAdminReports, useSupportThreads } from '../../../_lib/api/admin';
import { useMe } from '../../../_lib/api/me';
import { CABINET_ROUTES } from '../../../cabinet/routes';
import { ADMIN_ROUTES } from '../../admin.data';
import styles from './AdminShell.module.css';
import { ListSkeleton } from '../../../_components/LoadingBlocks/LoadingBlocks';

/** Разделы админки; счётчики — запросы бесплатного периода, счета, ждущие оплаты, открытые жалобы, обращения, ждущие ответа. */
function useSections(): SideNavSection[] {
  const pathname = usePathname() ?? '';
  const requests = useAdminOrgs({ access: 'requested' }).data?.length ?? 0;
  const pending = useAdminPurchases('pending').data?.length ?? 0;
  const reports = useAdminReports('open').data?.length ?? 0;
  const support = useSupportThreads('open').data?.counts.waiting ?? 0;
  const badge = (n: number) => (n ? <Chip size="sm" tone="solid">{n}</Chip> : undefined);
  const item = (key: keyof typeof ADMIN_ROUTES, label: string, icon: SideNavSection['items'][number]['icon'], n = 0) => ({
    key,
    label,
    icon,
    href: ADMIN_ROUTES[key],
    active: key === 'orgs' ? pathname === ADMIN_ROUTES.orgs : pathname.startsWith(ADMIN_ROUTES[key]),
    badge: badge(n),
  });
  return [
    {
      title: 'Платформа',
      items: [
        item('orgs', 'Организации', 'building', requests),
        item('purchases', 'Счета', 'card', pending),
        item('support', 'Поддержка', 'chat', support),
        item('reports', 'Жалобы', 'flag', reports),
        item('users', 'Пользователи', 'users'),
        item('audit', 'Журнал', 'clock'),
      ],
    },
  ];
}

function Sidebar() {
  return (
    <>
      <div className={styles.brand}>
        <Logo href={ADMIN_ROUTES.orgs} />
        <Caption tone="mute" className={styles.role}>
          Админка платформы
        </Caption>
      </div>
      <SideNav sections={useSections()} linkAs={Link} aria-label="Разделы админки" />
      <Button variant="ghost" size="sm" icon="chevronL" href={CABINET_ROUTES.dashboard} className={styles.back}>
        В кабинет
      </Button>
    </>
  );
}

/** Оболочка админки: доступ — по user.isAdmin из GET /me. Нет сессии — на вход; не админ — «Нет доступа». */
export function AdminShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const unauthorized = isApiError(me.error, 401);
  useEffect(() => {
    if (unauthorized) window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [unauthorized]);

  if (unauthorized) return null;
  if (me.isLoading) {
    return (
      <main className={styles.denied}>
        <ListSkeleton rows={4} label="Проверяем доступ" className={styles.checking} />
      </main>
    );
  }
  if (!me.data?.user.isAdmin) {
    return (
      <main className={styles.denied}>
        <Card variant="paper" className={styles.deniedCard}>
          <EmptyState
            icon="settings"
            tone="rose"
            title={me.error ? 'Не удалось проверить доступ' : 'Нет доступа'}
            description={me.error ? errorText(me.error) : 'Админка открыта только администраторам платформы Volley Time.'}
            actions={
              <Button size="sm" href={CABINET_ROUTES.dashboard}>
                В кабинет
              </Button>
            }
          />
        </Card>
      </main>
    );
  }
  return (
    <OverlayProvider>
      <WebShell sidebar={<Sidebar />} sidebarLabel="Навигация админки" compactBrand={<Logo href={ADMIN_ROUTES.orgs} />}>
        {children}
      </WebShell>
    </OverlayProvider>
  );
}
