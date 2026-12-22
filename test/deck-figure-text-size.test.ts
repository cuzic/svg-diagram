// ADR 0085 D1 (U1): a deck figure whose smallest text comes to under 14 px on the slide is a warning, whatever the slide's own text is,
// and the advice depends on what makes the text small. renderDeck (serve / site) and the edge writer (pptx-deck) say the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {renderDeckPptxEdgeWith} from '../lib/pptx-deck-edge-core.ts';
import {planFigureEdge} from '../lib/pptx-edge.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {slideIssues, type PlannedSlide} from '../lib/pptx/deck.ts';
import {figurePartTypes, MIN_FIGURE_TEXT_PX, smallTextWarning} from '../lib/deck-layout.ts';
import {closeMeasurer} from '../lib/dsl.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
installResolveHook();
configureMeasure(cfg);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-text-size-'));
test.after(async () => { fs.rmSync(tmp, {recursive: true, force: true}); await closeMeasurer(); });

const named = (...names: string[]) => names.map(label => ({label}));
const parts: Record<string, object> = {
  // a circle part that does not draw larger labels (ADR 0085 D2 leaves out concentric with sectors), so it stays small
  circle: {type: 'concentric', order: 'inner-first', labels: 'inside', centre: '利用者', rings: named('チーム', '顧客', '社会'), sectors: named('人', 'もの')},
  // long labels: the larger size does not fit the circles, so a cycle keeps the usual size (ADR 0085 D2) and, scaled down, still warns
  longCycle: {type: 'cycle', steps: named('Procurement planning', 'Manufacturing operations', 'Quality assurance', 'Distribution review'), centre: 'Loop'},
  versus: {type: 'versus', left: {title: '前', tone: 'muted', items: [1, 2, 3, 4, 5].map(i => ({title: `紙で申請する${i}`, body: '承認まで三日かかる'}))}, right: {title: '後', tone: 'accent', items: [1, 2, 3, 4, 5].map(i => ({title: `画面で申請する${i}`, body: '当日中に承認される'}))}},
  mindmap: {type: 'mindmap', root: {label: '在庫', children: [{label: '目的', children: [{label: '時間を半分に'}]}, {label: '機能', children: [{label: '読み取り'}]}]}},
  chevron: {type: 'chevron', steps: ['計画', '設計', '実装', '検証'].map(label => ({label, sub: '要件を確認'})), current: 2},
  table: {type: 'table', rowHeader: true, columns: [{label: '項目'}, {label: '甲'}, {label: '乙'}], rows: [['月額', '980', '9,800'], ['人数', '1', '10']]},
};
const figure = (part: object) => ({version: 1, title: 'f', showTitle: false, parts: [part]});
const crowded = {lead: '本文のリード文です。'};

async function warningsOf(name: string, extra: object = crowded): Promise<string[]> {
  const file = path.join(tmp, `${name}-${Object.keys(extra).length}.json`);
  fs.writeFileSync(file, JSON.stringify({slides: [{title: '見出し', ...extra, figure: figure(parts[name]!)}]}));
  const r = loadDeck(file);
  assert.ok(r.ok);
  const out = await renderDeck(r.loaded, cfg);
  assert.deepEqual(out.errors, []);
  return out.warnings;
}

test('renderDeck: a circle part and a long versus come to under 14 px on a slide, and warn (they did not before)', async () => {
  for (const name of ['circle', 'versus']) {
    const w = await warningsOf(name);
    assert.equal(w.length, 1, `${name}: ${JSON.stringify(w)}`);
    assert.match(w[0]!, /^slides\[0\]\.figure: figure text is ~1[0-3]\.\d+px on the slide \(under 14px/, name);
  }
});

test('renderDeck: the control parts (mindmap, chevron, table) do not warn', async () => {
  for (const name of ['mindmap', 'chevron', 'table']) assert.deepEqual(await warningsOf(name), [], name);
});

test('renderDeck: a slide with no lead and no callout is checked too (the threshold is not relative to the slide text)', async () => {
  const w = await warningsOf('circle', {source: '出典の注記。'.repeat(25)});
  assert.equal(w.length, 1, JSON.stringify(w));
  assert.match(w[0]!, /^slides\[0\]\.figure: figure text is ~/);
});

test('renderDeck: the advice follows the cause (circles: more height; stacked rows: cut items)', async () => {
  assert.match((await warningsOf('circle'))[0]!, /give the figure more height \(fewer callouts, or put it in a column beside the text\)$/);
  // a cycle whose larger labels do not fit is refused growth (ADR 0085 D2) and, scaled down on a slide with a callout, warns as a circle part
  const refused = await warningsOf('longCycle', {lead: '本文のリード文です。', callouts: [{label: '要点', text: '各段階の終わりに確認を入れる。'}]});
  assert.equal(refused.length, 1, JSON.stringify(refused));
  assert.match(refused[0]!, /figure text is ~12\.\d+px on the slide.*give the figure more height \(fewer callouts, or put it in a column beside the text\)$/);
  assert.match((await warningsOf('versus'))[0]!, /cut items, or split the figure over two slides$/);
});

test('the edge writer (pptx-deck) warns the same way, with the same advice', async () => {
  const real = {validate: (i: unknown) => validateDeck(i), plan: (spec: unknown, engine: Parameters<typeof planFigureEdge>[1], width?: number) => planFigureEdge(spec, engine, {}, width)};
  const r = await renderDeckPptxEdgeWith({slides: [{title: '見出し', ...crowded, figure: figure(parts['circle']!)}]}, realEngine(), {rasterize: () => new Uint8Array([0])}, real);
  assert.deepEqual(r.issues, []);
  const w = r.warnings.filter(x => x.path === 'slides[0].figure');
  assert.equal(w.length, 1, JSON.stringify(r.warnings));
  assert.match(w[0]!.message, /^figure text is ~1[0-3]\.\d+px on the slide \(under 14px.*give the figure more height/);
  const c = await renderDeckPptxEdgeWith({slides: [{title: '見出し', ...crowded, figure: figure(parts['table']!)}]}, realEngine(), {rasterize: () => new Uint8Array([0])}, real);
  assert.deepEqual(c.warnings, []);
});

test('smallTextWarning: 14 px is the line (10.5 pt); the 9 pt message is unchanged and comes first', () => {
  assert.equal(MIN_FIGURE_TEXT_PX, 14);
  assert.equal(smallTextWarning({scale: 1, minTextPt: 10.5}), null);
  assert.equal(smallTextWarning({scale: 1.2, minTextPt: 12}), null);
  assert.match(smallTextWarning({scale: 0.9, minTextPt: 10.4, parts: ['venn']}) ?? '', /^figure text is ~13\.9px on the slide \(under 14px, the figure's text size at scale 1\), scaled to 90% to fit the slide; to reach 14px it has to be drawn 1% larger \(the figure about 1% narrower or shorter, whichever limits it, or 1% more room for it\): give the figure more height/);
  assert.equal(smallTextWarning({scale: 0.6, minTextPt: 8, sourceLines: 0}), 'scaled to 60% to fit the slide, its smallest text is 8.0pt (under 9pt); to reach 9pt it has to be drawn 13% larger (the figure about 12% narrower or shorter, whichever limits it, or 13% more room for it): split the figure, or move text off the slide');
  assert.equal(smallTextWarning({scale: null, minTextPt: 8}), null);
  assert.equal(smallTextWarning({scale: 1, minTextPt: null}), null);
});

test('smallTextWarning: advice for circles, for rows, for both, and for a figure with no part types', () => {
  const at = (parts: string[]) => smallTextWarning({scale: 0.9, minTextPt: 9.5, parts}) ?? '';
  assert.match(at(['cycle', 'venn']), /: give the figure more height \(fewer callouts, or put it in a column beside the text\)$/);
  assert.match(at(['sequence']), /: cut items, or split the figure over two slides$/);
  assert.match(at(['concentric', 'tree']), /more height .*; for the other parts, cut items/);
  assert.match(at([]), /: give the figure more room, cut items, or split it over two slides$/);
});

test('figurePartTypes: the part types of a spec; nothing for a file name or a malformed value', () => {
  assert.deepEqual(figurePartTypes({parts: [{type: 'venn'}, {type: 'table'}, {nope: 1}, null]}), ['venn', 'table']);
  assert.deepEqual(figurePartTypes('fig.diagram.ts'), []);
  assert.deepEqual(figurePartTypes({parts: 3}), []);
  assert.deepEqual(figurePartTypes(undefined), []);
});

// ---- the columns: each column's figure gets the advice for its own parts (and a figure already in a column is not told to go to one) ----
const columnsSlide = {title: '見出し', lead: 'リード', columns: [{figure: figure(parts['versus']!), width: 2}, {figure: {version: 1, title: 'f', showTitle: false, parts: [parts['longCycle']!, {type: 'table', columns: [{label: '項目'}, {label: '値'}], rows: [['甲', '1']]}]}, width: 1}]};
const STACKED = /^figure text is ~1[0-3]\.\d+px on the slide \(under 14px, the figure's text size at scale 1\), scaled to \d+% to fit the slide, in 「[^」]+」; to reach 14px it has to be drawn \d+% larger \(the figure about \d+% narrower or shorter, whichever limits it, or \d+% more room for it\): cut items, or split the figure over two slides$/;

test('renderDeck: two figure columns each get the advice for their own parts, without "put it in a column"', async () => {
  const file = path.join(tmp, 'cols.json');
  fs.writeFileSync(file, JSON.stringify({slides: [columnsSlide]}));
  const r = loadDeck(file);
  assert.ok(r.ok);
  const out = await renderDeck(r.loaded, cfg);
  assert.deepEqual(out.errors, []);
  const at = (p: string) => out.warnings.filter(x => x.startsWith(`${p}: `)).map(x => x.slice(p.length + 2));
  assert.equal(at('slides[0].columns[0].figure').length, 1, JSON.stringify(out.warnings));
  assert.match(at('slides[0].columns[0].figure')[0]!, STACKED);
  // column 1 (a cycle of long Latin names and a table) fits its column at full size since ADR 0120 D1 breaks the names in the circles: no warning (its advice is the slideIssues test)
  assert.deepEqual(at('slides[0].columns[1].figure'), [], JSON.stringify(out.warnings));
});

test('the edge writer: two figure columns each get the advice for their own parts', async () => {
  const real = {validate: (i: unknown) => validateDeck(i), plan: (spec: unknown, engine: Parameters<typeof planFigureEdge>[1], width?: number) => planFigureEdge(spec, engine, {}, width)};
  const r = await renderDeckPptxEdgeWith({slides: [columnsSlide]}, realEngine(), {rasterize: () => new Uint8Array([0])}, real);
  assert.deepEqual(r.issues, []);
  const at = (p: string) => r.warnings.filter(x => x.path === p).map(x => x.message);
  assert.equal(at('slides[0].columns[0].figure').length, 1, JSON.stringify(r.warnings));
  assert.match(at('slides[0].columns[0].figure')[0]!, STACKED);
  // column 1 (a cycle of long Latin names and a table) fits its column at full size since ADR 0120 D1 breaks the names in the circles: no warning (its advice is the slideIssues test)
  assert.deepEqual(at('slides[0].columns[1].figure'), [], JSON.stringify(r.warnings));
});

test('slideIssues: a column is given its own part types; a figure in a column is not told to go to one', () => {
  const small: PlannedSlide = {xml: '', notes: '', pictures: [], scale: 0.9, minTextPt: 9.5, noRoom: false, name: '', columns: [{scale: 0.9, minTextPt: 9.5, noRoom: false}, {scale: 0.9, minTextPt: 9.5, noRoom: false}]};
  const r = slideIssues(small, 3, true, ['figure', 'figure'], {columns: [['versus'], ['venn']]});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings.map(w => w.path), ['slides[3].columns[0].figure', 'slides[3].columns[1].figure']);
  assert.match(r.warnings[0]!.message, /: cut items, or split the figure over two slides$/);
  assert.match(r.warnings[1]!.message, /: give the figure more height \(fewer callouts\)$/);
  const mixed = slideIssues(small, 3, true, ['figure', 'figure'], {columns: [['versus'], ['cycle', 'table']]});
  assert.match(mixed.warnings[1]!.message, /: give the figure more height \(fewer callouts\); for the other parts, cut items, or split the figure over two slides$/);
  const whole = slideIssues({...small, columns: []}, 0, true, [], {figure: ['venn']});
  assert.match(whole.warnings[0]!.message, /: give the figure more height \(fewer callouts, or put it in a column beside the text\)$/);
});

// ---- the pptx-deck CLI calls slideIssues itself (it does not go through the edge core) ----
const ROOT = path.resolve(import.meta.dirname, '..');
function cli(name: string, slides: unknown[]): {status: number | null; stderr: string} {
  const file = path.join(tmp, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify({slides}));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), file, '--out', path.join(tmp, `${name}.pptx`)], {encoding: 'utf8', cwd: ROOT});
  return {status: r.status, stderr: r.stderr};
}

test('pptx-deck CLI: a small circle figure and a small stacked figure warn on stderr, each with its own advice', () => {
  const circle = cli('cli-venn', [{title: '見出し', ...crowded, figure: figure(parts['circle']!)}]);
  assert.equal(circle.status, 0, circle.stderr);
  assert.match(circle.stderr, /⚠ slides\[0\]\.figure: figure text is ~1[0-3]\.\d+px on the slide \(under 14px, the figure's text size at scale 1\).*: give the figure more height \(fewer callouts, or put it in a column beside the text\)/);
  const rows = cli('cli-versus', [{title: '見出し', ...crowded, figure: figure(parts['versus']!)}]);
  assert.equal(rows.status, 0, rows.stderr);
  assert.match(rows.stderr, /⚠ slides\[0\]\.figure: figure text is ~1[0-3]\.\d+px on the slide.*: cut items, or split the figure over two slides/);
  const control = cli('cli-table', [{title: '見出し', ...crowded, figure: figure(parts['table']!)}]);
  assert.equal(control.status, 0, control.stderr);
  assert.ok(!/figure text is/.test(control.stderr), control.stderr);
});

test('pptx-deck CLI: figure columns get the advice for their own parts', () => {
  const r = cli('cli-cols', [columnsSlide]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /⚠ slides\[0\]\.columns\[0\]\.figure: figure text is .*: cut items, or split the figure over two slides\n/);
  assert.doesNotMatch(r.stderr, /slides\[0\]\.columns\[1\]\.figure: figure text/); // fits its column since ADR 0120 D1
});

test('minTextRun names the first run of the smallest size (escaped text read back); howMuch says how much larger the figure has to be drawn (ADR 0102)', async () => {
  const {minTextRun} = await import('../lib/pptx/deck.ts');
  const {howMuch} = await import('../lib/deck-layout.ts');
  const r = (sz: number, t: string) => `<a:r><a:rPr lang="ja-JP" sz="${sz}" b="0"><a:solidFill/></a:rPr><a:t>${t}</a:t></a:r>`;
  assert.deepEqual(minTextRun(r(1200, '大') + r(800, 'A &amp; B') + r(800, '後') + r(700, ' ')), {pt: 8, text: 'A & B'}, 'a blank run is not named');
  assert.equal(minTextRun('<a:p/>'), null);
  assert.equal(howMuch(8, 9, 'pt'), 'to reach 9pt it has to be drawn 13% larger (the figure about 12% narrower or shorter, whichever limits it, or 13% more room for it)');
  // floating point: (1 - 8.1 / 9) * 100 is 10.000000000000009, which is 10 %
  assert.match(howMuch(8.1, 9, 'pt'), / 12% larger \(the figure about 10% narrower/);
  const {smallTextWarning} = await import('../lib/deck-layout.ts');
  assert.match(smallTextWarning({scale: 0.6, minTextPt: 7, column: true, same: true}) ?? '', /columnScale "same": every column's figure is drawn at the scale of the one with the least room/);
  assert.doesNotMatch(smallTextWarning({scale: 0.6, minTextPt: 7, column: true}) ?? '', /columnScale/);
  assert.match(howMuch(12, 14, 'px'), /drawn 17% larger \(the figure about 15% narrower/);
  assert.match(smallTextWarning({scale: 0.8, minTextPt: 6, minText: 'あ'.repeat(40)}) ?? '', /in 「あ{29}…」/, 'a long text is clipped');
});
