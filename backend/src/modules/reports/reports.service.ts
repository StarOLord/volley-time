import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, ne, sql } from 'drizzle-orm';
import { DB, type Db } from '../../db/db';
import { bookings, events, ledgerEntries, organizations, payments, subscriptions, users, type LedgerCategory } from '../../db/schema';
import { Errors } from '../../shared/errors';
import { buckets, parsePeriod, type Period } from '../../shared/period';

export type ExportType = 'finance' | 'attendance' | 'subs';

/** Колонки выгрузок — как во фронте (web/app/cabinet/reports/reports.data.ts). */
export const EXPORT_COLUMNS: Record<ExportType, { key: string; label: string; on: boolean }[]> = {
  finance: [
    { key: 'date', label: 'Дата', on: true },
    { key: 'kind', label: 'Тип', on: true },
    { key: 'cat', label: 'Категория', on: true },
    { key: 'desc', label: 'Описание', on: true },
    { key: 'player', label: 'Игрок', on: true },
    { key: 'method', label: 'Способ', on: true },
    { key: 'amount', label: 'Сумма', on: true },
    { key: 'by', label: 'Кто внёс', on: false },
  ],
  attendance: [
    { key: 'player', label: 'Игрок', on: true },
    { key: 'visits', label: 'Тренировок', on: true },
    { key: 'seats', label: 'Мест всего', on: true },
    { key: 'noshow', label: 'Неявки', on: true },
    { key: 'cancel', label: 'Отмены', on: true },
    { key: 'last', label: 'Последний визит', on: true },
  ],
  subs: [
    { key: 'player', label: 'Игрок', on: true },
    { key: 'plan', label: 'План', on: true },
    { key: 'bought', label: 'Куплен', on: true },
    { key: 'left', label: 'Осталось', on: true },
    { key: 'until', label: 'До', on: true },
    { key: 'paid', label: 'Оплачено', on: true },
  ],
};

const CATEGORY_LABEL: Record<LedgerCategory, string> = {
  training_fee: 'тренировка',
  subscription: 'абонемент',
  rent: 'аренда зала',
  balls: 'мячи / инвентарь',
  referee: 'судья / тренер',
  refund: 'возврат',
  other: 'прочее',
};
const METHOD_LABEL: Record<string, string> = { cash: 'наличные', transfer: 'перевод', erip: 'ЕРИП', card: 'карта' };

const name = (u: { firstName: string | null; lastName: string | null } | null) => (u?.firstName ? [u.firstName, u.lastName].filter(Boolean).join(' ') : '—');
/** Деньги в выгрузке — число с запятой, как ждёт русский Excel: 1500 → «15,00». */
export const money = (kop: number) => (kop / 100).toFixed(2).replace('.', ',');

/** Записи, которые «состоялись» для игрока: место было за ним на момент события. */
const HELD = ['active', 'attended', 'no_show'] as const;

/* Отчёты (BACKEND_PLAN §5.12): KPI, касса по неделям / месяцам, расходы по категориям, самые активные.
   Те же строки — для выгрузок и предпросмотра (limit). Агрегаты — запросами. */
@Injectable()
export class ReportsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async org(orgId: string) {
    const [o] = await this.db.select({ tz: organizations.timezone, currency: organizations.currency, name: organizations.name, slug: organizations.slug }).from(organizations).where(eq(organizations.id, orgId));
    if (!o) throw Errors.notFound('Организация');
    return o;
  }

  private async cash(orgId: string, from: Date, to: Date) {
    const [r] = await this.db
      .select({
        income: sql<number>`coalesce(sum(${ledgerEntries.amountKop}) filter (where ${ledgerEntries.kind} = 'income'), 0)::int`,
        expense: sql<number>`coalesce(sum(${ledgerEntries.amountKop}) filter (where ${ledgerEntries.kind} = 'expense'), 0)::int`,
      })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.orgId, orgId), gte(ledgerEntries.occurredAt, from), lt(ledgerEntries.occurredAt, to)));
    return { incomeKop: r.income, expenseKop: r.expense, netKop: r.income - r.expense };
  }

  /** Заполняемость: занятые места / вместимость по несостоявшимся-не-отменённым событиям периода. */
  private async fill(orgId: string, from: Date, to: Date) {
    const [r] = await this.db
      .select({
        events: sql<number>`count(*)::int`,
        capacity: sql<number>`coalesce(sum(${events.capacity}), 0)::int`,
        // Запрос к одной таблице: drizzle писал бы "id" без таблицы — внутри подзапроса это id записи
        taken: sql<number>`coalesce(sum((select coalesce(sum(b.seats), 0) from ${bookings} b where b.event_id = ${sql.raw('"events"."id"')} and b.status in ('active', 'attended', 'no_show'))), 0)::int`,
      })
      .from(events)
      .where(and(eq(events.orgId, orgId), inArray(events.status, ['open', 'closed', 'finished']), gte(events.startsAt, from), lt(events.startsAt, to)));
    return { events: r.events, capacity: r.capacity, taken: r.taken, pct: r.capacity ? Math.round((r.taken / r.capacity) * 100) : null };
  }

  async report(orgId: string, spec?: string) {
    const o = await this.org(orgId);
    const p = parsePeriod(spec, o.tz);
    const [cur, prev, fillCur, fillPrev] = await Promise.all([this.cash(orgId, p.from, p.to), this.cash(orgId, p.prev.from, p.prev.to), this.fill(orgId, p.from, p.to), this.fill(orgId, p.prev.from, p.prev.to)]);
    const series = await Promise.all(
      buckets(p, o.tz).map(async b => ({ label: b.label, from: b.fromDate, to: b.toDate, ...(await this.cash(orgId, b.from, b.to)) })),
    );
    const cats = await this.db
      .select({ category: ledgerEntries.category, amount: sql<number>`sum(${ledgerEntries.amountKop})::int` })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.orgId, orgId), eq(ledgerEntries.kind, 'expense'), gte(ledgerEntries.occurredAt, p.from), lt(ledgerEntries.occurredAt, p.to)))
      .groupBy(ledgerEntries.category)
      .orderBy(desc(sql`sum(${ledgerEntries.amountKop})`));
    const totalExp = cats.reduce((s, c) => s + c.amount, 0);
    const top = await this.db
      .select({ userId: bookings.userId, firstName: users.firstName, lastName: users.lastName, visits: sql<number>`count(*)::int` })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .innerJoin(users, eq(users.id, bookings.userId))
      .where(and(eq(events.orgId, orgId), inArray(bookings.status, [...HELD]), ne(events.status, 'cancelled'), gte(events.startsAt, p.from), lt(events.startsAt, p.to)))
      .groupBy(bookings.userId, users.firstName, users.lastName)
      .orderBy(desc(sql`count(*)`), asc(users.firstName))
      .limit(5);
    const [att] = await this.db
      .select({
        noShows: sql<number>`count(*) filter (where ${bookings.status} = 'no_show')::int`,
        cancellations: sql<number>`count(*) filter (where ${bookings.status} = 'cancelled')::int`,
      })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .where(and(eq(events.orgId, orgId), gte(events.startsAt, p.from), lt(events.startsAt, p.to)));
    return {
      period: { key: p.key, label: p.label, from: p.fromDate, to: p.toDate },
      currency: o.currency,
      kpi: {
        ...cur,
        prevNetKop: prev.netKop,
        prevIncomeKop: prev.incomeKop,
        prevExpenseKop: prev.expenseKop,
        events: fillCur.events,
        fillPct: fillCur.pct,
        prevFillPct: fillPrev.pct,
        expenseCategories: cats.length,
        noShows: att.noShows,
        cancellations: att.cancellations,
      },
      series,
      expensesByCategory: cats.map(c => ({ category: c.category, label: CATEGORY_LABEL[c.category], amountKop: c.amount, pct: totalExp ? Math.round((c.amount / totalExp) * 100) : 0 })),
      topPlayers: top.map(t => ({ userId: t.userId, name: name(t), visits: t.visits })),
    };
  }

  /* ---------- Строки выгрузок ---------- */

  async rows(orgId: string, type: ExportType, spec: string | undefined, columns: string[], limit?: number) {
    const o = await this.org(orgId);
    const p = parsePeriod(spec, o.tz);
    const all = EXPORT_COLUMNS[type];
    const cols = columns.length ? all.filter(c => columns.includes(c.key)) : all.filter(c => c.on);
    if (!cols.length) throw Errors.invalid('Выберите хотя бы одну колонку', { field: 'columns' });
    const date = (d: Date | null) => (d ? new Intl.DateTimeFormat('ru-RU', { timeZone: o.tz, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d) : '—');
    const { data, total } = type === 'finance' ? await this.finance(orgId, p, date, limit) : type === 'attendance' ? await this.attendance(orgId, p, date, limit) : await this.subs(orgId, p, date, limit);
    return {
      period: { key: p.key, label: p.label },
      columns: cols.map(c => ({ key: c.key, label: c.label })),
      rows: data.map(r => cols.map(c => (r as Record<string, string>)[c.key] ?? '')),
      total,
      fileBase: `${o.slug}-${type}-${p.key}`,
    };
  }

  private async finance(orgId: string, p: Period, date: (d: Date) => string, limit?: number) {
    const creator = sql<string | null>`(select trim(u.first_name || ' ' || coalesce(u.last_name, '')) from ${users} u where u.id = ${ledgerEntries.createdBy})`;
    const where = and(eq(ledgerEntries.orgId, orgId), gte(ledgerEntries.occurredAt, p.from), lt(ledgerEntries.occurredAt, p.to));
    const q = this.db
      .select({ e: ledgerEntries, player: { firstName: users.firstName, lastName: users.lastName }, ev: { title: events.title, startsAt: events.startsAt }, by: creator })
      .from(ledgerEntries)
      .leftJoin(users, eq(users.id, ledgerEntries.userId))
      .leftJoin(events, eq(events.id, ledgerEntries.eventId))
      .where(where)
      .orderBy(asc(ledgerEntries.occurredAt));
    const rows = limit ? await q.limit(limit) : await q;
    const total = await this.db.$count(ledgerEntries, where);
    return {
      total,
      data: rows.map(r => ({
        date: date(r.e.occurredAt),
        kind: r.e.reversesId ? 'сторно' : r.e.kind === 'income' ? 'поступление' : 'расход',
        cat: CATEGORY_LABEL[r.e.category],
        desc: r.e.comment || (r.ev?.title ? `${r.ev.title} · ${date(r.ev.startsAt!)}` : ''),
        player: name(r.player),
        method: r.e.method ? METHOD_LABEL[r.e.method] : '—',
        amount: money(r.e.kind === 'income' ? r.e.amountKop : -r.e.amountKop),
        by: r.by || 'система',
      })),
    };
  }

  private async attendance(orgId: string, p: Period, date: (d: Date) => string, limit?: number) {
    const rows = await this.db
      .select({
        firstName: users.firstName,
        lastName: users.lastName,
        visits: sql<number>`count(*) filter (where ${bookings.status} in ('active', 'attended', 'no_show') and ${events.status} <> 'cancelled')::int`,
        seats: sql<number>`coalesce(sum(${bookings.seats}) filter (where ${bookings.status} in ('active', 'attended', 'no_show') and ${events.status} <> 'cancelled'), 0)::int`,
        noshow: sql<number>`count(*) filter (where ${bookings.status} = 'no_show')::int`,
        cancel: sql<number>`count(*) filter (where ${bookings.status} = 'cancelled')::int`,
        last: sql<string | null>`max(${events.startsAt}) filter (where ${bookings.status} in ('active', 'attended') and ${events.startsAt} < now())`,
      })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .innerJoin(users, eq(users.id, bookings.userId))
      .where(and(eq(events.orgId, orgId), gte(events.startsAt, p.from), lt(events.startsAt, p.to)))
      .groupBy(bookings.userId, users.firstName, users.lastName)
      .orderBy(desc(sql`count(*) filter (where ${bookings.status} in ('active', 'attended', 'no_show'))`), asc(users.firstName));
    const data = rows.map(r => ({
      player: name(r),
      visits: String(r.visits),
      seats: String(r.seats),
      noshow: String(r.noshow),
      cancel: String(r.cancel),
      last: r.last ? date(new Date(r.last)) : '—',
    }));
    return { total: data.length, data: limit ? data.slice(0, limit) : data };
  }

  private async subs(orgId: string, p: Period, date: (d: Date | null) => string, limit?: number) {
    const paid = sql<number>`(select coalesce(sum(pp.amount_kop), 0)::int from ${payments} pp where pp.subscription_id = ${subscriptions.id} and pp.status = 'succeeded')`;
    // Дата покупки — подтверждение оплаты: абонемент из очереди начинает действовать позже (решение 26.11.2026)
    const boughtAt = sql<Date>`coalesce((select max(pp.confirmed_at) from ${payments} pp where pp.subscription_id = ${subscriptions.id} and pp.status = 'succeeded'), ${subscriptions.startsAt})`;
    const rows = await this.db
      .select({ s: subscriptions, firstName: users.firstName, lastName: users.lastName, paid, boughtAt: sql<string>`${boughtAt}` })
      .from(subscriptions)
      .innerJoin(users, eq(users.id, subscriptions.userId))
      .where(and(eq(subscriptions.orgId, orgId), inArray(subscriptions.status, ['queued', 'active', 'expired']), gte(boughtAt, p.from), lt(boughtAt, p.to)))
      .orderBy(asc(boughtAt));
    const data = rows.map(r => ({
      player: name(r),
      plan: r.s.name,
      bought: date(r.boughtAt ? new Date(r.boughtAt) : null),
      left: r.s.kind === 'unlimited' ? 'безлимит' : String(r.s.sessionsLeft ?? 0),
      until: r.s.status === 'queued' ? 'после текущего' : r.s.expiresAt ? date(r.s.expiresAt) : 'без срока',
      paid: money(r.paid),
    }));
    return { total: data.length, data: limit ? data.slice(0, limit) : data };
  }
}
