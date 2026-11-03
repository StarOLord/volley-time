'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Schemas } from '@volley/api-client';
import { ApiRequestError, api, unwrap } from './client';
import { useMe } from './me';

/* ---------- Credits, биллинг и бесплатный период организации ----------
   GET /orgs/:id/billing — баланс, доступ (access), расход по неделям, история, пакеты, счета, реквизиты.
   Публикация события стоит 1 credit (в бесплатный период — 0); не хватает — 402 credits_required.
   Ключ — под ['org', id]: мутации событий перечитывают его сами (баланс после публикации и возврата).
   Биллинг на платформе выключен (BILLING_ENABLED=false, запуск бесплатно) — публикация бесплатна,
   всё про credits и покупку в интерфейсе скрыто: флаг — useBillingEnabled(). Продажа пакетов закрыта
   (CREDITS_SALE_ENABLED=false) — «Купить» показывает окно «появится позже»: useCreditsSaleEnabled(). */

export type BillingDto = Schemas['BillingDto'];
export type OrgAccess = Schemas['AccessDto'];
export type CreditOp = BillingDto['history'][number];
export type CreditPackage = BillingDto['packages'][number];
export type CreditPurchase = Schemas['CreditsPurchaseDto'];
export type PurchaseResult = Schemas['CreditsPurchaseResponseDto'];

export const billingKey = (orgId: string | undefined) => ['org', orgId, 'billing'] as const;

export function useBilling(orgId: string | undefined) {
  return useQuery({
    queryKey: billingKey(orgId),
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/billing', { params: { path: { id: orgId! } } })),
    enabled: !!orgId,
    // Решение админа (период, оплата счёта) приходит извне — перечитываем при возврате на вкладку и раз в минуту
    refetchInterval: 60_000,
  });
}

function useInvalidateBilling(orgId: string | undefined) {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: billingKey(orgId) });
}

/** Счёт на пакет: номер счёта и реквизиты; credits начислятся после подтверждения оплаты админом. */
export function usePurchaseCredits(orgId: string | undefined) {
  const invalidate = useInvalidateBilling(orgId);
  return useMutation({
    mutationFn: (packageId: string) =>
      unwrap(api.POST('/api/v1/orgs/{id}/credits/purchase', { params: { path: { id: orgId! } }, body: { packageId } })),
    onSettled: invalidate,
  });
}

export function useCancelPurchase(orgId: string | undefined) {
  const invalidate = useInvalidateBilling(orgId);
  return useMutation({
    mutationFn: (purchaseId: string) =>
      unwrap(api.POST('/api/v1/orgs/{id}/credits/purchases/{purchaseId}/cancel', { params: { path: { id: orgId!, purchaseId } } })),
    onSettled: invalidate,
  });
}

/** Запрос бесплатного периода — только владелец, один раз. */
export function useRequestTrial(orgId: string | undefined) {
  const invalidate = useInvalidateBilling(orgId);
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/orgs/{id}/trial/request', { params: { path: { id: orgId! } } })),
    onSettled: invalidate,
  });
}

/** Платная публикация включена на платформе (GET /me → billingEnabled). Пока /me грузится — false:
 *  при бесплатном запуске credits не мелькают. */
export function useBillingEnabled() {
  return useMe().data?.billingEnabled === true;
}

/** Продажа пакетов credits открыта (GET /me → creditsSaleEnabled). Закрыта — доступ только через бесплатный период. */
export function useCreditsSaleEnabled() {
  return useMe().data?.creditsSaleEnabled === true;
}

/** Безлимит: бесплатный период одобрен и идёт. */
export const isUnlimited = (a: OrgAccess | undefined) => !!a?.unlimited;

/** 402 credits_required → сколько нужно и сколько на балансе; иначе null. */
export function creditsShortage(e: unknown): { required: number; balance: number } | null {
  if (!(e instanceof ApiRequestError) || e.status !== 402 || e.code !== 'credits_required') return null;
  const d = (e.details ?? {}) as { required?: unknown; balance?: unknown };
  return {
    required: typeof d.required === 'number' ? d.required : 1,
    balance: typeof d.balance === 'number' ? d.balance : 0,
  };
}

/** «14 ноября 2026». */
export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
