// Build, test, and (with a message) commit and push, in one command.
//   npm run ship                         build + both tests, compared with tools/baseline.json; changes nothing in git
//   npm run ship -- "Fix the thing"      the same, and if nothing new broke: commit everything and push to main
//   npm run ship -- --dry "message"      show what would be committed, but do not commit or push
//   npm run ship -- --baseline           record the current test results as the new baseline (do this after fixing known failures)
// The climb test already reports some known failures on main, so only failures that are NOT in the baseline count as breakage.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BASELINE = join(ROOT, 'tools', 'baseline.json');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const message = args.find((a) => !a.startsWith('--'));
const t0 = Date.now();
const secs = () => `${((Date.now() - t0) / 1000).toFixed(0)}s`;

const GOOD = new Set(['descended', 'towers', 'topped', 'ledge', 'built', 'floors']); // must not drop
const BAD = new Set(['noIvy', 'noStair', 'damagedSkipped']);                          // must not rise
const IGNORE = new Set(['heights']);
const norm = (s) => String(s).replace(/\s*\(.*\)\s*$/, ''); // "2371 a1 box 12fl (y 3.2, on true)" -> "2371 a1 box 12fl"

function run(cmd, cmdArgs) {
  return new Promise((resolve) => {
    const p = spawn(cmd, cmdArgs, { cwd: ROOT });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code) => resolve({ code, out, err }));
  });
}
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' });
const fail = (msg) => { console.error(`\nSHIP STOPPED: ${msg}`); process.exit(1); };

function parseStats(res, name) {
  if (res.code !== 0) fail(`${name} exited with code ${res.code}\n${(res.err || res.out).split('\n').slice(-12).join('\n')}`);
  const line = res.out.trim();
  try { return JSON.parse(line); } catch { fail(`${name} printed output that is not JSON:\n${line.slice(0, 400)}`); }
}
const slim = (s) => Object.fromEntries(Object.entries(s).filter(([k]) => !IGNORE.has(k)).map(([k, v]) => [k, Array.isArray(v) ? v.map(norm) : v]));

function compare(name, cur, base) {
  const regress = [], better = [];
  for (const [k, v] of Object.entries(cur)) {
    const b = base?.[k];
    if (Array.isArray(v)) {
      const was = Array.isArray(b) ? b : [];
      for (const x of v) if (!was.includes(x)) regress.push(`${name}.${k}: new  ${x}`);
      for (const x of was) if (!v.includes(x)) better.push(`${name}.${k}: gone ${x}`);
    } else if (typeof v === 'number') {
      const was = typeof b === 'number' ? b : 0;
      if (GOOD.has(k) && v < was) regress.push(`${name}.${k}: ${was} -> ${v}`);
      else if (BAD.has(k) && v > was) regress.push(`${name}.${k}: ${was} -> ${v}`);
      else if (v !== was) better.push(`${name}.${k}: ${was} -> ${v}`);
    }
  }
  return { regress, better };
}

// 1. build
const before = existsSync(join(ROOT, 'index.html')) ? createHash('sha1').update(readFileSync(join(ROOT, 'index.html'))).digest('hex') : '';
const built = await run('node', ['build.mjs']);
if (built.code !== 0) fail(`build failed\n${(built.err || built.out).split('\n').slice(-12).join('\n')}`);
const after = createHash('sha1').update(readFileSync(join(ROOT, 'index.html'))).digest('hex');
console.log(`build   ${built.out.trim()} (${before === after ? 'unchanged' : 'changed'})  ${secs()}`);

// 2. tests (in parallel, they are independent)
const [walkRes, climbRes] = await Promise.all([run('node', ['test/walk-test.mjs']), run('node', ['test/climb-test.mjs'])]);
const walk = slim(parseStats(walkRes, 'walk test'));
const climb = slim(parseStats(climbRes, 'climb test'));
console.log(`walk    ${walk.built} towers, ${walk.floors} floors climbed, ${walk.doorFail.length} door failures, ${walk.climbFail.length} stair failures`);
console.log(`climb   ${climb.descended}/${climb.towers} descended, ${climb.topped} topped, ${climb.ledge} ledge, ${climb.descendFail.length} descendFail, ${climb.stuck.length} stuck  (${secs()} total)`);

// 3. baseline
if (flag('--baseline')) {
  writeFileSync(BASELINE, JSON.stringify({ walk, climb }, null, 1) + '\n');
  console.log(`baseline recorded in tools/baseline.json`);
  process.exit(0);
}
const base = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : null;
if (!base) fail('no tools/baseline.json yet. Run `npm run ship -- --baseline` on a known-good tree first.');
const a = compare('walk', walk, base.walk), b = compare('climb', climb, base.climb);
const regress = [...a.regress, ...b.regress], better = [...a.better, ...b.better];
if (better.length) console.log(`\nbetter than baseline (run \`npm run ship -- --baseline\` to keep):\n  ${better.join('\n  ')}`);
if (regress.length) {
  console.error(`\nREGRESSIONS (${regress.length}):\n  ${regress.slice(0, 30).join('\n  ')}${regress.length > 30 ? `\n  ...and ${regress.length - 30} more` : ''}`);
  console.error('\nNothing committed.');
  process.exit(1);
}
console.log('tests   nothing new broke');

// 4. commit and push
if (!message) { console.log('\n(no commit message given, so nothing was committed)'); process.exit(0); }
if (!flag('--dry')) { // every commit gets a new patch version, shown on the title screen and in the menu (build.mjs reads package.json)
  const pj = join(ROOT, 'package.json'), j = JSON.parse(readFileSync(pj, 'utf8')), v = j.version.split('.').map(Number);
  v[2] = (v[2] || 0) + 1; j.version = v.join('.');
  writeFileSync(pj, JSON.stringify(j, null, 2) + '\n');
  const rb = await run('node', ['build.mjs']);
  if (rb.code !== 0) fail(`build failed\n${(rb.err || rb.out).split('\n').slice(-12).join('\n')}`);
  console.log(`version ${j.version}`);
}
git('add', '-A');
const status = git('status', '--short').stdout.trim();
if (!status) { console.log('\nNothing to commit.'); process.exit(0); }
console.log(`\n${flag('--dry') ? 'would commit' : 'committing'}:\n${status.split('\n').map((l) => '  ' + l).join('\n')}`);
if (flag('--dry')) { git('reset', '-q'); process.exit(0); }
const c = git('commit', '-q', '-m', message);
if (c.status !== 0) fail(`git commit failed\n${c.stderr || c.stdout}`);
const p = git('-c', 'push.negotiate=true', 'push', 'origin', 'HEAD:main');
if (p.status !== 0) fail(`git push failed\n${(p.stderr || p.stdout).split('\n').slice(-8).join('\n')}`);
console.log('pushed to main');
console.log('Play: https://tonyispht.github.io/Post-Aipocalypse/\nRepo: https://github.com/tonyispht/Post-Aipocalypse');
