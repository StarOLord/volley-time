import { migrate } from 'drizzle-orm/postgres-js/migrator';
import path from 'node:path';
import { loadConfig } from '../config/config';
import { createDb } from './db';

export async function runMigrations(url: string) {
  const { client, db } = createDb(url, 1);
  try {
    await migrate(db, { migrationsFolder: path.join(__dirname, 'migrations') });
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  runMigrations(loadConfig().DATABASE_URL)
    .then(() => console.log('migrations applied'))
    .catch(e => {
      console.error(e);
      process.exit(1);
    });
}
