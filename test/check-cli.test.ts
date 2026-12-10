// node --test test/   — the check CLI's rule explanation, baseline and SARIF output.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

const CLI = path.resolve(import.meta.dirname, '..', 'check-diagram.ts');
const run = (args: string[], cwd?: string) => spawnSync(process.execPath, [CLI, ...args], {encoding: 'utf8', cwd});

test('--explain prints a rule and how to accept it; an unknown rule suggests near ones', () => {
  const ok = run(['--explain', 'edge-crossings']);
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /edge-crossings/);
  assert.match(ok.stdout, /accept/);
  const bad = run(['--explain', 'edge']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /edge-crossings/);
  assert.match(run(['--rules']).stdout, /^graph-orphan-node\t/m);
});

test('--write-baseline records warnings; --baseline marks recorded findings as accepted in JSON', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svgd-check-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const lib = path.resolve(import.meta.dirname, '..', 'lib', 'dsl.ts');
  const src = path.join(dir, 'flow.ts');
  fs.writeFileSync(src, `import {diagram, box, connect} from ${JSON.stringify(lib)};
export default function define() {
  return diagram({theme: 'blue', title: 'flow'}).add(box({id: 'a', title: 'A'}), box({id: 'b', title: 'B'}), box({id: 'c', title: 'C'}), box({id: 'd', title: 'D'}), box({id: 'x', title: 'X'}), connect('a', 'b'), connect('b', 'c'), connect('c', 'd'));
}
`);
  const base = path.join(dir, 'baseline.json');
  const first = run(['--strict', src]);
  assert.equal(first.status, 1, first.stdout + first.stderr);
  assert.match(first.stdout, /graph-orphan-node/);
  assert.equal(run(['--write-baseline', base, src]).status, 0);
  const again = run(['--strict', '--baseline', base, src]);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  const json = JSON.parse(run(['--format', 'json', '--baseline', base, src]).stdout);
  assert.equal(json.warnings, 0);
  assert.deepEqual(json.findings.map(({rule, severity, accepted}: {rule: string; severity: string; accepted?: string}) => ({rule, severity, accepted})), [
    {rule: 'graph-orphan-node', severity: 'info', accepted: 'ベースライン済み'},
  ]);
});

function mixedFindings(t: test.TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svgd-findings-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  fs.writeFileSync(path.join(dir, 'flow.ts'), `import {diagram, box, connect} from 'svg-diagram';
export default () => diagram({theme: 'blue', title: 'flow', maxWidth: 300, status: 'draft', accept: {'doc-width': '幅を固定した例'}})
  .add(box({id: 'a', title: 'A'}), box({id: 'b', title: 'B'}), box({id: 'c', title: 'C'}), box({id: 'd', title: 'D'}), box({id: 'x', title: 'X'}), connect('a', 'b'), connect('b', 'c'), connect('c', 'd'));
`);
  return (...args: string[]) => run([...args, 'flow.ts'], dir);
}

test('check text shows acceptance counts and lists warnings, notes and accepted findings in order', t => {
  const check = mixedFindings(t);
  const plain = check();
  assert.equal(plain.status, 0, plain.stderr);
  const detailLines = (output: string) => Array.from(output.matchAll(/^ {3}([⚠ℹ✓◦]) .*?\[(.+?)\]/gm), ([, mark, rule]) => `${mark} ${rule}`);
  assert.match(plain.stdout, /^△ flow\.ts（警告 1、受け入れ済み 1）$/m);
  assert.deepEqual(detailLines(plain.stdout), ['⚠ graph-orphan-node']);
  const detailed = check('--verbose').stdout;
  assert.deepEqual(detailLines(detailed), ['⚠ graph-orphan-node', 'ℹ draft-status', '◦ doc-width']);
  assert.match(detailed, /^ {3}◦ \[doc-width\] 受け入れ済み: 幅を固定した例$/m);
  const base = 'baseline.json';
  assert.equal(check('--write-baseline', base).status, 0);
  assert.match(check('--baseline', base).stdout, /^✓ flow\.ts（受け入れ済み 2）$/m);
});

test('check SARIF distinguishes source acceptances and baseline suppressions', t => {
  const check = mixedFindings(t);
  const base = 'baseline.json';
  assert.equal(check('--write-baseline', base).status, 0);
  type Result = {ruleId: string; level: string; suppressions?: {kind: string; justification: string}[]; partialFingerprints: Record<string, string>};
  const results = (...args: string[]) => {
    const r = check('--format', 'sarif', ...args);
    assert.equal(r.status, 0, r.stderr);
    const sarif = JSON.parse(r.stdout) as {version: string; runs: {results: Result[]}[]};
    assert.equal(sarif.version, '2.1.0');
    return new Map(sarif.runs[0]?.results.map(result => [result.ruleId, result]));
  };
  const original = results();
  assert.equal(original.get('graph-orphan-node')?.level, 'warning');
  const baselined = results('--baseline', base);
  assert.deepEqual(baselined.get('doc-width')?.suppressions, [{kind: 'inSource', justification: '幅を固定した例'}]);
  const orphan = baselined.get('graph-orphan-node');
  assert.deepEqual(orphan?.suppressions, [{kind: 'external', justification: 'ベースライン済み'}]);
  assert.deepEqual(orphan?.partialFingerprints, original.get('graph-orphan-node')?.partialFingerprints);
  assert.equal(baselined.get('draft-status')?.suppressions, undefined);
});

test('--changed: only sources whose own file, imports or committed SVG changed; nothing changed checks nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svgd-changed-'));
  const lib = path.resolve(import.meta.dirname, '..', 'lib', 'dsl.ts');
  const src = (t: string, imp = '') => `import {diagram, box} from ${JSON.stringify(lib)};\n${imp}\nexport default function define() { return diagram({theme: 'blue', title: ${JSON.stringify(t)}}).add(box({title: ${JSON.stringify(t)}})); }\n`;
  fs.writeFileSync(path.join(dir, 'shared.ts'), 'export const x = 1;\n');
  fs.writeFileSync(path.join(dir, 'a.ts'), src('A'));
  fs.writeFileSync(path.join(dir, 'b.ts'), src('B', "import {x} from './shared.ts'; void x;"));
  fs.writeFileSync(path.join(dir, 'c.ts'), src('C'));
  const git = (...a: string[]) => spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], {cwd: dir, encoding: 'utf8'});
  git('init', '-q'); git('add', '.'); git('commit', '-q', '-m', 'init');
  const none = run(['--changed=HEAD', 'a.ts', 'b.ts', 'c.ts'], dir);
  assert.equal(none.status, 0, none.stdout + none.stderr);
  assert.match(none.stdout, /3 件中 0 件/);
  assert.ok(!none.stdout.includes('✓'));
  fs.appendFileSync(path.join(dir, 'shared.ts'), 'export const y = 2;\n'); // b imports it
  fs.appendFileSync(path.join(dir, 'a.ts'), '// edit\n');
  const some = run(['--changed=HEAD', '--verbose', 'a.ts', 'b.ts', 'c.ts'], dir);
  assert.match(some.stdout, /3 件中 2 件/);
  assert.match(some.stdout, /✓ a\.ts/);
  assert.match(some.stdout, /✓ b\.ts/);
  assert.ok(!some.stdout.includes('✓ c.ts'));
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), '{}\n'); // an untracked config selects everything
  assert.match(run(['--changed=HEAD', 'a.ts', 'b.ts', 'c.ts'], dir).stdout, /3 件中 3 件/);
  assert.equal(run(['--changed'], dir).status, 2);
  fs.rmSync(dir, {recursive: true, force: true});
});
