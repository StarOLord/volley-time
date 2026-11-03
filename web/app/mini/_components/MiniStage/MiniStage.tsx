'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button, Caption, Heading, OverlayProvider, Phone, Segmented } from '@volley/design-system';
import { MiniAuth } from '../../_lib/auth';
import { rememberRole, savedRole, type MiniRole as Role } from '../../_lib/role';
import { startRole, useTelegramInit } from '../../_lib/telegram';
import { MINI_ROUTES } from '../../routes';
import styles from './MiniStage.module.css';

/** Сцена Mini App: телефон по центру, слева — переключатель роли для демо.
 *  На телефоне (≤ 480px) сцены нет — только экран, как в Telegram. */
export function MiniStage({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const role: Role = pathname.startsWith(MINI_ROUTES.org) ? 'org' : 'player';
  useTelegramInit();

  // Ссылка запуска организатора (startapp=organizer или ?role=organizer) открывает его главную;
  // запуск без параметра — раздел, в котором человек был в прошлый раз
  useEffect(() => {
    const start = startRole();
    if (pathname === MINI_ROUTES.home && (start === 'organizer' || (start === null && savedRole() === 'org'))) router.replace(MINI_ROUTES.org);
    // только при первом открытии
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => rememberRole(role), [role]);

  return (
    <div className={styles.stage}>
      <aside className={styles.side}>
        <Caption tone="mute">Telegram Mini App</Caption>
        <Heading as="p" size="3xl" font="body" className={styles.title}>
          Volley Time
        </Heading>
        <p className={styles.text}>
          Игрок записывается на тренировки, отмечает оплату и платит абонементом. Организатор ведёт события,
          подтверждает оплаты и кассу — прямо в Telegram.
        </p>
        <Segmented
          aria-label="Роль"
          fullWidth
          value={role}
          onChange={(v: Role) => router.push(v === 'org' ? MINI_ROUTES.org : MINI_ROUTES.home)}
          options={[
            { value: 'player', label: 'Игрок' },
            { value: 'org', label: 'Организатор' },
          ]}
          className={styles.roles}
        />
        <Button variant="ghost" size="sm" icon="arrowR" iconPosition="right" href="/cabinet" className={styles.cabinet}>
          Веб-кабинет организатора
        </Button>
      </aside>
      <Phone className={styles.phone}>
        <OverlayProvider>
          <MiniAuth>{children}</MiniAuth>
        </OverlayProvider>
      </Phone>
    </div>
  );
}
