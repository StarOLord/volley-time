import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../src/db/migrate';

/* Интеграционные тесты — только на реальной БД (BACKEND_PLAN §9): Postgres и Redis в Testcontainers. */

let pg: StartedPostgreSqlContainer;
let redis: StartedRedisContainer;

export async function setup(project: TestProject) {
  [pg, redis] = await Promise.all([new PostgreSqlContainer('postgres:16-alpine').start(), new RedisContainer('redis:7-alpine').start()]);
  const dbUrl = pg.getConnectionUri();
  await runMigrations(dbUrl);
  project.provide('dbUrl', dbUrl);
  project.provide('redisUrl', redis.getConnectionUrl());
}

export async function teardown() {
  await Promise.all([pg?.stop(), redis?.stop()]);
}

declare module 'vitest' {
  export interface ProvidedContext {
    dbUrl: string;
    redisUrl: string;
  }
}
