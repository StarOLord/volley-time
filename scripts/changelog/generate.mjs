#!/usr/bin/env node
/* «Что нового»: пересказывает коммиты выкатки человеческим языком для организаторов.
   Запускается в CI после деплоя в прод (.github/workflows/deploy.yml), руками — так же:

     ANTHROPIC_API_KEY=… node scripts/changelog/generate.mjs --from <sha прошлой выкатки> --to <sha> --out notes.json

   --from пусто — первая выкатка: берутся коммиты за последние 14 дней.
   Результат — JSON { sha, prevSha, notes } для `node dist/changelog.cli.js publish` (backend/src/changelog.cli.ts).
   Файл не создаётся (и это не ошибка), если публиковать нечего: тот же коммит, откат назад, только внутренние
   правки или нет ключа API. Коммит с «[skip changelog]» в сообщении в список не попадает. */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

const { values: args } = parseArgs({
  options: {
    from: { type: 'string', default: '' },
    to: { type: 'string', default: 'HEAD' },
    out: { type: 'string', default: 'changelog-notes.json' },
    /** Номер версии для людей («0.2.0»); деплой тегом v0.2.0 передаёт его сам. */
    version: { type: 'string', default: '' },
  },
});

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const ok = (...a) => {
  try {
    execFileSync('git', a, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
const done = msg => {
  console.log(`changelog: ${msg}`);
  process.exit(0);
};

/* ---------- Диапазон коммитов ---------- */

const to = git('rev-parse', args.to);
let from = args.from.trim() || null;
if (from && !ok('cat-file', '-e', `${from}^{commit}`)) {
  console.warn(`changelog: коммита ${from} нет в истории — берём последние 14 дней`);
  from = null;
}
if (from) {
  from = git('rev-parse', from);
  if (from === to) done('этот коммит уже опубликован — пропуск');
  if (ok('merge-base', '--is-ancestor', to, from)) done('откат на прошлую версию — пропуск');
}
const range = from ? [`${from}..${to}`] : ['--since=14 days ago', to];

/* ---------- Коммиты: сообщение + затронутые файлы (подсказка, к какой части продукта относится) ---------- */

const SEP = '\x1e';
const FIELD = '\x1f';
const commits = git('log', '--no-merges', `--format=%H${FIELD}%s${FIELD}%b${SEP}`, ...range)
  .split(SEP)
  .map(s => s.trim())
  .filter(Boolean)
  .map(s => {
    const [hash, subject, body = ''] = s.split(FIELD);
    return { hash, subject: subject.trim(), body: body.trim().replace(/\n*Co-Authored-By:.*$/gim, '').trim() };
  })
  .filter(c => !/\[skip changelog\]/i.test(`${c.subject}\n${c.body}`))
  .reverse();
if (!commits.length) done('новых коммитов нет — пропуск');

const MAX_FILES = 25;
const MAX_BODY = 2500;
const log = commits
  .map(c => {
    const files = git('show', '--name-only', '--format=', c.hash).split('\n').filter(Boolean);
    const shown = files.slice(0, MAX_FILES).join('\n  ');
    const more = files.length > MAX_FILES ? `\n  …и ещё ${files.length - MAX_FILES}` : '';
    const body = c.body.length > MAX_BODY ? `${c.body.slice(0, MAX_BODY)}…` : c.body;
    return `## ${c.subject}\n${body ? `${body}\n` : ''}Файлы:\n  ${shown}${more}`;
  })
  .join('\n\n');

/* ---------- Пересказ ---------- */

if (!process.env.ANTHROPIC_API_KEY) done('нет ANTHROPIC_API_KEY — список изменений не составлен');

const Notes = z.object({
  notes: z.array(
    z.object({
      kind: z.enum(['new', 'improved', 'fixed']),
      title: z.string(),
      text: z.string().optional(),
      points: z.array(z.string()).optional(),
    }),
  ),
});

const SYSTEM = `Ты пишешь раздел «Что нового» для Volley Time — сервиса, где клубы и организаторы волейбольных тренировок
ведут расписание, запись игроков, оплату (ЕРИП, наличные, абонементы) и уведомления. Части продукта:
- кабинет организатора на сайте (web/app/cabinet) — главный читатель раздела;
- Telegram Mini App (web/app/mini) — игроки записываются и платят, организатор управляет с телефона;
- Telegram-бот (напоминания, уведомления, чеки) и поддержка;
- лендинг и вход (web/app, кроме cabinet и mini).
Бэкенд (backend/) стоит за всеми частями: правка там видна там, где её показывают экраны.

Тебе дают коммиты одной выкатки в прод. Составь список изменений для организатора — человеческим языком, по-русски.

Что включать: только то, что человек заметит сам — новые возможности, изменения экранов и поведения, исправленные ошибки.
Что выкидывать: CI и деплой, тесты, рефакторинг, документацию (*.md), дизайн-систему и линтеры без видимого эффекта,
зависимости, демо-страницы (web/app/demo), внутренние скрипты. Нет ничего заметного — верни пустой список.

Как писать:
- kind: new — появилось то, чего не было; improved — стало удобнее, понятнее, быстрее; fixed — исправили ошибку.
- title — одна короткая фраза о пользе, без точки в конце: «Напоминание о тренировке за час», а не «Добавлен reminder_1h».
- text — 1–2 предложения: что изменилось и где это найти. Можно опустить, если заголовок говорит всё.
- points — подпункты, только когда у крупного изменения есть несколько заметных деталей (до 5).
- Пиши «вы» и о том, что видит организатор: «в карточке события», «в Mini App у игроков», «бот пришлёт».
- Без технических слов: никаких API, эндпоинтов, миграций, компонентов, токенов, названий файлов и веток, sha.
- Объединяй коммиты об одном и том же в один пункт; не повторяйся.
- Ничего не выдумывай: только то, что следует из коммитов.
- Порядок: сначала самое заметное.`;

const client = new Anthropic();
let response;
try {
  response = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: betaZodOutputFormat(Notes) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Коммиты выкатки (старые сверху):\n\n${log}` }],
  });
} catch (e) {
  if (e instanceof Anthropic.AuthenticationError) done('ключ ANTHROPIC_API_KEY не подошёл — список изменений не составлен');
  throw e;
}

if (response.stop_reason === 'refusal') done('модель отказалась составлять список — пропуск');
const notes = (response.parsed_output?.notes ?? [])
  .map(n => ({
    kind: n.kind,
    title: n.title.trim().replace(/\.$/, ''),
    ...(n.text?.trim() ? { text: n.text.trim() } : {}),
    ...(n.points?.length ? { points: n.points.map(p => p.trim()).filter(Boolean).slice(0, 5) } : {}),
  }))
  .filter(n => n.title)
  .slice(0, 40);
if (!notes.length) done(`в ${commits.length} коммит(ах) нет изменений, заметных организатору — пропуск`);

const version = /^\d+\.\d+\.\d+$/.test(args.version.replace(/^v/, '')) ? args.version.replace(/^v/, '') : null;
writeFileSync(args.out, `${JSON.stringify({ sha: to, version, prevSha: from, notes }, null, 2)}\n`);
console.log(`changelog: ${notes.length} пункт(ов) из ${commits.length} коммит(ов) → ${args.out}`);
for (const n of notes) console.log(`  [${n.kind}] ${n.title}`);
