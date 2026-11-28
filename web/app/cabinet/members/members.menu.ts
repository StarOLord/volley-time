import type { MenuEntry } from '@volley/design-system';
import type { MemberConfirmKind } from './_components/MemberDialogs/MemberDialogs';
import type { Member } from './members.data';

/** Пункты меню «⋯» игрока — общие для страницы и демо. Первым у всех — «Карточка игрока» (окно со всем, что о нём
 *  известно). Заблокированный — разблокировать; участник — написать, начислить абонемент, сменить роль,
 *  заблокировать, удалить. Заявки — в блоке над таблицей, не в меню. */
export function memberMenu(
  m: Member,
  on: {
    open: (m: Member) => void;
    unblock: (m: Member) => void;
    issue: (m: Member) => void;
    role: (m: Member, role: 'organizer' | 'player') => void;
    confirm: (m: Member, kind: MemberConfirmKind) => void;
  },
): MenuEntry[] {
  const card: MenuEntry = { icon: 'user', label: 'Карточка игрока', onSelect: () => on.open(m) };
  if (m.status === 'blocked') return [card, 'divider', { icon: 'check', label: 'Разблокировать', onSelect: () => on.unblock(m) }];

  const items: MenuEntry[] = [card, 'divider'];
  if (m.tg) items.push({ icon: 'send', label: 'Написать в Telegram', onSelect: () => void window.open(`https://t.me/${m.tg}`, '_blank', 'noopener') });
  items.push({ icon: 'ticket', label: 'Начислить абонемент', onSelect: () => on.issue(m) });
  // Смена роли — только администратор ↔ игрок (как в API); владельца и тренера не меняем
  if (m.role === 'organizer' || m.role === 'player' || m.role === 'guest') {
    const next = m.role === 'organizer' ? 'player' : 'organizer';
    items.push({ icon: 'users', label: next === 'organizer' ? 'Сделать администратором' : 'Сделать игроком', onSelect: () => on.role(m, next) });
  }
  if (m.role !== 'owner') {
    items.push(
      'divider',
      { icon: 'ban', tone: 'danger', label: 'Заблокировать', onSelect: () => on.confirm(m, 'block') },
      { icon: 'trash', tone: 'danger', label: 'Удалить из группы', onSelect: () => on.confirm(m, 'remove') },
    );
  }
  return items;
}

