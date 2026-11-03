'use client';

import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, isApiError, unwrap } from '../_lib/api/client';
import { ME_KEY } from '../_lib/api/me';
import { clubFromPage, fetchClubPageLive, type ClubPageDto } from './clubs.api';
import type { Club } from './clubs.data';

/* ---------- Страница группы в браузере и участие игрока ----------
   Сервер отдаёт страницу из кеша ISR (без сессии); в браузере GET /clubs/:slug перечитывается с cookie —
   так приходят статус игрока (myStatus) и свежая приватность.
   none      — не вступал (или вышел);
   requested — заявка отправлена, ждёт организатора (группа «По заявке»);
   member    — в группе: записывается на игры в Mini App;
   declined  — организатор отклонил заявку: можно подать новую;
   blocked   — организатор заблокировал игрока: вступить нельзя.
   Вступление — POST /clubs/:slug/join, отзыв заявки и выход — DELETE /clubs/:slug/join.
   Без входа — на /login?next=<страница группы>, после входа игрок возвращается сюда. */

export type Membership = 'none' | 'requested' | 'member' | 'declined' | 'blocked';

const MEMBERSHIP: Record<string, Membership> = { active: 'member', requested: 'requested', declined: 'declined', blocked: 'blocked' };
const membershipOf = (s: ClubPageDto['myStatus']): Membership => (s ? MEMBERSHIP[s] ?? 'none' : 'none');

const clubKey = (slug: string) => ['club', slug] as const;

/** Группа и статус игрока: сначала — данные сервера, затем — свежие из браузера.
 *  live=false (демо-страница «Пример группы») — перечитывания нет, показываются переданные данные. */
export function useClubPage(initial: ClubPageDto, { live = true }: { live?: boolean } = {}): { club: Club; membership: Membership; known: boolean } {
  const query = useQuery({
    queryKey: clubKey(initial.slug),
    queryFn: () => fetchClubPageLive(initial.slug),
    initialData: initial,
    initialDataUpdatedAt: 0, // серверная копия без сессии — сразу перечитать
    enabled: live,
  });
  const dto = query.data;
  const club = useMemo(() => clubFromPage(dto), [dto]);
  return { club, membership: membershipOf(dto.myStatus), known: query.isFetchedAfterMount };
}

/** Вступить / подать заявку (join) или отозвать заявку / выйти (leave). */
export function useMembershipAction(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (kind: 'join' | 'leave') =>
      kind === 'join'
        ? unwrap(api.POST('/api/v1/clubs/{slug}/join', { params: { path: { slug } } }))
        : unwrap(api.DELETE('/api/v1/clubs/{slug}/join', { params: { path: { slug } } })),
    onError: e => {
      if (isApiError(e, 401)) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: clubKey(slug) });
      void qc.invalidateQueries({ queryKey: ME_KEY });
    },
  });
}
