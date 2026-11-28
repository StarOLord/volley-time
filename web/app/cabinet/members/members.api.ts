'use client';

import { useCallback, useMemo, useRef } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AvatarTone } from '@volley/design-system';
import type { Schemas } from '@volley/api-client';
import { api, unwrap } from '../../_lib/api/client';
import { ME_KEY } from '../../_lib/api/me';
import type { Member, MemberApiTab, MemberRole } from './members.data';

/* ---------- Игроки группы — /api/v1/orgs/:id/members ----------
   Список вкладки и счётчики всех вкладок приходят одним ответом. Решения (принять, отклонить,
   заблокировать, роль, удалить) — POST / PATCH / DELETE, после них список и /me перечитываются. */

type MemberDto = Schemas['MembersResponseDto']['items'][number];
export type MemberCounts = Schemas['MembersResponseDto']['counts'];

const TONES: AvatarTone[] = ['flame', 'ink', 'amber', 'grass', 'orange'];
/** Цвет монограммы — стабильный по id. */
const toneOf = (id: string) => TONES[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];
const initials = (first: string, last: string | null) =>
  ((first[0] ?? '') + (last?.[0] ?? first[1] ?? '')).toUpperCase();

const VIA: Record<string, string> = {
  catalog: 'со страницы группы',
  invite: 'по приглашению',
  bot: 'через бота',
  created: 'создатель группы',
};

/** «только что», «12 мин», «3 ч», «2 дн». */
export function since(iso: string | null, now = Date.now()): string {
  if (!iso) return '—';
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} ч` : `${Math.floor(h / 24)} дн`;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');

/** DTO участника → тип экрана. Посещений, абонементов и долгов в API этапа 1 ещё нет — нули. */
export function memberFromDto(m: MemberDto): Member {
  return {
    id: m.userId,
    name: m.name,
    init: initials(m.firstName, m.lastName),
    tone: toneOf(m.userId),
    role: m.role as MemberRole,
    status: m.status,
    tg: m.tg ?? '',
    position: VIA[m.joinedVia] ?? m.joinedVia,
    trainings: 0,
    lastSeen: m.status === 'request' ? since(m.requestedAt) : '—',
    sub: null,
    debt: 0,
    creditKop: m.creditKop,
    photo: m.photoUrl ?? undefined,
    joined: m.joinedAt ? shortDate(m.joinedAt) : undefined,
    joinedAt: m.joinedAt ?? undefined,
  };
}

const membersKey = (orgId: string | undefined, tab?: MemberApiTab) => ['org', orgId, 'members', ...(tab ? [tab] : [])] as const;

/** Участники вкладки и счётчики. Список перечитывается раз в 20 с — новые заявки приходят без перезагрузки. */
export function useMembers(orgId: string | undefined, tab: MemberApiTab) {
  return useQuery({
    queryKey: membersKey(orgId, tab),
    queryFn: async () => {
      const r = await unwrap(api.GET('/api/v1/orgs/{id}/members', { params: { path: { id: orgId! }, query: { tab } } }));
      return { items: r.items.map(memberFromDto), counts: r.counts };
    },
    enabled: !!orgId,
    placeholderData: keepPreviousData,
    refetchInterval: 20_000,
  });
}

export type MemberAction =
  | { kind: 'approve' | 'decline' | 'block' | 'unblock' | 'remove'; member: Member }
  | { kind: 'role'; member: Member; role: 'organizer' | 'player' | 'guest' };

/** Решение организатора по участнику. */
export function useMemberAction(orgId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: MemberAction) => {
      const path = { id: orgId!, userId: a.member.id };
      switch (a.kind) {
        case 'approve':
          return unwrap(api.POST('/api/v1/orgs/{id}/members/{userId}/approve', { params: { path } }));
        case 'decline':
          return unwrap(api.POST('/api/v1/orgs/{id}/members/{userId}/decline', { params: { path } }));
        case 'block':
          return unwrap(api.POST('/api/v1/orgs/{id}/members/{userId}/block', { params: { path } }));
        case 'unblock':
          return unwrap(api.POST('/api/v1/orgs/{id}/members/{userId}/unblock', { params: { path } }));
        case 'remove':
          return unwrap(api.DELETE('/api/v1/orgs/{id}/members/{userId}', { params: { path } }));
        case 'role':
          return unwrap(api.PATCH('/api/v1/orgs/{id}/members/{userId}/role', { params: { path }, body: { role: a.role } }));
      }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: membersKey(orgId) });
      void qc.invalidateQueries({ queryKey: ME_KEY }); // число игроков — в переключателе
    },
  });
}

const withScheme = (link: string) => (link.startsWith('http') ? link : `https://${link}`);

/** Invite-ссылка организации: первая действующая, нет — создаём.
 *  Создание — одно на хук: повторные вызовы `get()`, пока POST в полёте, ждут тот же запрос
 *  (иначе каждый ререндер окна приглашения слал новый POST — до 429). Список приглашений
 *  дочитывается до решения «создать», чтобы не плодить ссылки, пока GET ещё грузится. */
export function useInviteLink(orgId: string | undefined) {
  const qc = useQueryClient();
  const key = useMemo(() => ['org', orgId, 'invites'] as const, [orgId]);
  const query = useQuery({
    queryKey: key,
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/invites', { params: { path: { id: orgId! } } })),
    enabled: !!orgId,
  });
  const pending = useRef<Promise<string> | null>(null);
  /** Ссылка с https:// — создаётся при первом обращении. */
  const get = useCallback((): Promise<string> => {
    pending.current ??= (async () => {
      const list = await qc.ensureQueryData({
        queryKey: key,
        queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/invites', { params: { path: { id: orgId! } } })),
      });
      const found = list.items[0]?.link;
      if (found) return withScheme(found);
      const created = await unwrap(api.POST('/api/v1/orgs/{id}/invites', { params: { path: { id: orgId! } } }));
      await qc.invalidateQueries({ queryKey: key });
      return withScheme(created.link);
    })().finally(() => {
      pending.current = null;
    });
    return pending.current;
  }, [qc, key, orgId]);
  const link = query.data?.items[0]?.link;
  return { link: link ? withScheme(link) : undefined, get };
}

/* ---------- Окно игрока (26.11.2026): его записи и платежи в группе ---------- */

export type MemberBooking = Schemas['MemberBookingsDto']['items'][number];

/** Записи игрока на события группы — последние 100 (посещения, неявки, отмены). Только пока окно открыто. */
export function useMemberBookings(orgId: string | undefined, userId: string | undefined) {
  return useQuery({
    queryKey: ['org', orgId, 'members', 'bookings', userId] as const,
    queryFn: async () =>
      (await unwrap(api.GET('/api/v1/orgs/{id}/members/{userId}/bookings', { params: { path: { id: orgId!, userId: userId! } } }))).items,
    enabled: !!orgId && !!userId,
  });
}

/** Все платежи игрока в группе (любой статус, новые сверху) — с чеками. Только пока окно открыто. */
export function useMemberPayments(orgId: string | undefined, userId: string | undefined) {
  return useQuery({
    queryKey: ['org', orgId, 'payments', 'all', userId] as const,
    queryFn: async () =>
      (await unwrap(api.GET('/api/v1/orgs/{id}/payments', { params: { path: { id: orgId! }, query: { status: 'all', userId } } }))).items,
    enabled: !!orgId && !!userId,
  });
}
