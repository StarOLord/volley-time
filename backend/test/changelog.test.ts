import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { lastReleaseSha, publishRelease } from '../src/modules/changelog/changelog.module';
import { createTestApp, dbOf, login, resetDb } from './helpers';

/* «Что нового»: CI публикует выкатку через CLI (publishRelease), кабинет читает GET /changelog. */

let app: NestFastifyApplication;
beforeAll(async () => {
  app = await createTestApp();
});
afterAll(() => app.close());
beforeEach(async () => {
  await resetDb(dbOf(app));
  await dbOf(app).execute(sql`truncate releases`);
});

const note = (title: string, kind: 'new' | 'improved' | 'fixed' = 'new') => ({ kind, title });

describe('changelog', () => {
  it('выкатки — новые сверху; повтор того же sha ничего не меняет', async () => {
    const db = dbOf(app);
    expect(await lastReleaseSha(db)).toBeNull();
    expect(await publishRelease(db, { sha: 'aaaaaaa1', notes: [note('Первое')] })).toEqual({ created: true });
    await new Promise(r => setTimeout(r, 5));
    expect(await publishRelease(db, { sha: 'bbbbbbb2', prevSha: 'aaaaaaa1', notes: [note('Второе', 'fixed')] })).toEqual({ created: true });
    expect(await publishRelease(db, { sha: 'bbbbbbb2', notes: [note('Дубль')] })).toEqual({ created: false });
    expect(await lastReleaseSha(db)).toBe('bbbbbbb2');

    const user = await login(app, 'Организатор');
    const res = await user.get('/changelog');
    expect(res.status).toBe(200);
    expect(res.body.items.map((r: { notes: { title: string }[] }) => r.notes[0].title)).toEqual(['Второе', 'Первое']);
  });

  it('без входа — 401; пустой список пунктов не публикуется', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/changelog' });
    expect(res.statusCode).toBe(401);
    await expect(publishRelease(dbOf(app), { sha: 'ccccccc3', notes: [] })).rejects.toThrow();
  });
});
