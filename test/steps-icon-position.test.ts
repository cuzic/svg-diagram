// steps({iconPosition}) (ADR 0112): in a narrow box the icon goes above the title instead of taking the left column; 'auto' decides per row.
import test from 'node:test';
import assert from 'node:assert/strict';
import {closeMeasurer} from '../lib/dsl.ts';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {renderDeckFigure} from '../lib/deck-render-figure.ts';
import {boxIconAt, stepBadgeAt} from '../lib/box-step-geometry.ts';
import {INK_MID} from '../lib/badge.ts';
import {placeStepIcons} from '../lib/layout-row.ts';
import {renderPptxEdge} from '../lib/pptx-edge.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {checkDiagram, diagram, steps} from '../lib/dsl.ts';
import {ROLES, toneEnv} from '../lib/tokens.ts';
import {BOX_PAD_Y} from '../lib/layout-util.ts';
import type {Config} from '../lib/types/project.ts';
import type {BoxBand, LaidOutBox} from '../lib/types/text-bands.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
installResolveHook();
configureMeasure(cfg);
test.after(() => closeMeasurer());

const SIX = ['依頼を受け付ける', '下書きを作る', '内容を確かめる', '画面に公開する', '控えを保管する', '記録を閉じる'];
const ICONS = ['note', 'robot', 'gate', 'browser', 'folder', 'file'];
const spec = (titles: string[], width: number, extra: Record<string, unknown> = {}) =>
  ({version: 1, title: 't', width, parts: [{type: 'steps', items: titles.map((title, i) => ({title, icon: ICONS[i]})), ...extra}]});
const draw = async (titles: string[], width: number, extra: Record<string, unknown> = {}) => {
  const r = await renderDeckFigure(0, spec(titles, width, extra), undefined, cfg);
  assert.ok(r.ok, JSON.stringify(r));
  const row = r.result.laidOut.laidOut.find(b => b.type === 'row');
  assert.ok(row && 'children' in row);
  return {boxes: row.children as LaidOutBox[], findings: r.result.verdict.findings, ld: r.result.laidOut};
};
const rules = (findings: readonly {rule: string}[]) => findings.map(f => f.rule);

test('auto: six steps at 940px put every icon above its title, and no title reads as vertical text', async () => {
  const {boxes, findings} = await draw(SIX, 940);
  assert.equal(boxes.length, 6);
  for (const b of boxes) {
    assert.equal(b.iconAt, 'top');
    assert.equal(b.iconSize, 32);
    assert.ok(b.wrappedRuns[0]!.lines.length <= 2, b.wrappedRuns[0]!.lines.join('/'));
  }
  assert.ok(!rules(findings).includes('text-narrow-wrap'), rules(findings).join(', '));
  assert.ok(!rules(findings).includes('steps-icon-dropped'));
  for (const b of boxes) assert.equal((b as {stepIcon?: unknown}).stepIcon, undefined, 'the internal marker stays out of the laid-out box');
});

test("'left' keeps today's look, so the six titles break into 1-character pieces (the warning stays)", async () => {
  const {boxes, findings} = await draw(SIX, 940, {iconPosition: 'left'});
  for (const b of boxes) assert.equal(b.iconAt, undefined);
  assert.ok(rules(findings).includes('text-narrow-wrap'));
});

test('auto: four short steps keep the icon on the left, laid out exactly as with iconPosition left', async () => {
  const four = ['依頼', '下書き', '確認', '公開'];
  const auto = await draw(four, 940), left = await draw(four, 940, {iconPosition: 'left'});
  for (const b of auto.boxes) assert.equal(b.iconAt, undefined);
  assert.deepEqual(auto.boxes.map(b => [b.x, b.y, b.w, b.h, b.wrappedRuns[0]!.lines]), left.boxes.map(b => [b.x, b.y, b.w, b.h, b.wrappedRuns[0]!.lines]));
});

test("'top' puts the icons above the titles even where they would fit beside them; the icon is centred", async () => {
  const {boxes, ld} = await draw(['依頼', '下書き', '確認', '公開'], 940, {iconPosition: 'top'});
  for (const b of boxes) {
    assert.equal(b.iconAt, 'top');
    const at = boxIconAt(b, ld.day, toneEnv(undefined));
    assert.ok(Math.abs(at.x + at.size / 2 - (b.x + b.w / 2)) <= 1, `${at.x} in ${b.x}+${b.w}`);
  }
});

test('a box narrower than the icon drops it with steps-icon-dropped (auto and top); the title is drawn as in a box without an icon', async () => {
  const titles = ['受付', '確認', '判断', '実行', '報告', '保管'];
  for (const iconPosition of ['auto', 'top'] as const) {
    const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', width: 300, legend: false}).add(steps(titles.map((title, i) => ({title, icon: ICONS[i] as never})), {iconPosition, numbered: true})));
    const row = laidOut.laidOut.find(b => b.type === 'row');
    assert.ok(row && 'children' in row);
    for (const b of row.children as LaidOutBox[]) {
      assert.equal(b.icon, undefined);
      assert.equal(b.iconAt, undefined);
      assert.ok((b as {iconDropped?: string}).iconDropped);
      assert.equal(b.align, undefined, 'a dropped icon takes the centring of the top placement with it');
      assert.equal((b as {stepIcon?: unknown}).stepIcon, undefined);
    }
    assert.equal(rules(verdict.findings).filter(r => r === 'steps-icon-dropped').length, 6, iconPosition);
    assert.ok(verdict.warnings.some(w => w.startsWith('[steps-icon-dropped]') && w.includes("accept: {'steps-icon-dropped'")), 'the warning says how to accept it');
  }
});

test('numbered: with the icons on top, the badges go on a line of their own below the icon when a title would read as vertical text', async () => {
  const {boxes, findings, ld} = await draw(SIX, 940, {numbered: true});
  assert.ok(!rules(findings).includes('text-narrow-wrap'), rules(findings).join(', '));
  for (const b of boxes) {
    assert.equal(b.iconAt, 'top');
    assert.equal(b.stepAbove, true);
    const icon = boxIconAt(b, ld.day, toneEnv(undefined)), badge = stepBadgeAt(b, ld.roles);
    assert.ok(badge.cy - badge.r >= icon.y + icon.size, `badge ${badge.cy} under icon ${icon.y}+${icon.size}`);
    const ascent = b.y + (b.padY ?? BOX_PAD_Y) + b.wrappedRuns[0]!.lineYs[0]! - b.wrappedRuns[0]!.size * 0.8;
    assert.ok(ascent >= badge.cy + badge.r, `title top ${ascent} below the badge ${badge.cy + badge.r}`);
    // the number's ink centred on the circle, as beside a title (ADR 0118 D3)
    assert.ok(Math.abs(badge.baseline - badge.size * INK_MID - badge.cy) < 1e-9, `number ${badge.baseline} on circle ${badge.cy}`);
  }
});

test('auto: a row where some step has no icon keeps its icons on the left (no mix of placements)', async () => {
  const r = await renderDeckFigure(0, {version: 1, title: 't', width: 940, parts: [{type: 'steps', items: SIX.map((title, i) => i === 2 ? {title} : {title, icon: ICONS[i]})}]}, undefined, cfg);
  assert.ok(r.ok);
  const row = r.result.laidOut.laidOut.find(b => b.type === 'row');
  assert.ok(row && 'children' in row);
  for (const b of row.children as LaidOutBox[]) assert.equal(b.iconAt, undefined);
});

test('steps() checks iconPosition and only marks the boxes that have an icon', () => {
  assert.throws(() => steps([{title: 'a'}, {title: 'b'}], {iconPosition: 'below' as never}), /iconPosition must be 'auto', 'left' or 'top'/);
  const row = steps([{title: 'a', icon: 'note'}, {title: 'b'}], {iconPosition: 'top'});
  assert.equal((row.children[0] as BoxBand).iconAt, 'top');
  assert.equal((row.children[1] as BoxBand).iconAt, undefined);
  const left = steps([{title: 'a', icon: 'note'}, {title: 'b'}], {iconPosition: 'left'});
  assert.equal((left.children[0] as {stepIcon?: unknown}).stepIcon, undefined);
});

test('placeStepIcons: a row without steps icons comes back as it is; auto turns the whole row', () => {
  const ctx = {widthOf: (atom: string, size: number) => [...atom].length * size, roles: ROLES, wrap: 'char' as const};
  const plain = steps([{title: 'a'}, {title: 'b'}]).children;
  assert.equal(placeStepIcons(plain, [100, 100], ctx as never), plain);
  const mixed = steps([{title: '依頼を受け付ける', icon: 'note'}, {title: '短', icon: 'gate'}]).children;
  const out = placeStepIcons(mixed, [110, 400], ctx as never) as BoxBand[];
  assert.deepEqual(out.map(b => b.iconAt), ['top', 'top']);
  assert.deepEqual((placeStepIcons(mixed, [400, 400], ctx as never) as BoxBand[]).map(b => b.iconAt), [undefined, undefined]);
});

test('PPTX: the icons of a top row are drawn as shapes above the titles', async () => {
  const r = await renderPptxEdge(spec(SIX, 940) as never, realEngine(), {rasterize: () => new Uint8Array([1])});
  const xml = unzipEntry(Buffer.from(r.pptx!), 'ppt/slides/slide1.xml').toString();
  for (const name of ICONS) assert.ok(xml.includes(`name="icon ${name}`), name);
  // the titles are centred under the icons, as the svg draws them
  const boxes = xml.split('<p:sp>').filter(sp => sp.includes('name="box: '));
  assert.equal(boxes.length, 6);
  for (const sp of boxes) assert.match(sp, /<a:pPr algn="ctr"/);
});
