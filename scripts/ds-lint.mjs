#!/usr/bin/env node
/* ============================================================
   ds-lint — автоматическая проверка правил дизайн-системы Volley Time.
   Превращает правила CLAUDE.md из «дисциплины» в проверку: голые цвета,
   несуществующие токены, числа вне шкал, ручная вёрстка контролов на
   страницах, неполный Definition of Done компонента, согласованность tokens.css.
   Источник истины — код (tokens.css и @volley/design-system); макетов art/ больше нет.

   Запуск (из корня репозитория):
     npm run lint:ds                      весь проект
     npm run lint:ds -- <файлы…>          только эти файлы (без инвентаря)
     npm run lint:ds -- --all             показать и известный долг (baseline)
     npm run lint:ds -- --json            машиночитаемый вывод (для агентов)
     npm run lint:ds -- --rules           список правил
     npm run lint:ds -- --prune           убрать из baseline исправленное
     npm run lint:ds -- --write-baseline  перезаписать baseline (только с согласия человека)
     node scripts/ds-lint.mjs --hook      режим PostToolUse-хука Claude Code (stdin JSON)

   Осознанное исключение — комментарий с причиной:
     /* ds-lint-disable-next-line scale -- размер корпуса устройства на лендинге, не интерфейс *\/
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = {
  tokens: 'design-system/src/styles/tokens.css',
  global: 'design-system/src/styles/global.css',
  fonts: 'design-system/src/styles/fonts.css',
  index: 'design-system/src/index.ts',
  components: 'design-system/src/components',
  docs: 'components',
  baseline: 'ds-lint.baseline.json',
};
const PKG = '@volley/design-system';
const SCAN_DIRS = ['design-system/src', 'web/app'];
const PAGES = 'web/app/';
const TOKEN_FILES = [P.tokens];
/** Файлы, где живут сами значения (токены, шрифты, контуры иконок): правила «только токены» к ним не применяются. */
const VALUE_FILES = new Set([P.tokens, P.fonts, 'design-system/src/icons.art.tsx']);

const RULES = {
  'no-raw-color': 'Цвет — только токен (var(--vt-…)), не HEX/rgb/hsl/именованный; color-mix — только из токенов',
  'no-unknown-token': 'var(--…) ссылается на токен из tokens.css (или локальную переменную файла)',
  'no-token-fallback': 'var(--x, …) с fallback прячет отсутствующий токен',
  'scale': 'Числа — со шкал: отступы на сетке 4 (полушаги 2/6/10/14), радиус и кегль — только токены, вес 400–700',
  'no-font-family': 'Шрифт задаётся в global.css; в компонентах — var(--f-…) или inherit',
  'no-raw-control': 'На страницах — компоненты DS, а не голые <button>/<input>/<select>/<textarea>',
  'no-deep-import': `Страницы импортируют DS только из корня ${PKG}`,
  'component-dod': 'DoD компонента: стори + экспорт в index.ts + секция «Code» в components/*.md',
  'tokens': 'tokens.css согласован: Dark переопределяет только токены, объявленные в :root',
  'suppression-reason': 'ds-lint-disable требует причину после « -- »',
  'parse-error': 'Файл не разбирается',
};

// ---------- утилиты ----------
const abs = p => path.join(ROOT, p);
const read = p => fs.readFileSync(abs(p), 'utf8');
const exists = p => fs.existsSync(abs(p));
const toRel = p => path.relative(ROOT, path.resolve(process.cwd(), p)).split(path.sep).join('/');
const isSource = f => /\.(css|tsx?)$/.test(f) && !f.endsWith('.d.ts');
const inScan = f => isSource(f) && SCAN_DIRS.some(d => f.startsWith(d + '/'));

function walk(dir, out = []) {
  if (!exists(dir)) return out;
  for (const e of fs.readdirSync(abs(dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (!/^(node_modules|\.next.*|storybook-static)$/.test(e.name)) walk(p, out); }
    else if (isSource(p)) out.push(p);
  }
  return out;
}

function stripStrings(v) {
  return v.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""').replace(/url\([^)]*\)/gi, 'url()');
}

function balanced(s, from) {
  const open = s.indexOf('(', from);
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')' && --depth === 0) return s.slice(from, i + 1);
  }
  return s.slice(from);
}

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// ---------- цвета ----------
const NAMED = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen').split(' '));
const COLOR_PROP = /^(color|background(-color)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|fill|stroke|stop-color|(box|text)-shadow|caret-color|accent-color|text-decoration(-color)?|column-rule(-color)?|scrollbar-color|--.+)$/;

/** color-mix() допустим, если смешивает только токены и transparent. */
function isTokenMix(expr) {
  const rest = expr.replace(/var\(\s*--[\w-]+\s*\)/g, '').replace(/^color-mix\(|\)$/g, '');
  return !/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|oklab|oklch|lab|lch|color)\(/i.test(rest)
    && !rest.split(/[\s,]+/).some(w => NAMED.has(w.toLowerCase()));
}

/** Все «голые» цвета в значении. Именованные — только для цветовых свойств. */
function findColors(value, prop) {
  let v = stripStrings(value);
  const found = [];
  for (const m of [...v.matchAll(/\bcolor-mix\(/gi)].reverse()) {
    const expr = balanced(v, m.index);
    if (!isTokenMix(expr)) found.push(expr);
    v = v.slice(0, m.index) + v.slice(m.index + expr.length);
  }
  for (const m of v.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) if ([4, 5, 7, 9].includes(m[0].length)) found.push(m[0]);
  for (const m of v.matchAll(/\b(rgba?|hsla?|hwb|oklab|oklch|lab|lch|color)\(/gi)) found.push(balanced(v, m.index));
  if (prop && COLOR_PROP.test(prop)) {
    for (const m of v.matchAll(/(?<![\w-])[a-zA-Z]+(?![\w(-])/g)) if (NAMED.has(m[0].toLowerCase())) found.push(m[0]);
  }
  return found;
}

/** Нормализация в #rrggbbaa (для сравнения с токенами); null — не умеем. */
function hex8(c) {
  if (c == null) return null;
  c = String(c).trim().toLowerCase();
  let m;
  if ((m = c.match(/^#([0-9a-f]{3,8})$/))) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(x => x + x).join('');
    if (h.length === 6) h += 'ff';
    return h.length === 8 ? '#' + h : null;
  }
  if ((m = c.match(/^rgba?\(([^)]*)\)$/))) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const ch = p.slice(0, 3).map(x => (x.endsWith('%') ? parseFloat(x) * 2.55 : parseFloat(x)));
    const a = p[3] === undefined ? 1 : p[3].endsWith('%') ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    if ([...ch, a].some(Number.isNaN)) return null;
    return '#' + [...ch, a * 255].map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
  }
  if (c === 'white') return '#ffffffff';
  if (c === 'black') return '#000000ff';
  if (c === 'transparent') return '#00000000';
  return null;
}

/** Тени → сравнимая форма «x y blur spread #rrggbbaa» по слоям. */
function normShadow(v) {
  const layers = [];
  let depth = 0, cur = '';
  for (const ch of String(v)) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { layers.push(cur); cur = ''; } else cur += ch;
  }
  layers.push(cur);
  return layers.map(l => {
    const inset = /\binset\b/.test(l) ? 'inset ' : '';
    const color = findColors(l, 'box-shadow')[0];
    const nums = l.replace(color ?? '', '').replace(/\binset\b/, '').match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
    while (nums.length < 4) nums.push(0);
    return `${inset}${nums.join(' ')} ${hex8(color)}`;
  }).sort().join(', ');
}

// ---------- контекст: токены и шкалы ----------
const isDarkSelector = s => /\[data-theme="dark"\]/.test(s);

function loadContext() {
  const root = postcss.parse(read(P.tokens), { from: P.tokens });
  const light = {}, dark = {}, lines = {};
  root.walkDecls(/^--/, d => {
    const sel = d.parent.selector ?? '';
    const bucket = sel === ':root' ? light : isDarkSelector(sel) ? dark : null;
    if (!bucket) return;
    bucket[d.prop] = d.value;
    lines[bucket === light ? d.prop : `dark:${d.prop}`] = d.source.start.line;
  });
  const tokens = new Set([...Object.keys(light), ...Object.keys(dark)]);

  const cssByHex = new Map();
  for (const [t, v] of Object.entries(light)) {
    const h = hex8(v);
    if (h) cssByHex.set(h, [...(cssByHex.get(h) ?? []), t]);
  }
  const px = prefix => Object.entries(light)
    .filter(([n, v]) => n.startsWith(prefix) && /^\d+px$/.test(v.trim()))
    .map(([n, v]) => [n, parseFloat(v)]);
  const scales = {
    space: [...new Set(px('--s-').map(([, v]) => v))].sort((a, b) => a - b),
    radius: px('--r-'),
    fontSize: px('--fs-'),
    stroke: [1, 2],
    fontWeight: [400, 500, 600, 700],
  };
  return { light, dark, lines, tokens, cssByHex, scales };
}

// ---------- сообщения ----------
const AFFINITY = [
  [/^(color|fill|stroke|caret|text-decoration)/, /^--vt-(ink|mute|icon|on-|.*-ink$|flame|orange|grass|rose|amber)/],
  [/^background/, /^--vt-(paper|bone|raised|blue-ink|night|dock|inverse-bg|.*-soft|.*-tile|flame|orange|ctl)/],
  [/^(border|outline)/, /^--vt-(stroke|hairline|focus|ring)/],
];
function rank(list, prop) {
  const aff = AFFINITY.find(([p]) => p.test(prop));
  return aff ? [...list].sort((a, b) => aff[1].test(b) - aff[1].test(a)) : list;
}

function colorHint(color, prop, ctx) {
  const h = hex8(color);
  const css = h ? ctx.cssByHex.get(h) ?? [] : [];
  if (css.length) {
    return `тот же цвет (Light) у ${rank(css, prop).slice(0, 3).map(t => `var(${t})`).join(', ')} — выберите по смыслу, проверьте Dark`;
  }
  return 'такого цвета нет в tokens.css — не подбирать на глаз: ближайший по смыслу токен или новый токен в tokens.css (с описанием в STYLE_GUIDE.md)';
}

const nearest = (n, list) => [...list].sort((a, b) => Math.abs(a - n) - Math.abs(b - n)).slice(0, 2).sort((a, b) => a - b).join(' / ');
const onGrid = n => n % 4 === 0 || [2, 6, 10, 14].includes(n);

// ---------- подавления ----------
function readSuppressions(file, text, issues) {
  const byLine = new Map();
  const re = /ds-lint-disable-(next-line|line)\s+([\w-]+(?:\s*,\s*[\w-]+)*)(?:\s+--\s+(.+?))?\s*(?:\*\/\s*\}?)?\s*$/;
  text.split('\n').forEach((l, i) => {
    const m = l.match(re);
    if (!m) return;
    const rules = m[2].split(/\s*,\s*/);
    if (!m[3]?.trim()) {
      issues.push({ file, line: i + 1, col: 1, rule: 'suppression-reason', fp: `line:${l.trim()}`,
        message: `подавление «${rules.join(', ')}» без причины — допишите « -- почему нельзя по правилам»` });
      return;
    }
    const target = m[1] === 'line' ? i + 1 : i + 2;
    byLine.set(target, new Set([...(byLine.get(target) ?? []), ...rules]));
  });
  return byLine;
}

// ---------- CSS ----------
const SPACE_PROP = /^(padding|margin)(-(top|right|bottom|left|block|inline)(-(start|end))?)?$|^(gap|row-gap|column-gap)$/;
const RADIUS_PROP = /^border(-(top|bottom)-(left|right)|-(start|end)-(start|end))?-radius$/;
const STROKE_PROP = /^(border(-(top|right|bottom|left|block|inline))?(-width)?|outline(-width)?)$/;

function scaleIssues(prop, value, ctx) {
  const v = value.replace(/var\([^)]*\)/g, '').replace(/calc\([^)]*\)/g, '');
  const px = [...v.matchAll(/(-?\d*\.?\d+)px\b/g)].map(m => Math.abs(parseFloat(m[1])));
  const out = [];
  const tokenFor = (list, n) => list.filter(([, val]) => val === n).map(([name]) => `var(${name})`);
  if (SPACE_PROP.test(prop)) {
    for (const n of px) if (!onGrid(n)) {
      out.push({ n: `${n}px`, message: `${prop}: ${n}px — вне сетки отступов (кратно 4; полушаги 2, 6, 10, 14); ближайшие ${nearest(n, [Math.floor(n / 4) * 4, Math.ceil(n / 4) * 4, 2, 6, 10, 14])}` });
    }
  } else if (RADIUS_PROP.test(prop)) {
    for (const n of px) {
      if (n === 0) continue;
      const same = tokenFor(ctx.scales.radius, n);
      out.push({ n: `${n}px`, message: same.length
        ? `${prop}: ${n}px — радиус только токеном: ${same.join(' / ')} (выберите по роли)`
        : `${prop}: ${n}px — нет в шкале радиусов (${ctx.scales.radius.map(([name, val]) => `${val} ${name}`).join(', ')}); ближайшие ${nearest(n, ctx.scales.radius.map(([, val]) => val))}` });
    }
  } else if (STROKE_PROP.test(prop)) {
    for (const n of px) if (!ctx.scales.stroke.includes(n)) {
      out.push({ n: `${n}px`, message: `${prop}: ${n}px — обводка только ${ctx.scales.stroke.join(' / ')}px (поверхности в Bento Bold — без обводок)` });
    }
  } else if (prop === 'font-size') {
    for (const n of px) {
      const same = tokenFor(ctx.scales.fontSize, n);
      out.push({ n: `${n}px`, message: same.length
        ? `font-size: ${n}px — кегль только токеном: ${same.join(' / ')}`
        : `font-size: ${n}px — нет в шкале кеглей (${ctx.scales.fontSize.map(([, val]) => val).join(', ')}); ближайшие ${nearest(n, ctx.scales.fontSize.map(([, val]) => val))}` });
    }
    const t = v.trim();
    if (/\d(r?em|%|vw|vh)\b|\bclamp\(/.test(t)) out.push({ n: t, message: `font-size: ${t} — кегль только токеном var(--fs-…); резиновые — var(--fs-display-…) / var(--fs-title-…)` });
  } else if (prop === 'font-weight') {
    const t = v.trim();
    const w = { normal: 400, bold: 700 }[t] ?? (/^\d+$/.test(t) ? Number(t) : null);
    if ((w !== null && !ctx.scales.fontWeight.includes(w)) || /^(bolder|lighter)$/.test(t)) {
      out.push({ n: t, message: `font-weight: ${t} — в шкале только ${ctx.scales.fontWeight.join(', ')}` });
    }
  }
  return out;
}

function lintCss(file, text, ctx) {
  const issues = [];
  let root;
  try { root = postcss.parse(text, { from: file }); } catch (e) {
    return [{ file, line: e.line ?? 1, col: e.column ?? 1, rule: 'parse-error', fp: 'parse', message: e.reason ?? String(e) }];
  }
  const local = new Set();
  root.walkDecls(/^--/, d => local.add(d.prop));
  root.walkDecls(decl => {
    if (decl.parent?.type === 'atrule' && decl.parent.name === 'font-face') return;
    const { line, column: col } = decl.source.start;
    const where = decl.parent?.type === 'rule' ? decl.parent.selector.replace(/\s+/g, ' ') : `@${decl.parent?.name}`;
    const prop = decl.prop.toLowerCase();
    const value = decl.value;
    const push = (rule, fp, message) => issues.push({ file, line, col, rule, fp: `${where}|${prop}|${fp}`, message });

    const colors = findColors(value, prop);
    if (colors.length && /shadow$/.test(prop)) {
      const same = Object.entries(ctx.light).find(([t, v]) => /shadow/.test(t) && normShadow(v) === normShadow(value));
      const hint = same ? `те же слои, что var(${same[0]})`
        : `такой тени нет среди токенов (${Object.keys(ctx.light).filter(t => /shadow/.test(t)).map(t => t.replace('--vt-', '')).join(', ')}): ближайшая по роли или заглушка + флаг`;
      push('no-raw-color', 'shadow', `${prop} с голым цветом (${where}) — ${hint}`);
    } else {
      for (const c of colors) push('no-raw-color', c, `«${c}» в ${prop} (${where}) — ${colorHint(c, prop, ctx)}`);
    }

    for (const m of value.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) {
      if (!ctx.tokens.has(m[1]) && !local.has(m[1])) {
        const close = [...ctx.tokens].map(t => [t, lev(t, m[1])]).sort((a, b) => a[1] - b[1])[0];
        push('no-unknown-token', m[1], `var(${m[1]}) — такого токена нет в tokens.css${close && close[1] <= 3 ? `; возможно, var(${close[0]})` : ''}`);
      }
      if (m[2]) push('no-token-fallback', m[1], `var(${m[1]}, …) — уберите fallback: при отсутствии токена это должно быть видно`);
    }

    for (const s of scaleIssues(prop, value, ctx)) push('scale', s.n, `${s.message} (${where})`);

    if (prop === 'font-family' && file !== P.global && !/^(inherit|var\(--f-[\w-]+\))$/.test(value.trim())) {
      push('no-font-family', value, `font-family: ${value} — шрифт только токеном: var(--f-body) / var(--f-display) / var(--f-num) / var(--f-mono) или inherit`);
    }
  });
  return issues;
}

// ---------- TS/TSX ----------
const RAW_CONTROLS = {
  button: 'Button (components/buttons.md)',
  input: 'Field / Toggle / RadioCard / ChipButton (components/fields.md, toggle.md, radio-card.md, chip-buttons.md)',
  textarea: 'TextArea (components/fields.md)',
  select: 'Select (components/select.md)',
};
const NOT_A_COLOR_KEY = /^(href|id|to|hash|anchor|htmlFor|key|name|src|url)$/;
const kebab = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

let tsModule;
async function lintTs(file, text, ctx) {
  tsModule ??= (await import('typescript')).default;
  const ts = tsModule;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const isPage = file.startsWith(PAGES);
  const issues = [];
  const push = (node, rule, fp, message) => {
    const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    issues.push({ file, line: line + 1, col: character + 1, rule, fp, message });
  };
  const inStyleAttr = node => {
    const obj = node.parent?.parent; // PropertyAssignment → ObjectLiteral
    return obj && ts.isObjectLiteralExpression(obj) && ts.isJsxExpression(obj.parent) && ts.isJsxAttribute(obj.parent.parent) && obj.parent.parent.name.getText(sf) === 'style';
  };

  const visit = node => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      const p = node.parent;
      let prop = null;
      let key = null;
      if (p && ts.isPropertyAssignment(p) && p.initializer === node) {
        key = p.name.getText(sf).replace(/['"]/g, '');
        if (inStyleAttr(node)) prop = kebab(key);
      }
      if (p && ts.isJsxAttribute(p)) {
        key = p.name.getText(sf);
        if (/^[a-z]/.test(p.parent.parent.tagName?.getText(sf) ?? '')) prop = kebab(key);
      }
      const s = node.text;
      // «#faq» в href/id — якорь, а не цвет
      if (!(key && NOT_A_COLOR_KEY.test(key))) {
        for (const c of findColors(s, prop)) push(node, 'no-raw-color', c, `«${c}» в TS/JSX${prop ? ` (${prop})` : ''} — ${colorHint(c, prop ?? '', ctx)}`);
      }
      for (const m of s.matchAll(/var\(\s*(--[\w-]+)\s*(,)?/g)) {
        if (!ctx.tokens.has(m[1])) push(node, 'no-unknown-token', m[1], `var(${m[1]}) — такого токена нет в tokens.css`);
        if (m[2]) push(node, 'no-token-fallback', m[1], `var(${m[1]}, …) — уберите fallback`);
      }
    }
    if (isPage && (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) {
      const tag = node.tagName.getText(sf);
      if (RAW_CONTROLS[tag]) push(node, 'no-raw-control', `<${tag}>`, `<${tag}> на странице — используйте ${RAW_CONTROLS[tag]}; нет подходящего компонента → заглушка + флаг`);
    }
    if (isPage && ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const spec = node.moduleSpecifier.text;
      const deep = (spec.startsWith(`${PKG}/`) && !/\/styles\/(tokens|global)\.css$|\/assets\//.test(spec)) || /(^|\/)design-system\/src\//.test(spec);
      if (deep) push(node, 'no-deep-import', spec, `import '${spec}' — только из '${PKG}' (публичный API index.ts)`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return issues;
}

// ---------- Definition of Done компонентов ----------
function lintInventory() {
  const issues = [];
  const idx = read(P.index);
  const lineOf = pos => idx.slice(0, pos).split('\n').length;
  const exportsByDir = new Map();
  const allExports = new Set();
  for (const m of idx.matchAll(/export\s*\{([^}]*)\}\s*from\s*'\.\/(?:components\/([^/']+)\/[^']*|(icons))'/g)) {
    const names = m[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop()).filter(Boolean);
    const dir = m[2] ?? m[3];
    const list = exportsByDir.get(dir) ?? [];
    for (const n of names) { list.push({ n, line: lineOf(m.index) }); allExports.add(n); }
    exportsByDir.set(dir, list);
  }

  const documented = new Set();
  const docHeadings = [];
  for (const f of fs.readdirSync(abs(P.docs)).filter(f => f.endsWith('.md'))) {
    const lines = read(`${P.docs}/${f}`).split('\n');
    let inCode = false;
    lines.forEach((l, i) => {
      if (/^## /.test(l)) inCode = /^## Code\b/.test(l);
      if (!inCode) return;
      for (const span of l.matchAll(/`([^`]+)`/g)) for (const w of span[1].matchAll(/\b[A-Za-z][A-Za-z0-9]*\b/g)) documented.add(w[0]);
      if (/^###\s.*→/.test(l)) {
        for (const span of l.split('→').slice(1).join('→').matchAll(/`([A-Z][A-Za-z0-9]*)`/g)) docHeadings.push({ n: span[1], file: `${P.docs}/${f}`, line: i + 1 });
      }
    });
  }

  for (const e of fs.readdirSync(abs(P.components), { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const dir = `${P.components}/${e.name}`;
    const files = fs.readdirSync(abs(dir));
    const main = files.find(f => f === `${e.name}.tsx`) ? `${dir}/${e.name}.tsx` : dir;
    if (!files.some(f => f.endsWith('.stories.tsx'))) {
      issues.push({ file: main, line: 1, col: 1, rule: 'component-dod', fp: `${e.name}|story`, message: `${e.name}: нет Storybook-стори со всеми состояниями` });
    }
    if (!exportsByDir.get(e.name)) {
      issues.push({ file: main, line: 1, col: 1, rule: 'component-dod', fp: `${e.name}|export`, message: `${e.name}: не экспортирован из ${P.index}` });
    }
  }
  for (const list of exportsByDir.values()) for (const { n, line } of list) if (!documented.has(n)) {
    issues.push({ file: P.index, line, col: 1, rule: 'component-dod', fp: `${n}|doc`, message: `${n}: нет в секции «Code» ни одного components/*.md (какой компонент и как подключать)` });
  }
  for (const h of docHeadings) if (!allExports.has(h.n)) {
    issues.push({ file: h.file, line: h.line, col: 1, rule: 'component-dod', fp: `${h.n}|stale-doc`, message: `секция «Code» ссылается на \`${h.n}\`, которого нет в ${P.index}` });
  }
  return issues;
}

// ---------- tokens.css ----------
function lintTokens(ctx) {
  const issues = [];
  for (const token of Object.keys(ctx.dark)) {
    if (!(token in ctx.light)) {
      issues.push({ file: P.tokens, line: ctx.lines[`dark:${token}`] ?? 1, col: 1, rule: 'tokens', fp: `${token}|dark-only`, message: `${token}: переопределён в Dark, но не объявлен в :root` });
    }
  }
  return issues;
}

// ---------- прогон ----------
async function run(targets) {
  const ctx = loadContext();
  const full = !targets;
  const files = full ? SCAN_DIRS.flatMap(d => walk(d)) : targets.filter(f => inScan(f) && exists(f));
  const issues = [];
  for (const file of files) {
    if (VALUE_FILES.has(file)) continue; // здесь живут сами значения; tokens.css проверяет правило tokens
    const text = read(file);
    const found = file.endsWith('.css') ? lintCss(file, text, ctx) : await lintTs(file, text, ctx);
    const supp = readSuppressions(file, text, issues);
    issues.push(...found.filter(i => !supp.get(i.line)?.has(i.rule)));
  }
  const touchesTokens = !full && targets.some(t => TOKEN_FILES.includes(t));
  if (full || touchesTokens) issues.push(...lintTokens(ctx));
  if (full) issues.push(...lintInventory());
  const scope = full ? null : new Set([...files, ...(touchesTokens ? TOKEN_FILES : [])]);
  return { issues, scope };
}

function loadBaseline() {
  return exists(P.baseline) ? JSON.parse(read(P.baseline)) : { files: {} };
}

function applyBaseline(issues, baseline, scope) {
  const remaining = structuredClone(baseline.files ?? {});
  for (const it of issues) {
    const key = `${it.rule}|${it.fp}`;
    if (remaining[it.file]?.[key] > 0) { remaining[it.file][key]--; it.baselined = true; }
  }
  const stale = [];
  for (const [file, entries] of Object.entries(remaining)) {
    if (scope && !scope.has(file)) continue;
    for (const [key, n] of Object.entries(entries)) if (n > 0) stale.push({ file, key, n });
  }
  return stale;
}

function writeBaseline(issues) {
  const files = {};
  for (const it of [...issues].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) {
    const key = `${it.rule}|${it.fp}`;
    (files[it.file] ??= {})[key] = (files[it.file][key] ?? 0) + 1;
  }
  const data = {
    _comment: 'Известный долг ds-lint: эти нарушения были до включения проверки. Список только сокращается — исправил → `npm run lint:ds -- --prune`. Добавлять сюда новые нарушения (--write-baseline) можно только с явного согласия человека.',
    files,
  };
  fs.writeFileSync(abs(P.baseline), JSON.stringify(data, null, 2) + '\n');
}

function format(issues, { showBaselined }) {
  const shown = issues.filter(i => showBaselined || !i.baselined);
  const byFile = new Map();
  for (const it of shown) byFile.set(it.file, [...(byFile.get(it.file) ?? []), it]);
  const out = [];
  for (const [file, list] of [...byFile].sort(([a], [b]) => a.localeCompare(b))) {
    out.push(file);
    for (const it of list.sort((a, b) => a.line - b.line || a.col - b.col)) {
      out.push(`  ${`${it.line}:${it.col}`.padEnd(7)} ${it.rule.padEnd(18)} ${it.message}${it.baselined ? '  [baseline]' : ''}`);
    }
    out.push('');
  }
  return out.join('\n');
}

function summary(issues, stale) {
  const fresh = issues.filter(i => !i.baselined);
  const debt = issues.filter(i => i.baselined);
  const perRule = list => Object.entries(list.reduce((a, i) => ({ ...a, [i.rule]: (a[i.rule] ?? 0) + 1 }), {}))
    .map(([r, n]) => `${r} ${n}`).join(', ');
  const lines = [];
  lines.push(fresh.length ? `✖ Новых нарушений: ${fresh.length} (${perRule(fresh)})` : '✔ Новых нарушений нет');
  if (debt.length) lines.push(`  Известный долг (${P.baseline}): ${debt.length} — ${perRule(debt)}. Показать: --all`);
  if (stale.length) lines.push(`  Исправлено, но ещё в baseline: ${stale.reduce((a, s) => a + s.n, 0)} — выполните npm run lint:ds -- --prune`);
  if (fresh.length) {
    lines.push('');
    lines.push('Как чинить — CLAUDE.md → «Автоматическая проверка». Нет токена/компонента → добавить его в дизайн-систему (tokens.css / компонент по DoD), а не хардкодить на странице.');
    lines.push('Осознанное исключение: /* ds-lint-disable-next-line <правило> -- причина */');
  }
  return lines.join('\n');
}

// ---------- CLI ----------
const argv = process.argv.slice(2);
const flag = f => argv.includes(f);
const paths = argv.filter(a => !a.startsWith('--')).map(toRel);

if (flag('--rules')) {
  for (const [r, d] of Object.entries(RULES)) console.log(`${r.padEnd(20)} ${d}`);
  process.exit(0);
}

if (flag('--hook')) {
  // PostToolUse (Edit|Write|MultiEdit): проверяем только изменённый файл.
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  let target;
  try { target = JSON.parse(input).tool_input?.file_path; } catch { process.exit(0); }
  if (!target) process.exit(0);
  const rel = toRel(target);
  if (rel.startsWith('..') || !(inScan(rel) || TOKEN_FILES.includes(rel)) || !exists(rel)) process.exit(0);
  const { issues, scope } = await run([rel]);
  applyBaseline(issues, loadBaseline(), scope);
  const fresh = issues.filter(i => !i.baselined);
  if (!fresh.length) process.exit(0);
  process.stderr.write(`ds-lint: правила дизайн-системы нарушены в ${rel}\n\n${format(fresh, { showBaselined: false })}${summary(fresh, [])}\n`);
  process.exit(2);
}

if ((flag('--prune') || flag('--write-baseline')) && paths.length) {
  console.error('--prune / --write-baseline работают только по всему проекту (без списка файлов)');
  process.exit(1);
}

const { issues, scope } = await run(paths.length ? paths : null);
const baseline = loadBaseline();

if (flag('--write-baseline')) {
  writeBaseline(issues);
  console.log(`Baseline перезаписан: ${issues.length} нарушений → ${P.baseline}`);
  process.exit(0);
}

const stale = applyBaseline(issues, baseline, scope);

if (flag('--prune')) {
  writeBaseline(issues.filter(i => i.baselined));
  console.log(`Baseline: удалено исправленных записей — ${stale.reduce((a, s) => a + s.n, 0)}`);
  process.exit(0);
}

const fresh = issues.filter(i => !i.baselined);
if (flag('--json')) {
  console.log(JSON.stringify({ ok: !fresh.length, new: fresh, baselined: issues.length - fresh.length, stale }, null, 2));
} else {
  const body = format(issues, { showBaselined: flag('--all') });
  console.log(`ds-lint — правила дизайн-системы Volley Time${paths.length ? ` (${paths.length} файл.)` : ''}\n`);
  if (body.trim()) console.log(body);
  console.log(summary(issues, stale));
}
process.exit(fresh.length ? 1 : 0);
