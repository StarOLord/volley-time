'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button, Caption, Heading, OverlayProvider, Phone, Segmented } from '@volley/design-system';
import { MiniAuth } from '../../_lib/auth';
import type { MiniRole as Role } from '../../_lib/role';
import { canManage, useMe } from '../../../_lib/api/me';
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
          <MiniAuth>
            <StartRole />
            {children}
          </MiniAuth>
        </OverlayProvider>
      </Phone>
    </div>
  );
}

/** Раздел при запуске (решение 25.11.2026): администратор группы (владелец или организатор) всегда попадает
 *  в режим организатора; игрок — на главную игрока. Ссылка запуска с параметром важнее: startapp=organizer —
 *  организатор, приглашение org_<code> и startapp=player — игрок. Срабатывает один раз, когда /me загружен,
 *  и только если Mini App открылся на главной игрока (глубокая ссылка на событие или оплату не перехватывается). */
function StartRole() {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const me = useMe().data;
  const launch = useRef<{ path: string; done: boolean }>({ path: pathname, done: false });

  useEffect(() => {
    if (launch.current.done || launch.current.path !== MINI_ROUTES.home) return;
    const start = startRole();
    if (start === 'organizer') {
      launch.current.done = true;
      router.replace(MINI_ROUTES.org);
      return;
    }
    if (start !== null) {
      launch.current.done = true;
      return;
    }
    if (!me) return;
    launch.current.done = true;
    // Человек уже ушёл с главной, пока грузился /me, — его выбор важнее
    if (pathname === MINI_ROUTES.home && me.orgs.some(canManage)) router.replace(MINI_ROUTES.org);
  }, [me, pathname, router]);

  return null;
}
