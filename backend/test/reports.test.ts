import type { INestApplicationContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
import iconv from 'iconv-lite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { events, notificationDeliveries, notifications } from '../src/db/schema';
import { EventsService } from '../src/modules/events/events.service';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { ExportsService } from '../src/modules/reports/exports.service';
import { SchedulerService } from '../src/modules/scheduler/scheduler.service';
import { addDays, isoWeekday, localDate, zonedToUtc } from '../src/shared/time';
import { createTestApp, createTestWorker, dbOf, login, resetDb, unlimited, type Client } from './helpers';

let app: NestFastifyApplication;
let worker: INestApplicationContext;
beforeAll(async () => {
  app = await createTestApp();
  worker = await createTestWorker();
});
afterAll(async () => {
  await worker.close();
  await app.close();
});
beforeEach(() => resetDb(dbOf(app)));

const TZ = 'Europe/Minsk';
function at(hours: number) {
  const d = new Date(Date.now() + hours * 3600_000);
  d.setUTCMinutes(0, 0, 0);
  return { date: localDate(d, TZ), time: new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d) };
}

/** Группа с двумя играми, записями, оплатами и расходами в текущем месяце. */
async function setup() {
  const owner = await login(app, 'Иван');
  const org = (await owner.post('/orgs', { name: `Отчёты ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
  await unlimited(app, org.id);
  const ps: Client[] = [];
  for (const n of ['Артём', 'Маша', 'Игорь']) {
    const p = await login(app, n);
    await p.post(`/clubs/${org.slug}/join`);
    ps.push(p);
  }
  const e1 = (await owner.post(`/orgs/${org.id}/events`, { title: 'Основа', ...at(3), durationMin: 60, capacity: 4, priceKop: 1500, closeBeforeMin: 0 })).body.event;
  const e2 = (await owner.post(`/orgs/${org.id}/events`, { title: 'Микст', ...at(5), durationMin: 60, capacity: 4, priceKop: 1500, closeBeforeMin: 0 })).body.event;
  const b = [];
  for (const p of ps) b.push((await p.post(`/events/${e1.id}/bookings`, { seats: 1 })).body);
  await ps[0].post(`/events/${e2.id}/bookings`, { seats: 1 });
  await owner.post(`/bookings/${b[0].id}/payments`, { method: 'cash', received: true });
  await owner.post(`/bookings/${b[1].id}/payments`, { method: 'transfer', received: true });
  await owner.post(`/orgs/${org.id}/ledger`, { kind: 'expense', category: 'rent', amountKop: 4200, method: 'transfer', comment: 'Школа №24' });
  await owner.post(`/orgs/${org.id}/ledger`, { kind: 'expense', category: 'balls', amountKop: 1800, method: 'cash', comment: 'Мячи; новые "Mikasa"' });
  return { owner, org, ps, e1, e2 };
}

const tick = () => worker.get(OutboxProcessor).tick();
const feed = async (c: Client) => (await c.get('/me/notifications')).body.items as { template: string; title: string; action: Record<string, unknown> | null }[];

describe('отчёты', () => {
  it('KPI, заполняемость, расходы по категориям, самые активные; игроку — 403', async () => {
    const { owner, org, ps } = await setup();
    const r = (await owner.get(`/orgs/${org.id}/reports`)).body;
    expect(r.kpi).toMatchObject({ incomeKop: 3000, expenseKop: 6000, netKop: -3000, events: 2, fillPct: 50, expenseCategories: 2, noShows: 0 });
    expect(r.expensesByCategory).toEqual([
      { category: 'rent', label: 'аренда зала', amountKop: 4200, pct: 70 },
      { category: 'balls', label: 'мячи / инвентарь', amountKop: 1800, pct: 30 },
    ]);
    expect(r.topPlayers[0]).toMatchObject({ name: 'Артём', visits: 2 });
    expect(r.series.length).toBeGreaterThanOrEqual(4);
    expect(r.series.reduce((s: number, w: { netKop: number }) => s + w.netKop, 0)).toBe(-3000);
    expect((await owner.get(`/orgs/${org.id}/reports?period=2026-Q9`)).status).toBe(422);
    expect((await ps[0].get(`/orgs/${org.id}/reports`)).status).toBe(403);
  });

  it('предпросмотр выгрузки: выбранные колонки, первые строки и общее число', async () => {
    const { owner, org } = await setup();
    const p = (await owner.get(`/orgs/${org.id}/exports/preview?type=finance&columns=date,kind,amount,player`)).body;
    expect(p.columns.map((c: { label: string }) => c.label)).toEqual(['Дата', 'Тип', 'Игрок', 'Сумма']);
    expect(p.total).toBe(4);
    expect(p.rows.map((r: string[]) => r[3]).sort()).toEqual(['-18,00', '-42,00', '15,00', '15,00']);
    const att = (await owner.get(`/orgs/${org.id}/exports/preview?type=attendance`)).body;
    expect(att.rows[0]).toEqual(['Артём', '2', '2', '0', '0', '—']);
    expect((await owner.get(`/orgs/${org.id}/exports/preview?type=finance&columns=nope`)).status).toBe(422);
  });
});

describe('выгрузки', () => {
  it('CSV в cp1251 для Excel: «;», кавычки, файл через API; уведомление о готовности', async () => {
    const { owner, org, ps } = await setup();
    const job = (await owner.post(`/orgs/${org.id}/exports`, { type: 'finance', format: 'csv', encoding: 'cp1251', columns: ['date', 'kind', 'cat', 'desc', 'amount'] })).body;
    expect(job.status).toBe('queued');
    expect((await owner.get(`/exports/${job.id}/download`)).body.code).toBe('not_ready');
    await worker.get(ExportsService).build(job.id);
    const ready = (await owner.get(`/exports/${job.id}`)).body;
    expect(ready).toMatchObject({ status: 'ready', rows: 4 });
    expect(ready.fileName).toBe(`${org.slug}-finance-${localDate(new Date(), TZ).slice(0, 7)}.csv`);

    const res = await app.inject({ method: 'GET', url: `/api/v1/exports/${job.id}/download`, headers: { authorization: `Bearer ${owner.token}` } });
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('attachment');
    const text = iconv.decode(res.rawPayload, 'win1251');
    const lines = text.trim().split('\r\n');
    expect(lines[0]).toBe('Дата;Тип;Категория;Описание;Сумма');
    expect(lines.find(l => l.includes('Mikasa'))).toContain('"Мячи; новые ""Mikasa"""');
    expect((await app.inject({ method: 'GET', url: `/api/v1/exports/${job.id}/download`, headers: { authorization: `Bearer ${ps[0].token}` } })).statusCode).toBe(403);

    await tick();
    expect((await feed(owner))[0]).toMatchObject({ template: 'export.ready', action: { kind: 'export.download', exportId: job.id } });
  });

  it('XLSX: заголовок жирным, значения на месте', async () => {
    const { owner, org } = await setup();
    const job = (await owner.post(`/orgs/${org.id}/exports`, { type: 'attendance', format: 'xlsx' })).body;
    await worker.get(ExportsService).build(job.id);
    const res = await app.inject({ method: 'GET', url: `/api/v1/exports/${job.id}/download`, headers: { authorization: `Bearer ${owner.token}` } });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.rawPayload as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect(ws.getRow(1).values).toEqual([undefined, 'Игрок', 'Тренировок', 'Мест всего', 'Неявки', 'Отмены', 'Последний визит']);
    expect(ws.getRow(1).font?.bold).toBe(true);
    expect(ws.getRow(2).getCell(1).value).toBe('Артём');
    expect((await owner.get(`/orgs/${org.id}/exports`)).body.items[0]).toMatchObject({ id: job.id, status: 'ready', format: 'xlsx' });
  });
});

describe('регулярные отчёты', () => {
  it('итог тренировки: после окончания — организаторам, с неоплаченными', async () => {
    const { owner, e1 } = await setup();
    expect(await worker.get(EventsService).finishPast(new Date(Date.now() + 6 * 3600_000))).toBe(2);
    await tick();
    const summary = (await feed(owner)).filter(n => n.template === 'event.summary');
    expect(summary).toHaveLength(2);
    const osnova = summary.find(n => n.title.startsWith('Итог «Основа»'))!;
    expect(osnova.title).toBe('Итог «Основа»: 3/4 мест, не оплачено 1');
    expect(osnova.action).toMatchObject({ kind: 'event.open', eventId: e1.id });
  });

  it('«вступил в группу» выключен группой — в ленте есть, в бот не ставится', async () => {
    const owner = await login(app, 'Иван');
    const org = (await owner.post('/orgs', { name: `Вступления ${Math.random().toString(36).slice(2, 7)}`, city: 'Минск' })).body;
    await owner.patch(`/orgs/${org.id}/settings`, { notify: { memberJoined: false } });
    const p = await login(app, 'Пётр');
    await p.post(`/clubs/${org.slug}/join`);
    await tick();
    expect((await feed(owner)).filter(n => n.template === 'member.joined')).toHaveLength(1);
    const queued = await dbOf(app)
      .select({ id: notificationDeliveries.id })
      .from(notificationDeliveries)
      .innerJoin(notifications, eq(notifications.id, notificationDeliveries.notificationId))
      .where(eq(notifications.template, 'member.joined'));
    expect(queued).toHaveLength(0);
  });

  it('итог тренировки выключен группой — в ленте есть, в бот не ставится', async () => {
    const { owner, org } = await setup();
    expect((await owner.get(`/orgs/${org.id}/settings`)).body.notify).toEqual({ newEvent: true, reminder2h: true, memberJoined: true, eventSummary: true, weeklyReport: true, subLastSession: true, debtReminder: true });
    await owner.patch(`/orgs/${org.id}/settings`, { notify: { eventSummary: false } });
    await worker.get(EventsService).finishPast(new Date(Date.now() + 6 * 3600_000));
    await tick();
    expect((await feed(owner)).filter(n => n.template === 'event.summary')).toHaveLength(2);
    const queued = await dbOf(app)
      .select({ id: notificationDeliveries.id })
      .from(notificationDeliveries)
      .innerJoin(notifications, eq(notifications.id, notificationDeliveries.notificationId))
      .where(eq(notifications.template, 'event.summary'));
    expect(queued).toHaveLength(0);
  });

  it('еженедельный: в понедельник после 9:00 — за прошлую неделю, один раз', async () => {
    const { owner, org, e1 } = await setup();
    const today = localDate(new Date(), TZ);
    const monday = addDays(today, 1 - isoWeekday(today));
    // Игра прошлой недели
    await dbOf(app).update(events).set({ startsAt: zonedToUtc(addDays(monday, -3), '19:00', TZ), status: 'finished' }).where(eq(events.id, e1.id));
    const sch = worker.get(SchedulerService);
    expect(await sch.weeklyReports(zonedToUtc(monday, '08:30', TZ))).toBe(0);
    const at10 = zonedToUtc(monday, '10:00', TZ);
    expect(await sch.weeklyReports(at10)).toBe(1);
    expect(await sch.weeklyReports(at10)).toBe(0);
    await tick();
    const w = (await feed(owner)).find(n => n.template === 'report.weekly')!;
    expect(w.title).toMatch(/^Неделя .+: 1 игр, касса /);
    void org;
  });
});

describe('эксплуатация', () => {
  it('метрики Prometheus и заголовки безопасности', async () => {
    const m = await app.inject({ method: 'GET', url: '/metrics' });
    expect(m.statusCode).toBe(200);
    expect(m.body).toContain('volley_outbox_backlog');
    expect(m.body).toContain('volley_http_request_duration_seconds_bucket');
    const h = await app.inject({ method: 'GET', url: '/health' });
    expect(h.headers['x-content-type-options']).toBe('nosniff');
    expect(h.headers['x-frame-options']).toBe('SAMEORIGIN');
  });
});
