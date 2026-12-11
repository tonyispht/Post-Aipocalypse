// Find and read code without opening whole files.
//   npm run where                    outline of every file (symbols with line ranges)
//   npm run where -- lots.js         outline of one file (path fragment)
//   npm run where -- makeLots        print the source of that symbol (exact name; else lists partial matches)
//   npm run where -- --check         slice every symbol and confirm esbuild parses it as a whole statement
// A symbol is a top-level declaration. It runs from its first line to the line before the next top-level
// statement (comments just above the next one are left to it). Top-level code in this repo starts in column 0.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCAN = ['src', 'test', 'tools', 'build.mjs'];

export function listFiles(all = false) {
  const out = [];
  const walk = (p) => {
    const s = statSync(p);
    if (s.isDirectory()) { for (const n of readdirSync(p).sort()) walk(join(p, n)); return; }
    if (/\.(m?js)$/.test(p)) out.push(p);
  };
  for (const e of SCAN) { try { walk(join(ROOT, e)); } catch { /* missing */ } }
  if (all) { try { walk(join(ROOT, 'vendor')); } catch { /* missing */ } }
  return out.map((p) => relative(ROOT, p));
}

// Names declared by `const|let|var <head>`: only names at depth 0 (so defaults like `x = 0` inside parameters never count).
function declNames(text) {
  const names = [];
  let i = 0, depth = 0, expect = true;
  const ident = /[A-Za-z_$][\w$]*/y;
  while (i < text.length) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') { // skip a string
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
      i++; continue;
    }
    if (depth === 0 && expect) {
      if (c === '{' || c === '[') { // destructuring pattern: take the bound names (after `:` when renamed), skip defaults
        const close = c === '{' ? '}' : ']';
        let d = 0, j = i;
        for (; j < text.length; j++) { if (text[j] === c) d++; else if (text[j] === close && --d === 0) break; }
        const pat = text.slice(i + 1, j).replace(/=[^,]*/g, '');
        for (const part of pat.split(',')) { const m = /([A-Za-z_$][\w$]*)\s*$/.exec(part.replace(/[{}\[\]]/g, '').trim()); if (m) names.push(m[1]); }
        i = j + 1; expect = false; continue;
      }
      ident.lastIndex = i;
      const m = ident.exec(text);
      if (m) { names.push(m[0]); i += m[0].length; expect = false; continue; }
    }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === ',' && depth === 0) expect = true;
    else if (c === ';' && depth === 0) break;
    i++;
  }
  return names;
}

// inside[n] is true when line n begins inside a template literal or a block comment (GLSL strings have column-0 lines).
function insideMap(src) {
  const inside = [false];
  const stack = []; // brace depths saved while inside a `${ ... }`
  let mode = 'code', depth = 0, last = '', line = 0, i = 0;
  const n = src.length;
  const newline = () => { line++; inside.push(mode === 'tpl' || mode === 'block'); };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { i++; newline(); continue; }
    if (mode === 'block') { if (c === '*' && d === '/') { mode = 'code'; i += 2; } else i++; continue; }
    if (mode === 'tpl') {
      if (c === '\\') { i += 2; if (src[i - 1] === '\n') newline(); continue; }
      if (c === '`') { mode = 'code'; last = '`'; i++; continue; }
      if (c === '$' && d === '{') { stack.push(depth); depth = 0; mode = 'code'; last = '{'; i += 2; continue; }
      i++; continue;
    }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { mode = 'block'; i += 2; continue; }
    if (c === "'" || c === '"') { i++; while (i < n && src[i] !== c && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1; i++; last = c; continue; }
    if (c === '`') { mode = 'tpl'; i++; continue; }
    if (c === '{') { depth++; last = c; i++; continue; }
    if (c === '}') {
      if (depth === 0 && stack.length) { depth = stack.pop(); mode = 'tpl'; i++; continue; }
      depth--; last = c; i++; continue;
    }
    if (c === '/' && (last === '' || /[(,=:\[!&|?{};+\-*%<>~^]/.test(last))) { // a regex literal: skip it so quotes inside do not confuse us
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n' && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; }
      if (src[j] === '/') { i = j + 1; last = ')'; continue; }
    }
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return inside;
}

const STARTS_CONT = /^[})\]\.,?:&|+\-*\/=<>]/; // a column-0 line starting like this continues the previous statement
// Top-level statements of a source file: [{ kind, names, from, to }] (1-based inclusive line numbers).
export function symbols(src) {
  const lines = src.split('\n');
  const inside = insideMap(src);
  const starts = [];
  for (let n = 0; n < lines.length; n++) {
    const l = lines[n];
    if (inside[n] || !l || /^\s/.test(l)) continue;
    if (l.startsWith('//') || l.startsWith('/*')) continue;
    if (STARTS_CONT.test(l)) continue;
    starts.push(n);
  }
  const out = [];
  for (let k = 0; k < starts.length; k++) {
    const from = starts[k];
    let to = (k + 1 < starts.length ? starts[k + 1] : lines.length) - 1;
    // leave blank lines and the comment block directly above the next statement to that statement
    while (to > from && (lines[to].trim() === '' || /^\s*(\/\/|\/\*|\*)/.test(lines[to]))) to--;
    // pull the comment lines directly above this statement into it
    let a = from;
    while (a > 0 && /^\s*(\/\/|\*|\/\*)/.test(lines[a - 1])) a--;
    const head = lines[from].replace(/^export\s+(default\s+)?/, '');
    let kind = 'stmt', names = [];
    let m;
    if ((m = /^(?:async\s+)?function\s*\*?\s*([\w$]+)/.exec(head))) { kind = 'function'; names = [m[1]]; }
    else if ((m = /^class\s+([\w$]+)/.exec(head))) { kind = 'class'; names = [m[1]]; }
    else if ((m = /^(const|let|var)\s+/.exec(head))) { kind = m[1]; names = declNames(lines.slice(from, to + 1).join('\n').replace(/^(export\s+(default\s+)?)?(const|let|var)\s+/, '')); }
    else if (/^import\b/.test(head)) kind = 'import';
    else if ((m = /^(?:export\s+)?\{/.exec(lines[from]))) kind = 'export';
    out.push({ kind, names, from: from + 1, to: to + 1, start: a + 1, text: lines.slice(a, to + 1).join('\n') });
  }
  return out;
}

const names = (s) => s.names.join(', ');
function outline(file, syms, lineCount) {
  const rows = syms.filter((s) => s.kind !== 'import' && s.kind !== 'stmt' && s.names.length);
  const imports = syms.filter((s) => s.kind === 'import').length;
  const out = [`${file} (${lineCount} lines${imports ? `, ${imports} imports` : ''})`];
  for (const s of rows) out.push(`  ${String(s.from).padStart(5)}-${String(s.to).padEnd(5)} ${s.kind === 'function' || s.kind === 'class' ? s.kind : 'const'} ${names(s)}`);
  return out.join('\n');
}

async function check() {
  const { transform } = await import('esbuild');
  let n = 0;
  const bad = [];
  for (const f of listFiles(true)) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    for (const s of symbols(src)) {
      if (s.kind === 'export' || s.kind === 'import') continue; // re-export lists name things declared elsewhere
      n++;
      try { await transform(s.text, { loader: 'js', format: 'esm' }); } catch (e) { bad.push(`${f}:${s.from}-${s.to} ${s.names.join(',') || s.kind}: ${String(e.message).split('\n')[1] || e.message}`); }
    }
  }
  console.log(`${n} top-level statements sliced, ${bad.length} failed to parse`);
  for (const b of bad.slice(0, 20)) console.log('  ' + b);
  process.exitCode = bad.length ? 1 : 0;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--check')) return check();
  const all = args.includes('--all');
  const q = args.find((a) => !a.startsWith('--'));
  const files = listFiles(all).map((f) => ({ f, src: readFileSync(join(ROOT, f), 'utf8') }));
  const parsed = files.map(({ f, src }) => ({ f, lines: src.split('\n').length, syms: symbols(src) }));
  if (!q) { console.log(parsed.map((p) => outline(p.f, p.syms, p.lines)).join('\n\n')); return; }
  const byFile = parsed.filter((p) => p.f.includes(q));
  const exact = [];
  const partial = [];
  for (const p of parsed) for (const s of p.syms) for (const nm of s.names) {
    if (nm === q) exact.push({ p, s }); else if (nm.toLowerCase().includes(q.toLowerCase())) partial.push({ p, s, nm });
  }
  if (exact.length) {
    for (const { p, s } of exact) console.log(`// ${p.f}:${s.start}-${s.to}  ${s.kind} ${names(s)}\n${s.text}\n`);
    return;
  }
  if (byFile.length) { console.log(byFile.map((p) => outline(p.f, p.syms, p.lines)).join('\n\n')); return; }
  if (partial.length) { console.log(`No symbol named "${q}". Close matches:`); for (const { p, s, nm } of partial) console.log(`  ${nm}  (${p.f}:${s.from}-${s.to})`); return; }
  console.log(`Nothing called "${q}". Try a word from the name, or grep src/.`);
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
