import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { DB, type Db } from '../../db/db';
import { bookings, events, ledgerEntries, organizations, payments, users, type LedgerCategory, type PaymentMethod } from '../../db/schema';
import { audit } from '../../shared/audit';
import { Errors } from '../../shared/errors';
import { addDays, isoWeekday, localDate, tsParam, zonedToUtc } from '../../shared/time';

export const INCOME_CATEGORIES: LedgerCategory[] = ['training_fee', 'subscription', 'other'];
export const EXPENSE_CATEGORIES: LedgerCategory[] = ['rent', 'balls', 'referee', 'refund', 'other'];

export interface ManualEntry {
  kind: 'income' | 'expense';
  category: LedgerCategory;
  amountKop: number;
  method: PaymentMethod | null;
  occurredAt?: string;
  comment: string;
  userId?: string | null;
  eventId?: string | null;
}

/* Касса (BACKEND_PLAN §5.10): только дописывание; поступления от оплат пишутся автоматически,
   исправление — сторно. Агрегаты — запросами, без материализованных представлений. */
@Injectable()
export class LedgerService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private async tz(orgId: string) {
    const [org] = await this.db.select({ tz: organizations.timezone, currency: organizations.currency }).from(organizations).where(eq(organizations.id, orgId));
    if (!org) throw Errors.notFound('Организация');
    return org;
  }

  /** «2026-05» → [начало месяца, начало следующего) в поясе организации. */
  private monthRange(period: string, tz: string) {
    const [y, m] = period.split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    return { from: zonedToUtc(`${period}-01`, '00:00', tz), to: zonedToUtc(`${next}-01`, '00:00', tz) };
  }

  async list(orgId: string, q: { view: 'all' | 'in' | 'out' | 'players' | 'categories'; period?: string; sort: 'new' | 'old' | 'amount' }) {
    const org = await this.tz(orgId);
    const period = q.period ?? localDate(new Date(), org.tz).slice(0, 7);
    const { from, to } = this.monthRange(period, org.tz);
    const where: SQL[] = [eq(ledgerEntries.orgId, orgId), gte(ledgerEntries.occurredAt, from), lt(ledgerEntries.occurredAt, to)];
    if (q.view === 'in') where.push(eq(ledgerEntries.kind, 'income'));
    if (q.view === 'out') where.push(eq(ledgerEntries.kind, 'expense'));
    const reversal = alias(ledgerEntries, 'reversal');
    const rows = await this.db
      .select({
        e: ledgerEntries,
        user: { id: users.id, firstName: users.firstName, lastName: users.lastName },
        event: { id: events.id, title: events.title, startsAt: events.startsAt },
        reversedBy: reversal.id,
      })
      .from(ledgerEntries)
      .leftJoin(users, eq(users.id, ledgerEntries.userId))
      .leftJoin(events, eq(events.id, ledgerEntries.eventId))
      .leftJoin(reversal, eq(reversal.reversesId, ledgerEntries.id))
      .where(and(...where))
      .orderBy(
        q.sort === 'old' ? asc(ledgerEntries.occurredAt) : q.sort === 'amount' ? desc(sql`abs(${ledgerEntries.amountKop})`) : desc(ledgerEntries.occurredAt),
        desc(ledgerEntries.createdAt),
      );
    const name = (u: { firstName: string | null; lastName: string | null } | null) => (u?.firstName ? [u.firstName, u.lastName].filter(Boolean).join(' ') : null);
    const items = rows.map(r => ({
      id: r.e.id,
      kind: r.e.kind,
      category: r.e.category,
      amountKop: r.e.amountKop,
      method: r.e.method,
      occurredAt: r.e.occurredAt.toISOString(),
      comment: r.e.comment,
      user: r.user?.id ? { id: r.user.id, name: name(r.user)! } : null,
      event: r.event?.id ? { id: r.event.id, title: r.event.title!, startsAt: r.event.startsAt!.toISOString() } : null,
      paymentId: r.e.paymentId,
      reversesId: r.e.reversesId,
      reversed: !!r.reversedBy,
    }));

    const totals = { incomeKop: 0, expenseKop: 0, netKop: 0 };
    for (const e of rows) {
      if (e.e.kind === 'income') totals.incomeKop += e.e.amountKop;
      else totals.expenseKop += e.e.amountKop;
    }
    totals.netKop = totals.incomeKop - totals.expenseKop;

    const group = (key: (r: (typeof rows)[number]) => { key: string; label: string } | null) => {
      const map = new Map<string, { key: string; label: string; count: number; incomeKop: number; expenseKop: number }>();
      for (const r of rows) {
        const k = key(r);
        if (!k) continue;
        const g = map.get(k.key) ?? { ...k, count: 0, incomeKop: 0, expenseKop: 0 };
        g.count += 1;
        if (r.e.kind === 'income') g.incomeKop += r.e.amountKop;
        else g.expenseKop += r.e.amountKop;
        map.set(k.key, g);
      }
      return [...map.values()].sort((a, b) => b.incomeKop + b.expenseKop - (a.incomeKop + a.expenseKop));
    };
    const groups =
      q.view === 'players'
        ? group(r => (r.user?.id ? { key: r.user.id, label: name(r.user)! } : null))
        : q.view === 'categories'
          ? group(r => ({ key: r.e.category, label: r.e.category }))
          : [];
    return { period, currency: org.currency, items: q.view === 'players' || q.view === 'categories' ? [] : items, groups, totals, balanceKop: await this.balance(orgId) };
  }

  private async balance(orgId: string, before?: Date) {
    const where: SQL[] = [eq(ledgerEntries.orgId, orgId)];
    if (before) where.push(lt(ledgerEntries.occurredAt, before));
    const [r] = await this.db
      .select({ sum: sql<number>`coalesce(sum(case when ${ledgerEntries.kind} = 'income' then ${ledgerEntries.amountKop} else -${ledgerEntries.amountKop} end), 0)::int` })
      .from(ledgerEntries)
      .where(and(...where));
    return r.sum;
  }

  async create(orgId: string, actorId: string, dto: ManualEntry) {
    const allowed = dto.kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (!allowed.includes(dto.category)) throw Errors.invalid('Категория не подходит к типу записи', { field: 'category' });
    if (dto.eventId) {
      const [ev] = await this.db.select({ orgId: events.orgId }).from(events).where(eq(events.id, dto.eventId));
      if (ev?.orgId !== orgId) throw Errors.invalid('Событие не найдено', { field: 'eventId' });
    }
    return this.db.transaction(async tx => {
      const [e] = await tx
        .insert(ledgerEntries)
        .values({
          orgId,
          kind: dto.kind,
          category: dto.category,
          amountKop: dto.amountKop,
          method: dto.method,
          occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
          comment: dto.comment,
          userId: dto.userId ?? null,
          eventId: dto.eventId ?? null,
          createdBy: actorId,
        })
        .returning();
      await audit(tx, { orgId, actorId, action: 'ledger.create', target: e.id, data: { kind: e.kind, category: e.category, amountKop: e.amountKop } });
      return e;
    });
  }

  /** Сторно вместо удаления. Приход от платежа исправляется возвратом платежа. */
  async reverse(entryId: string, actorId: string, comment: string | null) {
    return this.db.transaction(async tx => {
      const [e] = await tx.select().from(ledgerEntries).where(eq(ledgerEntries.id, entryId)).for('update');
      if (!e) throw Errors.notFound('Запись кассы');
      if (e.reversesId) throw Errors.conflict('is_reversal', 'Это уже сторно');
      if (e.paymentId) throw Errors.conflict('use_refund', 'Поступление от оплаты отменяется возвратом платежа', { paymentId: e.paymentId });
      const [already] = await tx.select({ id: ledgerEntries.id }).from(ledgerEntries).where(eq(ledgerEntries.reversesId, e.id));
      if (already) throw Errors.conflict('already_reversed', 'Запись уже сторнирована');
      const [r] = await tx
        .insert(ledgerEntries)
        .values({
          orgId: e.orgId,
          kind: e.kind,
          category: e.category,
          amountKop: -e.amountKop,
          method: e.method,
          occurredAt: new Date(),
          userId: e.userId,
          eventId: e.eventId,
          reversesId: e.id,
          comment: comment ?? 'Сторно',
          createdBy: actorId,
        })
        .returning();
      await audit(tx, { orgId: e.orgId, actorId, action: 'ledger.reverse', target: e.id, data: { reversalId: r.id, amountKop: e.amountKop } });
      return r;
    });
  }

  /** KPI кассы и график по неделям (пн–вс в поясе организации). */
  async summary(orgId: string, weeks: number) {
    const org = await this.tz(orgId);
    const now = new Date();
    const today = localDate(now, org.tz);
    const monday = addDays(today, 1 - isoWeekday(today));
    const series = [];
    for (let i = weeks - 1; i >= 0; i--) {
      const fromDate = addDays(monday, -7 * i);
      const from = zonedToUtc(fromDate, '00:00', org.tz);
      const to = zonedToUtc(addDays(fromDate, 7), '00:00', org.tz);
      const [r] = await this.db
        .select({
          income: sql<number>`coalesce(sum(${ledgerEntries.amountKop}) filter (where ${ledgerEntries.kind} = 'income'), 0)::int`,
          expense: sql<number>`coalesce(sum(${ledgerEntries.amountKop}) filter (where ${ledgerEntries.kind} = 'expense'), 0)::int`,
        })
        .from(ledgerEntries)
        .where(and(eq(ledgerEntries.orgId, orgId), gte(ledgerEntries.occurredAt, from), lt(ledgerEntries.occurredAt, to)));
      series.push({ from: fromDate, to: addDays(fromDate, 6), incomeKop: r.income, expenseKop: r.expense, netKop: r.income - r.expense });
    }
    // Долги: неоплаченное по записям на события, которые уже начались
    const [debt] = await this.db
      .select({
        sum: sql<number>`coalesce(sum(greatest(${bookings.amountKop} - coalesce((select sum(p.amount_kop) from ${payments} p where p.booking_id = ${bookings.id} and p.status = 'succeeded'), 0), 0)), 0)::int`,
        players: sql<number>`count(distinct ${bookings.userId})::int`,
      })
      .from(bookings)
      .innerJoin(events, eq(events.id, bookings.eventId))
      .where(
        and(
          eq(events.orgId, orgId),
          inArray(bookings.status, ['active', 'attended', 'no_show']),
          eq(bookings.payStatus, 'pending'),
          lt(events.startsAt, tsParam(now)),
        ),
      );
    const pending = await this.db.$count(payments, and(eq(payments.orgId, orgId), eq(payments.status, 'pending')));
    const current = series[series.length - 1];
    return {
      currency: org.currency,
      balanceKop: await this.balance(orgId),
      week: current,
      debtsKop: debt.sum,
      debtors: debt.sum ? debt.players : 0,
      pendingPayments: pending,
      weeks: series,
    };
  }
}
