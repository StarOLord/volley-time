'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState } from '@volley/design-system';
import { errorText } from '../../_lib/api/client';
import { useCabinetOrgs } from '../../cabinet/org.store';
import { MiniPage } from '../_components/MiniPage/MiniPage';
import { MINI_ROUTES } from '../routes';
import styles from './OrgGate.module.css';
import { ListSkeleton } from '../../_components/LoadingBlocks/LoadingBlocks';

/** Раздел организатора открыт только тому, кто управляет группой (owner / organizer из GET /me).
 *  Своей группы нет — экран «Создать группу» вместо чужих демо-данных; вернуться к играм — «Я игрок». */
export default function OrgLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { orgs, isLoading, error } = useCabinetOrgs();
  if (isLoading) return <MiniPage><ListSkeleton lead="badge" rows={4} label="Загружаем группу" /></MiniPage>;
  if (orgs.length) return <>{children}</>;
  return (
    <MiniPage title="Организатор">
      <Card variant="paper" className={styles.card}>
        <EmptyState
          icon="building"
          title={error ? 'Не удалось загрузить группы' : 'Своей группы пока нет'}
          description={
            error
              ? errorText(error)
              : 'Создайте группу — получите ссылку-приглашение для игроков, расписание, оплаты и кассу прямо в Telegram.'
          }
          actions={
            <>
              <Button size="sm" icon="plus" onClick={() => router.push(MINI_ROUTES.newGroup)}>
                Создать группу
              </Button>
              <Button size="sm" variant="ghost" onClick={() => router.push(MINI_ROUTES.home)}>
                Я игрок
              </Button>
            </>
          }
        />
      </Card>
    </MiniPage>
  );
}
