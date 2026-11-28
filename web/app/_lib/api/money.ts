'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { idempotencyKey, type Schemas } from '@volley/api-client';
import { api, unwrap } from './client';

/* ---------- Деньги организации: платежи, касса, абонементы ----------
   Суммы — копейки (`*Kop`). После любой денежной мутации перечитывается всё, что под ['org', id]:
   касса, сводка, платежи, события (оплаты мест), абонементы. */

export type PaymentItem = Schemas['PaymentsListDto']['items'][number];
export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'refunded' | 'refund_due' | 'all';
export type LedgerDto = Schemas['LedgerDto'];
export type LedgerItem = LedgerDto['items'][number];
export type LedgerView = 'all' | 'in' | 'out' | 'players' | 'categories';
export type LedgerSort = 'new' | 'old' | 'amount';
export type SummaryDto = Schemas['SummaryDto'];
export type PlanDto = Schemas['PlanDto'];
export type PlanInput = Schemas['PlanInputDto'];
export type SubItem = Schemas['SubsDto']['items'][number];
export type SubsKpi = Schemas['SubsDto']['kpi'];
export type SubState = 'all' | 'active' | 'expiring' | 'expired' | 'pending' | 'queued';
/** Способы, которые подтверждает организатор: наличные, перевод и свой ЕРИП организации. */
export type OfflineMethod = 'cash' | 'transfer' | 'erip';

const orgKey = (orgId: string | undefined) => ['org', orgId] as const;
const idem = () => ({ 'Idempotency-Key': idempotencyKey() });

function useInvalidateOrg(orgId: string | undefined) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: orgKey(orgId) });
    void qc.invalidateQueries({ queryKey: ['event'] });
  };
}

/* ---------- Платежи ---------- */

/** Платежи организации; по умолчанию — ждут подтверждения. Перечитываются раз в 30 с. */
export function usePayments(orgId: string | undefined, status: PaymentStatus = 'pending') {
  return useQuery({
    queryKey: [...orgKey(orgId), 'payments', status],
    queryFn: async () =>
      (await unwrap(api.GET('/api/v1/orgs/{id}/payments', { params: { path: { id: orgId! }, query: { status } } }))).items,
    enabled: !!orgId,
    refetchInterval: 30_000,
  });
}

export type PaymentDecision =
  | { kind: 'confirm'; id: string }
  | { kind: 'reject'; id: string; reason?: string }
  | { kind: 'refund'; id: string; comment?: string };

/** Решение организатора по платежу: подтвердить (→ касса), отклонить, вернуть (сторно). */
export function usePaymentDecision(orgId: string | undefined) {
  const invalidate = useInvalidateOrg(orgId);
  return useMutation({
    mutationFn: (d: PaymentDecision) => {
      const params = { path: { id: d.id } };
      switch (d.kind) {
        case 'confirm':
          return unwrap(api.POST('/api/v1/payments/{id}/confirm', { params, headers: idem() }));
        case 'reject':
          return unwrap(api.POST('/api/v1/payments/{id}/reject', { params, body: { reason: d.reason ?? null } }));
        case 'refund':
          return unwrap(api.POST('/api/v1/payments/{id}/refund', { params, body: { comment: d.comment ?? null } }));
      }
    },
    onSettled: invalidate,
  });
}

/** Организатор принял деньги за запись сам — сразу в кассу (POST /bookings/:id/payments { received: true }). */
export function useReceivePayment(orgId: string | undefined) {
  const invalidate = useInvalidateOrg(orgId);
  return useMutation({
    mutationFn: ({ bookingId, method }: { bookingId: string; method: OfflineMethod }) =>
      unwrap(
        api.POST('/api/v1/bookings/{id}/payments', {
          params: { path: { id: bookingId } },
          headers: idem(),
          body: { method, received: true },
        }),
      ),
    onSettled: invalidate,
  });
}

/* ---------- Касса ---------- */

export function useLedger(orgId: string | undefined, q: { view: LedgerView; period?: string; sort: LedgerSort }) {
  return useQuery({
    queryKey: [...orgKey(orgId), 'ledger', q.view, q.period, q.sort],
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/ledger', { params: { path: { id: orgId! }, query: q } })),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
  });
}

/** Сводка кассы: баланс, неделя, долги, ждущие платежи и последние недели (дашборд, KPI кассы). */
export function useLedgerSummary(orgId: string | undefined, weeks = 4) {
  return useQuery({
    queryKey: [...orgKey(orgId), 'ledger-summary', weeks],
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/ledger/summary', { params: { path: { id: orgId! }, query: { weeks } } })),
    enabled: !!orgId,
  });
}

export type LedgerEntryInput = Schemas['LedgerEntryInputDto'];

export function useCreateLedgerEntry(orgId: string | undefined) {
  const invalidate = useInvalidateOrg(orgId);
  return useMutation({
    mutationFn: (body: LedgerEntryInput) =>
      unwrap(api.POST('/api/v1/orgs/{id}/ledger', { params: { path: { id: orgId! } }, headers: idem(), body })),
    onSuccess: invalidate,
  });
}

/** Сторно записи кассы (удаления нет). */
export function useReverseLedgerEntry(orgId: string | undefined) {
  const invalidate = useInvalidateOrg(orgId);
  return useMutation({
    mutationFn: ({ id, comment }: { id: string; comment?: string }) =>
      unwrap(api.POST('/api/v1/ledger/{id}/reverse', { params: { path: { id } }, headers: idem(), body: { comment: comment ?? null } })),
    onSuccess: invalidate,
  });
}

/* ---------- Абонементы ---------- */

export const plansKey = (orgId: string | undefined) => [...orgKey(orgId), 'plans'] as const;

export function usePlans(orgId: string | undefined) {
  return useQuery({
    queryKey: plansKey(orgId),
    queryFn: async () => (await unwrap(api.GET('/api/v1/orgs/{id}/plans', { params: { path: { id: orgId! } } }))).items,
    enabled: !!orgId,
  });
}

/** Создать план или изменить (id). */
export function useSavePlan(orgId: string | undefined) {
  const invalidate = useInvalidateOrg(orgId);
  return useMutation({
    mutationFn: ({ id, ...body }: PlanInput & { id?: string }) =>
      id
        ? unwrap(api.PATCH('/api/v1/orgs/{id}/plans/{planId}', { params: { path: { id: orgId!, planId: id } }, body }))
        : unwrap(api.POST('/api/v1/orgs/{id}/plans', { params: { path: { id: orgId! } }, body })),
    onSuccess: invalidate,
  });
}

/** Статус плана (в продаже / скрыт / черновик) или «популярный». */
export function usePatchPlan(orgId: string | undefined) {
  const invalidate = useInvalidateOrg(orgId);
  return useMutation({
    mutationFn: ({ id, ...body }: Schemas['PlanPatchDto'] & { id: string }) =>
      unwrap(api.PATCH('/api/v1/orgs/{id}/plans/{planId}', { params: { path: { id: orgId!, planId: id } }, body })),
    onSettled: invalidate,
  });
}

export function useSubscriptions(orgId: string | undefined, state: SubState = 'all') {
  return useQuery({
    queryKey: [...orgKey(orgId), 'subscriptions', state],
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/subscriptions', { params: { path: { id: orgId! }, query: { state } } })),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
  });
}

/** Организатор выдаёт абонемент игроку и сразу принимает оплату. */
export function useIssueSubscription(orgId: string | undefined) {
  const invalidate = useInvalidateOrg(orgId);
  return useMutation({
    mutationFn: (body: Schemas['IssueDto']) =>
      unwrap(api.POST('/api/v1/orgs/{id}/subscriptions', { params: { path: { id: orgId! } }, headers: idem(), body })),
    onSuccess: invalidate,
  });
}
