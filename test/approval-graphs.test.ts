// ADR 0096 D4, the rest of U3: the approval chip on a flowchart's edge (`edges[i].approval`), a swimlane's flow (`flows[i].approval`) and a
// sequence diagram's message (`approval`). The chip takes the place of the arrow's label (never both), is coloured like the steps' chips
// (its own tone, else its owner's, else changed) and passes the figure checks, light and dark, in SVG and in PowerPoint.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, diagram, flowchart, sequence, swimlane} from '../lib/dsl.ts';
import {renderDiagram} from '../lib/dsl/render.ts';
import {validateSpec} from '../lib/spec.ts';
import {renderSpec} from '../lib/spec-render.ts';
import {approvalField, checkApprovalArrow, withApprovalGlyphs} from '../lib/spec-approval.ts';
import {BUNDLED_ICONS} from '../lib/icons-bundled.ts';
import type {SpecIssue} from '../lib/spec-kit.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import type {Owner} from '../lib/owners.ts';
import type {LaidOutLegend} from '../lib/types/containers.ts';
import type {LaidOutStates} from '../lib/types/diagrams.ts';
import {realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

const OWNERS: Owner[] = [{id: 'ai', label: '機械の作業', tone: 'muted'}, {id: 'human', label: '人の判断', tone: 'accent'}];
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const NODES = [{id: 'a', label: '計算する', by: 'ai'}, {id: 'b', label: '振り込む', by: 'ai'}, {id: 'c', label: '控えを送る'}] as const;
const LANES = [{id: 'me', label: '申請者'}, {id: 'bot', label: '受付'}, {id: 'lead', label: 'チームの長'}];
const LANE_STEPS = [{id: 'ask', lane: 'me', title: '申請する'}, {id: 'chk', lane: 'bot', title: '調べる', by: 'ai'}, {id: 'ok', lane: 'lead', title: '承認する', by: 'human'}];
const lit = (svg: string): number => (svg.match(/data-icon="gate"/g) ?? []).length;

const figures = {
  flowchart: (dir?: 'right') => flowchart(NODES, [{from: 'a', to: 'b', approval: {label: '上長が承認', by: 'human'}}, {from: 'b', to: 'c'}], {owners: OWNERS, ...(dir ? {dir} : {})}),
  sequence: () => sequence([{id: 'c', label: 'お客さま'}, {id: 'bot', label: '下書き係', by: 'ai'}], [{from: 'c', to: 'bot', label: '尋ねる'}, {from: 'bot', to: 'c', approval: {label: '担当が確認', by: 'human'}}], {owners: OWNERS}),
  swimlane: (cols?: 'auto', dir?: 'v') => swimlane(LANES, LANE_STEPS, {owners: OWNERS, ...(cols ? {cols} : {colGap: 96}), ...(dir ? {dir} : {}), flows: [{from: 'ask', to: 'chk'}, {from: 'chk', to: 'ok', approval: {label: '長が確認', by: 'human'}}]}),
};

test('every arrow kind: one chip, the owner only a chip takes its colour from in the legend, no problems light or dark', async () => {
  const cases: [string, () => unknown][] = [
    ['flowchart down', () => figures.flowchart()], ['flowchart right', () => figures.flowchart('right')], ['sequence', () => figures.sequence()],
    ['swimlane explicit', () => figures.swimlane()], ['swimlane auto', () => figures.swimlane('auto')], ['swimlane auto v', () => figures.swimlane('auto', 'v')],
  ];
  for (const [what, fig] of cases) {
    for (const appearance of ['light', 'dark'] as const) {
      const d = diagram({theme: 'blue', title: 't', legend: 'auto', medium: 'doc', appearance}).add(fig() as never);
      const {svg, verdict} = await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'});
      assert.deepEqual(verdict.problems, [], `${what} ${appearance}`);
      assert.equal(lit(svg), 1, `${what}: one gate icon`);
      assert.match(svg, /(上長|担当|長)が確認<|上長が承認</, what);
    }
    const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: 't', legend: 'auto'}).add(fig() as never));
    const legend = laidOut.laidOut.find(b => b.type === 'legend') as LaidOutLegend;
    assert.ok(legend.items.some(i => i.owner === 'human'), `${what}: the chip's owner is in the legend`);
  }
});

test('flowchart: the chip takes the label\'s place beside the arrow, sized for its icon; the gap between the levels grows to hold it', async () => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(figures.flowchart()));
  const st = laidOut.laidOut.find(b => b.type === 'states') as LaidOutStates;
  const l = st.labels.find(x => x.approval);
  assert.ok(l);
  assert.equal(l.approval?.tone, 'accent');
  assert.equal(l.approval?.label, '上長が承認');
  for (const n of st.nodes) assert.ok(l.x >= n.x + n.w || l.x + l.w <= n.x || l.y >= n.y + n.h || l.y + l.h <= n.y, `clear of the node at ${n.x},${n.y}`);
});

test('the errors: a label and an approval, an approval on a loop, a message with neither, a chip flag on an approval', () => {
  assert.throws(() => flowchart(NODES, [{from: 'a', to: 'b', label: 'x', approval: {label: 'y'}}], {owners: OWNERS}), /flowchart\(\): edge a -> b has a label and an approval/);
  assert.throws(() => flowchart(NODES, [{from: 'a', to: 'a', approval: {label: 'y'}}], {owners: OWNERS}), /a -> a/);
  assert.throws(() => sequence([{id: 'c', label: 'c'}, {id: 'd', label: 'd'}], [{from: 'c', to: 'd', label: 'x', approval: {label: 'y'}}]), /sequence\(\): step 1/);
  assert.throws(() => sequence([{id: 'c', label: 'c'}, {id: 'd', label: 'd'}], [{from: 'c', to: 'd'} as never]), /label/);
  assert.throws(() => swimlane(LANES, LANE_STEPS, {owners: OWNERS, flows: [{from: 'ask', to: 'chk', label: 'x', approval: {label: 'y'}}]}), /has a label and an approval/);
  assert.throws(() => swimlane(LANES, LANE_STEPS, {owners: OWNERS, flows: [{from: 'ask', to: 'chk', chip: true, approval: {label: 'y'}}] as never}), /always a chip/);
  assert.throws(() => swimlane(LANES, LANE_STEPS, {owners: OWNERS, flows: [{from: 'ask', to: 'chk', approval: {label: 'y', by: 'zz'}}]}), /zz/);
  assert.throws(() => flowchart(NODES, [{from: 'a', to: 'b', approval: {label: 'あ'.repeat(17)}}], {owners: OWNERS}), /16/);
});

test('a spec\'s approvals on edges, flows and messages: the schema, label or approval, by names an owner; rendered', async () => {
  const spec = (part: object) => ({version: 1, title: 't', parts: [part]});
  const at = (p: object) => validateSpec(spec(p)).map(x => `${x.path}: ${x.message}`);
  const fc = {type: 'flowchart', owners: OWNERS, nodes: NODES, edges: [{from: 'a', to: 'b', approval: {label: '上長が承認', by: 'human'}}, {from: 'b', to: 'c'}]};
  const sq = {type: 'sequence', owners: OWNERS, actors: [{id: 'c', label: 'お客さま'}, {id: 'bot', label: '係', by: 'ai'}], steps: [{from: 'c', to: 'bot', label: '尋ねる'}, {from: 'bot', to: 'c', approval: {label: '担当が確認', by: 'human'}}]};
  const sl = {type: 'swimlane', owners: OWNERS, lanes: LANES, steps: LANE_STEPS, colGap: 96, flows: [{from: 'ask', to: 'chk'}, {from: 'chk', to: 'ok', approval: {label: '長が確認', by: 'human'}}]};
  const {colGap: _g, ...auto} = sl, sa = {...auto, cols: 'auto'};
  for (const p of [fc, sq, sl, sa]) {
    assert.deepEqual(at(p), [], p.type);
    const r = await renderSpec(spec(p));
    assert.equal(lit(r.svg ?? ''), 1, p.type);
  }
  assert.ok(at({...fc, edges: [{from: 'a', to: 'b', label: 'x', approval: {label: 'y'}}]}).some(m => m.startsWith('parts[0].edges[0].approval')));
  assert.ok(at({...fc, edges: [{from: 'a', to: 'b', approval: {label: 'y', by: 'zz'}}]}).some(m => m.startsWith('parts[0].edges[0].approval.by')));
  assert.ok(at({...sq, steps: [{from: 'c', to: 'bot'}]}).some(m => m.startsWith('parts[0].steps[0]')), 'a message needs a label or an approval');
  assert.ok(at({...sl, flows: [{from: 'ask', to: 'chk', chip: true, approval: {label: 'y'}}]}).some(m => m.startsWith('parts[0].flows[0].chip')));
  assert.ok(at({...sa, flows: [{from: 'ask', to: 'chk', approval: {label: 'y', by: 'zz'}}]}).some(m => m.startsWith('parts[0].flows[0].approval.by')));
});

test('PowerPoint: the chip is drawn as shapes, not a picture, for each arrow kind', async () => {
  const parts = [
    {type: 'flowchart', owners: OWNERS, nodes: NODES, edges: [{from: 'a', to: 'b', approval: {label: '上長が承認', by: 'human'}}, {from: 'b', to: 'c'}]},
    {type: 'sequence', owners: OWNERS, actors: [{id: 'c', label: 'お客さま'}, {id: 'bot', label: '係', by: 'ai'}], steps: [{from: 'c', to: 'bot', label: '尋ねる'}, {from: 'bot', to: 'c', approval: {label: '担当が確認', by: 'human'}}]},
    {type: 'swimlane', owners: OWNERS, lanes: LANES, steps: LANE_STEPS, colGap: 96, flows: [{from: 'ask', to: 'chk'}, {from: 'chk', to: 'ok', approval: {label: '長が確認', by: 'human'}}]},
    {type: 'swimlane', owners: OWNERS, lanes: LANES, steps: LANE_STEPS, cols: 'auto', flows: [{from: 'ask', to: 'chk'}, {from: 'chk', to: 'ok', approval: {label: '長が確認', by: 'human'}}]},
  ];
  for (const part of parts) {
    const r = await renderDeckPptxEdge({slides: [{title: 'p', figure: {version: 1, title: 't', parts: [part]}}]}, realEngine(), {rasterize: () => PNG});
    assert.deepEqual(r.issues, [], part.type);
    const xml = unzipEntry(Buffer.from(r.pptx as Uint8Array), 'ppt/slides/slide1.xml').toString();
    assert.equal((xml.match(/<p:pic>/g) ?? []).length, 0, `${part.type}: no picture`);
    assert.match(xml, /(上長が承認|担当が確認|長が確認)/, part.type);
  }
});

test('the spec helpers: the approval field, the label-or-approval check (and the owner to check), the icon glyphs filled in', () => {
  assert.deepEqual(Object.keys((approvalField() as {properties: object}).properties), ['label', 'icon', 'by', 'tone']);
  const issues: SpecIssue[] = [];
  assert.equal(checkApprovalArrow({from: 'a', to: 'b'}, 'p', issues), undefined);
  assert.deepEqual(checkApprovalArrow({approval: {label: 'x', by: 'h'}}, 'p', issues), {by: 'h', path: 'p.approval.by'});
  checkApprovalArrow({label: 'y', approval: {label: 'x'}}, 'q', issues);
  assert.deepEqual(issues.map(i => i.path), ['q.approval']);
  const [one, two] = withApprovalGlyphs([{approval: {label: 'x', icon: 'key'}}, {from: 'a'}]) as {approval?: {iconGlyph?: unknown}}[];
  assert.deepEqual(one?.approval?.iconGlyph, BUNDLED_ICONS.key);
  assert.deepEqual(two, {from: 'a'});
  assert.equal(withApprovalGlyphs('x'), 'x');
});

test('review fixes: an empty message label stays allowed; a chip near the edge stays on the canvas; no icon room in names and messages', async () => {
  const two = [{id: 'p', label: 'P'}, {id: 'q', label: 'Q'}];
  assert.doesNotThrow(() => sequence(two, [{from: 'q', to: 'p', label: ''}]), 'as before the chips');
  const many = Array.from({length: 10}, (_, i) => ({id: `a${i}`, label: `a${i}`}));
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(sequence(many, [{from: 'a0', to: 'a1', approval: {label: 'Ｗ'.repeat(16)}}])), {name: 'x.svg', budget: 'cacheOnly'});
  const rect = svg.match(/<rect x="([\d.-]+)" y="[\d.]+" width="([\d.]+)" height="[\d.]+" rx="[\d.]+" fill="[^"]+" stroke="[^"]+" stroke-width="2"/);
  assert.ok(rect && Number(rect[1]) >= 4, `on the canvas: ${rect?.[1]}`);
  await assert.rejects(renderDiagram(diagram({theme: 'blue', title: 't', width: 240} as never).add(sequence(two, [{from: 'p', to: 'q', approval: {label: 'Ｗ'.repeat(16)}}])), {name: 'x.svg', budget: 'cacheOnly'}), /wider than the figure/);
  // explicit columns: the chip's text without the icon's room, in the problems and in the PowerPoint names
  const tight = swimlane([{id: 'me', label: 'A'}], [{id: 'ask', lane: 'me', title: '申請する'}, {id: 'chk', lane: 'me', title: '調べる'}], {flows: [{from: 'ask', to: 'chk', approval: {label: '長がしっかり確認する'}}]});
  const {verdict} = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(tight), {name: 'x.svg', budget: 'cacheOnly'});
  assert.ok(verdict.problems.some(p => p.includes('label "長がしっかり確認する"')), verdict.problems.join('\n'));
  assert.ok(![...verdict.problems, ...verdict.warnings].some(p => p.includes('　')));
  const sl = {type: 'swimlane', lanes: LANES, steps: LANE_STEPS.map(({by: _b, ...s}) => s), colGap: 96, flows: [{from: 'chk', to: 'ok', approval: {label: '長が確認'}}]};
  const r = await renderDeckPptxEdge({slides: [{title: 'p', figure: {version: 1, title: 't', parts: [sl]}}]}, realEngine(), {rasterize: () => PNG});
  const xml = unzipEntry(Buffer.from(r.pptx as Uint8Array), 'ppt/slides/slide1.xml').toString();
  assert.match(xml, /name="arrow: 長が確認/);
  assert.ok(!xml.includes('　'));
});
