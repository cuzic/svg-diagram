// diagram({pad}) as the figure's outer margin (ADR 0121 D1 / U2): {x, y}, the 4px floor per side, the drawn bottom, the four-sided overflow
// check (after the nested <svg> fix), and the spec's pad.
import test from 'node:test';
import './helpers/strict-width.ts'; // a label the layout did not register for measuring throws instead of measuring 0 wide
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {box, checkDiagram, chevron, closeMeasurer, decisionLadder, diagram, renderDiagram, row} from '../lib/dsl.ts';
import {geometryChecks} from '../lib/geometry-checks.ts';
import {resolveFontFile} from '../lib/font-metrics.ts';
import {lintMessages} from '../lib/spec-result.ts';
import {validateSpec, specToDiagram} from '../lib/spec.ts';
import {renderSpec as renderSelective, validateSpec as validateSelective} from '../lib/spec-selective.ts';
import {flowchartPart} from '../lib/spec-parts/selective/flowchart.ts';

test.after(() => closeMeasurer());
const R = {name: 'x.svg', budget: 'cacheOnly' as const};
const skip = resolveFontFile('sans') ? false : 'no font file found';

/** Every stroked rect's ink (its stroke's outer half included) lies inside the figure. */
const inkInside = (svg: string): void => {
  const n = (tag: string, k: string) => Number(new RegExp(`\\s${k}="(-?[\\d.]+)"`).exec(tag)?.[1] ?? 0);
  const W = n(/<svg[^>]*>/.exec(svg)![0], 'width'), H = n(/<svg[^>]*>/.exec(svg)![0], 'height');
  const rects = svg.match(/<rect[^>]*stroke-width="[\d.]+"[^>]*>/g) ?? [];
  assert.ok(rects.length >= 2, 'the figure draws framed boxes');
  for (const r of rects) {
    const half = n(r, 'stroke-width') / 2, x = n(r, 'x'), y = n(r, 'y');
    assert.ok(x - half >= 0 && y - half >= 0 && x + n(r, 'width') + half <= W && y + n(r, 'height') + half <= H, `${r} is cut by the ${W}x${H} figure`);
  }
};
const LADDER = decisionLadder([{q: '貸出票は書いてある？', yes: '窓口で受け付ける'}, {q: '館内で読むだけ？', yes: '閲覧席へ案内する'}], '後日の来館をお願いする');

test('pad: 0 keeps every frame line whole: two boxes on a width off the 4px grid, and a ladder as the last band', async () => {
  for (const width of [941, 940]) {
    const two = await renderDiagram(diagram({theme: 'blue', title: 't', width, pad: 0}).add(row([box({title: '受付'}), box({title: '返却'})])), R);
    inkInside(two.svg);
  }
  const ladder = await renderDiagram(diagram({theme: 'blue', title: 't', width: 941, pad: 0}).add(box({title: '来館'}), LADDER), R);
  inkInside(ladder.svg);
  // on a canvas a box's height is off the grid and is drawn down to the next grid line: the figure reaches that far plus the margin
  const scaled = await renderDiagram(diagram({theme: 'blue', title: 't', pad: 0, canvas: {width: 1130, height: 720, minText: 26, fit: 'content'}}).add(row([box({title: '受付'}), box({title: '貸出'}), box({title: '返却'})])), R);
  inkInside(scaled.svg);
  const bottom = Math.max(...[...scaled.svg.matchAll(/<rect[^>]* y="([\d.]+)" width="[\d.]+" height="([\d.]+)"[^>]*stroke-width/g)].map(m => Number(m[1]) + Number(m[2])));
  assert.equal(scaled.height, bottom + 4, 'the bottom margin is the floor below the box as drawn, not 1px short of it');
  // on a canvas the floor is not scaled: 4px, while pad 20 grows with the text
  const canvas = await checkDiagram(diagram({theme: 'blue', title: 't', pad: {x: 0}, canvas: {width: 1130, height: 720, minText: 26, fit: 'content'}}).add(row([box({title: '受付'}), box({title: '返却'})])));
  const first = canvas.laidOut.laidOut[0]!;
  assert.equal(first.x, 4);
  assert.deepEqual([canvas.laidOut.padX, canvas.laidOut.padY], [4, Math.round(20 * canvas.laidOut.fontScale!)]);
});

test('pad {x, y}: x is the left and right margin, y the top and bottom; a side left out is 20', async () => {
  const at = async (pad: object | number) => (await checkDiagram(diagram({theme: 'blue', title: 't', pad: pad as never}).add(box({title: '受付'})))).laidOut;
  const both = await at({x: 8, y: 32});
  assert.deepEqual([both.laidOut[0]!.x, both.laidOut[0]!.y, both.laidOut[0]!.w], [8, 32, 940 - 16]);
  const xOnly = await at({x: 0});
  assert.deepEqual([xOnly.laidOut[0]!.x, xOnly.laidOut[0]!.y], [4, 20]);
  assert.deepEqual(JSON.stringify(await at(12)), JSON.stringify(await at({x: 12, y: 12})));
  assert.throws(() => diagram({theme: 'blue', pad: {x: 0, z: 1} as never}), /diagram\(\{pad\}\) must be a number \(all four sides\) or \{x, y\}/);
  assert.throws(() => diagram({theme: 'blue', pad: '0' as never}), /diagram\(\{pad\}\)/);
  await assert.rejects(() => checkDiagram(diagram({theme: 'blue', title: 't', pad: {x: -1}}).add(box({title: 'a'}))), /pad\.x/);
});

test("width: 'fit' keeps the floor on both sides: pad {x: 0} narrows to the drawn width plus 4px a side", async () => {
  const fit = (pad: number) => renderDiagram(diagram({theme: 'blue', title: 't', width: 'fit', pad: {x: pad}}).add(chevron([{label: '受付'}, {label: '内容の分類'}], {direction: 'vertical', first: 'chevron', width: 420})), R);
  const [zero, twenty] = [await fit(0), await fit(20)];
  assert.equal(twenty.width - zero.width, 32, 'the 20px margins against the 4px floor, both sides');
  assert.equal(geometryChecks(zero.svg)?.overflow ?? null, null);
});

test('a box tag on the first row: pad 0 runs it past the top (overflow names the side), pad {x: 0} keeps it inside', {skip}, async () => {
  const tagged = (pad: object | number) => diagram({theme: 'blue', title: 't', pad: pad as never}).add(row([box({title: '受付'}), box({title: '返却', tag: '新規'})]));
  const cut = geometryChecks((await renderDiagram(tagged(0), R)).svg)!.overflow;
  assert.ok(cut?.top !== undefined && cut.top > 2 && cut.left === undefined, JSON.stringify(cut));
  assert.match(lintMessages({contrast: [], overflow: cut, textOverlap: [], containerOverflow: [], covered: []}).errors[0]!, /^content runs past the canvas: \d+px past the top edge \(raise pad\.y; pad: \{x: 0\} keeps the top margin\)$/);
  assert.equal(geometryChecks((await renderDiagram(tagged({x: 0}), R)).svg)!.overflow, null);
});

test('overflow on all four sides, from the viewBox origin', {skip}, () => {
  const svg = (vb: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="${vb}">${body}</svg>`;
  assert.deepEqual(geometryChecks(svg('0 0 100 100', '<rect x="-10" y="-5" width="50" height="50" fill="#ccc"/>'))!.overflow, {dx: -60, dy: -55, left: 10, top: 5});
  assert.equal(geometryChecks(svg('0 0 100 100', '<rect x="-2" y="-2" width="50" height="50" fill="#ccc"/>'))!.overflow, null, 'the same 2px as the right and bottom');
  assert.equal(geometryChecks(svg('-50 -50 100 100', '<rect x="-50" y="-50" width="100" height="100" fill="#ccc"/>'))!.overflow, null);
  assert.deepEqual(geometryChecks(svg('-50 -50 100 100', '<rect x="0" y="0" width="80" height="10" fill="#ccc"/>'))!.overflow, {dx: 30, dy: -40});
});

test('a nested <svg> is read in its own viewBox at its x / y, and cut to its viewport (a chat avatar face)', {skip}, () => {
  const face = (attrs: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><svg x="36" y="120" width="40" height="40" viewBox="-36 -36 72 72" ${attrs}><path d="M-56 76c0 -34 20 -50 56 -50s56 16 56 50z" fill="#c33"/><circle cx="0" cy="0" r="30" fill="#fc9"/></svg></svg>`;
  assert.equal(geometryChecks(face('overflow="hidden"'))!.overflow, null);
  assert.equal(geometryChecks(face(''))!.overflow, null, 'overflow is hidden by default on a nested <svg>');
  // visible: the body (-56..56 local, scale 40/72) reaches past the viewport, still inside the figure
  assert.equal(geometryChecks(face('overflow="visible"'))!.overflow, null);
  const stretched = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><svg x="190" y="0" width="20" height="10" viewBox="0 0 10 10" preserveAspectRatio="none" overflow="visible"><rect x="0" y="0" width="10" height="10" fill="#ccc"/></svg></svg>`;
  assert.deepEqual(geometryChecks(stretched)!.overflow, {dx: 10, dy: -190}, 'preserveAspectRatio none scales x and y apart');
  // the style property wins over the attribute; an <svg> without a size is still moved to its x / y
  const big = (attrs: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><svg x="0" y="50" width="40" height="40" viewBox="-36 -36 72 72" ${attrs}><circle cx="0" cy="0" r="80" fill="#c33"/></svg></svg>`;
  assert.equal(geometryChecks(big('overflow="hidden" style="overflow: visible"'))!.overflow?.left, 24);
  assert.equal(geometryChecks(big('overflow="visible" style="overflow:hidden"'))!.overflow, null);
  assert.equal(geometryChecks(big('style="text-overflow: clip; overflow: visible"'))!.overflow?.left, 24, 'text-overflow is another property');
  assert.equal(geometryChecks('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><svg x="-50" y="0"><rect width="40" height="40" fill="#c33"/></svg></svg>')!.overflow?.left, 50);
  for (const name of ['chat-draft', 'chat-sheet', 'comic-cast']) {
    assert.equal(geometryChecks(fs.readFileSync(new URL(`../examples/out/${name}.svg`, import.meta.url), 'utf8'))!.overflow, null, name);
  }
});

test('the spec takes pad {x, y} (integers 0 to 40), not a number; the selective renderer passes it on', async () => {
  const spec = (pad: unknown) => ({version: 1, title: 't', pad, parts: [flowchartPart.example]});
  assert.deepEqual(validateSpec(spec({x: 0})), []);
  assert.deepEqual(validateSpec(spec({x: 0, y: 40})), []);
  for (const bad of [0, {x: 41}, {x: -1}, {x: 1.5}, {z: 1}]) assert.ok(validateSpec(spec(bad)).length > 0, JSON.stringify(bad));
  const d = specToDiagram(spec({x: 0, y: 8})) as unknown as {data?: {padX: number; padY: number}; padX?: number; padY?: number};
  const data = d.data ?? d;
  assert.deepEqual([data.padX, data.padY], [0, 8]);
  assert.ok(validateSelective(spec(3), {parts: [flowchartPart]}).length > 0);
  const measure = ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size});
  const r = await renderSelective(spec({x: 0, y: 8}), {parts: [flowchartPart], measure});
  const placed = r.laidOut.laidOut[0]!;
  assert.deepEqual([placed.y, r.laidOut.padX, r.laidOut.padY], [8, 4, 8]);
});
