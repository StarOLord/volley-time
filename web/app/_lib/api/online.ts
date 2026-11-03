'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { idempotencyKey, type Schemas } from '@volley/api-client';
import { api, unwrap } from './client';
import { eventKey } from './events';

/* ---------- Онлайн-оплата через bePaid (BACKEND_PLAN §5.11) ----------
   Мерчант группы: GET / PUT / DELETE /orgs/:id/merchant (подключает владелец; секрет после сохранения не отдаётся).
   Оплата игрока: POST /bookings/:id/payments/online или /orgs/:id/plans/:planId/purchase/online {method: card}
   → redirectUrl страницы оплаты (в Mini App — Telegram.WebApp.openLink). ЕРИП — свой у организации, не здесь. Результат приходит
   webhook-ом провайдера; экран «Оплата» (/mini/pay/return?payment=) опрашивает GET /payments/:id, пока платёж
   created. Ошибки: 502 provider_error, 409 method_disabled / nothing_due — тостом текстом сервера. */

export type OnlineMethod = Schemas['OnlinePayDto']['method'];
export type Checkout = Schemas['OnlineCheckoutDto'];
export type PaymentStatus = Schemas['PaymentStatusDto'];
export type Merchant = Schemas['MerchantDto'];
export type MerchantInput = Schemas['MerchantInputDto'];

const idem = () => ({ 'Idempotency-Key': idempotencyKey() });

/* ---------- Способы оплаты группы для игрока ---------- */

/** Включённые способы оплаты группы (cash, transfer, erip, card) — из публичной страницы группы
 *  GET /clubs/:slug (rules.paymentMethods): настройки группы игроку не отдаются. ЕРИП — свой у организации:
 *  реквизиты в rules.erip, онлайн (bePaid) — только карта. */
export function useGroupPayMethods(slug: string | undefined) {
  const q = useQuery({
    queryKey: ['club', slug, 'page'],
    queryFn: () => unwrap(api.GET('/api/v1/clubs/{slug}', { params: { path: { slug: slug! } } })),
    enabled: !!slug,
    staleTime: 60_000,
  });
  const methods = new Set(q.data?.rules.paymentMethods ?? []);
  return { ...q, card: methods.has('card'), erip: methods.has('erip'), eripDetails: q.data?.rules.erip ?? null, online: methods.has('card') };
}

/* ---------- Оплата ---------- */

function useInvalidatePlayer() {
  const qc = useQueryClient();
  return (eventId?: string) => {
    void qc.invalidateQueries({ queryKey: ['me'] });
    void qc.invalidateQueries({ queryKey: ['org'] });
    if (eventId) void qc.invalidateQueries({ queryKey: eventKey(eventId) });
  };
}

/** Оплатить запись картой. Повтор — та же ссылка (незавершённый платёж переиспользуется). */
export function usePayBookingOnline() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ bookingId, method }: { bookingId: string; method: OnlineMethod; eventId?: string }) =>
      unwrap(api.POST('/api/v1/bookings/{id}/payments/online', { params: { path: { id: bookingId } }, headers: idem(), body: { method } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

/** Купить абонемент онлайн: абонемент ждёт оплаты и активируется webhook-ом. */
export function usePurchaseOnline() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ orgId, planId, method }: { orgId: string; planId: string; method: OnlineMethod }) =>
      unwrap(api.POST('/api/v1/orgs/{id}/plans/{planId}/purchase/online', { params: { path: { id: orgId, planId } }, headers: idem(), body: { method } })),
    onSettled: () => invalidate(),
  });
}

/** Статус платежа: пока created (ждём webhook провайдера) — опрос раз в 3 с. */
export function usePaymentStatus(paymentId: string | null) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['payment', paymentId],
    queryFn: async () => {
      const p = await unwrap(api.GET('/api/v1/payments/{id}', { params: { path: { id: paymentId! } } }));
      // Платёж завершён — запись, абонементы и касса уже другие
      if (p.status !== 'created') {
        void qc.invalidateQueries({ queryKey: ['me'] });
        void qc.invalidateQueries({ queryKey: ['event'] });
      }
      return p;
    },
    enabled: !!paymentId,
    refetchInterval: q => (q.state.data?.status === 'created' ? 3_000 : false),
  });
}

/* ---------- Мерчант группы ---------- */

export const merchantKey = (orgId: string | undefined) => ['org', orgId, 'merchant'] as const;

export function useMerchant(orgId: string | undefined) {
  return useQuery({
    queryKey: merchantKey(orgId),
    queryFn: () => unwrap(api.GET('/api/v1/orgs/{id}/merchant', { params: { path: { id: orgId! } } })),
    enabled: !!orgId,
  });
}

/** Подключить / обновить мерчанта — только владелец; ключи проверяются у провайдера (422 — не принял). */
export function useConnectMerchant(orgId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: MerchantInput) => unwrap(api.PUT('/api/v1/orgs/{id}/merchant', { params: { path: { id: orgId! } }, body })),
    onSuccess: m => qc.setQueryData(merchantKey(orgId), m),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['org', orgId] }),
  });
}

/** Отключить: «Карта» и «ЕРИП» в способах оплаты выключаются сразу. */
export function useDisconnectMerchant(orgId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/orgs/{id}/merchant', { params: { path: { id: orgId! } } })),
    onSuccess: m => qc.setQueryData(merchantKey(orgId), m),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['org', orgId] }),
  });
}

/** Адрес экрана статуса оплаты в Mini App (туда же возвращает провайдер). */
export const payReturnRoute = (paymentId: string) => `/mini/pay/return?payment=${paymentId}`;
