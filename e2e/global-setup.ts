import { spawn, execSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer } from '@testcontainers/redis';
import { API_URL, BOT_TOKEN, E2E_API_PORT, E2E_WEB_PORT, OWNER_TG_ID, WEB_URL } from './env';

/* E2E-стенд целиком (BACKEND_PLAN §9): Postgres и Redis в Testcontainers, миграции и сиды,
   API и worker из backend/dist, web — `next dev` в отдельной папке сборки (.next-e2e).
   Возвращает teardown: процессы и контейнеры гасятся после прогона. */

const ROOT = path.resolve(__dirname, '..');

async function waitFor(url: string, timeoutMs: number) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* ещё не поднялся */
    }
    if (Date.now() > until) throw new Error(`E2E: ${url} не ответил за ${timeoutMs / 1000} с`);
    await new Promise(r => setTimeout(r, 500));
  }
}

/** Порт занят чужим процессом → падаем сразу, иначе тесты пойдут не в тот стенд. */
function assertFree(port: number) {
  return new Promise<void>((resolve, reject) => {
    const srv = createServer()
      .once('error', () => reject(new Error(`E2E: порт ${port} занят — освободите его или задайте E2E_WEB_URL / E2E_API_URL`)))
      .once('listening', () => srv.close(() => resolve()))
      .listen(port);
  });
}

function start(name: string, cmd: string, args: string[], env: NodeJS.ProcessEnv, cwd = ROOT): ChildProcess {
  const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  const log = (chunk: Buffer) => process.env.E2E_VERBOSE && process.stdout.write(`[${name}] ${chunk}`);
  child.stdout?.on('data', log);
  child.stderr?.on('data', chunk => (process.env.E2E_VERBOSE || /error/i.test(String(chunk))) && process.stderr.write(`[${name}] ${chunk}`));
  return child;
}

export default async function globalSetup() {
  if (process.env.E2E_WEB_URL) return; // внешний стенд — ничего не поднимаем

  await assertFree(E2E_API_PORT);
  await assertFree(E2E_WEB_PORT);
  execSync('npm --workspace @volley/backend run build', { cwd: ROOT, stdio: 'ignore' });
  const [pg, redis] = await Promise.all([new PostgreSqlContainer('postgres:16-alpine').start(), new RedisContainer('redis:7-alpine').start()]);
  const dbUrl = pg.getConnectionUri();
  // Тестам — прямой доступ к базе стенда (сдвинуть событие в прошлое и т. п.): воркеры наследуют env
  process.env.E2E_DATABASE_URL = dbUrl;

  // Миграции и сиды — тем же кодом, что и `npm run db:migrate / db:seed`
  const { runMigrations } = require(path.join(ROOT, 'backend/dist/db/migrate.js'));
  const { createDb } = require(path.join(ROOT, 'backend/dist/db/db.js'));
  process.env.SEED_ADMIN_TG_ID = String(OWNER_TG_ID);
  const { seed } = require(path.join(ROOT, 'backend/dist/db/seed.js'));
  await runMigrations(dbUrl);
  const { client, db } = createDb(dbUrl, 1);
  await seed(db);
  await client.end();

  const backendEnv = {
    NODE_ENV: 'test',
    DATABASE_URL: dbUrl,
    REDIS_URL: redis.getConnectionUrl(),
    API_PORT: String(E2E_API_PORT),
    APP_URL: WEB_URL,
    API_PUBLIC_URL: API_URL,
    CORS_ORIGINS: WEB_URL,
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TELEGRAM_DRY_RUN: 'true',
    AUTH_DEV_LOGIN: 'true',
    PAYMENTS_PROVIDER: 'fake',
    STORAGE_LOCAL_DIR: mkdtempSync(path.join(tmpdir(), 'vt-e2e-')),
    RATE_LIMIT: '100000',
    RATE_LIMIT_AUTH: '100000',
    SENTRY_DSN: '',
    LOG_LEVEL: 'warn',
  };
  const procs = [
    start('api', 'node', ['backend/dist/main.api.js'], backendEnv),
    start('worker', 'node', ['backend/dist/main.worker.js'], backendEnv),
    start('web', 'npx', ['next', 'dev', '-p', String(E2E_WEB_PORT)], {
      NEXT_DIST_DIR: '.next-e2e',
      API_URL,
      NEXT_PUBLIC_API_URL: '',
      NEXT_PUBLIC_DEV_LOGIN_TG_ID: String(OWNER_TG_ID),
    }, path.join(ROOT, 'web')),
  ];

  const stop = async () => {
    for (const p of procs) {
      try {
        if (p.pid) process.kill(-p.pid, 'SIGTERM'); // вся группа: npx → next → дочерние
      } catch {
        /* уже завершился */
      }
    }
    await Promise.all([pg.stop(), redis.stop()]);
  };

  try {
    await waitFor(`${API_URL}/health`, 60_000);
    await waitFor(`${WEB_URL}/privacy`, 180_000); // первая компиляция next dev
  } catch (e) {
    await stop();
    throw e;
  }
  return stop;
}
