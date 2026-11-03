'use client';

import { useSyncExternalStore } from 'react';
import { usePlayerGroups, type PlayerGroup } from '../_lib/api/player';

/* ---------- Текущая группа игрока в Mini App ----------
   Группы — из GET /me/memberships; здесь только выбор, запоминается в браузере. Выбора нет или группы
   больше нет в списке — первая группа. Записи, абонементы и лента — из API (_lib/api/player.ts). */

const STORAGE_KEY = 'vt-mini-group';
let current: string | null = null;
let restored = false;
const listeners = new Set<() => void>();

function restore() {
  if (restored || typeof window === 'undefined') return;
  restored = true;
  try {
    current = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* хранилище недоступно — группа определится по списку групп */
  }
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const snapshot = () => {
  restore();
  return current;
};

export function setGroup(id: string) {
  current = id;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* не запомнится — выбор действует до перезагрузки */
  }
  listeners.forEach(fn => fn());
}

/** Текущая группа игрока и все его группы. */
export function useGroup(): { group: PlayerGroup | undefined; groups: PlayerGroup[]; isLoading: boolean; error: unknown } {
  const id = useSyncExternalStore(subscribe, snapshot, () => null);
  const { groups, isLoading, error } = usePlayerGroups();
  return { group: groups.find(g => g.id === id) ?? groups[0], groups, isLoading, error };
}
