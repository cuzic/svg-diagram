// harfbuzzTextEngine (ADR 0139): the edge entries' text engine measures and outlines as the Node path does, monospaced text included.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {harfbuzz, measureWithFonts, outlineFontFromFiles, resolveFontFile, textBox} from '../lib/font-metrics.ts';
import {harfbuzzTextEngine, scalePath, WIDE, type FontData} from '../lib/text-engine-hb.ts';
import {renderBrowserDiagramWithCore} from '../lib/legacy-core.ts';
import {planSlide, fontsOf} from '../lib/pptx/slide.ts';
import {specToDiagram} from '../lib/spec.ts';
import {closeMeasurer} from '../lib/dsl.ts';
import {renderPptxEdge} from '../lib/pptx-edge.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import type {FontFamily, MeasureRequest, Measured} from '../lib/types/core.ts';
import {JA_FONTS, PINNED_MONO, realEngine} from './helpers/text-engine.ts';
import {splitAtoms} from '../lib/measure.ts';
import {wrapAtoms} from '../lib/wrap.ts';

test.after(() => closeMeasurer());
const engine = realEngine();
// the engine answers synchronously
const measured = (e: typeof engine, r: Required<MeasureRequest>) => e.measure(r) as Measured;
const nodeH = (text: string, font: FontFamily, size: number, weight: number) => measureWithFonts(new Map([['k', {text, size, weight, font}]]), JA_FONTS).get('k')?.h;
const read = (family: FontFamily, weight: number): FontData => {
  const r = resolveFontFile(family, weight, JA_FONTS);
  assert.ok(r);
  const b = fs.readFileSync(r.file);
  return {data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, index: r.index};
};
const sansOnly = () => harfbuzzTextEngine(harfbuzz(), {sans: {regular: read('sans', 400), bold: read('sans', 700)}});

test('the pinned Liberation Mono: 14 characters at 14px are 117.6px, 0.6em each', {skip: !PINNED_MONO && 'SVG_DIAGRAM_MONO_FONTS is not set'}, () => {
  assert.ok(Math.abs(engine.textBox('acme --version', 'mono', 14, 400).w - 117.6) < 0.05);
  assert.ok(Math.abs(engine.textBox('acme --version', 'mono', 14, 700).w - 117.6) < 0.05);
});

test('widths are the Node path\'s, monospaced text with Japanese in it too (a borrowed character measured on its own: no kerning)', () => {
  // ログイン。 is kerned in Noto Sans JP when shaped as one run: the Node path measures each borrowed character on its own
  for (const text of ['acme --version', 'ログイン。', 'a -> b != c', 'ls −la ─┤', 'Ωмир…→', 'ｱｲｳ 漢字 ok']) {
    for (const family of ['mono', 'sans'] as const) for (const weight of [400, 600, 700]) for (const size of [9, 14, 21, 40]) {
      const got = engine.textBox(text, family, size, weight).w, want = textBox(text, family, size, weight, JA_FONTS).w;
      assert.ok(Math.abs(got - want) < 1e-9, `${text} ${family} ${weight} ${size}px: ${got} vs ${want}`);
      assert.equal(measured(engine, {text, size, weight, font: family}).w, got);
    }
  }
  assert.ok(engine.textBox('ログイン。', 'mono', 14, 400).w > engine.textBox('ログイン。', 'sans', 14, 400).w, 'kerned in sans, not in mono');
});

test('monospaced heights are the Node path\'s, ascent and descent each rounded (21px is one size where rounding their sum differs)', () => {
  for (const size of [14, 21, 25]) for (const weight of [400, 700]) {
    const want = textBox('ab', 'mono', size, weight, JA_FONTS), got = engine.textBox('ab', 'mono', size, weight);
    assert.deepEqual([got.ascent, got.descent], [want.ascent, want.descent], `${size}px`);
    assert.equal(measured(engine, {text: 'ab', size, weight, font: 'mono'}).h, nodeH('ab', 'mono', size, weight), `${size}px`);
  }
  if (PINNED_MONO) assert.equal(measured(engine, {text: 'ab', size: 21, weight: 400, font: 'mono'}).h, 23); // the rounded sum is 24
});

test('without a monospaced font, monospaced text is measured and drawn as sans, and sans keeps its rounding of the sum', () => {
  const e = sansOnly();
  for (const text of ['acme --version', 'ログイン。']) {
    assert.deepEqual(e.textBox(text, 'mono', 15, 400), e.textBox(text, 'sans', 15, 400));
    assert.deepEqual(measured(e, {text, size: 15, weight: 400, font: 'mono'}), measured(e, {text, size: 15, weight: 400, font: 'sans'}));
    assert.deepEqual(e.font.shape(text, 'mono', 700), e.font.shape(text, 'sans', 700));
  }
  // Noto Sans JP at 15px: the sum rounded once (1.448em × 15 = 21.72 → 22), the Node path rounds each (17 + 4 = 21): kept as it was
  assert.equal(measured(e, {text: 'a', size: 15, weight: 400, font: 'sans'}).h, 22);
  assert.equal(measured(engine, {text: 'a', size: 15, weight: 400, font: 'sans'}).h, 22);
  const box = engine.textBox('a', 'sans', 15, 400);
  assert.ok(!Number.isInteger(box.ascent) && !Number.isInteger(box.descent), 'sans ascent and descent are not rounded');
});

test('covers: sans only what sans has; monospaced what either has (Ą U+0104 is in Liberation Mono, not in Noto Sans JP)', () => {
  const cp = 0x0104;
  assert.equal(engine.font.covers(cp, 'sans', 400), false);
  assert.equal(engine.font.covers(cp, 'mono', 400), true);
  assert.equal(engine.font.covers(cp, 'mono', 700), true);
  assert.equal(engine.font.covers(0x3042, 'mono', 400), true, 'あ is borrowed from sans');
  assert.equal(engine.font.covers(0xac00, 'mono', 400), false, 'Hangul is in neither');
  assert.equal(sansOnly().font.covers(cp, 'mono', 400), false);
});

test('monospaced runs are shaped without ligatures: -- and -> stay two glyphs, and the features reach the caller\'s shape()', () => {
  const hb = harfbuzz(), seen: unknown[] = [];
  const spy = {...hb, shape: (font: never, buf: never, features?: unknown[]) => { seen.push(features); hb.shape(font, buf, features as never); }};
  const e = harfbuzzTextEngine(spy, {sans: {regular: read('sans', 400), bold: read('sans', 700)}, mono: {regular: read('mono', 400), bold: read('mono', 700)}});
  assert.equal(e.font.shape('--', 'mono', 400).glyphs.length, 2);
  assert.equal(e.font.shape('->', 'mono', 400).glyphs.length, 2);
  e.textBox('a->b', 'mono', 14, 400);
  e.textBox('a->b', 'sans', 14, 400);
  assert.deepEqual(seen.map(f => Array.isArray(f) ? f.length : f), [3, 3, 3, undefined]);
});

test('a borrowed glyph is the sans one, scaled to the monospaced font\'s units, and shaped as the Node path\'s outlines', () => {
  for (const [text, weight] of [['aあ。b', 400], ['設定 --dry-run', 700]] as const) {
    // both paths number a borrowed font by the same fixed table (ADR 0140 D2a: sans is slot 1), so the ids are the same too
    const node = outlineFontFromFiles(JA_FONTS), got = engine.font.shape(text, 'mono', weight), want = node.shape(text, 'mono', weight);
    assert.deepEqual(got, want, text);
    got.glyphs.forEach((g, i) => assert.equal(engine.font.path(g.id, 'mono', weight), node.path(want.glyphs[i]?.id ?? -1, 'mono', weight), `${text}: glyph ${i}`));
  }
  const [a, ja] = engine.font.shape('aあ', 'mono', 400).glyphs;
  assert.ok(a && ja && a.id < 0x10000 && ja.id >= 0x10000);
  const sans = engine.font.shape('あ', 'sans', 400);
  const k = engine.font.shape('a', 'mono', 400).upem / sans.upem;
  assert.equal(ja.xAdvance, (sans.glyphs[0]?.xAdvance ?? 0) * k);
  assert.equal(engine.font.path(ja.id, 'mono', 400), scalePath(engine.font.path(ja.id % 0x10000, 'sans', 400), k));
});

test('pptx/edge: a table with {code} and a monospaced column, and a terminal, are laid out in the Node path\'s boxes', async () => {
  const nodeMeasure = (r: Required<MeasureRequest>) => {
    const m = measureWithFonts(new Map([['k', r]]), JA_FONTS).get('k');
    assert.ok(m);
    return m;
  };
  const spec = {version: 1, title: '例', parts: [
    {type: 'table', columns: [{label: 'すること'}, {label: 'コマンド', mono: true}, {label: '目安'}],
      rows: [['版を見る', {text: 'acme --version', mono: true}, {text: [{code: 'acme 2.1.0'}, ' が出る']}], ['ログイン', 'acme login --user 管理者', 'ok']]},
    {type: 'terminal', shell: 'bash', lines: [{cmd: 'acme deploy --env staging'}, {out: 'deployed: v2.1.0 -> staging'}]},
  ]};
  const plan = async (measure: (r: Required<MeasureRequest>) => {w: number; h: number}) =>
    planSlide((await renderBrowserDiagramWithCore(specToDiagram(spec), {measure})).laidOut, fontsOf(undefined)).xml;
  // the entry itself (guardedEngine, the pictures outlined with textBox), its slide against the Node path's plan of the same layout
  const r = await renderPptxEdge(spec, engine, {rasterize: () => new Uint8Array([0x89, 0x50, 0x4e, 0x47])});
  assert.deepEqual(r.issues, []);
  const edge = unzipEntry(Buffer.from(r.pptx as Uint8Array), 'ppt/slides/slide1.xml').toString(), node = await plan(nodeMeasure);
  assert.match(edge, /acme --version/);
  assert.equal(edge, node);
  assert.notEqual(await plan(measured.bind(null, sansOnly())), node, 'measured in sans, the boxes differ');
});

test('WIDE is the Node path\'s range of wide characters (a character no font has is 1em in it, 0.5em outside)', () => {
  assert.deepEqual(['\u3042', '\uF900', '\uFAFF', '\u{20000}'].map(c => WIDE.test(c)), [true, true, true, true]);
  assert.deepEqual(['a', '\uD7A4', '\uE000', '\uFB00'].map(c => WIDE.test(c)), [false, false, false, false]);
});

test('edge: the wrap measured by this engine keeps kinsoku too: no line ends with 「（」 before white space (#655)', () => {
  const atomWidth = (a: string) => engine.textBox(a, 'sans', 14, 400).w;
  for (const text of ['}_[（ あ漢', 'a。（ 「 api']) {
    const atoms = splitAtoms(text), all = atoms.reduce((w, a) => w + atomWidth(a), 0);
    for (const maxWidth of [all - 1, all * 0.7, all * 0.5]) {
      const lines = wrapAtoms(atoms, {maxWidth, atomWidth, mode: 'char'});
      lines.slice(0, -1).forEach(l => assert.ok(!/[「（]$/.test(l) || /^[「（\s]+$/.test(l), `${text} at ${maxWidth}: ${JSON.stringify(lines)}`));
    }
  }
});
