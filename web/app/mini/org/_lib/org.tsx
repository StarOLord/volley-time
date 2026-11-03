'use client';

import { useRouter } from 'next/navigation';
import { Chip, useActionSheet } from '@volley/design-system';
import type { VtEvent } from '../../../cabinet/cabinet.data';
import { setCurrentOrg, useCabinetOrgs } from '../../../cabinet/org.store';
import { MINI_ROUTES } from '../../routes';

/** Статус события для организатора: что требует действия (оплаты, очередь), иначе — всё в порядке. */
export function orgStatus(e: VtEvent) {
  if (e.st === 'Отменено') return <Chip tone="rose">Отменено</Chip>;
  if (e.st === 'Черновик') return <Chip tone="amber">Черновик</Chip>;
  if (e.closed) return <Chip tone="state">Запись закрыта</Chip>;
  if (e.wait) return <Chip tone="queue">Очередь · {e.wait}</Chip>;
  if (e.pending > 0) return <Chip tone="amber">{e.pending} ждут оплаты</Chip>;
  if (!e.joinedCount) return <Chip tone="state">записей нет</Chip>;
  return <Chip tone="grass">все оплатили</Chip>;
}

/** Шторка выбора организации — та же, что в сайдбаре кабинета (организации из /me): смена меняет данные всех экранов. */
export function useOrgSwitch() {
  const router = useRouter();
  const openSheet = useActionSheet();
  const { orgs, current } = useCabinetOrgs();
  return () =>
    openSheet({
      title: 'Организации',
      items: [
        ...orgs.map(o => ({
          label: o.name,
          sub: o.players ? `${o.players} игроков` : 'новая',
          checked: o.id === current?.id,
          onSelect: () => {
            setCurrentOrg(o);
            router.push(MINI_ROUTES.org);
          },
        })),
        'divider' as const,
        { icon: 'plus' as const, label: 'Создать новую группу', onSelect: () => router.push(MINI_ROUTES.newGroup) },
        { icon: 'user' as const, label: 'Перейти в режим игрока', onSelect: () => router.push(MINI_ROUTES.home) },
      ],
    });
}
