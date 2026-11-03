import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { buildOpenApi, createApiApp } from './app.factory';
import { loadConfig } from './config/config';

/** Генерация OpenAPI без БД и Redis (соединения ленивые): node dist/openapi.js <out.json>. */
async function main() {
  const out = process.argv[2] ?? 'openapi.json';
  const app = await createApiApp(loadConfig({ ...process.env, NODE_ENV: 'test' }), { logger: false });
  await app.init();
  writeFileSync(out, JSON.stringify(buildOpenApi(app), null, 2) + '\n');
  await app.close();
  console.log(`OpenAPI → ${out}`);
}

void main();
