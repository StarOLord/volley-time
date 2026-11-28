import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { notificationDeliveries, notifications, outbox } from '../src/db/schema';
import { OutboxProcessor } from '../src/modules/outbox/outbox.processor';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import type { INestApplicationContext } from '@nestjs/common';
import { createTestApp, createTestWorker, dbOf, login, resetDb, type Client } from './helpers';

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

async function setup(joinMode: 'open' | 'approval') {
  const owner = await login(app, 'Иван', 'ivan');
  const org = (await owner.post('/orgs', { name: 'Тестовая группа', city: 'Минск' })).body;
  await owner.patch(`/orgs/${org.id}/privacy`, { joinMode });
  return { owner, org };
}

const tabs = async (c: Client, orgId: string, tab = 'all') => (await c.get(`/orgs/${orgId}/members?tab=${tab}`)).body;

describe('вступление', () => {
  it('open: игрок сразу в группе; повтор — already', async () => {
    const { owner, org } = await setup('open');
    const p = await login(app, 'Петя');
    const r = await p.post(`/clubs/${org.slug}/join`);
    expect(r.body).toMatchObject({ status: 'active', already: false });
    expect((await p.post(`/clubs/${org.slug}/join`)).body.already).toBe(true);
    // Экран входа отличает игрока от новичка: группа — в playing, кабинета нет.
    const me = (await p.get('/me')).body;
    expect(me).toMatchObject({ access: 'no-access', orgs: [], playing: [{ id: org.id, slug: org.slug, name: 'Тестовая группа' }] });
    expect((await owner.get('/me')).body.playing).toEqual([]);
    const list = await tabs(owner, org.id, 'active');
    expect(list.counts).toMatchObject({ all: 2, active: 2, request: 0 });
  });

  it('approval: заявка → уведомление организатору с кнопками → принять → игрок в группе и получил уведомление', async () => {
    const { owner, org } = await setup('approval');
    const p = await login(app, 'Полина', 'polina');
    expect((await p.post(`/clubs/${org.slug}/join`)).body).toMatchObject({ status: 'requested' });
    expect((await tabs(owner, org.id, 'request')).items.map((m: { tg: string }) => m.tg)).toEqual(['polina']);
    // any — весь видимый состав: и участник, и заявка
    expect((await tabs(owner, org.id, 'any')).items.map((m: { status: string }) => m.status).sort()).toEqual(['active', 'request']);
    expect((await p.get(`/orgs/${org.id}`)).status).toBe(404);

    // outbox → уведомления
    await worker.get(OutboxProcessor).tick();
    const feed = (await owner.get('/me/notifications')).body;
    expect(feed.unread).toBe(1);
    expect(feed.items[0]).toMatchObject({ template: 'member.requested', title: 'Полина хочет вступить в группу', action: { kind: 'member.request' } });
    const [n] = await dbOf(app).select().from(notifications).where(eq(notifications.userId, owner.userId));
    const buttons = worker.get(NotificationsService).buttons(n.id, n.action);
    expect(buttons?.[0].map(b => b.text)).toEqual(['Принять заявку', 'Отклонить']);
    const [d] = await dbOf(app).select().from(notificationDeliveries).where(eq(notificationDeliveries.notificationId, n.id));
    expect(d.status).toBe('queued');
    expect(await worker.get(NotificationsService).deliver(n.id)).toBe('sent');

    expect((await owner.post(`/orgs/${org.id}/members/${p.userId}/approve`)).status).toBe(204);
    expect((await owner.post(`/orgs/${org.id}/members/${p.userId}/approve`)).status).toBe(409);
    expect((await p.get(`/orgs/${org.id}`)).status).toBe(200);
    await worker.get(OutboxProcessor).tick();
    const pf = (await p.get('/me/notifications')).body;
    expect(pf.items[0]).toMatchObject({ template: 'member.approved', title: 'Заявка в «Тестовая группа» принята' });
    const left = await dbOf(app).select().from(outbox);
    expect(left.every(e => e.publishedAt)).toBe(true);
  });

  it('отклонение, повторная заявка, отзыв заявки', async () => {
    const { owner, org } = await setup('approval');
    const p = await login(app);
    await p.post(`/clubs/${org.slug}/join`);
    expect((await owner.post(`/orgs/${org.id}/members/${p.userId}/decline`)).status).toBe(204);
    expect((await p.post(`/clubs/${org.slug}/join`)).body.status).toBe('requested');
    expect((await p.del(`/clubs/${org.slug}/join`)).status).toBe(204);
    expect((await tabs(owner, org.id, 'request')).counts.request).toBe(0);
  });

  it('invite-ссылка пускает без заявки; отозванная — 404', async () => {
    const { owner, org } = await setup('approval');
    const inv = (await owner.post(`/orgs/${org.id}/invites`)).body;
    expect(inv.link).toBe(`https://t.me/test_bot?start=org_${inv.code}`);
    const p = await login(app);
    expect((await p.post(`/invites/${inv.code}/accept`)).body).toMatchObject({ status: 'active', slug: org.slug });
    await owner.del(`/orgs/${org.id}/invites/${inv.code}`);
    const q = await login(app);
    expect((await q.post(`/invites/${inv.code}/accept`)).status).toBe(404);
  });

  it('блокировка: заблокированный не вступает ни по ссылке, ни по invite; разблокировка возвращает', async () => {
    const { owner, org } = await setup('open');
    const p = await login(app);
    await p.post(`/clubs/${org.slug}/join`);
    expect((await owner.post(`/orgs/${org.id}/members/${p.userId}/block`)).status).toBe(204);
    expect((await p.post(`/clubs/${org.slug}/join`)).status).toBe(403);
    const inv = (await owner.post(`/orgs/${org.id}/invites`)).body;
    expect((await p.post(`/invites/${inv.code}/accept`)).body.code).toBe('blocked');
    const t = await tabs(owner, org.id, 'blocked');
    expect(t.counts).toMatchObject({ all: 1, blocked: 1 });
    await owner.post(`/orgs/${org.id}/members/${p.userId}/unblock`);
    expect((await tabs(owner, org.id)).counts.active).toBe(2);
  });
});

describe('роли и права', () => {
  it('owner назначает организатора; организатор не трогает владельца и других организаторов', async () => {
    const { owner, org } = await setup('open');
    const [a, b, c] = [await login(app, 'A'), await login(app, 'B'), await login(app, 'C')];
    for (const x of [a, b, c]) await x.post(`/clubs/${org.slug}/join`);

    expect((await owner.patch(`/orgs/${org.id}/members/${a.userId}/role`, { role: 'organizer' })).status).toBe(204);
    expect((await owner.patch(`/orgs/${org.id}/members/${b.userId}/role`, { role: 'organizer' })).status).toBe(204);
    // организатор: гостя — можно, организатора — нельзя, владельца — нельзя
    expect((await a.patch(`/orgs/${org.id}/members/${c.userId}/role`, { role: 'guest' })).status).toBe(204);
    expect((await a.patch(`/orgs/${org.id}/members/${c.userId}/role`, { role: 'organizer' })).status).toBe(403);
    expect((await a.post(`/orgs/${org.id}/members/${b.userId}/block`)).status).toBe(403);
    expect((await a.post(`/orgs/${org.id}/members/${owner.userId}/block`)).status).toBe(403);
    // игрок не видит состав
    expect((await c.get(`/orgs/${org.id}/members`)).status).toBe(403);
    const t = await tabs(owner, org.id);
    expect(t.counts).toMatchObject({ all: 4, active: 3, guest: 1 });
  });

  it('владелец не может выйти из группы', async () => {
    const { owner, org } = await setup('open');
    expect((await owner.del(`/clubs/${org.slug}/join`)).body.code).toBe('owner_cannot_leave');
  });
});

describe('Idempotency-Key', () => {
  it('повтор мутации с тем же ключом не создаёт вторую организацию', async () => {
    const owner = await login(app);
    const h = { 'idempotency-key': 'k-1' };
    const a = await owner.post('/orgs', { name: 'Один раз', city: 'Минск' }, h);
    const b = await owner.post('/orgs', { name: 'Один раз', city: 'Минск' }, h);
    expect(b.status).toBe(201);
    expect(b.headers['idempotent-replayed']).toBe('true');
    expect(b.body.id).toBe(a.body.id);
    expect((await owner.get('/me')).body.orgs).toHaveLength(1);
  });
});
