// ADR 0089 U2: events and gateways (`kind`) in a swimlane with explicit columns. D1 throws, D4 sides, D3/D5 placement, D6 wording, D7 spotlight / focus / PPTX / description.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {box, checkDiagram, closeMeasurer, connect, diagram, em, renderDiagram, row, spacer, swimlane} from '../lib/dsl.ts';
import {describeSwimlane} from '../lib/diagram-description.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {locationsMap} from '../lib/locations-map.ts';
import {captureSourceLocations} from '../lib/source-ref.ts';
import type {LaidOutConnect} from '../lib/types/containers.ts';
import type {LaidOutBpmn} from '../lib/types/diagrams.ts';
import type {LaidOutSwimlane, SwimlaneOpts} from '../lib/types/sequence-table-swimlane.ts';
import type {SwimlaneStepIn as SwimlaneStep} from '../lib/strict.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {geometryChecks} from '../lib/geometry-checks.ts';
import {PALETTE} from '../lib/tokens.ts';

test.after(() => closeMeasurer());

// swimlane() with the steps and flows typed loosely: the tests write ids and sides on purpose that the strict types would refuse
const sw = (steps: unknown[], opts: SwimlaneOpts = {}) => swimlane(LANES, steps as never, opts as never);

// generic example wording (public repo)
const LANES = [{id: 'cust', label: 'Customer'}, {id: 'shop', label: 'Shop'}, {id: 'ware', label: 'Warehouse'}];
const STEPS: SwimlaneStep[] = [
  {id: 's', lane: 'cust', kind: 'start', title: 'Order'},
  {id: 'chk', lane: 'shop', title: 'Check stock'},
  {id: 'g', lane: 'shop', kind: 'xor', title: 'In stock'},
  {id: 'ship', lane: 'ware', title: 'Ship', body: 'Print a label'},
  {id: 'sorry', lane: 'shop', title: 'Tell the customer', col: 4},
  {id: 'e', lane: 'cust', kind: 'end', title: 'Received', col: 5},
];
const FLOWS = [{from: 's', to: 'chk'}, {from: 'chk', to: 'g'}, {from: 'g', to: 'ship', label: 'yes'}, {from: 'g', to: 'sorry', label: 'no'}, {from: 'ship', to: 'e'}, {from: 'sorry', to: 'e'}];
const fig = (steps: SwimlaneStep[] = STEPS, opts: SwimlaneOpts = {flows: FLOWS}, d: Parameters<typeof diagram>[0] = {theme: 'blue'}) => diagram(d).add(swimlane(LANES, steps, opts));
const marks = (laidOut: Awaited<ReturnType<typeof checkDiagram>>['laidOut']) => laidOut.laidOut.filter((b): b is LaidOutBpmn => b.type === 'bpmn');
const markOf = (laidOut: Awaited<ReturnType<typeof checkDiagram>>['laidOut'], id: string) => marks(laidOut).find(b => b.anchors[0]?.id === id)!;
const conn = (laidOut: Awaited<ReturnType<typeof checkDiagram>>['laidOut'], from: string, to: string) => laidOut.connects.find((c): c is LaidOutConnect => c.fromLabel.split('@')[0] === from && c.toLabel.split('@')[0] === to)!;
const textOf = (b: LaidOutBpmn) => b.texts.map(t => ({text: t.text, x: t.x, y: t.y, anchor: t.anchor}));

// ---- D1: the keys, the id, the flows
test('D1: an event / gateway takes id, lane, kind, title, col, row, tone, reveal, until, by only', () => {
  const ok = (extra: object) => () => swimlane(LANES, [{id: 'g', lane: 'cust', kind: 'xor', ...extra} as SwimlaneStep]);
  assert.doesNotThrow(ok({title: 'T', col: 2, row: 0, tone: 'accent', reveal: 1, until: 3}));
  for (const [key, value] of [['body', 'b'], ['span', 2], ['icon', 'monitor'], ['tag', 'x'], ['note', 'n'], ['size', 12], ['padX', 4], ['dashed', true], ['stamp', 's']] as const) {
    assert.throws(ok({[key]: value}), new RegExp(`step "g" is a xor event/gateway; it takes id, lane, kind, title, col, row, tone, reveal, until, by only \\(not ${key}\\)`), key);
  }
  assert.throws(() => swimlane(LANES, [{lane: 'cust', kind: 'start'} as SwimlaneStep]), /step "" needs an id \(a start event\/gateway\)/);
  assert.throws(ok({title: ['T', em.accent('U')]}), /title must be a plain string on an event\/gateway/);
  assert.throws(ok({tone: 'nope'}), /has tone nope/);
  assert.throws(() => swimlane(LANES, [{id: 'g', lane: 'nope', kind: 'xor'}]), /step "g" uses unknown lane "nope"/);
  assert.throws(() => swimlane(LANES, [{id: 'g', lane: 'cust', kind: 'fork' as never}]), /has kind fork \(use task \| start \| end \| xor \| and \| or\)/);
  // a title is optional on a mark; a task still takes its box fields
  assert.doesNotThrow(() => swimlane(LANES, [{id: 'g', lane: 'cust', kind: 'and'}, {id: 'a', lane: 'cust', title: 'A', body: 'b', span: 2, icon: 'monitor'}]));
});

test('D1: no flow into a start, none out of an end, and an event / gateway end takes no @t but @0.5', () => {
  const s: SwimlaneStep[] = [{id: 's', lane: 'cust', kind: 'start'}, {id: 'a', lane: 'cust', title: 'A'}, {id: 'g', lane: 'shop', kind: 'xor'}, {id: 'e', lane: 'cust', kind: 'end'}];
  assert.throws(() => sw(s, {flows: [{from: 'a', to: 's'}]}), /flow a -> s: a start event takes no flow into it/);
  assert.throws(() => sw(s, {flows: [{from: 'e', to: 'a'}]}), /flow e -> a: an end event has no flow out of it/);
  assert.throws(() => sw(s, {flows: [{from: 'g:right@0.3', to: 'a'}]}), /"g:right@0.3" is on an event\/gateway: only @0.5/);
  assert.throws(() => sw(s, {flows: [{from: 'a', to: 'g:left@0.7'}]}), /"g:left@0.7" is on an event\/gateway: only @0.5/);
  assert.doesNotThrow(() => sw(s, {flows: [{from: 'a:right@0.3', to: 'g:left@0.5'}]}), 'a box end may carry @t; a mark end @0.5');
});

test('D10: col on a cols: auto figure still throws, and names the way out', () => {
  assert.throws(() => swimlane(LANES, [{id: 'a', lane: 'cust', title: 'A', col: 2} as never], {cols: 'auto'}), /has col, which needs explicit columns; drop col or drop cols: 'auto' \(to set the columns yourself, drop cols: 'auto': kind works with explicit columns too, ADR 0089\)/);
  assert.throws(() => swimlane(LANES, [{id: 'a', lane: 'cust', title: 'A', row: 1} as never], {cols: 'auto'}), /has row, which needs explicit columns; drop row or drop cols: 'auto'$/);
});

// ---- D4: the sides
test('D4-2/3: a gateway branch into another lane leaves its bottom vertex and turns once; the nearer lane keeps the left side of the end, the farther one turns into its bottom vertex', async () => {
  const {laidOut, verdict} = await checkDiagram(fig());
  assert.deepEqual(verdict.problems, []);
  const branch = conn(laidOut, 'g:bottom', 'ship:left');
  assert.equal(branch.points.length, 3, 'one turn');
  assert.equal(branch.points[0]!.x, branch.points[1]!.x, 'down first');
  const g = markOf(laidOut, 'g').anchors[0]!;
  assert.equal(branch.points[0]!.x, g.x + g.w / 2);
  assert.equal(branch.points[0]!.y, g.y + g.h, 'the vertex');
  assert.ok(conn(laidOut, 'g:right', 'sorry:left'), 'a branch into its own lane leaves the right vertex');
  const near = conn(laidOut, 'sorry:right', 'e:left'), far = conn(laidOut, 'ship:right', 'e:bottom');
  assert.equal(near.points.length, 4, 'the nearer lane keeps the left side');
  assert.equal(far.points.length, 3, 'the farther one: an L into the bottom vertex');
  const e = markOf(laidOut, 'e').anchors[0]!;
  assert.deepEqual([far.points[2]!.x, far.points[2]!.y], [e.x + e.w / 2, e.y + e.h], 'it ends on the circle at its bottom');
  assert.deepEqual([near.points[near.points.length - 1]!.x, near.points[near.points.length - 1]!.y], [e.x, e.y + e.h / 2]);
});

test('D4-1: the ends on an event / gateway are never spread with @t; the box ends of the same flows still are', async () => {
  const steps: SwimlaneStep[] = [{id: 'a', lane: 'cust', title: 'A'}, {id: 'b', lane: 'cust', title: 'B', row: 1}, {id: 'g', lane: 'shop', kind: 'xor', col: 2}, {id: 'c', lane: 'shop', title: 'C', col: 3}, {id: 'd', lane: 'ware', title: 'D', col: 3}];
  const {laidOut} = await checkDiagram(fig(steps, {flows: [{from: 'a', to: 'g'}, {from: 'b', to: 'g'}, {from: 'g', to: 'c'}, {from: 'g', to: 'd'}, {from: 'a', to: 'c'}]}));
  for (const c of laidOut.connects) for (const end of [c.fromLabel, c.toLabel]) {
    const [id] = end.split(':');
    if (id === 'g') assert.ok(!end.includes('@') || end.endsWith('@0.5'), `${end}: no spread on a mark`);
  }
  const intoC = laidOut.connects.filter(c => c.toLabel.startsWith('c:left')).map(c => c.toLabel);
  assert.equal(intoC.length, 2);
  assert.ok(intoC.every(l => /@0\.\d\d$/.test(l)), `the two ends on c's left side are spread: ${intoC}`);
  const fromA = laidOut.connects.filter(c => c.fromLabel.startsWith('a:right')).map(c => c.fromLabel);
  assert.equal(fromA.length, 2);
  assert.ok(fromA.every(l => /@0\.\d\d$/.test(l)), `a's two right-side ends are spread: ${fromA}`);
});

test('D4-0: one end per side of a shape: a second branch to a lane below does not share the vertex; an L never runs through another step; a written side wins', async () => {
  const steps: SwimlaneStep[] = [{id: 'g', lane: 'cust', kind: 'xor', col: 1}, {id: 'x', lane: 'ware', title: 'X', col: 2}, {id: 'y', lane: 'shop', title: 'Y', col: 3}];
  const run = async (flows: {from: string; to: string}[], st = steps) => (await checkDiagram(fig(st, {flows}))).laidOut;
  const bottoms = (lo: Awaited<ReturnType<typeof run>>) => lo.connects.filter(c => c.fromLabel.startsWith('g:bottom'));
  const two = await run([{from: 'g', to: 'x'}, {from: 'g', to: 'y'}]);
  assert.equal(bottoms(two).length, 1, 'two branches to lower lanes: one vertex, one end');
  assert.equal(two.connects.filter(c => c.fromLabel.startsWith('g:right')).length, 1, 'the other keeps the right vertex');
  // z sits right under g in column 1 (the vertical leg would run through it): the branch keeps the right vertex
  const blocked = await run([{from: 'g', to: 'x'}], [...steps, {id: 'z', lane: 'shop', title: 'Z', col: 1}]);
  assert.equal(bottoms(blocked).length, 0);
  assert.ok(blocked.connects.some(c => c.fromLabel.startsWith('g:right') && c.toLabel.startsWith('x:left')));
  // a step on the horizontal leg (in x's row, between g's column and x) blocks it too
  const onLeg = await run([{from: 'g', to: 'y'}], [{id: 'g', lane: 'cust', kind: 'xor', col: 1}, {id: 'k', lane: 'shop', title: 'K', col: 2}, {id: 'y', lane: 'shop', title: 'Y', col: 3}]);
  assert.equal(bottoms(onLeg).length, 0);
  // an explicit 'id:side' is the author's, and wins; the vertex it left free goes to the other branch
  const written = await run([{from: 'g:right', to: 'x'}, {from: 'g', to: 'y'}]);
  assert.ok(written.connects.some(c => c.fromLabel.startsWith('g:right') && c.toLabel.startsWith('x')), 'the written side is kept');
  assert.ok(bottoms(written).some(c => c.toLabel.startsWith('y:left')), 'the free bottom vertex goes to the other branch');
});

test('D4-5: a way back onto a bottom that is taken is refused; one is fine', () => {
  const s: SwimlaneStep[] = [{id: 'g', lane: 'cust', kind: 'xor'}, {id: 'h', lane: 'cust', kind: 'xor'}, {id: 'k', lane: 'cust', kind: 'xor'}];
  assert.doesNotThrow(() => sw(s, {flows: [{from: 'h', to: 'g:bottom'}]}));
  assert.throws(() => sw(s, {flows: [{from: 'h', to: 'g:bottom'}, {from: 'k', to: 'g:bottom'}]}), /step "g" is an event\/gateway: only one way back can meet its bottom; write another side with 'id:side'/);
});

test('D4-6: a chip on an L from a gateway sits on one of its own legs, and the figure passes', async () => {
  const {laidOut, verdict} = await checkDiagram(fig());
  assert.deepEqual(verdict.problems, []);
  const c = conn(laidOut, 'g:bottom', 'ship:left');
  const chip = c.chipBox!;
  assert.ok(c.pathSegments.some(s => s.x < chip.x + chip.w && chip.x < s.x + s.w && s.y < chip.y + chip.h && chip.y < s.y + s.h), 'the chip touches its own path');
});

// ---- D3 / D5: where the shapes and titles go
test('D3/D5: a shape sits on its row\'s centre line in its cell, in the size of an auto figure; the anchor is its square; the frame counts it', async () => {
  const {laidOut} = await checkDiagram(fig());
  const s = markOf(laidOut, 's'), g = markOf(laidOut, 'g'), chk = laidOut.laidOut.find(b => b.type === 'box' && b.id === 'chk')!;
  assert.deepEqual([s.nodes[0]!.w, s.nodes[0]!.h, g.nodes[0]!.w, g.nodes[0]!.h], [36, 36, 44, 44]);
  assert.deepEqual(s.anchors[0], {id: 's', x: s.nodes[0]!.x, y: s.nodes[0]!.y, w: 36, h: 36});
  // the cell is the band; the shape's centre is the cell's centre (to the grid), and the box next to it is centred in the same row: a flow between them is straight
  assert.ok(Math.abs(g.nodes[0]!.y + 22 - (g.y + g.h / 2)) <= 2.5);
  assert.ok(Math.abs(g.nodes[0]!.y + 22 - ((chk as {y: number}).y + (chk as {h: number}).h / 2)) <= 2.5, 'the same centre line as the box in its row');
  assert.ok(new Set(conn(laidOut, 'chk:right', 'g:left').points.map(p => p.y)).size === 1, 'straight');
  assert.equal((laidOut.laidOut.find(b => b.type === 'swimlane') as LaidOutSwimlane).span, 6, 'the frame counts boxes and marks');
  assert.ok(marks(laidOut).every(b => b.cell === true && b.lanes.length === 0 && b.edges.length === 0));
});

test('D3: an event\'s title hangs below it, above it when a flow comes up into it or ends on its bottom, else beside it; a gateway\'s sits above-right of its top vertex', async () => {
  const {laidOut} = await checkDiagram(fig());
  const s = markOf(laidOut, 's'), e = markOf(laidOut, 'e'), g = markOf(laidOut, 'g');
  const [st] = textOf(s), [et] = textOf(e), [gt] = textOf(g);
  const sn = s.nodes[0]!, en = e.nodes[0]!, gn = g.nodes[0]!;
  assert.ok(st!.y > sn.y + sn.h && st!.anchor === 'middle', 'start: below');
  assert.ok(et!.y < en.y && et!.anchor === 'middle', 'end: above (flows come up into it)');
  assert.equal(gt!.anchor, 'start');
  assert.equal(gt!.x, gn.x + gn.w / 2 + 8, '8px right of the top vertex');
  assert.ok(gt!.y < gn.y, 'above');
  // beside: an end with flows into both its bottom and its top, left side of a start
  const both: SwimlaneStep[] = [{id: 'u', lane: 'cust', title: 'U'}, {id: 'l', lane: 'ware', title: 'L'}, {id: 'e', lane: 'shop', kind: 'end', title: 'Done', col: 2}];
  const {laidOut: lo2} = await checkDiagram(fig(both, {flows: [{from: 'u', to: 'e'}, {from: 'l', to: 'e'}]}));
  const t = textOf(markOf(lo2, 'e'))[0]!, n = markOf(lo2, 'e').nodes[0]!;
  assert.ok(t.anchor === 'start' && t.x > n.x + n.w, `an end event's title goes to its right: ${JSON.stringify(t)}`);
});

test('D3: a gateway title that the right side cannot take goes above-left; at the narrowest column (60px) it stays inside its cell', async () => {
  const back: SwimlaneStep[] = [{id: 'c', lane: 'cust', title: 'C', col: 2}, {id: 'g', lane: 'shop', kind: 'xor', title: 'Choice', col: 1}];
  // c is in a later column than g, in an upper lane: the flow comes back into g's right vertex from above, so the title takes the left of the top vertex
  const {laidOut: lo} = await checkDiagram(fig(back, {flows: [{from: 'c', to: 'g'}]}));
  const t = textOf(markOf(lo, 'g'))[0]!, gn = markOf(lo, 'g').nodes[0]!;
  assert.equal(t.anchor, 'end', 'above-left');
  assert.equal(t.x, gn.x + gn.w / 2 - 8);
  // narrow cells: 6 columns at a width that leaves 60px each: the title is wrapped and pushed into its cell
  const six: SwimlaneStep[] = [1, 2, 3, 4, 5, 6].map(i => ({id: `a${i}`, lane: 'cust', title: `A${i}`, col: i})).concat([{id: 'g', lane: 'shop', kind: 'xor', title: 'A long gateway question', col: 6} as never]);
  const {laidOut: lo6, verdict} = await checkDiagram(diagram({theme: 'blue', width: 640}).add(swimlane(LANES, six, {labelW: 80, colGap: 8})));
  const g = markOf(lo6, 'g');
  for (const b of g.labelBoxes.slice(1)) assert.ok(b.x >= g.x - 0.5 && b.x + b.w <= g.x + g.w + 0.5, `"${b.label}" inside its ${Math.round(g.w)}px cell`);
  assert.deepEqual(verdict.problems, []);
});

test('D3: a row holds the shape and its title: the row grows by the title on both sides, so the shape stays on the centre line', async () => {
  const [s] = [{id: 'a', lane: 'cust', title: 'A'}] as SwimlaneStep[];
  const withTitle = markOf((await checkDiagram(fig([s!, {id: 'g', lane: 'cust', kind: 'xor', title: 'Q'}], {}))).laidOut, 'g');
  const bare = markOf((await checkDiagram(fig([s!, {id: 'g', lane: 'cust', kind: 'xor'}], {}))).laidOut, 'g');
  assert.ok(withTitle.h > bare.h, 'a title adds to the row');
  assert.ok(bare.h >= 44);
});

// ---- D6 wording
test('D6: a word wider than its cell is broken in it (ADR 0120 D1: no longer "runs outside its cell"); a cols: auto figure keeps its "bpmn:" words', async () => {
  const six: SwimlaneStep[] = [1, 2, 3, 4, 5, 6].map((i): SwimlaneStep => ({id: `a${i}`, lane: 'cust', title: `A${i}`, col: i}));
  const tight = fig([...six, {id: 'g', lane: 'shop', kind: 'xor', title: 'x'.repeat(60), col: 6}], {}, {theme: 'blue', width: 700});
  const {verdict} = await checkDiagram(tight);
  assert.deepEqual(verdict.problems, []);
  const {verdict: auto} = await checkDiagram(diagram({theme: 'blue'}).add(swimlane(LANES, [{id: 'g', lane: 'cust', kind: 'xor', title: 'x'.repeat(60)}, {id: 'h', lane: 'cust', title: 'H'}], {cols: 'auto', flows: [{from: 'g', to: 'h'}]})));
  assert.ok(auto.problems.every(p => !p.startsWith('swimlane:')), 'an auto figure never says swimlane:');
});

// ---- D7
test('D7: spotlight reaches an event / gateway by its id: it is lit, the rest dim, and the flows that touch it are lit', async () => {
  const {laidOut} = await checkDiagram(fig(STEPS, {flows: FLOWS}, {theme: 'blue', spotlight: 'g'}));
  assert.equal(markOf(laidOut, 'g').dim, false);
  assert.equal(markOf(laidOut, 's').dim, true);
  assert.equal(markOf(laidOut, 'e').dim, true);
  const dims = Object.fromEntries(laidOut.connects.map(c => [`${c.fromLabel.split(/[:@]/)[0]}>${c.toLabel.split(/[:@]/)[0]}`, c.dim]));
  assert.equal(dims['chk>g'], false);
  assert.equal(dims['g>ship'], false);
  assert.equal(dims['s>chk'], true);
  assert.equal(dims['ship>e'], true);
  const {laidOut: boxLit} = await checkDiagram(fig(STEPS, {flows: FLOWS}, {theme: 'blue', spotlight: 'chk'}));
  assert.equal(markOf(boxLit, 'g').dim, true, 'a box in focus leaves a mark dimmed');
  await assert.rejects(() => checkDiagram(fig(STEPS, {flows: FLOWS}, {theme: 'blue', spotlight: 'nope'})), /spotlight/);
});

test('#532: a dimmed frame keeps its lane fills pale, so the lane names and the titles of the dimmed marks on them stay readable', async () => {
  const lanes = [LANES[0]!, {...LANES[1]!, tone: 'accent'}, LANES[2]!];
  const opts = {flows: FLOWS, phases: [{label: 'Take', from: 1, to: 3}, {label: 'Answer', from: 4, to: 5}], boundaries: [{after: 'cust', label: 'Line'}]};
  for (const spotlight of ['g', 'ship']) {
    const {svg, laidOut} = await renderDiagram(diagram({theme: 'blue', spotlight}).add(swimlane(lanes as never, STEPS as never, opts as never)), {name: 's.svg', budget: 'cacheOnly'});
    assert.equal((laidOut.laidOut.find(b => b.type === 'swimlane') as LaidOutSwimlane).dim, true, 'the frame is outside the spotlight');
    // the rendered text against what is painted under it, at the repo's contrast threshold
    assert.deepEqual(geometryChecks(svg)?.contrast, [], spotlight);
    // and it is still dimmed: the lane names are muted
    for (const name of ['Customer', 'Shop', 'Warehouse']) assert.match(svg, new RegExp(`fill="${PALETTE.muted}">${name}<`), name);
  }
});

test('D7: focus fills the focused marks (solid) and mutes the others; the flows into them are accent / muted', async () => {
  const {laidOut} = await checkDiagram(fig(STEPS, {flows: FLOWS, focus: 'g'}));
  assert.equal(markOf(laidOut, 'g').nodes[0]!.tone, 'solid');
  assert.equal(markOf(laidOut, 's').nodes[0]!.tone, 'muted');
  const {svg} = await renderDiagram(fig(STEPS, {flows: FLOWS, focus: 'g'}), {name: 'f.svg', budget: 'cacheOnly'});
  assert.match(svg, /<path d="M[^"]+ z" fill="#[0-9a-f]{6}"/, 'a diamond is drawn');
});

test('D7: part names, --node-ids (none on a mark), the description, PPTX grouping and locations', async () => {
  const {svg, laidOut} = await renderDiagram(fig(), {name: 'p.svg', budget: 'cacheOnly', nodeIds: true});
  assert.deepEqual([...svg.matchAll(/data-node="([^"]+)"/g)].map(m => m[1]).filter(id => id === 's' || id === 'g' || id === 'e'), [], 'no data-node on an event / gateway (ADR 0089 Q2)');
  assert.equal(markOf(laidOut, 'g').nodes[0]!.part, 'gateway:g|In stock');
  assert.equal(markOf(laidOut, 's').nodes[0]!.part, 'event:s|Order');
  const slide = unzipEntry(emitPptx(laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  const names = [...slide.matchAll(/name="([^"]+)"/g)].map(m => m[1] as string);
  assert.ok(names.includes('event: Order [s]') && names.includes('gateway: In stock [g]'), `native shapes named by part: ${names.filter(n => /^(event|gateway)/.test(n))}`);
  // grouped with the frame (one swimlane group: the frame, then its `span` bands)
  assert.match(slide, /<p:grpSp>/);
  const band = (await import('../lib/dsl.ts')).swimlane(LANES, STEPS, {flows: FLOWS})[0]!;
  assert.equal(describeSwimlane(band as never), 'レーン: Customer、Shop、Warehouse。手順: Order、Check stock、In stock、Ship、Tell the customer、Received');
  const noTitle = (await import('../lib/dsl.ts')).swimlane(LANES, [{id: 'a', lane: 'cust', title: 'A'}, {id: 'g', lane: 'cust', kind: 'and'}, {id: 'b', lane: 'cust', title: 'B'}])[0]!;
  assert.equal(describeSwimlane(noTitle as never), 'レーン: Customer、Shop、Warehouse。手順: A、B', 'a mark with no title is skipped');
  captureSourceLocations(true);
  try {
    const located = await checkDiagram(fig());
    const map = locationsMap(located.laidOut, 'fig.ts', {sourceSha256: 's', configSha256: 'c', noSourceLine: true, depsSha256: 'd', tool: 'test'}, () => ({loc: {file: 'fig.ts', line: 1, column: 1}, via: []}));
    const mine = map.parts.filter(p => p.node === 'g');
    assert.ok(mine.length >= 1, 'the shape is an entry with its node id');
  } finally {
    captureSourceLocations(false);
  }
});

test('D5: the ways back under a row, a duplicate id and fit: shrink', async () => {
  // a way back onto an event's bottom meets the circle, not the cell
  const back: SwimlaneStep[] = [{id: 'a', lane: 'cust', kind: 'xor'}, {id: 'b', lane: 'cust', title: 'B'}, {id: 'c', lane: 'cust', title: 'C'}];
  const {laidOut, verdict} = await checkDiagram(fig(back, {flows: [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'a:bottom'}]}));
  const under = laidOut.connects.find(c => c.route === 'loop-under')!;
  const a = markOf(laidOut, 'a').anchors[0]!;
  assert.equal(under.points[under.points.length - 1]!.y, a.y + a.h, 'it ends on the circle at its bottom');
  assert.deepEqual(verdict.problems, []);
  await assert.rejects(() => checkDiagram(diagram({theme: 'blue'}).add(box({id: 'g', title: 'taken'}), swimlane(LANES, [{id: 'g', lane: 'cust', kind: 'xor'}]))), /a swimlane step takes an id that another anchor already has/);
  const shrunk = await checkDiagram(fig(STEPS, {flows: FLOWS, fit: 'shrink'}));
  assert.deepEqual(shrunk.verdict.problems, []);
});

test('D9/D12(e): a figure without a kind is drawn as before: only box / swimlane bands, the same refs', async () => {
  const plain: SwimlaneStep[] = [{id: 'a', lane: 'cust', title: 'A'}, {id: 'b', lane: 'shop', title: 'B'}, {id: 'c', lane: 'shop', title: 'C'}, {id: 'd', lane: 'cust', title: 'D', col: 4}];
  const {laidOut} = await checkDiagram(fig(plain, {flows: [{from: 'a', to: 'b'}, {from: 'a', to: 'c'}, {from: 'b', to: 'd'}, {from: 'c', to: 'd'}, {from: 'd', to: 'a'}]}));
  assert.deepEqual([...new Set(laidOut.laidOut.map(b => b.type))].sort(), ['box', 'swimlane']);
  assert.deepEqual(laidOut.connects.map(c => `${c.fromLabel}>${c.toLabel}`), ['a:right@0.25>b:left', 'a:right@0.50>c:left', 'b:right>d:left@0.25', 'c:right>d:left@0.50', 'd:left@0.75>a:right@0.75']); // identical to main's refs
});

// ---- PR #530 review round 1
const endsOn = (lo: Awaited<ReturnType<typeof checkDiagram>>['laidOut'], ids: string[]) => lo.connects.flatMap(c => [c.fromLabel, c.toLabel]).map(l => l.split('@')[0]!).filter(l => ids.includes(l.split(':')[0]!));
const distinct = (refs: string[]) => assert.equal(new Set(refs).size, refs.length, `one end per side: ${refs}`);
const LA3 = [{id: 'a', label: 'Lane A'}, {id: 'b', label: 'Lane B'}, {id: 'c', label: 'Lane C'}];
const fig3 = (steps: unknown[], flows: unknown[], lanes = LA3) => diagram({theme: 'blue'}).add(swimlane(lanes, steps as never, {flows} as never));

test('M1: a flow with an author bend / bendOffset / side keeps its route: no vertex routing', async () => {
  const steps = [{id: 'g', lane: 'a', kind: 'xor', title: 'Q'}, {id: 'x', lane: 'c', title: 'X', col: 3}];
  for (const extra of [{bend: 0.3}, {bendOffset: 10}, {bend: 'auto'}]) {
    const {laidOut, verdict} = await checkDiagram(fig3(steps, [{from: 'g', to: 'x', ...extra}]));
    assert.ok(laidOut.connects.some(c => c.fromLabel.startsWith('g:right') && c.toLabel.startsWith('x:left')), JSON.stringify(extra));
    assert.deepEqual(verdict.problems, []);
  }
  const {laidOut} = await checkDiagram(fig3(steps, [{from: 'g:right', to: 'x'}]));
  assert.ok(laidOut.connects.some(c => c.fromLabel.startsWith('g:right')), 'a written side stays');
});

test('M2: one end per side: rows that join, a loop back into the left vertex, a branch that lost its vertex', async () => {
  // r2: two flows from one lane (two rows) into a join: the same row keeps the left vertex, the other goes into the top
  const rows = [{id: 't1', lane: 'a', title: 'T1'}, {id: 't2', lane: 'a', title: 'T2', row: 1}, {id: 'g', lane: 'a', kind: 'and', title: 'Join', row: 1, col: 3}];
  const {laidOut: r2, verdict: v2} = await checkDiagram(fig3(rows, [{from: 't1', to: 'g'}, {from: 't2', to: 'g'}]));
  assert.ok(r2.connects.some(c => c.fromLabel.startsWith('t1:right') && c.toLabel.startsWith('g:top')) && r2.connects.some(c => c.fromLabel.startsWith('t2:right') && c.toLabel.startsWith('g:left')));
  distinct(endsOn(r2, ['g'])); assert.deepEqual(v2.problems, []);
  // r8: a check -> gateway, and the gateway's way back to an earlier step in a lower lane
  const loop = [{id: 'fix', lane: 'b', title: 'Fix'}, {id: 'chk', lane: 'a', title: 'Check', col: 2}, {id: 'g', lane: 'a', kind: 'xor', title: 'Good?', col: 3}, {id: 'e', lane: 'a', kind: 'end', title: 'Done', col: 4}];
  const {laidOut: r8, verdict: v8} = await checkDiagram(fig3(loop, [{from: 'fix', to: 'chk'}, {from: 'chk', to: 'g'}, {from: 'g', to: 'fix', label: 'no'}, {from: 'g', to: 'e', label: 'yes'}]));
  assert.ok(r8.connects.some(c => c.fromLabel.startsWith('g:bottom') && c.toLabel.startsWith('fix:right')), 'the way back leaves the bottom vertex');
  distinct(endsOn(r8, ['g', 'e'])); assert.deepEqual(v8.problems, []);
  // r14: a gateway with a same-lane branch (right vertex) and a branch into another lane that a nearer merge could have moved
  const regate = [{id: 'g', lane: 'a', kind: 'xor', title: 'Q'}, {id: 'y', lane: 'a', title: 'Y', row: 1, col: 2}, {id: 'x', lane: 'b', title: 'X', row: 1, col: 2}, {id: 'e', lane: 'b', kind: 'end', title: 'End', col: 3}];
  const {laidOut: r14} = await checkDiagram(fig3(regate, [{from: 'g', to: 'y', label: 'one'}, {from: 'g', to: 'e', label: 'two'}, {from: 'x', to: 'e'}], LA3.slice(0, 2)));
  distinct(endsOn(r14, ['g', 'e']));
  assert.ok(r14.connects.some(c => c.fromLabel.startsWith('g:bottom') && c.toLabel.startsWith('e:left')));
});

test('M2: a merge blocked by a step keeps the left side (D4-3 precondition)', async () => {
  const steps = [{id: 'a', lane: 'a', title: 'A'}, {id: 'b', lane: 'b', title: 'B', col: 1}, {id: 'k', lane: 'b', title: 'K', col: 2}, {id: 'g', lane: 'a', kind: 'xor', title: 'G', col: 3}];
  // B (lane b) is farther than A (same lane); its L into g's bottom would run along lane b through K
  const {laidOut} = await checkDiagram(fig3(steps, [{from: 'a', to: 'g'}, {from: 'b', to: 'g'}]));
  assert.ok(laidOut.connects.some(c => c.fromLabel.startsWith('b:right') && c.toLabel.startsWith('g:left')), 'B keeps the left side: the L would cross K');
});

test('M3: an event\'s title never sits on a side an arrow meets', async () => {
  const steps = [{id: 'u', lane: 'a', title: 'Up'}, {id: 'l', lane: 'c', title: 'Low'}, {id: 'e', lane: 'b', kind: 'end', title: 'Finished here', col: 2}, {id: 'z', lane: 'b', title: 'Late', col: 3}];
  const {laidOut, verdict} = await checkDiagram(fig3(steps, [{from: 'u', to: 'e'}, {from: 'l', to: 'e'}, {from: 'z', to: 'e'}]));
  const sides = endsOn(laidOut, ['e']).map(l => l.split(':')[1]);
  distinct(endsOn(laidOut, ['e']));
  const t = markOf(laidOut, 'e').texts[0]!;
  assert.equal(t.anchor, 'end', 'beside, on the left: the side the arrow from above gave up');
  assert.ok(!sides.includes('left'));
  assert.deepEqual(verdict.problems, []);
});

test('D3: a gateway title goes below-right, then below-left, when the top is taken by arrows coming from above', async () => {
  const mk = (lanes: {id: string; label: string}[], steps: unknown[], flows: unknown[]) => checkDiagram(fig3(steps, flows, lanes));
  const lanes = LA3.slice(0, 2);
  // flows come into the right and left vertices from the lane above: above-right and above-left are out
  const both = [{id: 'p', lane: 'a', title: 'P', col: 1}, {id: 'q', lane: 'a', title: 'Q', col: 3}, {id: 'g', lane: 'b', kind: 'xor', title: 'Choice', col: 2}];
  const r = await mk(lanes, both, [{from: 'p', to: 'g'}, {from: 'q', to: 'g'}]);
  const g = markOf(r.laidOut, 'g'), gn = g.nodes[0]!, t = g.texts[0]!;
  assert.equal(t.anchor, 'start'); assert.ok(t.y > gn.y + gn.h, 'below-right');
  // the right vertex is also reached from below: below-left
  const four = [...both, {id: 'w', lane: 'c', title: 'W', col: 3}];
  const r2 = await checkDiagram(fig3(four, [{from: 'p', to: 'g'}, {from: 'q', to: 'g'}, {from: 'w', to: 'g'}]));
  const g2 = markOf(r2.laidOut, 'g'), t2 = g2.texts[0]!;
  assert.ok(t2.y > g2.nodes[0]!.y + g2.nodes[0]!.h, 'below');
});

test('D7: the PPTX shapes of an event / gateway are inside the swimlane group', async () => {
  const {laidOut} = await renderDiagram(fig(), {name: 'g.svg', budget: 'cacheOnly'});
  const slide = unzipEntry(emitPptx(laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  // the shapes named after the "swimlane" group's opening, before it closes again
  const start = slide.indexOf('name="swimlane"');
  assert.ok(start > 0);
  let depth = 1, at = start;
  for (const m of slide.slice(start).matchAll(/<p:grpSp>|<\/p:grpSp>/g)) { depth += m[0] === '<p:grpSp>' ? 1 : -1; if (!depth) { at = start + m.index; break; } }
  const inside = slide.slice(start, at);
  for (const n of ['name="event: Order [s]"', 'name="gateway: In stock [g]"', 'name="event: Received [e]"', 'name="box: Check stock [chk]"']) assert.ok(inside.includes(n), `${n} is inside the swimlane group`);
});

// ---- PR #530 review round 2
test('M4\': when both beside-spots would leave the end boxes\' span the label goes where main put it (the inner side), not on the diagonal over its own leg', async () => {
  const d = diagram({theme: 'blue'})
    .add(row([box({title: 'A', id: 'a', col: 5, span: 1})], {cols: 12}))
    .add(spacer(90))
    .add(row([box({title: 'B', id: 'b', col: 6, span: 1})], {cols: 12}))
    .add(connect('a:bottom', 'b:left', {route: 'elbow', bend: 1, label: 'A rather long label here'}));
  const {laidOut, verdict} = await checkDiagram(d);
  const c = laidOut.connects[0]!, v = c.points[0]!, lb = c.labelBox!;
  assert.ok(lb.x > v.x + 1 || lb.x + lb.w < v.x - 1, 'off its own vertical leg');
  assert.ok(lb.x > v.x, 'on the inner side');
  assert.deepEqual(verdict.problems, []);
});

test('swimlane-shared-end: sides that still carry two ends are reported with the step id and side (an author bend, more flows than vertices)', async () => {
  const rule = (r: Awaited<ReturnType<typeof checkDiagram>>['verdict']) => r.findings.filter(f => f.rule === 'swimlane-shared-end').map(f => f.message);
  // r9: the author's bend keeps g -> x on the right vertex, where the same-lane flow g -> y also leaves
  const r9 = await checkDiagram(fig3([{id: 'g', lane: 'a', kind: 'xor', title: 'Q'}, {id: 'x', lane: 'c', title: 'X', col: 3}, {id: 'y', lane: 'a', title: 'Y', col: 3}], [{from: 'g', to: 'x', bend: 0.3}, {from: 'g', to: 'y'}]));
  assert.equal(rule(r9.verdict).length, 1);
  assert.match(rule(r9.verdict)[0]!, /記号 "g" の 右（right）の辺に矢印が 2 本以上/);
  // r17: more flows than vertices
  const L = ['a', 'b', 'c', 'd', 'e'].map(id => ({id, label: `Lane ${id}`}));
  const steps = [{id: 's', lane: 'c', kind: 'start', title: 'Go'}, {id: 's2', lane: 'c', kind: 'start', title: 'Also', row: 1, col: 1}, {id: 'g', lane: 'c', kind: 'xor', title: 'Pick', col: 2},
    {id: 'ta', lane: 'a', title: 'TA', col: 3}, {id: 'tb', lane: 'b', title: 'TB', col: 3}, {id: 'td', lane: 'd', title: 'TD', col: 3}, {id: 'te', lane: 'e', title: 'TE', col: 3},
    {id: 'm', lane: 'c', kind: 'or', title: 'Merge', col: 4}, {id: 'end', lane: 'c', kind: 'end', title: 'Done', col: 5}];
  const flows = [{from: 's', to: 'g'}, {from: 's2', to: 'g'}, {from: 'g', to: 'ta'}, {from: 'g', to: 'tb'}, {from: 'g', to: 'td'}, {from: 'g', to: 'te'}, {from: 'ta', to: 'm'}, {from: 'tb', to: 'm'}, {from: 'td', to: 'm'}, {from: 'te', to: 'm'}, {from: 'm', to: 'end'}];
  const r17 = await checkDiagram(fig3(steps, flows, L));
  const msgs = rule(r17.verdict);
  assert.ok(msgs.length >= 1 && msgs.every(m => /記号 "(g|m)" の/.test(m)), `named: ${msgs}`);
  // a figure with room for every end reports nothing
  assert.deepEqual(rule((await checkDiagram(fig())).verdict), []);
});
