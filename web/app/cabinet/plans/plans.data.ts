/* ============================================================
   Абонементы — планы и активные абонементы игроков
   (GET/POST/PATCH /orgs/:id/plans, GET/POST /orgs/:id/subscriptions).
   DTO → Plan / Subscription адаптерами; PLANS и PLAN_STATS — только для
   размытого превью выключенного раздела.
   ============================================================ */
import type { PlanDto, SubItem } from '../../_lib/api/money';
import { dayLabel, initialsOf, toneOf } from '../../_lib/api/format';
import { plural, type Person } from '../cabinet.data';

export type PlanKind = 'sessions' | 'unlimited';
/** Статус плана: в продаже, скрыт с витрины, черновик. */
export type PlanStatus = 'sale' | 'hidden' | 'draft';

export interface Plan {
  id: string;
  name: string;
  kind: PlanKind;
  /** Сессий в пакете; для безлимита — null. */
  sessions: number | null;
  price: number;
  /** Срок действия, дней; null — несгораемый (без срока, только для пакета сессий). */
  valid: number | null;
  status: PlanStatus;
  /** Продано абонементов. */
  sold: number;
  popular?: boolean;
}

export const planFromDto = (p: PlanDto): Plan => ({
  id: p.id,
  name: p.name,
  kind: p.kind,
  sessions: p.sessions,
  price: p.priceKop / 100,
  valid: p.validDays,
  status: p.status,
  sold: p.sold,
  popular: p.popular,
});

/** Превью выключенного раздела (декорация под карточкой «Включить»). */
export const PLANS: Plan[] = [
  { id: 'p1', name: '4 сессии', kind: 'sessions', sessions: 4, price: 60, valid: 30, status: 'sale', sold: 12 },
  { id: 'p2', name: '8 сессий', kind: 'sessions', sessions: 8, price: 110, valid: 45, status: 'sale', sold: 24, popular: true },
  { id: 'p3', name: '12 сессий', kind: 'sessions', sessions: 12, price: 150, valid: 60, status: 'sale', sold: 7 },
  { id: 'p4', name: 'Безлимит / месяц', kind: 'unlimited', sessions: null, price: 180, valid: 30, status: 'draft', sold: 0 },
];

/** Цена одной сессии; для безлимита — null. */
export const perSession = (p: Pick<Plan, 'sessions' | 'price'>) => (p.sessions && p.sessions > 0 ? p.price / p.sessions : null);

/** «8 сессий». */
export const sessionsName = (n: number) => `${n} ${plural(n, ['сессия', 'сессии', 'сессий'])}`;

/** Название плана не вводится — следует из параметров: «8 сессий», «Безлимит / месяц», «Безлимит / 45 дней». */
export const planName = (kind: PlanKind, sessions: number | null, valid: number | null) =>
  kind === 'sessions'
    ? sessionsName(sessions ?? 0)
    : valid === 30
      ? 'Безлимит / месяц'
      : `Безлимит / ${valid ?? 0} ${plural(valid ?? 0, ['день', 'дня', 'дней'])}`;

/** «45 дней» / «без срока». */
export const validLabel = (valid: number | null) => (valid === null ? 'без срока' : `${valid} ${plural(valid, ['день', 'дня', 'дней'])}`);

/** Статус абонемента игрока; pending — куплен, ждёт подтверждения оплаты; queued — оплачен, начнёт действовать,
 *  когда закончится текущий (решение 26.11.2026). */
export type SubState = 'active' | 'expiring' | 'expired' | 'pending' | 'queued' | 'cancelled';

export interface Subscription extends Person {
  id: string;
  plan: string;
  left: number;
  total: number;
  /** Безлимит: остатка сессий нет. */
  unlimited?: boolean;
  until: string;
  state: SubState;
}

export function subFromDto(s: SubItem): Subscription {
  const total = s.sessionsTotal ?? 0;
  return {
    id: s.id,
    name: s.user.name,
    init: initialsOf(s.user.name),
    tone: toneOf(s.userId),
    plan: s.name,
    left: s.sessionsLeft ?? 0,
    total,
    unlimited: s.kind === 'unlimited',
    until: s.state === 'expired' ? 'истёк' : s.state === 'pending' ? 'после оплаты' : s.state === 'queued' ? 'после текущего' : s.expiresAt ? dayLabel(s.expiresAt) : 'без срока',
    state: s.state,
  };
}

/** KPI превью выключенного раздела. */
export const PLAN_STATS = [
  { label: 'Активных абонементов', value: '9', delta: 'у 9 игроков' },
  { label: 'Продано за май', value: '5', delta: '+110 Br ср. чек', tone: 'grass' as const },
  { label: 'Доход с абонементов', value: '+540 Br', delta: '43% поступлений', tone: 'grass' as const },
  { label: 'Истекают на неделе', value: '2', tone: 'amber' as const },
];
