// The command line: build-diagram.ts, check-diagram.ts and bin/svg-diagram, run as child processes in a temp project.
// Diagram sources are written both as .ts and as .mjs and import the DSL as 'svg-diagram' (resolved by lib/resolve-hook.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {must} from '../lib/must.ts';
import {pathToFileURL} from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const BUILD = path.join(ROOT, 'build-diagram.ts'), CHECK = path.join(ROOT, 'check-diagram.ts'), BIN = path.join(ROOT, 'bin', 'svg-diagram.js');
const node = (cwd: string, script: string, ...args: string[]) => spawnSync(process.execPath, [script, ...args], {cwd, encoding: 'utf8'});
const out = (r: ReturnType<typeof node>) => `${r.stdout}\n${r.stderr}`;

const GOOD_TS = `import {diagram, caption, box, row, connect} from 'svg-diagram';
import type {Diagram} from 'svg-diagram';
export default function define(): Diagram {
  const a = box({id: 'a', title: '入口'}), b = box({id: 'b', title: '出口'});
  const d = diagram({theme: 'blue', title: '試験図'});
  d.add(caption('キャプション'), row([a, b]), connect(a.right, b.left));
  return d;
}
`;
const GOOD_MJS = `import {diagram, caption, box, row, connect} from 'svg-diagram';
export default () => {
  const d = diagram({theme: 'teal', title: '試験図 mjs'});
  d.add(caption('キャプション'), row([box({id: 'a', title: '入口'}), box({id: 'b', title: '出口'})]), connect('a:right', 'b:left'));
  return d;
};
`;
// a wide diagram: the doc-width rule warns (exit 0 normally, 1 with --strict)
const WIDE_TS = GOOD_TS.replace("title: '試験図'}", "title: '試験図', width: 1200}");

const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-'));
fs.mkdirSync(path.join(proj, 'src'));
const w = (rel: string, body: string) => { const f = path.join(proj, rel); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, body); return f; };
w('src/flow.ts', GOOD_TS); w('src/legacy.mjs', GOOD_MJS); w('src/wide.ts', WIDE_TS);
w('src/nodefault.ts', `import {box} from 'svg-diagram';\nexport const x = box({title: 'no default'});\n`);
w('src/throws.ts', `export default () => { throw new Error('boom from define'); };\n`);

test('build: .ts and .mjs sources both build to svg/<basename without extension>.svg, importing from svg-diagram', () => {
  const r = node(proj, BUILD, 'src/flow.ts', 'src/legacy.mjs');
  assert.equal(r.status, 0, out(r));
  assert.match(r.stdout, /✓ svg\/flow\.svg/);
  assert.match(r.stdout, /✓ svg\/legacy\.svg/);
  for (const n of ['flow', 'legacy']) {
    const svg = fs.readFileSync(path.join(proj, 'svg', `${n}.svg`), 'utf8');
    assert.match(svg, /^<svg\b/);
    assert.match(svg, /<title[^>]*>試験図/);
    // provenance embedded for `check --drift`
    const meta = /<metadata id="svg-diagram">([^<]*)<\/metadata>/.exec(svg);
    assert.ok(meta, 'metadata present');
    const j = JSON.parse(meta[1]!.replace(/&quot;/g, '"'));
    assert.equal(j.generator, 'svg-diagram');
    assert.match(j.source, new RegExp(`src/${n === 'flow' ? 'flow\\.ts' : 'legacy\\.mjs'}$`));
    assert.match(j.sourceSha256, /^[0-9a-f]{64}$/);
    assert.equal(j.toolVersion, JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version);
  }
  assert.equal(fs.existsSync(path.join(proj, 'svg', 'flow.ts.svg')), false);
});

test('build --id-prefix: ids and references are prefixed in the SVG and the HTML, <metadata> stays, check --drift still reads it; without it nothing changes', () => {
  const plain = path.join(proj, 'idp-plain.svg'), pre = path.join(proj, 'idp-pre.svg');
  assert.equal(node(proj, BUILD, 'src/flow.ts', '--out', plain, '--no-lint').status, 0);
  const r = node(proj, BUILD, 'src/flow.ts', '--out', pre, '--no-lint', '--html', '--id-prefix', 's1');
  assert.equal(r.status, 0, out(r));
  const svg = fs.readFileSync(pre, 'utf8'), base = fs.readFileSync(plain, 'utf8');
  assert.match(base, /<title id="svg-title"/); // the default is untouched
  assert.match(svg, /<title id="s1-svg-title"/);
  assert.match(svg, /aria-labelledby="s1-svg-title/);
  assert.match(svg, /<metadata id="svg-diagram">/);
  assert.equal(svg.replace(/s1-/g, ''), base); // the only difference is the prefix
  const html = fs.readFileSync(path.join(proj, 'idp-pre.html'), 'utf8');
  assert.ok(html.startsWith('<meta charset="utf-8">\n<style>'), 'the .html file declares its charset first (issue #375)');
  assert.match(html, /<div id="s1" class="sd"/);
  assert.doesNotMatch(html, /\sid="(?!s1)/);
  // a second figure with another prefix on the same page: no id twice
  const other = path.join(proj, 'idp-other.svg');
  assert.equal(node(proj, BUILD, 'src/flow.ts', '--out', other, '--no-lint', '--id-prefix', 's2').status, 0);
  const ids = (t: string) => [...t.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]).filter(i => i !== 'svg-diagram');
  assert.deepEqual(ids(svg).filter(i => ids(fs.readFileSync(other, 'utf8')).includes(i)), []);
});

test('build --inline: the SVG has a viewBox and no width / height; with --id-prefix both apply; without it nothing changes', () => {
  const plain = path.join(proj, 'inl-plain.svg'), inl = path.join(proj, 'inl-on.svg');
  assert.equal(node(proj, BUILD, 'src/flow.ts', '--out', plain, '--no-lint').status, 0);
  const r = node(proj, BUILD, 'src/flow.ts', '--out', inl, '--no-lint', '--inline', '--id-prefix', 'z');
  assert.equal(r.status, 0, out(r));
  const root = (f: string) => /<svg\b[^>]*>/.exec(fs.readFileSync(f, 'utf8'))?.[0] ?? '';
  assert.match(root(plain), /\swidth="\d+"/);
  assert.doesNotMatch(root(inl), /\s(?:width|height)=/);
  assert.match(root(inl), /viewBox="0 0 \d+ \d+"/);
  assert.match(fs.readFileSync(inl, 'utf8'), /<title id="z-svg-title"/);
});

test('build --id-prefix: fig1- and fig1 give the same ids (as for the API)', () => {
  const a = path.join(proj, 'idp-dash.svg'), b = path.join(proj, 'idp-nodash.svg');
  assert.equal(node(proj, BUILD, 'src/flow.ts', '--out', a, '--no-lint', '--id-prefix', 'fig1-').status, 0);
  assert.equal(node(proj, BUILD, 'src/flow.ts', '--out', b, '--no-lint', '--id-prefix', 'fig1').status, 0);
  assert.match(fs.readFileSync(a, 'utf8'), /<title id="fig1-svg-title"/);
  assert.equal(fs.readFileSync(a, 'utf8'), fs.readFileSync(b, 'utf8'));
});

test('build --id-prefix: several sources get <p>-<basename>; auto is a content hash; a bad prefix is a usage error', () => {
  const dir = path.join(proj, 'idp-multi');
  const r = node(proj, BUILD, 'src/flow.ts', 'src/legacy.mjs', '--out-dir', dir, '--no-lint', '--id-prefix', 'p');
  assert.equal(r.status, 0, out(r));
  assert.match(fs.readFileSync(path.join(dir, 'flow.svg'), 'utf8'), /id="p-flow-svg-title"/);
  assert.match(fs.readFileSync(path.join(dir, 'legacy.svg'), 'utf8'), /id="p-legacy-svg-title"/);
  const auto = path.join(proj, 'idp-auto.svg');
  assert.equal(node(proj, BUILD, 'src/flow.ts', '--out', auto, '--no-lint', '--id-prefix', 'auto').status, 0);
  assert.match(fs.readFileSync(auto, 'utf8'), /id="sd[0-9a-f]{8}-svg-title"/);
  assert.equal(node(proj, BUILD, 'src/flow.ts', '--out', auto, '--id-prefix', '1bad').status, 2);
  const drift = node(proj, CHECK, '--drift', '--svg-dir', dir, 'src/flow.ts');
  assert.equal(drift.status, 0, out(drift));
});

test('build: --out overrides the output path (and creates directories); the default path is then not written', () => {
  const target = path.join(proj, 'elsewhere', 'deep', 'custom.svg');
  const r = node(proj, BUILD, 'src/legacy.mjs', '--out', target);
  assert.equal(r.status, 0, out(r));
  assert.ok(fs.existsSync(target));
  assert.match(r.stdout, /custom\.svg/);
  const r2 = node(proj, BUILD, 'src/flow.ts', '--out', path.join(proj, 'o.svg'));
  assert.equal(r2.status, 0, out(r2));
  assert.ok(fs.existsSync(path.join(proj, 'o.svg')));
});

test('build: usage errors exit 2 (no input; --out with several inputs)', () => {
  const none = node(proj, BUILD);
  assert.equal(none.status, 2);
  assert.match(none.stderr, /Usage: svg-diagram build/);
  const many = node(proj, BUILD, 'src/flow.ts', 'src/legacy.mjs', '--out', 'x.svg');
  assert.equal(many.status, 2);
  assert.match(many.stderr, /--out only makes sense with exactly one input module/);
});

test('build: a source without a default export function fails with exit 1 and a message naming the file; the others still build', () => {
  fs.rmSync(path.join(proj, 'svg', 'flow.svg'));
  const r = node(proj, BUILD, 'src/nodefault.ts', 'src/flow.ts');
  assert.equal(r.status, 1, out(r));
  assert.match(r.stderr, /✗ src\/nodefault\.ts: no default export function/);
  assert.ok(fs.existsSync(path.join(proj, 'svg', 'flow.svg')), 'later inputs are still built');
  assert.equal(fs.existsSync(path.join(proj, 'svg', 'nodefault.svg')), false);
});

test('build: an error thrown while defining the diagram is reported per file with exit 1', () => {
  const r = node(proj, BUILD, 'src/throws.ts');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /✗ src\/throws\.ts:1:30: boom from define/);
  const missing = node(proj, BUILD, 'src/does-not-exist.ts');
  assert.notEqual(missing.status, 0);
});

// ---- check ------------------------------------------------------------------------------------------
test('check: a clean diagram passes, with --strict too; .ts and .mjs both load', () => {
  const r = node(proj, CHECK, '--strict', 'src/flow.ts', 'src/legacy.mjs');
  assert.equal(r.status, 0, out(r));
  assert.match(r.stdout, /✓ src\/flow\.ts/);
  assert.match(r.stdout, /✓ src\/legacy\.mjs/);
});

test('check: warnings exit 0 normally and 1 with --strict; --format json carries them', () => {
  const plain = node(proj, CHECK, 'src/wide.ts');
  assert.equal(plain.status, 0, out(plain));
  assert.match(plain.stdout, /△ src\/wide\.ts（警告 1）/);
  assert.match(plain.stdout, /\[doc-width\]/);
  const strict = node(proj, CHECK, '--strict', 'src/wide.ts');
  assert.equal(strict.status, 1);
  const j = JSON.parse(node(proj, CHECK, '--format', 'json', 'src/wide.ts').stdout);
  assert.equal(j.errors, 0); assert.equal(j.warnings, 1);
  assert.equal(j.findings[0].rule, 'doc-width');
  assert.match(node(proj, CHECK, '--format', 'github', 'src/wide.ts').stdout, /^::warning file=src\/wide\.ts,line=5,col=13,title=doc-width::/m);
  assert.equal(node(proj, CHECK, '--format', 'xml', 'src/wide.ts').status, 2);
});

test('check: .svg-diagram.json accept (found by walking up) turns the warning into info, so --strict passes', () => {
  const sub = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-cfg-'));
  fs.mkdirSync(path.join(sub, 'deep', 'er'), {recursive: true});
  fs.writeFileSync(path.join(sub, '.svg-diagram.json'), JSON.stringify({accept: {'doc-width': '幅は承知'}}));
  const src = path.join(sub, 'deep', 'er', 'wide.ts');
  fs.writeFileSync(src, WIDE_TS);
  const r = node(path.join(sub, 'deep', 'er'), CHECK, '--strict', '--verbose', 'wide.ts');
  assert.equal(r.status, 0, out(r));
  assert.match(r.stdout, /^ {3}◦ \[doc-width\] 受け入れ済み: 幅は承知$/m);
});

test('check: a layout error (unknown anchor) exits 1 and names the id; a bad config file is an error too', () => {
  w('src/badref.ts', `import {diagram, box, connect} from 'svg-diagram';
export default () => { const d = diagram({theme: 'blue', title: 't'}); d.add(box({id: 'a', title: 'A'}), connect('a', 'zzz' as 'a')); return d; };\n`);
  const r = node(proj, CHECK, 'src/badref.ts');
  assert.equal(r.status, 1);
  assert.match(out(r), /unknown anchor id "zzz"/);
  const bad = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-badcfg-'));
  fs.writeFileSync(path.join(bad, '.svg-diagram.json'), '{nope');
  fs.writeFileSync(path.join(bad, 'f.ts'), GOOD_TS);
  const rb = node(bad, CHECK, 'f.ts');
  assert.notEqual(rb.status, 0);
  assert.match(out(rb), /\.svg-diagram\.json/);
});

test('check: usage error without sources exits 2', () => {
  const r = node(proj, CHECK);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Usage: svg-diagram check/);
});

test('check --drift: up to date passes; a changed source is stale; a missing svg and one without provenance are errors', () => {
  const drift = (...a: string[]) => node(proj, CHECK, '--drift', ...a);
  // legacy.svg and flow.svg were built from the current sources above
  node(proj, BUILD, 'src/flow.ts', 'src/legacy.mjs');
  const ok = drift('src/flow.ts', 'src/legacy.mjs');
  assert.equal(ok.status, 0, out(ok));
  assert.match(ok.stdout, /✓ src\/flow\.ts: svg\/flow\.svg は最新/);

  const missing = drift('src/wide.ts');
  assert.equal(missing.status, 1);
  assert.match(out(missing), /svg\/wide\.svg がない（未生成）/);

  w('svg/plain.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  w('src/plain.ts', GOOD_TS);
  const nometa = drift('src/plain.ts');
  assert.equal(nometa.status, 1);
  assert.match(out(nometa), /生成元の情報/);

  const src = path.join(proj, 'src', 'flow.ts');
  const orig = fs.readFileSync(src, 'utf8');
  fs.writeFileSync(src, orig + '\n// edited\n');
  try {
    const stale = drift('src/flow.ts');
    assert.equal(stale.status, 1);
    assert.match(out(stale), /ソースが変わっているのに svg\/flow\.svg が再生成されていない/);
    const j = JSON.parse(drift('--format', 'json', 'src/flow.ts').stdout);
    assert.equal(j.findings[0].rule, 'drift-stale');
  } finally { fs.writeFileSync(src, orig); }
  assert.equal(drift('src/flow.ts').status, 0, 'restoring the source makes it current again');
  const other = drift('--svg-dir', 'nowhere', 'src/flow.ts');
  assert.equal(other.status, 1, '--svg-dir is honoured');
});

test('check --drift --rebuild: identical rebuild passes; a hand-edited svg is reported with an explanation', () => {
  const ok = node(proj, CHECK, '--drift', '--rebuild', 'src/flow.ts');
  assert.equal(ok.status, 0, out(ok));
  const f = path.join(proj, 'svg', 'flow.svg');
  const orig = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, orig.replace(/(<text\b[^>]*>)入口/, '$1入口X'));
  try {
    const r = node(proj, CHECK, '--drift', '--rebuild', 'src/flow.ts');
    assert.equal(r.status, 1);
    assert.match(out(r), /再生成した SVG が svg\/flow\.svg と一致しない/);
    assert.match(out(r), /文字の増減/);
  } finally { fs.writeFileSync(f, orig); }
});

// ---- check --docs: the source lookup finds <name>.ts and <name>.mjs --------------------------------------
test('check --docs --src-dir: figures whose source is .ts and .mjs are both matched against the page notes', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-docs-'));
  for (const d of ['docs', 'src', 'svg']) fs.mkdirSync(path.join(root, d));
  const wf = (title: string) => `import {diagram, wireframe, wf} from 'svg-diagram';
export default () => { const d = diagram({theme: 'blue', title: 't'}); d.add(wireframe(wf.btn('a', {n: 1}), {title: 'S', notes: [{title: '${title}', text: '本文'}]})); return d; };\n`;
  fs.writeFileSync(path.join(root, 'src', 'viats.ts'), wf('甲'));
  fs.writeFileSync(path.join(root, 'src', 'viamjs.mjs'), wf('乙'));
  for (const n of ['viats', 'viamjs']) fs.writeFileSync(path.join(root, 'svg', `${n}.svg`), '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  const md = (a: string, b: string) => `# P\n\n![ボタン画面](../svg/viats.svg)\n\n1. **${a}**：本文\n\n![別のボタン画面](../svg/viamjs.svg)\n\n1. **${b}**：本文\n`;
  const run = (body: string) => { fs.writeFileSync(path.join(root, 'docs', 'p.md'), body); return node(root, CHECK, '--docs', 'docs', '--svg-dir', 'svg', '--src-dir', 'src', '--strict'); };
  const good = run(md('甲', '乙'));
  assert.equal(good.status, 0, out(good));
  const badTs = run(md('違う', '乙'));
  assert.equal(badTs.status, 1);
  assert.match(badTs.stdout, /viats: 注釈 1 の題名が違う/);
  const badMjs = run(md('甲', '違う'));
  assert.equal(badMjs.status, 1);
  assert.match(badMjs.stdout, /viamjs: 注釈 1 の題名が違う/);
  assert.doesNotMatch(badMjs.stdout, /viats: 注釈/);
  // without --src-dir nothing is compared
  fs.writeFileSync(path.join(root, 'docs', 'p.md'), md('違う', '違う'));
  assert.equal(node(root, CHECK, '--docs', 'docs', '--strict').status, 0);
});

// ---- bin/svg-diagram ----------------------------------------------------------------------------------
const bin = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [BIN, ...args], {cwd, encoding: 'utf8'});

for (const layout of ['source', 'dist']) {
  test(`bin/svg-diagram (${layout}): requires Node 22.18`, async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-node-floor-'));
    t.after(() => fs.rmSync(root, {recursive: true, force: true}));
    fs.mkdirSync(path.join(root, 'bin'));
    const launcher = path.join(root, 'bin', 'svg-diagram.js');
    fs.copyFileSync(BIN, launcher);
    fs.writeFileSync(path.join(root, 'package.json'), '{"type": "module"}');
    const script = layout === 'dist' ? path.join(root, 'dist', 'check-diagram.js') : path.join(root, 'check-diagram.ts');
    fs.mkdirSync(path.dirname(script), {recursive: true});
    if (layout === 'dist') fs.writeFileSync(path.join(root, 'dist', 'build-diagram.js'), '');
    fs.writeFileSync(script, 'console.log(JSON.stringify(process.argv.slice(2)));');
    // the launcher reads the running Node's version: pretend another one
    const run = (major: number, minor: number) => spawnSync(process.execPath, [
      '--import', `data:text/javascript,Object.defineProperty(process.versions,'node',{value:'${major}.${minor}.0'})`, launcher, 'check', '--strict', 'src/flow.ts',
    ], {cwd: root, encoding: 'utf8'});

    for (const [major, minor] of [[21, 99], [22, 17]] as const) {
      await t.test(`rejects Node ${major}.${minor}`, () => {
        const r = run(major, minor);
        assert.equal(r.status, 2, out(r));
        assert.equal(r.stdout, '');
        assert.equal(r.stderr, `svg-diagram: Node 22.18 以上が要る(今は v${major}.${minor}.0)。Node を 22.18 以上に上げる\n`);
      });
    }
    for (const [major, minor] of [[22, 18], [23, 0], [24, 0]] as const) {
      await t.test(`accepts Node ${major}.${minor} and runs ${layout === 'dist' ? 'dist/check-diagram.js' : 'check-diagram.ts'}`, () => {
        const r = run(major, minor);
        assert.equal(r.status, 0, out(r));
        assert.equal(r.stdout, '["--strict","src/flow.ts"]\n');
      });
    }
  });
}

test('bin/svg-diagram: --help prints the list of commands and succeeds; a command\'s --help prints its usage lines', () => {
  const r = bin(proj, '--help');
  assert.equal(r.status, 0, out(r));
  assert.match(r.stdout, /svg-diagram build <source\.ts>/);
  const diff = bin(proj, 'diff', '--help');
  assert.equal(diff.status, 0, out(diff));
  assert.equal(diff.stdout.split('\n').filter(Boolean).length, 2, diff.stdout);
});

test('bin/svg-diagram: every command has its usage line for --help, and the command runs in the launcher\'s own process (a signal reaches it)', async () => {
  const launcher = fs.readFileSync(BIN, 'utf8');
  const scripts = Object.keys(JSON.parse(must(must(/const SCRIPTS = (\{[\s\S]*?\});/.exec(launcher))[1])));
  for (const cmd of scripts.filter(c => !['check', 'overlay', 'annotate', 'site'].includes(c))) {
    const r = bin(proj, cmd, '--help');
    assert.equal(r.status, 0, `${cmd}: ${out(r)}`);
    assert.match(r.stdout, new RegExp(`^svg-diagram ${cmd} `), cmd);
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-same-process-'));
  try {
    fs.mkdirSync(path.join(root, 'bin'));
    fs.mkdirSync(path.join(root, 'dist'));
    fs.copyFileSync(BIN, path.join(root, 'bin', 'svg-diagram.js'));
    fs.writeFileSync(path.join(root, 'package.json'), '{"type": "module"}');
    fs.writeFileSync(path.join(root, 'dist', 'build-diagram.js'), '');
    fs.writeFileSync(path.join(root, 'dist', 'serve-diagram.js'), 'console.log(process.pid); setTimeout(() => {}, 5000);');
    const child = spawn(process.execPath, [path.join(root, 'bin', 'svg-diagram.js'), 'serve'], {stdio: ['ignore', 'pipe', 'inherit']});
    const stop = setTimeout(() => child.kill('SIGKILL'), 20_000); // a launcher that does not pass the signal on must not hang the run
    const pid = await new Promise<string>(resolve => child.stdout.once('data', d => resolve(String(d).trim())));
    if (pid !== String(child.pid)) child.kill('SIGKILL');
    assert.equal(pid, String(child.pid), 'the script runs in the launcher\'s process');
    child.kill('SIGTERM');
    const [code, signal] = await new Promise<[number | null, string | null]>(resolve => child.once('exit', (c, sg) => resolve([c, sg])));
    clearTimeout(stop);
    assert.deepEqual([code, signal], [null, 'SIGTERM']);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

test('bin/svg-diagram: no arguments or an unknown command prints the usage and exits 2', () => {
  for (const args of [[], ['frobnicate']]) {
    const r = bin(proj, ...args);
    assert.equal(r.status, 2);
    assert.match(r.stdout, /svg-diagram build <source\.ts>/);
    assert.match(r.stdout, /svg-diagram check/);
    assert.match(r.stdout, /svg-diagram deck <a\.ts\|a\.svg>/);
  }
});

test('bin/svg-diagram deck: dispatches to deck-diagram (a source and an svg make one deck.html)', () => {
  const outFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-deck-')), 'd.html');
  const r = bin(proj, 'deck', path.join(proj, 'svg', 'flow.svg'), 'src/wide.ts', '--out', outFile);
  assert.equal(r.status, 0, out(r));
  assert.equal([...fs.readFileSync(outFile, 'utf8').matchAll(/<section\b/g)].length, 2);
  assert.equal(bin(proj, 'deck').status, 2);
});

test('bin/svg-diagram: build and check dispatch to the scripts (also through a symlink), passing arguments and exit codes on', () => {
  const link = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-bin-')), 'svg-diagram');
  fs.symlinkSync(BIN, link);
  const b = spawnSync(link, ['build', 'src/legacy.mjs', '--out', path.join(proj, 'viabin.svg')], {cwd: proj, encoding: 'utf8'});
  assert.equal(b.status, 0, out(b));
  assert.ok(fs.existsSync(path.join(proj, 'viabin.svg')));
  assert.equal(bin(proj, 'check', '--strict', 'src/wide.ts').status, 1);
  const lint = bin(proj, 'lint', path.join(proj, 'svg', 'flow.svg'), '--strict');
  assert.equal(lint.status, 0, out(lint));
});

test('bin/svg-diagram diff: explains the change between two svgs', () => {
  const a = path.join(proj, 'svg', 'flow.svg'), b = path.join(proj, 'svg', 'legacy.svg');
  const same = bin(proj, 'diff', a, a);
  assert.equal(same.status, 0, out(same));
  assert.match(same.stdout, /同一/);
  assert.match(bin(proj, 'diff', a, b).stdout, /文字|図形|メタデータ|キャンバス/);
});

test('init makes a project that typechecks its type setting, and never overwrites', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svgd-init-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"x"}\n');
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{"keep":true}\n');
  const r = spawnSync(process.execPath, [BIN, 'init'], {cwd: dir, encoding: 'utf8'});
  assert.equal(r.status, 0, out(r));
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).type, 'module');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'tsconfig.json'), 'utf8')), {keep: true});
  const fresh = fs.mkdtempSync(path.join(os.tmpdir(), 'svgd-init-'));
  assert.equal(spawnSync(BIN, ['init'], {cwd: fresh, encoding: 'utf8'}).status, 0);
  assert.ok(JSON.parse(fs.readFileSync(path.join(fresh, 'tsconfig.json'), 'utf8')).compilerOptions.noEmit);
  // the browser is optional: init creates no pnpm-workspace.yaml for it, and says how to add it
  assert.equal(fs.existsSync(path.join(fresh, 'pnpm-workspace.yaml')), false);
  fs.writeFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'packages: []\n');
  assert.match(out(spawnSync(BIN, ['init'], {cwd: dir, encoding: 'utf8'})), /playwright-chromium/);
  assert.equal(fs.readFileSync(path.join(dir, 'pnpm-workspace.yaml'), 'utf8'), 'packages: []\n'); // left alone
  const noTsc = (process.env['PATH'] ?? '').split(path.delimiter).filter(d => !fs.existsSync(path.join(d, 'tsc'))).join(path.delimiter);
  const t = spawnSync(BIN, ['typecheck'], {cwd: dir, encoding: 'utf8', env: {...process.env, PATH: noTsc, SVG_DIAGRAM_NO_OWN_TS: '1'}});
  assert.equal(t.status, 2); // no typescript in a bare temp project, none on PATH, none of the tool's own: says how to install it
  assert.match(out(t), /typescript/);
  // with the tool's own copy (a clone has it) tsc itself answers: here the project has no sources
  const own = spawnSync(BIN, ['typecheck'], {cwd: dir, encoding: 'utf8', env: {...process.env, PATH: noTsc}});
  assert.doesNotMatch(out(own), /見つからない/);
  assert.match(out(own), /TS18003/);
});

test('typecheck works with this tool run globally: a tsc on PATH, `svg-diagram` and node types resolved from the tool, not the project', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svgd-tc-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"name":"x"}\n');
  assert.equal(spawnSync(BIN, ['init'], {cwd: dir, encoding: 'utf8'}).status, 0);
  fs.mkdirSync(path.join(dir, 'diagrams'));
  const src = (extra: string) => `${GOOD_TS}\n${extra}`;
  const tscBin = path.join(ROOT, 'node_modules', '.bin', 'tsc');
  const wrap = path.join(dir, 'bin');
  fs.mkdirSync(wrap);
  fs.writeFileSync(path.join(wrap, 'tsc'), `#!/bin/sh\nexec "${tscBin}" "$@"\n`, {mode: 0o755});
  const env = {...process.env, PATH: `${wrap}${path.delimiter}${process.env['PATH']}`, SVG_DIAGRAM_NO_OWN_TS: '1'};
  // the project's own type packages stay visible next to the tool's @types/node, and the `svg-diagram/render` entry resolves too
  fs.mkdirSync(path.join(dir, 'node_modules', '@types', 'foo'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'node_modules', '@types', 'foo', 'index.d.ts'), 'declare const FOO: number;\n');
  const tsconfig = JSON.parse(fs.readFileSync(path.join(dir, 'tsconfig.json'), 'utf8'));
  tsconfig.compilerOptions.types = ['foo', 'node'];
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify(tsconfig));
  fs.writeFileSync(path.join(dir, 'diagrams', 'a.ts'), src("import {renderSource} from 'svg-diagram/render';\nconsole.log(process.argv.length + FOO, typeof renderSource);\n"));
  const ok = spawnSync(BIN, ['typecheck'], {cwd: dir, encoding: 'utf8', env});
  assert.equal(ok.status, 0, out(ok));
  assert.deepEqual(fs.readdirSync(dir).filter(f => f.startsWith('.svg-diagram-tsconfig')), []); // the temporary config is removed
  fs.writeFileSync(path.join(dir, 'diagrams', 'a.ts'), src('const n: number = "x";\n'));
  const bad = spawnSync(BIN, ['typecheck'], {cwd: dir, encoding: 'utf8', env});
  assert.equal(bad.status, 1, out(bad));
  assert.match(out(bad), /TS2322/);
});

test('build: --no-lint skips the lint pass but still writes the SVG', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-nolint-'));
  fs.writeFileSync(path.join(dir, 'a.ts'), GOOD_TS);
  const r = node(dir, BUILD, 'a.ts', '--no-lint', '--out-dir', 'out');
  assert.equal(r.status, 0, out(r));
  assert.ok(fs.existsSync(path.join(dir, 'out', 'a.svg')));
});

test('a change in a local file the source imports makes the SVG stale (--stale rebuilds, check --drift complains)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-deps-'));
  fs.mkdirSync(path.join(dir, 'lib'));
  fs.writeFileSync(path.join(dir, 'lib', 'common.ts'), "export const T = '入口';\n");
  fs.writeFileSync(path.join(dir, 'a.ts'), GOOD_TS.replace("import type", "import {T} from './lib/common.ts';\nimport type").replace("title: '入口'", 'title: T'));
  const b = () => node(dir, BUILD, 'a.ts', '--out-dir', 'out', '--stale', '--no-lint');
  assert.equal(b().status, 0);
  assert.match(b().stdout, /スキップ/);
  assert.equal(node(dir, CHECK, '--drift', '--svg-dir', 'out', 'a.ts').status, 0);
  fs.writeFileSync(path.join(dir, 'lib', 'common.ts'), "export const T = '玄関';\n");
  const c = node(dir, CHECK, '--drift', '--svg-dir', 'out', 'a.ts');
  assert.equal(c.status, 1);
  assert.match(out(c), /import している/);
  assert.match(b().stdout, /1 件を生成/);
  assert.equal(node(dir, CHECK, '--drift', '--svg-dir', 'out', 'a.ts').status, 0);
});

test('build: --out-dir writes every source into one directory; --stale skips what is current and rebuilds what changed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-stale-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'a.ts'), GOOD_TS);
  fs.writeFileSync(path.join(dir, 'src', 'b.mjs'), GOOD_MJS);
  const first = node(dir, BUILD, 'src/a.ts', 'src/b.mjs', '--out-dir', 'out', '--stale');
  assert.equal(first.status, 0, out(first));
  assert.match(first.stdout, /2 件を生成、0 件は最新でスキップ/);
  assert.ok(fs.existsSync(path.join(dir, 'out', 'a.svg')) && fs.existsSync(path.join(dir, 'out', 'b.svg')));
  const again = node(dir, BUILD, 'src/a.ts', 'src/b.mjs', '--out-dir', 'out', '--stale');
  assert.match(again.stdout, /0 件を生成、2 件は最新でスキップ/);
  fs.writeFileSync(path.join(dir, 'src', 'a.ts'), GOOD_TS.replace('入口', '入口2'));
  const third = node(dir, BUILD, 'src/a.ts', 'src/b.mjs', '--out-dir', 'out', '--stale');
  assert.match(third.stdout, /1 件を生成、1 件は最新でスキップ/);
  assert.match(fs.readFileSync(path.join(dir, 'out', 'a.svg'), 'utf8'), /入口2/);
  // a project config change makes every SVG stale
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), '{"accept": {"doc-width": "ok"}}');
  assert.match(node(dir, BUILD, 'src/a.ts', 'src/b.mjs', '--out-dir', 'out', '--stale').stdout, /2 件を生成/);
  // without --stale everything is rebuilt, and --out with --out-dir is a usage error
  assert.doesNotMatch(node(dir, BUILD, 'src/a.ts', '--out-dir', 'out').stdout, /スキップ/);
  assert.equal(node(dir, BUILD, 'src/a.ts', '--out', 'x.svg', '--out-dir', 'out').status, 2);
});

test('notes prints the figure notes as a list that check --docs accepts; check --docs --map prints the table', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-notes-'));
  const ex = path.join(ROOT, 'examples');
  const notes = bin(dir, 'notes', path.join(ex, 'inventory-flow.ts'));
  assert.equal(notes.status, 1); // no wireframe notes in a flow
  const r = bin(dir, 'notes', path.join(ex, 'inventory-wireframe.ts'));
  assert.equal(r.status, 0, out(r));
  assert.match(r.stdout, /^1\. \*\*.+\*\*：/m);
  fs.mkdirSync(path.join(dir, 'svg'));
  fs.writeFileSync(path.join(dir, 'svg', 'inventory-wireframe.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  fs.writeFileSync(path.join(dir, 'svg', 'orphan.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  fs.writeFileSync(path.join(dir, 'a.md'), '![在庫画面](svg/inventory-wireframe.svg)\n');
  const m = bin(dir, 'check', '--docs', '.', '--svg-dir', 'svg', '--map');
  assert.match(m.stdout, /^\| inventory-wireframe \| — \| `svg\/inventory-wireframe.svg` \| `a.md:1` \|$/m);
  assert.match(m.stdout, /\| orphan \|.*（参照なし）/);
  assert.doesNotMatch(m.stdout, /doc-orphan/); // findings stay on stderr
});

test('init leaves the workspace file to an enclosing pnpm workspace; --map needs --docs and text format', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-ws-'));
  fs.writeFileSync(path.join(root, 'pnpm-workspace.yaml'), 'packages: ["docs/*"]\n');
  const sub = path.join(root, 'docs', 'diagrams');
  assert.equal(bin(root, 'init', sub).status, 0);
  assert.ok(!fs.existsSync(path.join(sub, 'pnpm-workspace.yaml')));
  assert.equal(bin(root, 'check', '--map', 'x.ts').status, 2);
  assert.equal(bin(root, 'check', '--docs', '.', '--map', '--format', 'json').status, 2);
});

// ---- check --docs A.md B.md (space-separated) and a non-source argument -------------------------------
test('check --docs A.md B.md: every following .md is a document; a .md given as a source is a clear error, not a crash', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-docs2-'));
  fs.writeFileSync(path.join(root, 'A.md'), '# a\n');
  fs.writeFileSync(path.join(root, 'B.md'), '# b\n');
  const r = node(root, CHECK, '--docs', 'A.md', 'B.md');
  assert.equal(r.status, 0, r.stderr);
  fs.writeFileSync(path.join(root, 'B.md'), '# b\n\n![x](svg/gone.svg)\n');
  const scanned = node(root, CHECK, '--docs', 'A.md', 'B.md');
  assert.equal(scanned.status, 1, 'B.md is read as a document: its missing image is found');
  assert.match(scanned.stdout + scanned.stderr, /B\.md:3 \[doc-image-missing\]/);
  fs.writeFileSync(path.join(root, 'B.md'), '# b\n');
  const bad = node(root, CHECK, 'B.md');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /図のソース/);
  assert.doesNotMatch(bad.stderr, /ERR_UNKNOWN_FILE_EXTENSION/);
  fs.rmSync(root, {recursive: true});
});

// ---- ADR 0013 U2: a failed build leaves the old SVG alone, and says it is out of date ----------------------
function stalePrj() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-stale-'));
  const put = (rel: string, body: string) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, body); return f; };
  return {root, put, read: (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8')};
}
const STALE_NOTICE = /⚠ 前回の svg\/flow\.svg が残っている/;
const THROWS = `export default () => { throw new Error('boom from define'); };\n`;

test('build failure: the previous SVG stays unchanged, and a notice says it is out of date', () => {
  const p = stalePrj();
  p.put('src/flow.ts', GOOD_TS);
  assert.equal(node(p.root, BUILD, 'src/flow.ts').status, 0);
  const before = p.read('svg/flow.svg');
  p.put('src/flow.ts', THROWS);
  const r = node(p.root, BUILD, 'src/flow.ts');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /✗ src\/flow\.ts:1:30: boom from define/);
  assert.match(r.stderr, STALE_NOTICE);
  assert.equal(p.read('svg/flow.svg'), before, 'the old SVG is untouched');
  assert.deepEqual(fs.readdirSync(path.join(p.root, 'svg')), ['flow.svg'], 'no marker file next to it');
  // no default export: the same notice
  p.put('src/flow.ts', `export const x = 1;\n`);
  const r2 = node(p.root, BUILD, 'src/flow.ts');
  assert.match(r2.stderr, /no default export function/);
  assert.match(r2.stderr, STALE_NOTICE);
  // a source that does not even load (syntax error) is one line too, and the remaining sources still build
  p.put('src/flow.ts', `export default (\n`);
  p.put('src/other.ts', GOOD_TS);
  const r3 = node(p.root, BUILD, 'src/flow.ts', 'src/other.ts');
  assert.equal(r3.status, 1);
  assert.match(r3.stderr, /✗ src\/flow\.ts:/);
  assert.match(r3.stderr, STALE_NOTICE);
  assert.ok(fs.existsSync(path.join(p.root, 'svg/other.svg')), 'the next source was still built');
  assert.equal(p.read('svg/flow.svg'), before);
});

test('build failure: no notice on a first failure, for a hand-made SVG of the same name, or for another source\'s SVG', () => {
  const p = stalePrj();
  p.put('src/flow.ts', THROWS);
  const first = node(p.root, BUILD, 'src/flow.ts');
  assert.equal(first.status, 1);
  assert.doesNotMatch(first.stderr, /⚠ 前回/);
  const hand = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>';
  p.put('svg/flow.svg', hand);
  assert.doesNotMatch(node(p.root, BUILD, 'src/flow.ts').stderr, /⚠ 前回/);
  assert.equal(p.read('svg/flow.svg'), hand);
  // an SVG of the same name built from a different source
  p.put('src/other.ts', GOOD_TS);
  assert.equal(node(p.root, BUILD, 'src/other.ts', '--out', 'svg/flow.svg').status, 0);
  const foreign = p.read('svg/flow.svg');
  assert.doesNotMatch(node(p.root, BUILD, 'src/flow.ts').stderr, /⚠ 前回/);
  assert.equal(p.read('svg/flow.svg'), foreign);
  assert.deepEqual(fs.readdirSync(path.join(p.root, 'svg')), ['flow.svg']);
});

test('build: a lint failure after writing leaves the NEW svg on disk, exits 1, and adds no out-of-date notice', () => {
  const p = stalePrj();
  p.put('src/flow.ts', GOOD_TS);
  assert.equal(node(p.root, BUILD, 'src/flow.ts').status, 0);
  p.put('src/flow.ts', GOOD_TS.replace('試験図', '別の題'));
  const stub = pathToFileURL(path.join(ROOT, 'test', 'helpers', 'fail-lint.ts')).href;
  const r = spawnSync(process.execPath, [BUILD, 'src/flow.ts'], {cwd: p.root, encoding: 'utf8', env: {...process.env, NODE_OPTIONS: `--import ${stub}`}});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /lint-svg\.ts --strict が通らない/);
  assert.doesNotMatch(r.stderr, /advisory の指摘で失敗/, 'a lint error is not called an advisory failure');
  assert.match(p.read('svg/flow.svg'), /別の題/, 'the new SVG was written and stays');
  assert.doesNotMatch(r.stderr, /⚠ 前回/);
});

// ---- ADR 0013 U4: check formats a throw like build does, and goes on with the other files -------------------
const STACK_LINE = /^\s+at /m;
// layout throws (checkDiagram, not define): a connector to an id that is not in the diagram
const BAD_LAYOUT_TS = GOOD_TS.replace("connect(a.right, b.left)", "connect(a.right, 'nowhere:left')");

test('check: a source that throws is one located "✗" line without a stack, the rest are checked, exit 1', () => {
  const r = node(proj, CHECK, '--strict', 'src/throws.ts', 'src/flow.ts');
  assert.equal(r.status, 1, out(r));
  assert.match(r.stderr, /✗ src\/throws\.ts:1:30: boom from define/);
  assert.doesNotMatch(r.stderr, STACK_LINE);
  assert.match(r.stdout, /✓ src\/flow\.ts/, 'the next file was still checked');
  assert.match(r.stderr, /2 件中 1 件が検査できなかった/);
  assert.equal(node(proj, CHECK, 'src/throws.ts', 'src/flow.ts').status, 1, 'an error, with or without --strict');
});

test('check: the "✗" line is the same text as build prints for the same source', () => {
  const b = node(proj, BUILD, 'src/throws.ts', '--out', path.join(os.tmpdir(), 'unused-throws.svg'));
  const c = node(proj, CHECK, 'src/throws.ts');
  const line = (s: string) => s.split('\n').find(l => l.startsWith('✗ src/throws.ts'));
  assert.equal(line(b.stderr), '✗ src/throws.ts:1:30: boom from define');
  assert.equal(line(c.stderr), line(b.stderr));
});

test('check and build name both figures that import the same broken helper', () => {
  const p = stalePrj();
  const sources = ['src/a.ts', 'src/b.ts'];
  p.put('src/_bad.ts', 'export const x = 1 +;\n');
  for (const source of sources) p.put(source, "import {x} from './_bad.ts';\nexport default () => x;\n");
  try {
    const failures = (r: ReturnType<typeof node>) => r.stderr.split('\n').filter(line => line.startsWith('✗ '));
    const check = node(p.root, CHECK, '--format', 'text', ...sources);
    const build = node(p.root, BUILD, ...sources);
    assert.equal(check.status, 1, out(check));
    assert.equal(build.status, 1, out(build));
    const expected = sources.map(source => `✗ ${source}: src/_bad.ts:1:21: Expression expected`);
    assert.deepEqual(failures(check), expected);
    assert.deepEqual(failures(build), expected);
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: JSON locates runtime and module-loading errors at their source spans', () => {
  const p = stalePrj();
  p.put('src/_parts.ts', 'export const exists = 1;\n');
  const withTab = '  const 日本 = 1;\treturn 日本 +;';
  const namedImport = "const s = '日本語';\timport {missing} from './_parts.ts';";
  const typo = "import {a} from './nope-typo.ts';";
  const sideEffect = "import './nope-side-effect.ts';";
  const missingPackage = "await import('package-does-not-exist-405');";
  const cases = [
    {file: 'src/throws.ts', body: "export default function define() {\n  throw new Error('aspect must be 16:9');\n}", line: 2, column: 9},
    {file: 'src/tone.ts', body: "import {box} from 'svg-diagram';\nexport default function define() {\n  return box({title: 'a', tone: 'not-a-tone'});\n}", line: 3, column: 10},
    {file: 'src/syntax.ts', body: 'export default function define() {\n  return a +;\n}', line: 2, column: 13},
    {file: 'src/enum.ts', body: '// before\nenum Color { Red }\nexport default () => Color.Red;', line: 2, column: 1},
    {file: 'src/named.ts', body: `// before\n${namedImport}\nexport default () => missing;`, line: 2, column: namedImport.indexOf('missing') + 1},
    {file: 'src/typo.ts', body: `// before\n${typo}\nexport default () => a;`, line: 2, column: typo.indexOf('./nope-typo.ts') + 1},
    {file: 'src/side-effect.ts', body: `// before\n${sideEffect}\nexport default () => {};`, line: 2, column: sideEffect.indexOf('./nope-side-effect.ts') + 1},
    {file: 'src/package.ts', body: `// before\n${missingPackage}\nexport default () => {};`, line: 2, column: missingPackage.indexOf('package-does-not-exist-405') + 1},
    {file: './日本 語 (図)/syntax.ts', body: `export default function define() {\n${withTab}\n}`, line: 2, column: withTab.lastIndexOf(';') + 1},
    {file: './日本 語 (図)/runtime.ts', body: "\nexport default () => { throw new Error('boom'); };", line: 2, column: 30},
  ];
  for (const {file, body} of cases) p.put(file, body + '\n');
  try {
    const r = node(p.root, CHECK, '--format', 'json', ...cases.map(c => c.file));
    assert.equal(r.status, 1, out(r));
    const {errors, findings} = JSON.parse(r.stdout);
    assert.equal(errors, cases.length);
    assert.deepEqual(findings.map(({file, rule, severity, line, column}: {file: string; rule: string; severity: string; line?: number; column?: number}) =>
      ({file, rule, severity, line, column})),
    cases.map(({file, line, column}) => ({file, rule: 'build-error', severity: 'error', line, column})));
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: a thrown string keeps its message without a synthetic CLI location', () => {
  const p = stalePrj();
  p.put('src/fail.ts', "export default () => { throw 'boom'; };\n");
  try {
    const r = node(p.root, CHECK, '--format', 'json', 'src/fail.ts');
    assert.equal(r.status, 1, out(r));
    assert.deepEqual(JSON.parse(r.stdout).findings, [{
      file: 'src/fail.ts', rule: 'build-error', severity: 'error', message: 'boom',
    }]);
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: a thrown non-Error object with a stack keeps its location', () => {
  const p = stalePrj();
  p.put('src/fail.ts', 'export default function define() {\n  const thrown = {};\n  Error.captureStackTrace(thrown);\n  throw thrown;\n}\n');
  try {
    const r = node(p.root, CHECK, '--format', 'json', 'src/fail.ts');
    assert.equal(r.status, 1, out(r));
    assert.deepEqual(JSON.parse(r.stdout).findings, [{
      file: 'src/fail.ts', rule: 'build-error', severity: 'error', message: '[object Object]', line: 3, column: 9,
    }]);
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: captured CallSites survive a read and replacement of the error stack', () => {
  const p = stalePrj();
  p.put('src/fail.ts', "function fail() {\n  const err = new Error('boom');\n  if (err.stack) err.stack = 'custom stack';\n  throw err;\n}\nexport default () => fail();\n");
  try {
    const r = node(p.root, CHECK, '--format', 'json', 'src/fail.ts');
    assert.equal(r.status, 1, out(r));
    assert.deepEqual(JSON.parse(r.stdout).findings, [{
      file: 'src/fail.ts', rule: 'build-error', severity: 'error', message: 'boom', line: 2, column: 15, via: [{line: 6, column: 22}],
    }]);
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: source maps move captured CallSites to the original helper location', () => {
  const p = stalePrj();
  p.put('src/entry.ts', "export {default} from './helper.mjs';\n");
  p.put('src/helper.mjs', "export default () => {\n  throw new Error('boom');\n};\n//# sourceMappingURL=helper.mjs.map\n");
  p.put('src/helper.mjs.map', JSON.stringify({version: 3, sources: ['original.ts'], names: [], mappings: ';QAGE'}));
  try {
    const r = spawnSync(process.execPath, ['--enable-source-maps', CHECK, '--format', 'json', 'src/entry.ts'], {cwd: p.root, encoding: 'utf8'});
    assert.equal(r.status, 1, out(r));
    assert.deepEqual(JSON.parse(r.stdout).findings, [{
      file: 'src/entry.ts', rule: 'build-error', severity: 'error', message: 'boom', location: {file: 'src/original.ts', line: 4, column: 3},
    }]);
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: github and SARIF annotate the file that threw and SARIF fingerprints use the checked source', () => {
  const p = stalePrj();
  p.put('src/entry.ts', "export {default} from './_parts.ts';\n");
  p.put('src/_parts.ts', "\nexport default () => { throw new Error('helper failed'); };\n");
  p.put('src/wide.ts', WIDE_TS);
  try {
    const github = node(p.root, CHECK, '--format', 'github', 'src/entry.ts');
    assert.equal(github.status, 1, out(github));
    assert.equal(github.stdout.trim(), '::error file=src/_parts.ts,line=2,col=30,title=build-error::src/entry.ts: helper failed');
    const sarif = node(p.root, CHECK, '--format', 'sarif', '--write-baseline', 'baseline.json', 'src/entry.ts', 'src/wide.ts');
    assert.equal(sarif.status, 1, out(sarif));
    const {results} = JSON.parse(sarif.stdout).runs[0];
    assert.equal(results[0].message.text, 'src/entry.ts: helper failed');
    assert.deepEqual(results[0].locations, [{physicalLocation: {artifactLocation: {uri: 'src/_parts.ts'}, region: {startLine: 2, startColumn: 30}}}]);
    assert.equal(results[0].partialFingerprints['svg-diagram/v1'], 'src/entry.ts\u0000build-error\u0000helper failed');
    assert.ok(results.length > 1);
    for (const result of results.slice(1)) {
      assert.equal(result.partialFingerprints['svg-diagram/v1'], `src/wide.ts\u0000${result.ruleId}\u0000${result.message.text}`);
    }
    const withBaseline = node(p.root, CHECK, '--format', 'sarif', '--baseline', 'baseline.json', 'src/entry.ts', 'src/wide.ts');
    assert.equal(withBaseline.status, 1, out(withBaseline));
    assert.match(withBaseline.stdout, /（ベースライン済み）/);
    const updated: typeof results = JSON.parse(withBaseline.stdout).runs[0].results;
    const fingerprints = (entries: {partialFingerprints: Record<string, string>}[]) => entries.map(result => result.partialFingerprints);
    assert.deepEqual(fingerprints(updated), fingerprints(results));
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: a throw during layout is formatted too, and --format json / github carry it as build-error', () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-chk-'));
  fs.mkdirSync(path.join(p, 'src'));
  fs.writeFileSync(path.join(p, 'src/layout.ts'), BAD_LAYOUT_TS);
  fs.writeFileSync(path.join(p, 'src/flow.ts'), GOOD_TS);
  fs.writeFileSync(path.join(p, 'src/throws.ts'), `export default () => { throw new Error('boom from define'); };\n`);
  const t = node(p, CHECK, 'src/layout.ts', 'src/flow.ts');
  assert.equal(t.status, 1, out(t));
  assert.match(t.stderr, /✗ src\/layout\.ts:6:41: /);
  assert.doesNotMatch(t.stderr, STACK_LINE);
  assert.match(t.stdout, /✓ src\/flow\.ts/);
  // the throw comes from the layout (checkDiagram), not from define(): the source file is not in the stack, the tool's layout code is
  const dbg = spawnSync(process.execPath, [CHECK, 'src/layout.ts'], {cwd: p, encoding: 'utf8', env: {...process.env, SVG_DIAGRAM_DEBUG: '1'}});
  assert.match(dbg.stderr, /\n\s+at .*lib\//);
  assert.doesNotMatch(dbg.stderr.split('\n').filter(l => /^\s+at /.test(l)).join('\n'), /src\/layout\.ts/);
  const j = JSON.parse(node(p, CHECK, '--format', 'json', 'src/throws.ts', 'src/flow.ts').stdout);
  assert.equal(j.errors, 1);
  assert.deepEqual(j.findings.filter((f: {rule: string}) => f.rule === 'build-error').map((f: {file: string; message: string}) => [f.file, f.message]), [['src/throws.ts', 'boom from define']]);
  assert.match(node(p, CHECK, '--format', 'github', 'src/throws.ts').stdout, /^::error file=src\/throws\.ts,line=1,col=30,title=build-error::boom from define/m);
  fs.rmSync(p, {recursive: true});
});

test('check: build errors point to the part call or the diagram call and include same-file callers', () => {
  const p = stalePrj();
  const cases = [
    {name: 'anchor', part: "  d.add(box({id: 'a', title: 'A'}), connect('a', 'missing'));", line: 5, token: 'connect(', message: 'unknown anchor id'},
    {name: 'image', part: "  d.add(image('missing.png', {alt: 'A'}));", line: 5, token: 'image(', message: 'missing.png'},
    {name: 'until', part: "  d.add(box({title: 'A', reveal: 2, until: 1}));", line: 5, token: 'box(', message: 'until 1 must be later'},
    {name: 'spotlight', opts: ", spotlight: 'missing'", part: "  d.add(box({title: 'A'}));", line: 4, token: 'diagram(', message: 'unknown anchor id'},
    {name: 'helper', helper: "const make = () => box({title: 'A', reveal: 2, until: 1});", part: '  d.add(make());', line: 2, token: 'box(', via: [{line: 5, column: 9}], message: 'until 1 must be later'},
  ].map(c => {
    const file = `src/${c.name}.ts`;
    const lines = [
      "import {box, connect, diagram, image} from 'svg-diagram';",
      c.helper ?? '',
      'export default function define() {',
      `  const d = diagram({theme: 'blue', title: 'A'${c.opts ?? ''}});`,
      c.part,
      '  return d;',
      '}',
    ];
    p.put(file, lines.join('\n'));
    return {...c, file, column: lines[c.line - 1]!.indexOf(c.token) + 1};
  });
  try {
    const sources = cases.map(c => c.file);
    const json = node(p.root, CHECK, '--format', 'json', ...sources);
    assert.equal(json.status, 1, out(json));
    const {findings} = JSON.parse(json.stdout);
    assert.deepEqual(findings.map(({message: _message, ...f}: {message: string}) => f),
      cases.map(({file, line, column, via}) => ({file, rule: 'build-error', severity: 'error', line, column, ...(via ? {via} : {})})));
    const result = node(p.root, CHECK, '--format', 'text', ...sources);
    assert.equal(result.status, 1, out(result));
    for (const {file, line, column, message} of cases) {
      const prefix = `✗ ${file}:${line}:${column}: `;
      assert.ok(result.stderr.split('\n').some(text => text.startsWith(prefix) && text.includes(message)), out(result));
    }
    const build = node(p.root, BUILD, '--no-lint', 'src/anchor.ts');
    assert.equal(build.status, 1, out(build));
    assert.match(build.stderr, /✗ src\/anchor\.ts: .*unknown anchor id/);
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: only diagram checks capture part sources', async t => {
  const p = stalePrj();
  try {
    const source = 'src/flow.ts';
    p.put(source, GOOD_TS);
    p.put('page.md', '# P\n\n![試験図](svg/flow.svg)\n');
    p.put('words.csv', '入口\n');
    const build = node(p.root, BUILD, '--no-lint', source);
    assert.equal(build.status, 0, out(build));

    // --covers only reads SVG. Probe the part produced by a public builder in the CLI process at exit.
    const entry = pathToFileURL(path.join(ROOT, 'lib', 'dsl.ts')).href;
    const probe = p.put('capture-probe.mjs', `import {box} from ${JSON.stringify(entry)};
process.on('exit', () => {
  const part = box({title: 'Capture probe'});
  console.log('SOURCE capture: ' + (Object.hasOwn(part, Symbol.for('svg-diagram.source')) ? 'on' : 'off'));
});
`);
    const cases = [
      {name: 'diagram check', args: [source], capture: 'on'},
      {name: '--drift', args: ['--drift', source], capture: 'off'},
      {name: '--drift --rebuild', args: ['--drift', '--rebuild', '--no-cache', source], capture: 'off'},
      {name: '--covers', args: ['--covers', 'words.csv', source], capture: 'off'},
      {name: '--docs without positional sources', args: ['--docs', 'page.md', '--src-dir', 'src'], capture: 'off'},
    ];
    for (const {name, args, capture} of cases) await t.test(name, () => {
      const result = spawnSync(process.execPath, ['--import', pathToFileURL(probe).href, CHECK, '--strict', ...args], {cwd: p.root, encoding: 'utf8'});
      assert.equal(result.status, 0, out(result));
      assert.equal(result.stdout.trimEnd().split('\n').at(-1), `SOURCE capture: ${capture}`, out(result));
    });
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check --drift --rebuild: a source that no longer loads is reported and the rest are still compared', () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-chk-'));
  fs.mkdirSync(path.join(p, 'src'));
  fs.writeFileSync(path.join(p, 'src/a.ts'), GOOD_TS);
  fs.writeFileSync(path.join(p, 'src/b.ts'), GOOD_TS.replace('試験図', '別の題'));
  assert.equal(node(p, BUILD, 'src/a.ts', 'src/b.ts', '--no-lint').status, 0);
  // b's source is replaced by one that throws, and the committed SVG is kept in step with the new hash so the failure is in the rebuild
  const svg = fs.readFileSync(path.join(p, 'svg/b.svg'), 'utf8');
  const broken = `export default () => { throw new Error('boom from define'); };\n`;
  fs.writeFileSync(path.join(p, 'src/b.ts'), broken);
  const patched = svg.replace(/(sourceSha256\W+)[0-9a-f]{64}/, `$1${crypto.createHash('sha256').update(broken).digest('hex')}`);
  assert.notEqual(patched, svg);
  fs.writeFileSync(path.join(p, 'svg/b.svg'), patched);
  const r = node(p, CHECK, '--drift', '--rebuild', 'src/b.ts', 'src/a.ts');
  assert.equal(r.status, 1, out(r));
  assert.match(r.stderr, /✗ src\/b\.ts:1:30: boom from define/);
  assert.doesNotMatch(r.stderr, STACK_LINE);
  assert.match(r.stdout, /✓ src\/a\.ts: svg\/a\.svg は最新/);
  fs.rmSync(p, {recursive: true});
});

test('check: SVG_DIAGRAM_DEBUG=1 adds the stack', () => {
  const r = spawnSync(process.execPath, [CHECK, 'src/throws.ts'], {cwd: proj, encoding: 'utf8', env: {...process.env, SVG_DIAGRAM_DEBUG: '1'}});
  assert.equal(r.status, 1);
  assert.match(r.stderr, STACK_LINE);
});

test('check --drift --rebuild: import failures do not point to package files with or without the cache', () => {
  const p = stalePrj();
  const sources = ['src/nested.ts', 'src/uses-json.ts'] as const;
  p.put(sources[0], "import './_mid.ts';\n");
  p.put('src/_mid.ts', "import './_missing.ts';\n");
  p.put(sources[1], "import './_data.json' with {type: 'json'};\n");
  p.put('src/_data.json', '{');
  try {
    for (const cache of [[], ['--no-cache']]) {
      const r = node(p.root, CHECK, '--drift', '--rebuild', '--format', 'json', ...cache, ...sources);
      assert.equal(r.status, 1, out(r));
      const {findings} = JSON.parse(r.stdout);
      assert.deepEqual(findings.map(({message, ...finding}: {message: string}) => finding),
        sources.map(file => ({file, rule: 'build-error', severity: 'error'})), out(r));
      assert.match(findings[0]?.message ?? '', /Cannot find module .*_missing\.ts/);
      assert.match(findings[1]?.message ?? '', /_data\.json/);
    }
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check: SVG_DIAGRAM_DEBUG=1 keeps reporting errors when toString throws', () => {
  const p = stalePrj();
  p.put('src/custom.ts', "class CustomError extends Error { toString() { throw new Error('broken toString'); } }\nexport default () => { throw new CustomError('boom'); };\n");
  p.put('src/flow.ts', GOOD_TS);
  try {
    const r = spawnSync(process.execPath, [CHECK, 'src/custom.ts', 'src/flow.ts'], {cwd: p.root, encoding: 'utf8', env: {...process.env, SVG_DIAGRAM_DEBUG: '1'}});
    assert.equal(r.status, 1, out(r));
    assert.match(r.stderr, /✗ src\/custom\.ts:2:30: boom\nError: boom\n/);
    assert.match(r.stderr, STACK_LINE);
    assert.doesNotMatch(r.stderr, /broken toString/);
    assert.match(r.stdout, /✓ src\/flow\.ts/);
  } finally { fs.rmSync(p.root, {recursive: true}); }
});

test('check --docs: a source behind a figure that does not load is reported and the other pages are still read', () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-chk-'));
  fs.mkdirSync(path.join(p, 'src')); fs.mkdirSync(path.join(p, 'svg'));
  fs.writeFileSync(path.join(p, 'src/throws.ts'), `export default () => { throw new Error('boom from define'); };\n`);
  fs.writeFileSync(path.join(p, 'svg/throws.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  fs.writeFileSync(path.join(p, 'A.md'), '# a\n\n![図](svg/throws.svg)\n');
  fs.writeFileSync(path.join(p, 'B.md'), '# b\n\n![x](svg/gone.svg)\n');
  const r = node(p, CHECK, '--docs', 'A.md', 'B.md', '--src-dir', 'src');
  assert.equal(r.status, 1, out(r));
  assert.match(r.stderr, /✗ src\/throws\.ts:1:30: boom from define/);
  assert.doesNotMatch(r.stderr, STACK_LINE);
  assert.match(out(r), /B\.md:3 \[doc-image-missing\]/);
  fs.rmSync(p, {recursive: true});
});

test('check --docs: a source behind a figure that also is an argument is one build-error, named like the argument, and counted', () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-chk-'));
  fs.mkdirSync(path.join(p, 'src')); fs.mkdirSync(path.join(p, 'svg'));
  fs.writeFileSync(path.join(p, 'src/throws.ts'), `export default () => { throw new Error('boom from define'); };\n`);
  fs.writeFileSync(path.join(p, 'src/flow.ts'), GOOD_TS);
  fs.writeFileSync(path.join(p, 'svg/throws.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  fs.writeFileSync(path.join(p, 'A.md'), '# a\n\n![図](svg/throws.svg)\n');
  const j = JSON.parse(node(p, CHECK, '--docs', 'A.md', '--src-dir', './src', '--format', 'json', 'src/throws.ts', 'src/flow.ts').stdout);
  const be = j.findings.filter((f: {rule: string}) => f.rule === 'build-error');
  assert.deepEqual(be.map((f: {file: string}) => f.file), ['src/throws.ts']);
  assert.equal(j.errors, 1);
  const t = node(p, CHECK, '--docs', 'A.md', '--src-dir', 'src', 'src/throws.ts', 'src/flow.ts');
  assert.match(t.stderr, /2 件中 1 件が検査できなかった/);
  const only = node(p, CHECK, '--docs', 'A.md', '--src-dir', 'src');
  assert.match(only.stderr, /1 件中 1 件が検査できなかった/);
  fs.rmSync(p, {recursive: true});
});

test('bin --help / -h: a command without its own help prints its usage line and exits 0 (it once read --help as a file name)', () => {
  for (const [cmd, flag] of [['build', '--help'], ['pptx-deck', '--help'], ['deck', '-h']] as const) {
    const r = spawnSync(process.execPath, [BIN, cmd, flag], {encoding: 'utf8'});
    assert.equal(r.status, 0, out(r));
    assert.match(r.stdout, new RegExp(`^svg-diagram ${cmd} `));
  }
  // a typo is not a command: the list of commands, exit 2 (as without --help)
  const typo = spawnSync(process.execPath, [BIN, 'buid', '--help'], {encoding: 'utf8'});
  assert.equal(typo.status, 2, out(typo));
  assert.match(typo.stdout, /svg-diagram build /);
  // check keeps its own, longer help
  const check = spawnSync(process.execPath, [BIN, 'check', '--help'], {encoding: 'utf8'});
  assert.equal(check.status, 0, out(check));
  assert.match(check.stdout, /--format/);
});
