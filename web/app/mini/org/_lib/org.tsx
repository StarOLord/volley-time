'use client';

import { useRouter } from 'next/navigation';
import { Chip, useActionSheet } from '@volley/design-system';
import type { VtEvent } from '../../../cabinet/cabinet.data';
import { setCurrentOrg, useCabinetOrgs } from '../../../cabinet/org.store';
import { OrgAvatar } from '../../../_components/OrgAvatar/OrgAvatar';
import { orgPlayersLabel } from '../../mini.data';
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

/** Шторка «Мои группы» организатора — по образцу шторки игрока на главной (решение 25.11.2026): логотип и
 *  «роль · N игроков» у каждой группы, текущая — светло-синей плашкой; переходы — строки-ссылки «Создать группу» и «Перейти в режим игрока» одной серой панелью под списком;
 *  кнопка — «Закрыть». Смена группы меняет данные всех экранов. */
export function useOrgSwitch() {
  const router = useRouter();
  const openSheet = useActionSheet();
  const { orgs, current } = useCabinetOrgs();
  return () =>
    openSheet({
      title: 'Мои группы',
      cancelLabel: 'Закрыть',
      items: [
        ...orgs.map(o => ({
          lead: <OrgAvatar org={{ id: o.id, name: o.name, logo: o.logoUrl ?? undefined }} size="lg" label={false} />,
          label: o.name,
          description: orgPlayersLabel(o.role, o.players),
          checked: o.id === current?.id,
          onSelect: () => {
            setCurrentOrg(o);
            router.push(MINI_ROUTES.org);
          },
        })),
        // Строки-ссылки одной серой панелью (25.11.2026, были плитки) — как «Перейти в режим игрока» в «Меню группы»
        { variant: 'link' as const, icon: 'plus' as const, label: 'Создать группу', onSelect: () => router.push(MINI_ROUTES.newGroup) },
        { variant: 'link' as const, icon: 'user' as const, label: 'Перейти в режим игрока', onSelect: () => router.push(MINI_ROUTES.home) },
      ],
    });
}
