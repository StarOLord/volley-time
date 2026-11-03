'use client';

import { useSyncExternalStore } from 'react';
import { canManage, useMe, type MeOrg } from '../_lib/api/me';

/* ---------- Текущая организация кабинета — одно хранилище ----------
   Организации пользователя — из GET /api/v1/me (роль owner / organizer). Переключатель в сайдбаре
   пишет сюда выбранную, экраны читают её; выбор запоминается в браузере.
   Разделы следующих этапов (события, касса, абонементы…) ещё на демо-фикстурах: они берут данные
   по ключу фикстуры OrgId — VolleyTime Минск (slug vt-minsk) свою, любая другая организация —
   пустую фикстуру «новой организации». */

/** Ключ демо-фикстуры раздела, который ещё не переведён на API. */
export type OrgId = 'vt-minsk' | 'spike';

export const DEFAULT_ORG_ID: OrgId = 'vt-minsk';
const STORAGE_KEY = 'vt-cabinet-org';

/** Фикстура организации по её slug. */
export const fixtureOf = (slug?: string | null): OrgId => (slug === 'vt-minsk' ? 'vt-minsk' : 'spike');

/** Выбранная организация: id из API и slug (по нему — фикстура). */
export interface OrgRef {
  id: string;
  slug: string;
}

let current: OrgRef | null = null;
let restored = false;
const listeners = new Set<() => void>();

/** Выбор из прошлого визита — один раз, только в браузере. */
function restore() {
  if (restored || typeof window === 'undefined') return;
  restored = true;
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as OrgRef | null;
    if (saved && typeof saved.id === 'string' && typeof saved.slug === 'string') current = saved;
  } catch {
    /* хранилище недоступно или старый формат — организация определится по /me */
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

/** Выбрать организацию. */
export function setCurrentOrg(org: OrgRef) {
  restore();
  if (current?.id === org.id && current.slug === org.slug) return;
  current = { id: org.id, slug: org.slug };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    /* не запомнится — переключение всё равно сработает до перезагрузки */
  }
  listeners.forEach(fn => fn());
}

/** Выбранная организация (id и slug) с подпиской. На сервере и при гидратации — null. */
export function useOrgRef(): OrgRef | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Ключ фикстуры текущей организации вне React (сеттеры других хранилищ). */
export function getOrgId(): OrgId {
  return fixtureOf(snapshot()?.slug ?? DEFAULT_ORG_ID);
}

/** Ключ фикстуры текущей организации с подпиской. */
export function useOrgId(): OrgId {
  return fixtureOf(useOrgRef()?.slug ?? DEFAULT_ORG_ID);
}

/** Данные фикстуры, привязанные к организации: каждая видит свою копию. */
export function useByOrg<T>(byOrg: Record<OrgId, T>): T {
  return byOrg[useOrgId()];
}

/** Организации, которыми пользователь управляет (переключатель кабинета), и выбранная из них.
 *  Выбор из браузера, которого больше нет в списке, — первая организация. */
export function useCabinetOrgs(): { orgs: MeOrg[]; current: MeOrg | undefined; isLoading: boolean; error: unknown } {
  const me = useMe();
  const ref = useOrgRef();
  const orgs = me.data?.orgs.filter(canManage) ?? [];
  const current = orgs.find(o => o.id === ref?.id) ?? orgs[0];
  return { orgs, current, isLoading: me.isLoading, error: me.error };
}

/** id выбранной организации для запросов к API. */
export function useCurrentOrgId(): string | undefined {
  return useCabinetOrgs().current?.id;
}
