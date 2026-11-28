'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { idempotencyKey, type Schemas } from '@volley/api-client';
import type { VtEvent } from '../../cabinet/cabinet.data';
import { api, unwrap } from './client';
import { dowUpper, monthGen, zoned } from './format';

/* ---------- События — /api/v1/orgs/:id/events, /events/:id ----------
   Кабинет (список, календарь, карточка, создание) и Mini App (расписание, карточка) читают одни
   запросы. DTO → VtEvent (тип экранов) адаптером: дата и время — в часовом поясе организации. */

export type EventDto = Schemas['EventDto'];
export type RosterDto = Schemas['RosterDto'];
export type EventFilter = 'all' | 'upcoming' | 'open' | 'past' | 'cancelled';
export type EventCounts = Schemas['EventsResponseDto']['counts'];

/** Событие экрана: поля таблицы и календаря (VtEvent) + исходный DTO. */
export interface ApiEvent extends VtEvent {
  dto: EventDto;
  /** «2026-10-16» в часовом поясе организации — ключ дня календаря. */
  dayKey: string;
  /** Время окончания «22:00». */
  endT: string;
  cancelled: boolean;
  draft: boolean;
}

const STATUS_LABEL: Record<EventDto['status'], string> = {
  draft: 'Черновик',
  open: 'Запись',
  closed: 'Закрыта',
  cancelled: 'Отменено',
  finished: 'Прошла',
};

export function eventFromDto(e: EventDto, now = Date.now()): ApiEvent {
  const z = zoned(e.startsAt, e.timezone);
  const end = zoned(e.endsAt, e.timezone);
  const past = e.status === 'finished' || new Date(e.endsAt).getTime() < now;
  const closed = e.status === 'closed' || (e.status === 'open' && e.booking === 'closed');
  const full = e.seatsFree <= 0;
  const st = past && e.status !== 'cancelled'
    ? 'Прошла'
    : e.status === 'open' && full
      ? 'Мест нет'
      : e.status === 'open' && e.booking === 'not_open'
        ? 'Скоро'
        : closed
          ? 'Закрыта'
          : STATUS_LABEL[e.status];
  return {
    id: e.id,
    dow: dowUpper(z.weekday),
    dnum: z.day,
    month: monthGen(z.month),
    t: z.time,
    m: e.title,
    venue: e.venue?.name ?? 'Зал не указан',
    main: `${e.seatsTaken}/${e.capacity}`,
    meter: e.capacity ? Math.round((e.seatsTaken / e.capacity) * 100) : 0,
    joinedCount: e.seatsTaken,
    capacity: e.capacity,
    paid: `${e.seatsPaid}/${e.seatsTaken}`,
    pending: e.seatsPending,
    okAll: e.seatsTaken > 0 && e.seatsPaid >= e.seatsTaken,
    wait: e.waitlist || undefined,
    st,
    past,
    closed: closed || e.status === 'cancelled',
    col: ((z.weekday + 6) % 7) + 1,
    dto: e,
    dayKey: z.key,
    endT: end.time,
    cancelled: e.status === 'cancelled',
    draft: e.status === 'draft',
  };
}

export const eventsKey = (orgId: string | undefined) => ['org', orgId, 'events'] as const;
export const eventKey = (id: string) => ['event', id] as const;

/** События организации по фильтру; from / to — ISO-границы (календарь месяца). */
export function useOrgEvents(orgId: string | undefined, filter: EventFilter, range?: { from: string; to: string }) {
  return useQuery({
    queryKey: [...eventsKey(orgId), filter, range?.from, range?.to],
    queryFn: async () => {
      const r = await unwrap(
        api.GET('/api/v1/orgs/{id}/events', {
          params: { path: { id: orgId! }, query: { filter, limit: 200, ...(range ?? {}) } },
        }),
      );
      return { items: r.items.map(e => eventFromDto(e)), counts: r.counts };
    },
    enabled: !!orgId,
    placeholderData: keepPreviousData,
  });
}

export function useEvent(id: string | undefined) {
  return useQuery({
    queryKey: eventKey(id ?? ''),
    queryFn: async () => eventFromDto(await unwrap(api.GET('/api/v1/events/{id}', { params: { path: { id: id! } } }))),
    enabled: !!id,
  });
}

/** «Кто идёт» для игроков группы: основной состав — короткое имя, фото, места (GET /events/:id/players). */
export function useEventPlayers(id: string | undefined) {
  return useQuery({
    queryKey: [...eventKey(id ?? ''), 'players'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/events/{id}/players', { params: { path: { id: id! } } }))).players,
    enabled: !!id,
  });
}

export function useRoster(id: string | undefined) {
  return useQuery({
    queryKey: [...eventKey(id ?? ''), 'roster'],
    queryFn: () => unwrap(api.GET('/api/v1/events/{id}/roster', { params: { path: { id: id! } } })),
    enabled: !!id,
  });
}

/** После любого изменения события: список, карточка, состав, касса и дашборд перечитываются. */
export function useInvalidateEvents() {
  const qc = useQueryClient();
  return (eventId?: string) => {
    void qc.invalidateQueries({ queryKey: ['org'] });
    void qc.invalidateQueries({ queryKey: ['me'] });
    if (eventId) void qc.invalidateQueries({ queryKey: eventKey(eventId) });
  };
}

export type EventAction = 'publish' | 'close' | 'reopen' | 'cancel';

/** Публикация, закрытие и открытие записи, отмена. */
export function useEventAction() {
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: EventAction; reason?: string }) => {
      const params = { path: { id } };
      switch (action) {
        case 'publish':
          return unwrap(api.POST('/api/v1/events/{id}/publish', { params }));
        case 'close':
          return unwrap(api.POST('/api/v1/events/{id}/close', { params }));
        case 'reopen':
          return unwrap(api.POST('/api/v1/events/{id}/reopen', { params }));
        case 'cancel':
          return unwrap(api.POST('/api/v1/events/{id}/cancel', { params, body: { reason: reason ?? null } }));
      }
    },
    onSettled: (_d, _e, v) => invalidate(v.id),
  });
}

/** Тренер и заметка события (PATCH /events/:id): игрокам не уведомляется. */
export function useUpdateCoachNote() {
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: ({ id, coachId, note }: { id: string; coachId: string | null; note: string | null }) =>
      unwrap(api.PATCH('/api/v1/events/{id}', { params: { path: { id } }, body: { coachId, note } })),
    onSettled: (_d, _e, v) => invalidate(v.id),
  });
}

/** Статус записи из состава → посещение. */
export const attendanceOf = (status: string): 'attended' | 'no_show' | null => (status === 'attended' || status === 'no_show' ? status : null);

/** «Пришёл / не пришёл» (POST /bookings/:id/attendance) — организатор или его помощник с ролью «Организатор»,
 *  до начала, во время и после тренировки. Неявка — игра сыграна: долг за неё остаётся. */
export function useAttendance() {
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: ({ bookingId, attended }: { bookingId: string; attended: boolean; eventId: string }) =>
      unwrap(api.POST('/api/v1/bookings/{id}/attendance', { params: { path: { id: bookingId } }, body: { attended } })),
    onSettled: (_d, _e, v) => invalidate(v.eventId),
  });
}

export type CreateEventInput = Schemas['CreateEventDto'];

/** Разовое событие или серия (repeat). */
export function useCreateEvent(orgId: string | undefined) {
  const invalidate = useInvalidateEvents();
  return useMutation({
    mutationFn: (body: CreateEventInput) =>
      unwrap(
        api.POST('/api/v1/orgs/{id}/events', {
          params: { path: { id: orgId! } },
          headers: { 'Idempotency-Key': idempotencyKey() },
          body,
        }),
      ),
    onSuccess: () => invalidate(),
  });
}

/* ---------- Тренеры — /api/v1/orgs/:id/coaches (справочник группы, как залы) ---------- */

export type CoachDto = Schemas['CoachDto'];

export const coachesKey = (orgId: string | undefined) => ['org', orgId, 'coaches'] as const;

export function useOrgCoaches(orgId: string | undefined) {
  return useQuery({
    queryKey: coachesKey(orgId),
    queryFn: async () => (await unwrap(api.GET('/api/v1/orgs/{id}/coaches', { params: { path: { id: orgId! } } }))).items,
    enabled: !!orgId,
  });
}

/* ---------- Залы — /api/v1/orgs/:id/venues ---------- */

export type VenueDto = Schemas['VenueDto'];

export const venuesKey = (orgId: string | undefined) => ['org', orgId, 'venues'] as const;

export function useOrgVenues(orgId: string | undefined) {
  return useQuery({
    queryKey: venuesKey(orgId),
    queryFn: async () => (await unwrap(api.GET('/api/v1/orgs/{id}/venues', { params: { path: { id: orgId! } } }))).items,
    enabled: !!orgId,
  });
}
