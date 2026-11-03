import { useQuery } from '@tanstack/react-query';
import type { Schemas } from '@volley/api-client';
import { api, unwrap } from './client';

/* GET /me — кто вошёл, его организации с ролями и доступ к кабинету (ok / no-access / blocked). */

export type Me = Schemas['MeResponseDto'];
export type MeOrg = Me['orgs'][number];

export const ME_KEY = ['me'] as const;

export const fetchMe = () => unwrap(api.GET('/api/v1/me'));

export function useMe(enabled = true) {
  return useQuery({ queryKey: ME_KEY, queryFn: fetchMe, enabled });
}

/** Роли, которым открыт кабинет. */
export const canManage = (o: MeOrg) => (o.role === 'owner' || o.role === 'organizer') && !o.blocked;
