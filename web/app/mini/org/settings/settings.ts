import { VISIBLE_SETTINGS_TABS, type SettingsTabId } from '../../../cabinet/settings/settings.data';
import type { IconName } from '@volley/design-system';

/* Разделы настроек организации в Mini App — разделы кабинета, которые работают через API.
   «Опасная зона» в кабинете пока без API — в Mini App её нет. */

const MINI_TABS: Partial<Record<SettingsTabId, { icon: IconName; sub: string }>> = {
  profile: { icon: 'building', sub: 'логотип, название, город, описание' },
  access: { icon: 'globe', sub: 'страница группы, каталог, вступление' },
  booking: { icon: 'ticket', sub: 'абонементы, мест на игрока' },
  schedule: { icon: 'clock', sub: 'до какого срока игрок отменяет запись' },
  payments: { icon: 'wallet', sub: 'наличные, перевод, ЕРИП' },
  notifications: { icon: 'bell', sub: 'что бот присылает игрокам и организаторам' },
};

export const MINI_SETTINGS_TABS = VISIBLE_SETTINGS_TABS.flatMap(t => {
  const extra = MINI_TABS[t.id];
  return extra ? [{ id: t.id, label: t.label, ...extra }] : [];
});

export const isMiniSettingsTab = (v: string | undefined): v is SettingsTabId => MINI_SETTINGS_TABS.some(t => t.id === v);
