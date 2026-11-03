/* ============================================================
   Чтение макетов из art/ — бандлов «один HTML-файл».
   Внутри бандла: <script type="__bundler/template"> — JSON-строка с исходным
   HTML страницы, <script type="__bundler/manifest"> — ресурсы (uuid → base64,
   часть сжата gzip). Ссылки на ресурсы в шаблоне — голые uuid.
   Используется art-sync.mjs (снапшот токенов, ассеты, иконки) и ds-lint.mjs
   (проверка свежести снапшота).
   ============================================================ */
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const block = (html, type) => {
  const m = html.match(new RegExp(`<script type="__bundler/${type}">([\\s\\S]*?)</script>`));
  return m ? m[1].trim() : null;
};

/** Шаблон (исходный HTML страницы) без распаковки ресурсов — дёшево. */
export function readTemplate(file) {
  const html = fs.readFileSync(file, 'utf8');
  const raw = block(html, 'template');
  if (!raw) throw new Error(`${file}: это не бандл — нет <script type="__bundler/template">`);
  return JSON.parse(raw);
}

/** Шаблон + ресурсы: Map uuid → { mime, data: Buffer }. */
export function readBundle(file) {
  const html = fs.readFileSync(file, 'utf8');
  const rawTemplate = block(html, 'template');
  const rawManifest = block(html, 'manifest');
  if (!rawTemplate || !rawManifest) throw new Error(`${file}: это не бандл — нет шаблона или манифеста`);
  const resources = new Map();
  for (const [id, r] of Object.entries(JSON.parse(rawManifest))) {
    let data = Buffer.from(r.data, 'base64');
    if (r.compressed) data = zlib.gunzipSync(data);
    resources.set(id, { mime: r.mime, data });
  }
  return { template: JSON.parse(rawTemplate), resources };
}

/** Блок токенов: от шапки «Design Tokens» до конца <style>. Ссылки на ресурсы
    заменены на url(X) — uuid в каждом экспорте свои и на значения не влияют. */
export function tokenCss(template) {
  const start = template.indexOf('Volley Time — Design Tokens');
  if (start < 0) throw new Error('в шаблоне нет блока «Volley Time — Design Tokens»');
  const end = template.indexOf('</style>', start);
  return template.slice(start, end).replace(/url\("[0-9a-f-]{36}"\)/g, 'url(X)');
}

export const sha1 = text => crypto.createHash('sha1').update(text).digest('hex');

/** Значение токена в сравнимом виде: без пробелов и регистра. */
export const normValue = v => String(v).trim().toLowerCase().replace(/\s+/g, '');
