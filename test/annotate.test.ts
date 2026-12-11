// ADR 0101: `svg-diagram annotate <config.json>`: image()'s options as JSON, drawn by `build` (the same checks and placing as a .ts source).
// parseAnnotate (the config's own fields and its mistakes), annotateSource (the source it becomes), withConfigSource (the SVG records the
// config, so a changed config makes it stale), and the command: the SVG, the PNG, no file left behind, a mistake named at the config.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {ANNOTATE_FIELDS, annotateSource, parseAnnotate, withConfigSource} from '../lib/annotate.ts';
import {staleNoticeAt} from '../lib/freshness-judge.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

test('parseAnnotate: image is the path (made absolute), title is the alt when left out, the rest is image()\'s; what a JSON cannot hold is refused', () => {
  assert.deepEqual(ANNOTATE_FIELDS, ['image', 'title', 'theme']);
  const ok = parseAnnotate({$schema: 'x', image: 'shots/a.png', alt: '画面', marks: [{rect: [0, 0, 0.5, 0.5], note: '見る'}]}, '/p');
  assert.deepEqual(ok, {ok: true, config: {image: '/p/shots/a.png', title: '画面', options: {alt: '画面', marks: [{rect: [0, 0, 0.5, 0.5], note: '見る'}]}}});
  assert.deepEqual(parseAnnotate({image: '/abs/a.png', decorative: true, title: 'T', theme: 'green'}, '/p'), {ok: true, config: {image: '/abs/a.png', title: 'T', theme: 'green', options: {decorative: true}}});
  const bad = (raw: unknown) => { const r = parseAnnotate(raw, '/p'); return r.ok ? [] : r.errors.map(e => e.split(':')[0]); };
  assert.deepEqual(bad([]), ['needs an object']);
  assert.deepEqual(bad({alt: 'a'}), ['image']);
  assert.deepEqual(bad({image: 'a.png'}), ['alt']);
  assert.deepEqual(bad({image: 'a.png', alt: 'a', title: 3, theme: 1, over: [], reveal: 1}), ['title', 'theme', 'over', 'reveal']);
});

test('annotateSource: one image() with the options as written, in a diagram of the title and theme (blue when none)', () => {
  const src = annotateSource({image: '/p/a.png', title: '画面', options: {alt: '画面', units: 'px'}});
  assert.match(src, /import \{diagram, image\} from 'svg-diagram';/);
  assert.ok(src.includes('diagram({"title":"画面","theme":"blue"} as never).add(image("/p/a.png", {"alt":"画面","units":"px"} as never))'));
});

test('withConfigSource: the SVG records the config and its hash; a .json source is remade with annotate', () => {
  const svg = '<svg><metadata id="svg-diagram">{"generator":"svg-diagram","source":".tmp/a.ts","sourceSha256":"old"}</metadata></svg>';
  assert.equal(withConfigSource(svg, 'shot.json', 'abc'), '<svg><metadata id="svg-diagram">{"generator":"svg-diagram","source":"shot.json","sourceSha256":"abc"}</metadata></svg>');
  assert.equal(withConfigSource('<svg/>', 'a.json', 'x'), '<svg/>');
  assert.match(staleNoticeAt({state: 'stale', reason: 'source', source: '/w/shot.json'}, 's.svg', '/w').long, /svg-diagram annotate shot\.json/);
  assert.match(staleNoticeAt({state: 'stale', reason: 'source', source: '/w/a.ts'}, 's.svg', '/w').long, /svg-diagram build a\.ts/);
});

test('the command: the SVG and the PNG, the config as the source, nothing left in the folder; a mistake in image()\'s options is named at the config', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'annotate-'));
  try {
    fs.copyFileSync(path.join(ROOT, 'examples/assets/kitchen.png'), path.join(dir, 'kitchen.png'));
    fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
    const config = path.join(dir, 'shot.json');
    fs.writeFileSync(config, JSON.stringify({image: 'kitchen.png', alt: '台所', width: 480, units: 'px', badge: 'auto',
      marks: [{id: 'pot', rect: [34, 62, 66, 54], tone: 'danger', label: '1', note: '火の元'}]}));
    const run = (...a: string[]) => spawnSync(process.execPath, [path.join(ROOT, 'annotate-diagram.ts'), ...a], {cwd: dir, encoding: 'utf8', timeout: 120_000});
    const r = run(config, '--png', path.join(dir, 'out', 'shot.png'), '--scale', '1');
    assert.equal(r.status, 0, r.stderr);
    const svg = fs.readFileSync(path.join(dir, 'shot.svg'), 'utf8');
    assert.match(svg, /"source":"shot\.json"/);
    assert.ok(svg.includes('火の元'));
    assert.equal(fs.readFileSync(path.join(dir, 'out', 'shot.png')).subarray(1, 4).toString(), 'PNG');
    assert.deepEqual(fs.readdirSync(dir).sort(), ['.svg-diagram.json', 'kitchen.png', 'out', 'shot.json', 'shot.svg'], 'the source written for build is gone');
    assert.doesNotMatch(r.stdout, /✓ shot\.png/, 'no line for the PNG of the work folder');
    // --out of another name, written in a folder below: the PNG is still found, the source is recorded from the cwd (as build does)
    const other = run(config, '--out', path.join(dir, 'svg', 'other.svg'), '--png', path.join(dir, 'other.png'));
    assert.equal(other.status, 0, other.stderr);
    assert.equal(fs.readFileSync(path.join(dir, 'other.png')).subarray(1, 4).toString(), 'PNG');
    assert.match(fs.readFileSync(path.join(dir, 'svg', 'other.svg'), 'utf8'), /"source":"shot\.json"/);
    fs.writeFileSync(config, JSON.stringify({image: 'kitchen.png', alt: '台所', width: 480, height: 300}));
    const bad = run(config);
    assert.notEqual(bad.status, 0);
    assert.ok(bad.stderr.includes(config) && !bad.stderr.includes('.svg-diagram-annotate-'), bad.stderr);
    assert.equal(run('a.txt').status, 2);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
