'use client';

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Schemas } from '@volley/api-client';
import { api, apiUrl, ApiRequestError, unwrap } from './client';

/* ---------- Админка платформы — /api/v1/admin/* (users.is_admin) ----------
   Организации (доступ, бесплатный период, credits, блокировка), счета на пакеты, пользователи, журнал.
   После любой мутации перечитывается всё под ['admin']. */

export type AdminOrg = Schemas['AdminOrgsDto']['items'][number];
export type AdminPurchase = Schemas['AdminPurchasesDto']['items'][number];
export type AdminUser = Schemas['AdminUsersDto']['items'][number];
export type AuditItem = Schemas['AuditDto']['items'][number];
export type AccessKind = AdminOrg['access']['kind'];
export type PurchaseStatus = 'pending' | 'paid' | 'cancelled' | 'all';
export type ClubReport = Schemas['ClubReportsDto']['items'][number];
export type ReportStatus = 'open' | 'resolved' | 'dismissed' | 'all';
export type ReportDecision = 'hidden' | 'blocked' | 'dismissed';
export type SupportThreadItem = Schemas['SupportThreadsDto']['items'][number];
export type SupportCounts = Schemas['SupportThreadsDto']['counts'];
export type SupportThread = Schemas['SupportThreadDto'];
export type SupportMessage = Schemas['SupportMessageDto'];
export type SupportStatus = SupportThread['status'];
/** Фильтр обращений: open — новые и в работе. */
export type SupportFilter = 'open' | SupportStatus | 'all';

export interface AdminOrgsFilter {
  q?: string;
  access?: AccessKind;
  blocked?: boolean;
}

const KEY = ['admin'] as const;
const bool = (b: boolean | undefined) => (b === undefined ? undefined : b ? ('true' as const) : ('false' as const));

export function useAdminOrgs(f: AdminOrgsFilter) {
  return useQuery({
    queryKey: [...KEY, 'orgs', f],
    queryFn: async () =>
      (await unwrap(
        api.GET('/api/v1/admin/orgs', { params: { query: { q: f.q || undefined, access: f.access, blocked: bool(f.blocked), limit: 200 } } }),
      )).items,
    placeholderData: keepPreviousData,
  });
}

export function useAdminPurchases(status: PurchaseStatus) {
  return useQuery({
    queryKey: [...KEY, 'purchases', status],
    queryFn: async () => (await unwrap(api.GET('/api/v1/admin/credit-purchases', { params: { query: { status } } }))).items,
    placeholderData: keepPreviousData,
  });
}

/** Жалобы на группы из каталога (постмодерация). */
export function useAdminReports(status: ReportStatus) {
  return useQuery({
    queryKey: [...KEY, 'reports', status],
    queryFn: async () => (await unwrap(api.GET('/api/v1/admin/reports', { params: { query: { status, limit: 100 } } }))).items,
    placeholderData: keepPreviousData,
  });
}

/* ---------- Поддержка ----------
   Пользователи пишут боту, ответы — отсюда. Новые сообщения подтягиваются опросом:
   список — раз в 15 с, открытая переписка — раз в 5 с (пока вкладка видна). */

export function useSupportThreads(status: SupportFilter, q = '') {
  return useQuery({
    queryKey: [...KEY, 'support', 'list', status, q],
    queryFn: () => unwrap(api.GET('/api/v1/admin/support/threads', { params: { query: { status, q: q || undefined, limit: 200 } } })),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
}

export function useSupportThread(id: string) {
  return useQuery({
    queryKey: [...KEY, 'support', 'thread', id],
    queryFn: () => unwrap(api.GET('/api/v1/admin/support/threads/{id}', { params: { path: { id } } })),
    refetchInterval: 5_000,
  });
}

/** Файл вложения — ссылка для <img> и «открыть». */
export const supportFileUrl = (messageId: string) => apiUrl(`/api/v1/admin/support/messages/${messageId}/file`);

export type SupportAction =
  | { kind: 'reply'; threadId: string; text: string; note: boolean }
  | { kind: 'file'; threadId: string; file: File; caption: string }
  | { kind: 'status'; threadId: string; status: SupportStatus };

/** Ответ, заметка, файл, статус. После ответа перечитываются обращения (список и переписка). */
export function useSupportAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: SupportAction): Promise<SupportMessage | undefined> => {
      switch (a.kind) {
        case 'reply':
          return unwrap(api.POST('/api/v1/admin/support/threads/{id}/messages', { params: { path: { id: a.threadId } }, body: { text: a.text, note: a.note } }));
        case 'status':
          await unwrap(api.POST('/api/v1/admin/support/threads/{id}/status', { params: { path: { id: a.threadId } }, body: { status: a.status } }));
          return undefined;
        case 'file': {
          // Файл — сырым телом (openapi-fetch шлёт JSON), имя и тип — в query
          const query = new URLSearchParams({ name: a.file.name || 'file', type: a.file.type || 'application/octet-stream', caption: a.caption });
          let res: Response;
          try {
            res = await fetch(apiUrl(`/api/v1/admin/support/threads/${a.threadId}/files?${query}`), {
              method: 'POST',
              credentials: 'include',
              headers: { 'content-type': 'application/octet-stream' },
              body: a.file,
            });
          } catch {
            throw new ApiRequestError(0, 'network', 'Нет связи с сервером');
          }
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new ApiRequestError(res.status, body.code ?? 'error', body.message ?? res.statusText, body.details);
          return body as SupportMessage;
        }
      }
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: [...KEY, 'support'] }),
  });
}

export function useAdminUsers(f: { q?: string; blocked?: boolean }) {
  return useQuery({
    queryKey: [...KEY, 'users', f],
    queryFn: async () =>
      (await unwrap(api.GET('/api/v1/admin/users', { params: { query: { q: f.q || undefined, blocked: bool(f.blocked), limit: 200 } } }))).items,
    placeholderData: keepPreviousData,
  });
}

export interface AuditFilter {
  orgId?: string;
  actorId?: string;
  action?: string;
}

/** Журнал действий: страницы по 50, следующая — по nextBefore. */
export function useAudit(f: AuditFilter) {
  return useInfiniteQuery({
    queryKey: [...KEY, 'audit', f],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/admin/audit', {
          params: { query: { orgId: f.orgId || undefined, actorId: f.actorId || undefined, action: f.action || undefined, before: pageParam, limit: 50 } },
        }),
      ),
    getNextPageParam: last => last.nextBefore ?? undefined,
  });
}

export type AdminAction =
  | { kind: 'trial'; orgId: string; days: number }
  | { kind: 'trialDecline'; orgId: string }
  | { kind: 'grant'; orgId: string; credits: number; comment: string }
  | { kind: 'blockOrg'; orgId: string; reason: string | null }
  | { kind: 'unblockOrg'; orgId: string }
  | { kind: 'confirmPurchase'; purchaseId: string }
  | { kind: 'cancelPurchase'; purchaseId: string; comment: string | null }
  | { kind: 'blockUser'; userId: string; reason: string | null }
  | { kind: 'unblockUser'; userId: string }
  | { kind: 'resolveReport'; reportId: string; decision: ReportDecision; reason: string | null }
  | { kind: 'catalog'; orgId: string; hidden: boolean; reason: string | null };

/** Действие админа. После ответа перечитываются все списки админки. */
export function useAdminAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: AdminAction): Promise<unknown> => {
      switch (a.kind) {
        case 'trial':
          return unwrap(api.POST('/api/v1/admin/orgs/{orgId}/trial', { params: { path: { orgId: a.orgId } }, body: { days: a.days } }));
        case 'trialDecline':
          return unwrap(api.POST('/api/v1/admin/orgs/{orgId}/trial/decline', { params: { path: { orgId: a.orgId } } }));
        case 'grant':
          return unwrap(
            api.POST('/api/v1/admin/orgs/{orgId}/credits', { params: { path: { orgId: a.orgId } }, body: { credits: a.credits, comment: a.comment } }),
          );
        case 'blockOrg':
          return unwrap(api.POST('/api/v1/admin/orgs/{orgId}/block', { params: { path: { orgId: a.orgId } }, body: { reason: a.reason } }));
        case 'unblockOrg':
          return unwrap(api.POST('/api/v1/admin/orgs/{orgId}/unblock', { params: { path: { orgId: a.orgId } } }));
        case 'confirmPurchase':
          return unwrap(api.POST('/api/v1/admin/credit-purchases/{purchaseId}/confirm', { params: { path: { purchaseId: a.purchaseId } } }));
        case 'cancelPurchase':
          return unwrap(
            api.POST('/api/v1/admin/credit-purchases/{purchaseId}/cancel', { params: { path: { purchaseId: a.purchaseId } }, body: { comment: a.comment } }),
          );
        case 'blockUser':
          return unwrap(api.POST('/api/v1/admin/users/{userId}/block', { params: { path: { userId: a.userId } }, body: { reason: a.reason } }));
        case 'unblockUser':
          return unwrap(api.POST('/api/v1/admin/users/{userId}/unblock', { params: { path: { userId: a.userId } } }));
        case 'resolveReport':
          return unwrap(
            api.POST('/api/v1/admin/reports/{id}/resolve', { params: { path: { id: a.reportId } }, body: { decision: a.decision, reason: a.reason } }),
          );
        case 'catalog':
          return unwrap(api.POST('/api/v1/admin/orgs/{orgId}/catalog', { params: { path: { orgId: a.orgId } }, body: { hidden: a.hidden, reason: a.reason } }));
      }
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}
