'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { idempotencyKey, type Schemas } from '@volley/api-client';
import { api, apiRaw, unwrap } from './client';
import { eventKey } from './events';
import type { OfflineMethod } from './money';

/* ---------- Игрок в Mini App ----------
   Группы — из GET /me/memberships, расписание — GET /orgs/:id/events (как у кабинета, без черновиков, со своей
   записью в myBooking / myWaitlist), «Мои записи» — GET /me/bookings, абонементы — GET /me/subscriptions,
   лента — в feed.ts. Мутации идут с Idempotency-Key (двойной тап) и перечитывают
   всё, что под ['me'], ['org'] и ['event']. */

export type MyBookings = Schemas['MyBookingsDto'];
export type MyBooking = MyBookings['bookings'][number];
export type MyWait = MyBookings['waitlist'][number];
export type MySub = Schemas['MySubsDto']['items'][number];

const idem = () => ({ 'Idempotency-Key': idempotencyKey() });

type MembershipDto = Schemas['MyMembershipsDto']['items'][number];

/** Группа игрока в Mini App. */
export interface PlayerGroup {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  role: string;
}

/** Группы игрока (GET /me/memberships): где он участник; заявки и блокировки — не группы. */
export function usePlayerGroups() {
  const q = useQuery({
    queryKey: ['me', 'memberships'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/me/memberships'))).items,
  });
  const groups: PlayerGroup[] = (q.data ?? [])
    .filter((m: MembershipDto) => m.status === 'active')
    .map((m: MembershipDto) => ({ id: m.orgId, slug: m.slug, name: m.name, logoUrl: m.logoUrl, role: m.role }));
  /** Группы, где заявка ждёт решения организатора, — по slug. */
  const requested = new Set((q.data ?? []).filter((m: MembershipDto) => m.status === 'requested').map((m: MembershipDto) => m.slug));
  return { ...q, groups, requested };
}

/* ---------- Каталог групп (игрок без группы) ---------- */

export type CatalogClub = Schemas['CatalogResponseDto']['items'][number];

/** Города каталога со счётчиками групп, по убыванию (GET /clubs отдаёт их при любом фильтре). */
export function useCatalogCities() {
  return useQuery({
    queryKey: ['catalog', 'cities'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/clubs', { params: { query: { limit: 1 } } }))).cities,
    staleTime: 60_000,
  });
}

/** Группы каталога в городе (до 50 — больше в одном городе пока не бывает). */
export function useCatalogClubs(city: string | undefined) {
  return useQuery({
    queryKey: ['catalog', 'clubs', city],
    queryFn: async () => (await unwrap(api.GET('/api/v1/clubs', { params: { query: { city, limit: 50 } } }))).items,
    enabled: !!city,
    staleTime: 60_000,
  });
}

/** Вступить из каталога (POST /clubs/:slug/join): открытая группа — сразу участник, с заявками — заявка. */
export function useJoinClub() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (slug: string) => unwrap(api.POST('/api/v1/clubs/{slug}/join', { params: { path: { slug } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }),
  });
}

/* ---------- Напоминания о записи (бот) ---------- */

/** За 24 ч напоминание больше не отправляется (04.11.2026) — только за 2 ч. */
/** За сколько до начала напоминать о записи: за 2 ч (по умолчанию) или за 1 ч. */
export type ReminderLead = '2h' | '1h';

/** Настройки уведомлений в бот (GET /me/notification-settings): напоминание (вкл / за сколько), бот заблокирован. */
export function useNotificationSettings() {
  return useQuery({
    queryKey: ['me', 'notification-settings'],
    queryFn: () => unwrap(api.GET('/api/v1/me/notification-settings')),
  });
}

/** Напоминание: включить / выключить, за сколько (PATCH /me/notification-settings). Меняется сразу, ошибка — откат. */
export function useSetReminder() {
  const qc = useQueryClient();
  const key = ['me', 'notification-settings'];
  type Settings = Schemas['SettingsDto'];
  return useMutation({
    mutationFn: (patch: { on?: boolean; lead?: ReminderLead }) =>
      unwrap(api.PATCH('/api/v1/me/notification-settings', { body: { reminders: patch } })),
    onMutate: async patch => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<Settings>(key);
      if (prev) qc.setQueryData<Settings>(key, { ...prev, reminders: { ...prev.reminders, ...patch } });
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSuccess: data => qc.setQueryData(key, data),
  });
}

export function useMyBookings(scope: 'upcoming' | 'past' = 'upcoming') {
  return useQuery({
    queryKey: ['me', 'bookings', scope],
    queryFn: () => unwrap(api.GET('/api/v1/me/bookings', { params: { query: { scope } } })),
  });
}

/** Неоплаченные прошедшие игры (GET /me/unpaid): пока они есть, запись в их группе закрыта —
    API отвечает 409 unpaid_games (решение продукта 15.10.2026). */
export type UnpaidGame = Schemas['UnpaidGamesDto']['games'][number];
export function useUnpaid() {
  return useQuery({
    queryKey: ['me', 'unpaid'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/me/unpaid'))).games,
  });
}

export function useMySubs(orgId?: string) {
  return useQuery({
    queryKey: ['me', 'subscriptions', orgId],
    queryFn: async () => (await unwrap(api.GET('/api/v1/me/subscriptions', { params: { query: orgId ? { orgId } : {} } }))).items,
  });
}

/** Планы группы в продаже (страница группы и покупка). */
export function useGroupPlans(orgId: string | undefined) {
  return useQuery({
    queryKey: ['org', orgId, 'plans'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/orgs/{id}/plans', { params: { path: { id: orgId! } } }))).items,
    enabled: !!orgId,
  });
}

function useInvalidatePlayer() {
  const qc = useQueryClient();
  return (eventId?: string) => {
    void qc.invalidateQueries({ queryKey: ['me'] });
    void qc.invalidateQueries({ queryKey: ['org'] });
    if (eventId) void qc.invalidateQueries({ queryKey: eventKey(eventId) });
  };
}

/** Запись «+N мест». 409 full — мест не хватило (details.waitlist — можно в лист ожидания). */
export function useBook() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ eventId, seats }: { eventId: string; seats: number }) =>
      unwrap(api.POST('/api/v1/events/{id}/bookings', { params: { path: { id: eventId } }, headers: idem(), body: { seats } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

/** Изменить число мест в своей записи. */
export function useChangeSeats() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ bookingId, seats }: { bookingId: string; seats: number; eventId: string }) =>
      unwrap(api.PATCH('/api/v1/bookings/{id}', { params: { path: { id: bookingId } }, body: { seats } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

/** Отмена записи. 409 cutoff_passed — срок отмены прошёл. */
export function useCancelBooking() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ bookingId }: { bookingId: string; eventId: string }) =>
      unwrap(api.DELETE('/api/v1/bookings/{id}', { params: { path: { id: bookingId } } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

export function useJoinWaitlist() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ eventId, seats }: { eventId: string; seats: number }) =>
      unwrap(api.POST('/api/v1/events/{id}/waitlist', { params: { path: { id: eventId } }, headers: idem(), body: { seats } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

export function useLeaveWaitlist() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ entryId }: { entryId: string; eventId: string }) =>
      unwrap(api.DELETE('/api/v1/waitlist/{id}', { params: { path: { id: entryId } } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

/** «Хочу войти» — занять предложенное место (окно 30 мин). */
export function useAcceptWaitlist() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ entryId }: { entryId: string; eventId: string }) =>
      unwrap(api.POST('/api/v1/waitlist/{id}/accept', { params: { path: { id: entryId } }, headers: idem() })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

/** Игрок отметил «оплатил» наличными или переводом → ждёт подтверждения организатора. */
export function useMarkPaid() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ bookingId, method, receiptKey }: { bookingId: string; method: OfflineMethod; eventId?: string; receiptKey?: string }) =>
      unwrap(api.POST('/api/v1/bookings/{id}/payments', { params: { path: { id: bookingId } }, headers: idem(), body: { method, received: false, receiptKey } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

/** «Подтвердить» — оплатить запись предоплатой (оплаченной и отменённой раньше записью в группе), 26.11.2026.
 *  Ответ: dueKop — сколько осталось оплатить (предоплаты меньше цены). */
export function usePayFromCredit() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ bookingId }: { bookingId: string; eventId?: string }) =>
      unwrap(api.POST('/api/v1/bookings/{id}/payments/credit', { params: { path: { id: bookingId } } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

/** Покупка абонемента: создаёт платёж, абонемент активируется после подтверждения оплаты. */
export function usePurchasePlan() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ orgId, planId, method, receiptKey }: { orgId: string; planId: string; method: OfflineMethod; receiptKey?: string }) =>
      unwrap(
        api.POST('/api/v1/orgs/{id}/plans/{planId}/purchase', {
          params: { path: { id: orgId, planId } },
          headers: idem(),
          body: { method, receiptKey },
        }),
      ),
    onSettled: () => invalidate(),
  });
}

/** «Подтверждаю» из напоминания: приду на тренировку. */
export function useConfirmBooking() {
  const invalidate = useInvalidatePlayer();
  return useMutation({
    mutationFn: ({ bookingId }: { bookingId: string }) =>
      unwrap(api.POST('/api/v1/bookings/{id}/confirm', { params: { path: { id: bookingId } } })),
    onSettled: () => invalidate(),
  });
}

/* ---------- Чек об оплате (ЕРИП) ---------- */

/** Какие файлы принимает сервер (POST /me/receipts): фото или PDF до 10 МБ. */
export const RECEIPT_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf';
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
const RECEIPT_TYPES = new Set(RECEIPT_ACCEPT.split(','));

/** Тип файла чека: телефоны иногда не называют тип у HEIC — берём по расширению. */
export function receiptType(file: File): string | null {
  if (RECEIPT_TYPES.has(file.type)) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase();
  const byExt: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf' };
  return (ext && byExt[ext]) || null;
}

/** Загрузить чек: приватный файл, в ответе — ключ для «оплатил» (receiptKey). */
/** Чек, который игрок прислал боту («Поделиться» в приложении банка → Telegram → бот), — GET /me/receipts/bot.
 *  Экран «Оплата через ЕРИП» опрашивает его, пока открыт: не отправлен — отправляет сам, отправлен ботом за эту
 *  запись — сообщает об этом (26.11.2026). */
export function useBotReceipt(enabled: boolean) {
  return useQuery({
    queryKey: ['me', 'receipts', 'bot'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/me/receipts/bot'))).receipt,
    enabled,
    refetchInterval: 4000,
    refetchOnWindowFocus: 'always',
  });
}

export function useUploadReceipt() {
  return useMutation({
    mutationFn: async ({ file, type }: { file: File; type: string }) => {
      const res = await apiRaw(`/api/v1/me/receipts?type=${encodeURIComponent(type)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/octet-stream' },
        body: file,
      });
      return (await res.json()) as { receiptKey: string };
    },
  });
}
