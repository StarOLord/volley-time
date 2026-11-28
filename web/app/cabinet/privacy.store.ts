'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '../_lib/api/client';
import { useCurrentOrgId } from './org.store';

/* ---------- Приватность организации — GET / PATCH /api/v1/orgs/:id/privacy ----------
   Настройки кабинета («Доступ и видимость») пишут сюда; каталог групп (/clubs) и публичная
   страница группы (/<slug>) читают то же с бэкенда — переключатель не может разойтись с тем, что видит игрок.
   listed   — группа в общем каталоге; false — страница открывается только по прямой ссылке;
   joinMode — open: игрок вступает сразу; approval: подаёт заявку, организатор принимает её
              в «Игроки» (карточка заявок над таблицей). Invite-ссылка из бота пускает без заявки в обоих режимах. */

export type JoinMode = 'open' | 'approval';

export interface OrgPrivacy {
  listed: boolean;
  joinMode: JoinMode;
}

export const privacyKey = (orgId: string | undefined) => ['org', orgId, 'privacy'] as const;

/** Приватность текущей организации: [значения или undefined до загрузки, сохранить (оптимистично)]. */
export function useOrgPrivacy() {
  const orgId = useCurrentOrgId();
  const qc = useQueryClient();
  const key = privacyKey(orgId);
  const query = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/privacy', { params: { path: { id: orgId! } } })),
    enabled: !!orgId,
  });
  const mutation = useMutation({
    mutationFn: (patch: Partial<OrgPrivacy>) =>
      unwrap(api.PATCH('/api/v1/orgs/{id}/privacy', { params: { path: { id: orgId! } }, body: patch })),
    onMutate: async patch => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<OrgPrivacy>(key);
      if (prev) qc.setQueryData<OrgPrivacy>(key, { ...prev, ...patch });
      return { prev };
    },
    onError: (_e, _patch, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: data => qc.setQueryData(key, data),
    // Профиль организации (GET /orgs/:id) тоже несёт listed / joinMode. Только он: перечитывать здесь
    // саму приватность нельзя — ответ может прийти после следующего переключения и затереть его.
    onSettled: () => qc.invalidateQueries({ queryKey: ['org', orgId], exact: true }),
  });
  return { privacy: query.data as OrgPrivacy | undefined, isLoading: query.isLoading, error: query.error, save: mutation.mutateAsync };
}
