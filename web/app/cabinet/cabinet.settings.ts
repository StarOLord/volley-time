'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Schemas } from '@volley/api-client';
import { useToast } from '@volley/design-system';
import { api, errorText, unwrap } from '../_lib/api/client';
import { useCurrentOrgId } from './org.store';

/* ---------- Настройки группы — GET / PATCH /api/v1/orgs/:id/settings ----------
   Любой экран читает одно значение, переключатель пишет сюда же — тумблер не может разойтись
   с настройкой, которой управляет. Изменение применяется сразу (оптимистично) и уходит в API;
   ошибка — откат и тост. Срок отмены в API — минуты до начала (0 — в любое время). */

export const CANCEL_CUTOFFS = ['в любое время', 'за 1 ч', 'за 2 ч', 'за 6 ч', 'за 24 ч'] as const;
export type CancelCutoff = (typeof CANCEL_CUTOFFS)[number];

const CUTOFF_MIN: Record<CancelCutoff, number> = { 'в любое время': 0, 'за 1 ч': 60, 'за 2 ч': 120, 'за 6 ч': 360, 'за 24 ч': 1440 };
/** «Отмена запрещена» — самый большой срок, который принимает API (неделя). */
const NO_CANCEL_MIN = 7 * 24 * 60;

export interface GroupSettings {
  subsOn: boolean;
  maxSeats: number;
  cancelAllowed: boolean;
  cancelCutoff: CancelCutoff;
}

type SettingsDto = Schemas['OrgSettingsDto'];

const DEFAULTS: GroupSettings = { subsOn: false, maxSeats: 3, cancelAllowed: true, cancelCutoff: 'за 6 ч' };

function fromDto(s: SettingsDto): GroupSettings {
  const cutoff = (Object.entries(CUTOFF_MIN) as [CancelCutoff, number][]).find(([, m]) => m === s.cancelCutoffMin)?.[0];
  return {
    subsOn: s.subscriptionsEnabled,
    maxSeats: s.maxSeatsPerPlayer,
    cancelAllowed: s.cancelCutoffMin < NO_CANCEL_MIN,
    cancelCutoff: cutoff ?? 'за 6 ч',
  };
}

function patchOf<K extends keyof GroupSettings>(cur: GroupSettings, key: K, value: GroupSettings[K]): Partial<SettingsDto> {
  const next = { ...cur, [key]: value };
  if (key === 'subsOn') return { subscriptionsEnabled: next.subsOn };
  if (key === 'maxSeats') return { maxSeatsPerPlayer: next.maxSeats };
  return { cancelCutoffMin: next.cancelAllowed ? CUTOFF_MIN[next.cancelCutoff] : NO_CANCEL_MIN };
}

export const settingsKey = (orgId: string | undefined) => ['org', orgId, 'settings'] as const;

export function useOrgSettings(orgId: string | undefined) {
  return useQuery({
    queryKey: settingsKey(orgId),
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/settings', { params: { path: { id: orgId! } } })),
    enabled: !!orgId,
  });
}

export type SetGroupSetting = <K extends keyof GroupSettings>(key: K, value: GroupSettings[K]) => void;

/** PATCH /orgs/:id/settings: применяется сразу (оптимистично), ошибка — откат и тост с текстом сервера
 *  (409 merchant_required / erip_required у онлайн-способов оплаты). */
export function useSaveOrgSettings(orgId: string | undefined) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: Partial<SettingsDto>) => unwrap(api.PATCH('/api/v1/orgs/{id}/settings', { params: { path: { id: orgId! } }, body })),
    onMutate: async body => {
      await qc.cancelQueries({ queryKey: settingsKey(orgId) });
      const prev = qc.getQueryData<SettingsDto>(settingsKey(orgId));
      if (prev) qc.setQueryData(settingsKey(orgId), { ...prev, ...body });
      return { prev };
    },
    onError: (e, _b, ctx) => {
      if (ctx?.prev) qc.setQueryData(settingsKey(orgId), ctx.prev);
      toast(errorText(e), { tone: 'danger' });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['org', orgId] }),
  });
}

/** Настройки группы с подпиской: [значения, setter]. Пока не загрузились — значения по умолчанию. */
/** Третий элемент — настройки загружены: до этого вместо значений — DEFAULTS, и выключенный по умолчанию модуль
 *  (абонементы) нельзя показывать «выключенным» — экран рисует болванки. */
export function useGroupSettings(): [GroupSettings, SetGroupSetting, boolean] {
  const orgId = useCurrentOrgId();
  const q = useOrgSettings(orgId);
  const settings = q.data ? fromDto(q.data) : DEFAULTS;
  const save = useSaveOrgSettings(orgId);
  const set: SetGroupSetting = (key, value) => {
    if (orgId) save.mutate(patchOf(settings, key, value));
  };
  return [settings, set, !!q.data];
}
