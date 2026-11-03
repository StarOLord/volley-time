'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '../_lib/api/client';
import { useOrgVenues, venuesKey, type VenueDto } from '../_lib/api/events';
import { useCurrentOrgId } from './org.store';
import { PROFILE } from './settings/settings.data';

/* ---------- Залы и площадки — /api/v1/orgs/:id/venues ----------
   Настройки и форма события читают один запрос: зал, добавленный из формы события, сразу виден
   в настройках, и наоборот. Аренда в API — копейки в час (rateKop), на экране — Br. */

export interface Venue {
  id: string;
  name: string;
  address: string;
  /** Аренда в час, Br; null — не указана. */
  rate: number | null;
}

const fromDto = (v: VenueDto): Venue => ({ id: v.id, name: v.name, address: v.address, rate: v.rateKop === null ? null : v.rateKop / 100 });

/** Залы выбранной организации (пока грузятся — пустой список). */
export function useVenues(): Venue[] {
  return (useOrgVenues(useCurrentOrgId()).data ?? []).map(fromDto);
}

/** Добавить или обновить зал. */
export function useSaveVenue() {
  const orgId = useCurrentOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: Omit<Venue, 'id'> & { id?: string }): Promise<Venue> => {
      const body = { name: v.name, address: v.address, rateKop: v.rate === null ? null : Math.round(v.rate * 100) };
      const dto = v.id
        ? await unwrap(api.PATCH('/api/v1/orgs/{id}/venues/{venueId}', { params: { path: { id: orgId!, venueId: v.id } }, body }))
        : await unwrap(api.POST('/api/v1/orgs/{id}/venues', { params: { path: { id: orgId! } }, body }));
      return fromDto(dto);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: venuesKey(orgId) }),
  });
}

/** Убрать зал из выбора (в API — архив: события с ним остаются). */
export function useRemoveVenue() {
  const orgId = useCurrentOrgId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.DELETE('/api/v1/orgs/{id}/venues/{venueId}', { params: { path: { id: orgId!, venueId: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: venuesKey(orgId) }),
  });
}

/** «15 Br/ч» или пусто. */
export const venueRate = (v: Venue) => (v.rate ? `${v.rate} Br/ч` : '');

/** Яндекс Карты с поиском по адресу зала в городе организации — в новой вкладке. */
export function venueMapUrl(v: Venue): string {
  return `https://yandex.ru/maps/?text=${encodeURIComponent(`${PROFILE.city}, ${v.address}`)}`;
}
