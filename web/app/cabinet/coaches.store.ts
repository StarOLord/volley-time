'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '../_lib/api/client';
import { coachesKey, useOrgCoaches, type CoachDto } from '../_lib/api/events';
import { useCurrentOrgId } from './org.store';

/* ---------- Тренеры — /api/v1/orgs/:id/coaches ----------
   Раздел «Тренеры» и форма события читают один запрос: тренер, добавленный из формы, сразу виден в разделе. */

export type Coach = CoachDto;

/** Тренеры организации (пока грузятся — пустой список). */
export function useCoaches(orgId?: string): Coach[] {
  const current = useCurrentOrgId();
  return useOrgCoaches(orgId ?? current).data ?? [];
}

/** Добавить или переименовать тренера. */
export function useSaveCoach(orgId?: string) {
  const current = useCurrentOrgId();
  const id = orgId ?? current;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (c: { id?: string; name: string }): Promise<Coach> =>
      c.id
        ? unwrap(api.PATCH('/api/v1/orgs/{id}/coaches/{coachId}', { params: { path: { id: id!, coachId: c.id } }, body: { name: c.name } }))
        : unwrap(api.POST('/api/v1/orgs/{id}/coaches', { params: { path: { id: id! } }, body: { name: c.name, userId: null } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: coachesKey(id) }),
  });
}

/** Убрать тренера из выбора (в API — архив: события с ним остаются). */
export function useRemoveCoach(orgId?: string) {
  const current = useCurrentOrgId();
  const id = orgId ?? current;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (coachId: string) => unwrap(api.DELETE('/api/v1/orgs/{id}/coaches/{coachId}', { params: { path: { id: id!, coachId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: coachesKey(id) }),
  });
}
