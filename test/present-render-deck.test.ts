// ADR 0056 D5: a save redraws only the slides it changed. renderDeck keeps the drawn slides by their input (all but the notes), the
// project's settings and the fonts; a .ts figure is always drawn again (what it imports is not in the key).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeck, type SlideCache} from '../lib/present/render-deck.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
installResolveHook();
configureMeasure(cfg);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-deck-'));
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));
const figure = (label: string) => ({version: 1, title: '流れ', parts: [{type: 'flowchart', nodes: [{id: 'a', label}, {id: 'b', label: '出口'}], edges: [{from: 'a', to: 'b'}]}]});
const write = (slides: unknown[]) => { const f = path.join(dir, 'deck.json'); fs.writeFileSync(f, JSON.stringify({slides})); const r = loadDeck(f); assert.ok(r.ok); return r.loaded; };

test('a slide drawn before comes from the cache; a changed one, or a changed setting, is drawn again; the notes need no drawing', async () => {
  const cache: SlideCache = new Map();
  const first = await renderDeck(write([{title: 'A', figure: figure('入口')}, {title: 'B', notes: 'メモ'}]), cfg, {cache, fontStamp: 'f1'});
  assert.deepEqual(first.errors, []);
  assert.equal(cache.size, 2);
  const same = await renderDeck(write([{title: 'A', figure: figure('入口')}, {title: 'B', notes: '直したメモ'}]), cfg, {cache, fontStamp: 'f1'});
  assert.deepEqual(same.slides.map(s => s?.hash), first.slides.map(s => s?.hash));
  assert.equal(same.slides[1]?.notes, '直したメモ', 'the notes are the deck\'s now, not the cached ones');
  const edited = await renderDeck(write([{title: 'A', figure: figure('入り口')}, {title: 'B'}]), cfg, {cache, fontStamp: 'f1'});
  assert.notEqual(edited.slides[0]?.hash, first.slides[0]?.hash, 'the figure changed');
  assert.equal(edited.slides[1]?.hash, first.slides[1]?.hash);
  assert.equal(cache.size, 2, 'only this deck\'s slides are kept');
  // the cache is keyed by the settings and fonts too: the same input under another font stamp is a new entry
  await renderDeck(write([{title: 'A', figure: figure('入り口')}, {title: 'B'}]), cfg, {cache, fontStamp: 'f2'});
  assert.equal(cache.size, 2);
  assert.ok([...cache.keys()].every(k => !first.slides.some(s => s?.hash === k)));
});

test('a .ts figure is never taken from the cache', async () => {
  fs.writeFileSync(path.join(dir, 'fig.ts'), `import {diagram, box} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: 'ts'}).add(box({id: 'a', title: 'ソース'}));\n`);
  const cache: SlideCache = new Map();
  await renderDeck(write([{title: 'T', figure: 'fig.ts'}, {title: 'U'}]), cfg, {cache});
  assert.equal(cache.size, 1, 'only the slide without a .ts figure');
});

test('ADR 0140 D3: the slides are drawn one at a time, back to the event loop after each (resvg\'s native memory is freed only there)', async () => {
  const deck = write(Array.from({length: 6}, (_, i) => ({title: `S${i}`, figure: figure(`入口${i}`)})));
  let ticks = 0, on = true;
  const tick = () => { if (on) { ticks++; setImmediate(tick); } };
  setImmediate(tick);
  const r = await renderDeck(deck, cfg);
  on = false;
  assert.deepEqual(r.errors, []);
  assert.ok(ticks >= 18, `the event loop ran ${ticks} times while 6 slides were drawn (once a slide in each of the 3 drawing steps)`);
});

test('ADR 0140 D2b: a slide is the same bytes in the whole deck, alone, and after another slide', async () => {
  const terminal = {version: 1, title: '入れる', parts: [{type: 'terminal', shell: 'powershell', title: '入れる', lines: [{comment: '入れて、版を確かめる'}, {cmd: 'acme --version', n: true, note: '入っているか'}, {out: 'acme 2.1.0', ok: true}]}]};
  const url = 'https://example.com/very/long/path/to/the/configuration/file';
  const slides = [
    {title: '等幅の中の日本語', figure: terminal},
    {title: '絵文字 🚀 と ✅', lead: '日本語の文と `--dry-run`'},
    {title: '長い一覧', columns: [{list: Array.from({length: 12}, (_, k) => `項目 ${k + 1} の説明を少し長めに書く`)}, {text: '右の段'}]},
    {title: '狭い段で折り返す', columns: [{text: `設定は ${url} を開く`, width: 1}, {text: '右の段', width: 3}]},
  ];
  // outlines the fonts in another order (monospaced first), and asks for the pieces the narrow column breaks the address into
  const before = {lead: url.split(/(?<=\/)/).join(' '), figure: terminal};
  const whole = await renderDeck(write([...slides, before]), cfg);
  assert.deepEqual(whole.errors, []);
  for (const [i, s] of slides.entries()) {
    const alone = await renderDeck(write([s]), cfg), after = await renderDeck(write([before, s]), cfg);
    assert.equal(alone.slides[0]?.svg, whole.slides[i]?.svg, `${s.title}: alone`);
    assert.equal(after.slides[1]?.svg, whole.slides[i]?.svg, `${s.title}: after another slide`);
  }
});
