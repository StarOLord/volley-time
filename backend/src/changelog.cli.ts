/* «Что нового» из CI: запускается в контейнере api после деплоя (.github/workflows/deploy.yml).
     node dist/changelog.cli.js last-sha   — sha прошлой выкатки (пусто — выкаток ещё не было)
     node dist/changelog.cli.js publish    — сохранить выкатку: JSON { sha, prevSha, notes } на stdin
   Отдельной ручки API для записи нет: писать может только тот, у кого есть доступ к серверу. */
import { loadConfig } from './config/config';
import { createDb } from './db/db';
import { lastReleaseSha, publishRelease } from './modules/changelog/changelog.module';

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  const cmd = process.argv[2];
  const { client, db } = createDb(loadConfig().DATABASE_URL, 1);
  try {
    if (cmd === 'last-sha') {
      process.stdout.write(`${(await lastReleaseSha(db)) ?? ''}\n`);
    } else if (cmd === 'publish') {
      const { created } = await publishRelease(db, JSON.parse(await readStdin()));
      console.log(created ? 'changelog: выкатка сохранена' : 'changelog: эта выкатка уже есть — пропуск');
    } else {
      console.error('usage: changelog.cli.js <last-sha|publish>');
      process.exitCode = 2;
    }
  } finally {
    await client.end();
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
