#!/usr/bin/env node
/* ============================================================
   art-sync — перенос источника истины (макеты art/) в дизайн-систему.

   Запуск (из корня репозитория):
     npm run art:sync                  снапшот токенов → design-system/tokens/art-snapshot.json
     npm run art:sync -- --assets      + шрифты, fonts.css и логотип из бандла
     npm run art:sync -- --icons       + design-system/src/icons.art.tsx из atoms.jsx
     npm run art:unpack -- "<бандл>"   распаковать макет в .art-cache/<имя>/ для чтения

   Снапшот — то, с чем ds-lint (правило tokens-drift) сверяет tokens.css.
   tokens.css скрипт НЕ трогает: расхождения правятся осознанно (CLAUDE.md →
   «Синхронизация токенов»).
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { readBundle, readTemplate, tokenCss, sha1 } from './lib/art-bundle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const abs = p => path.join(ROOT, p);
const BRAND = 'art/Volley Time Brand System.html';
const OUT = {
  snapshot: 'design-system/tokens/art-snapshot.json',
  fonts: 'design-system/src/styles/fonts',
  fontsCss: 'design-system/src/styles/fonts.css',
  logo: 'design-system/src/assets/logo',
  icons: 'design-system/src/icons.art.tsx',
  favicon: 'web/app/icon.svg',
  cache: '.art-cache',
};
const argv = process.argv.slice(2);
const flag = f => argv.includes(f);
const write = (rel, data) => {
  fs.mkdirSync(path.dirname(abs(rel)), { recursive: true });
  fs.writeFileSync(abs(rel), data);
  console.log(`  ${rel}`);
};

// ---------- распаковка макета для чтения ----------
if (flag('--unpack')) {
  const file = argv.filter(a => !a.startsWith('--'))[0];
  if (!file) { console.error('Укажите бандл: npm run art:unpack -- "art/Volley Time Landing.html"'); process.exit(1); }
  const { template, resources } = readBundle(path.resolve(process.cwd(), file));
  const dir = `${OUT.cache}/${path.basename(file, '.html').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}`;
  const EXT = { 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'font/woff2': 'woff2', 'text/css': 'css', 'text/jsx': 'jsx' };
  console.log(`Распаковано в ${dir}/`);
  write(`${dir}/template.html`, template);
  for (const [id, r] of resources) {
    // Имена ресурсов в бандле не сохраняются; JS-исходники (*.jsx) приходят как application/javascript.
    const isFont = r.data.subarray(0, 4).toString() === 'wOF2';
    const ext = isFont ? 'woff2' : EXT[r.mime] ?? (/javascript/.test(r.mime) ? 'js' : 'bin');
    // Вендорные React / Babel — крупные и без строки-имени; исходники макета начинаются с «// имя.jsx»
    // и тоже бывают > 100 КБ (screens-web.jsx кабинета), поэтому по размеру одному не отсекаем.
    const isSource = /^\/\/ [\w.-]+\.jsx?\b/.test(r.data.subarray(0, 120).toString());
    if (ext === 'js' && r.data.length > 100_000 && !isSource) continue;
    if (ext === 'woff2') continue;
    write(`${dir}/${id}.${ext}`, r.data);
  }
  process.exit(0);
}

/** @font-face макета: от начала первого <style> до шапки блока токенов. */
function fontCss(template) {
  const from = template.indexOf('<style>') + '<style>'.length;
  return template.slice(from, template.lastIndexOf('/*', template.indexOf('Volley Time — Design Tokens')));
}

// ---------- снапшот токенов ----------
function snapshot() {
  const template = readTemplate(abs(BRAND));
  const css = tokenCss(template);
  const root = postcss.parse(`/* ${css}`);
  const light = {}, dark = {};
  root.walkRules(rule => {
    const bucket = rule.selector === ':root' ? light : rule.selector === '.vt-dark' ? dark : null;
    if (!bucket) return;
    rule.walkDecls(/^--/, d => { bucket[d.prop] = d.value; });
  });
  const weights = {};
  postcss.parse(fontCss(template))
    .walkAtRules('font-face', at => {
      let family, weight;
      at.walkDecls(d => { if (d.prop === 'font-family') family = d.value.replace(/['"]/g, ''); if (d.prop === 'font-weight') weight = Number(d.value); });
      if (family) weights[family] = [...new Set([...(weights[family] ?? []), weight])].sort();
    });
  const data = {
    _meta: {
      source: BRAND,
      exportedAt: new Date().toISOString().slice(0, 10),
      cssSha1: sha1(css),
      how: 'npm run art:sync (scripts/art-sync.mjs) — см. CLAUDE.md → «Синхронизация токенов»',
      format: 'light / dark: имя токена → значение ровно как в блоке «Design Tokens» макета (:root и .vt-dark); fonts: семейство → начертания из @font-face.',
    },
    light,
    dark,
    fonts: weights,
  };
  console.log(`Снапшот токенов (${Object.keys(light).length} Light, ${Object.keys(dark).length} Dark):`);
  write(OUT.snapshot, JSON.stringify(data, null, 2) + '\n');
}

// ---------- шрифты и логотип ----------
function assets() {
  const { template, resources } = readBundle(abs(BRAND));
  console.log('Шрифты и логотип:');
  const head = fontCss(template);
  const faces = new Map(); // family|subset → { family, subset, id, range, weights }
  for (const m of head.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)) {
    const get = p => m[2].match(new RegExp(`${p}:\\s*([^;]+);`))?.[1].trim();
    const family = get('font-family').replace(/['"]/g, '');
    if (!/^(Golos Text|Oswald)$/.test(family)) continue;
    const key = `${family}|${m[1]}`;
    const face = faces.get(key) ?? { family, subset: m[1], id: get('src').match(/"([0-9a-f-]{36})"/)[1], range: get('unicode-range'), weights: [] };
    face.weights.push(Number(get('font-weight')));
    faces.set(key, face);
  }
  const css = [
    '/* ============================================================',
    '   Шрифты Volley Time: Golos Text (интерфейс) и Oswald (заголовки, числа).',
    `   ПРОИЗВОДНЫЙ файл: генерируется из ${BRAND}`,
    '   командой `npm run art:sync -- --assets`. Руками не править.',
    '   Файлы вариативные: один woff2 на подмножество покрывает все начертания.',
    '   ============================================================ */',
  ];
  for (const f of faces.values()) {
    const name = `${f.family.toLowerCase().replace(/\s+/g, '-')}-${f.subset}.woff2`;
    write(`${OUT.fonts}/${name}`, resources.get(f.id).data);
    const [min, max] = [Math.min(...f.weights), Math.max(...f.weights)];
    css.push(`@font-face{font-family:'${f.family}';font-style:normal;font-weight:${min} ${max};font-display:swap;src:url('./fonts/${name}') format('woff2');unicode-range:${f.range};}`);
  }
  write(OUT.fontsCss, css.join('\n') + '\n');

  // Логотип: знак определяется по содержимому, а не по uuid (они меняются между экспортами).
  for (const { mime, data } of resources.values()) {
    if (mime !== 'image/svg+xml') continue;
    const svg = data.toString('utf8').replace(/<metadata>[\s\S]*?<\/metadata>/, '').replace(/\s+xmlns:c2pa="[^"]*"/, '');
    if (/stroke="#1F2E96"/i.test(svg)) { write(`${OUT.logo}/vt-mark-color.svg`, svg); write(OUT.favicon, svg); }
    else if (/stroke="#FFFFFF"/i.test(svg)) write(`${OUT.logo}/vt-mark-on-dark.svg`, svg);
  }
}

// ---------- иконки ----------
function icons() {
  const { resources } = readBundle(abs(BRAND));
  const atoms = [...resources.values()].map(r => r.data.toString('utf8')).find(t => t.startsWith('// atoms.jsx'));
  if (!atoms) throw new Error('в бандле не найден atoms.jsx');
  const body = atoms.slice(atoms.indexOf('const Icon ='), atoms.indexOf('// People mock data'));
  const camel = s => s.replace(/-(\w)/g, (_, c) => c.toUpperCase());
  const entries = [...body.matchAll(/case '([\w-]+)':\s*return\s*\(?\s*<svg[^>]*>([\s\S]*?)<\/svg>/g)]
    .map(m => [camel(m[1]), m[2].replace(/\s*\n\s*/g, '').trim()]);
  const out = [
    '/* ============================================================',
    '   Набор иконок Volley Time — контурные 24×24 (stroke, скруглённые концы).',
    `   ПРОИЗВОДНЫЙ файл: генерируется из atoms.jsx макета ${BRAND}`,
    '   командой `npm run art:sync -- --icons`. Руками не править и свои контуры',
    '   не рисовать: нужной иконки нет в макете → заглушка + флаг (CLAUDE.md).',
    '   Имя в коде = имя в макете в camelCase (`chevron-d` → `chevronD`).',
    '   ============================================================ */',
    "import type { ReactNode } from 'react';",
    '',
    'export const ICONS = {',
    ...entries.map(([name, inner]) => `  ${name}: <>${inner}</>,`),
    '} satisfies Record<string, ReactNode>;',
    '',
    'export type IconName = keyof typeof ICONS;',
    '',
  ];
  console.log(`Иконки (${entries.length}):`);
  write(OUT.icons, out.join('\n'));
}

snapshot();
if (flag('--assets')) assets();
if (flag('--icons')) icons();
