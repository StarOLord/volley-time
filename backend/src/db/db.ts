import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Db = PostgresJsDatabase<typeof schema>;
/** Транзакция или сама БД — сервисы принимают любое. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0] | Db;

export const DB = Symbol('DB');
export const PG = Symbol('PG');

export function createDb(url: string, max = 10) {
  // Соединение ленивое: приложение (например, генерация OpenAPI) поднимается без БД
  const client = postgres(url, { max, onnotice: () => undefined });
  const db = drizzle(client, { schema, casing: 'snake_case' });
  return { client, db };
}
