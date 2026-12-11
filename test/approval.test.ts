// ADR 0096 D4: the approval chip on an arrow ("a person checks here"), for steps: `approvals: [{after, label, icon, by, tone}]`. The chip
// sits on the arrow after step `after`, only the gap with a chip widens (to that chip; D4 reviewed), and a row too narrow for that is an error that
// says the width it needs. Its colour is its own tone, else its owner's, else `changed`.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, diagram, steps} from '../lib/dsl.ts';
import {APPROVAL_MAX, approvalAt, approvalChip, approvalIcon, approvalParts, approvalSize} from '../lib/approval.ts';
import {renderApproval} from '../lib/emit-approval.ts';
import {APPROVAL_ARM_IN, APPROVAL_ARM_OUT, approvalGaps} from '../lib/layout-row.ts';
import {approvalProps} from '../lib/spec-approval.ts';
import {approvalDrawable, approvalXml} from '../lib/pptx/approval.ts';
import {BUNDLED_ICONS} from '../lib/icons-bundled.ts';
import {GATE_GLYPH, GATE_PATH, lineGlyph} from '../lib/icon-gate.ts';
import {validateSpec} from '../lib/spec.ts';
import {renderSpec} from '../lib/spec-render.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {NO_TONES, ROLES} from '../lib/tokens.ts';
import type {Owner} from '../lib/owners.ts';
import type {LaidOutLegend, LaidOutRow} from '../lib/types/containers.ts';
import {realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

const OWNERS: Owner[] = [{id: 'ai', label: 'AI の作業', tone: 'muted'}, {id: 'human', label: '人の確認', tone: 'accent'}];
const noIcon = (name: string): never => { throw new Error(`no icon ${name}`); };
const widthOf = (t: string, size: number) => [...t].length * size;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('approvalChip: one line of at most 16 characters; the tone is its own, else its owner\'s, else changed; the icon is gate by default', () => {
  const c = approvalChip('t', {label: '人が確認'}, undefined, noIcon);
  assert.deepEqual({label: c.label, icon: c.icon, tone: c.tone}, {label: '人が確認', icon: 'gate', tone: 'changed'});
  assert.deepEqual(c.glyph, BUNDLED_ICONS.gate);
  assert.deepEqual(lineGlyph(GATE_PATH), GATE_GLYPH, 'the gate on its own is the bundled gate');
  assert.equal(approvalChip('t', {label: 'a', by: 'human'}, OWNERS, noIcon).tone, 'accent');
  assert.equal(approvalChip('t', {label: 'a', by: 'human', tone: 'danger'}, OWNERS, noIcon).tone, 'danger');
  assert.equal(approvalChip('t', {label: 'a', icon: 'key', iconGlyph: BUNDLED_ICONS.key}, undefined, noIcon).glyph, BUNDLED_ICONS.key);
  assert.equal(approvalChip('t', {label: 'a', icon: 'mine'}, undefined, () => BUNDLED_ICONS.pin).glyph, BUNDLED_ICONS.pin, 'a name without a glyph is looked up');
  assert.throws(() => approvalChip('t', {label: ' '}, undefined, noIcon), /t: an approval needs a label/);
  assert.throws(() => approvalChip('t', {label: 'a\nb'}, undefined, noIcon), /is one line/);
  assert.throws(() => approvalChip('t', {label: 'あ'.repeat(APPROVAL_MAX + 1)}, undefined, noIcon), /has 17 characters; a chip holds 16 at most/);
  assert.doesNotThrow(() => approvalChip('t', {label: 'あ'.repeat(APPROVAL_MAX)}, undefined, noIcon));
  assert.throws(() => approvalChip('t', {label: 'a', tone: 'solid' as never}, undefined, noIcon), /approval tone solid/);
  assert.throws(() => approvalChip('t', {label: 'a', by: 'x'}, OWNERS, noIcon), /approval by "x", which is not an owner \(owners: ai, human\)/);
  assert.throws(() => approvalChip('t', {label: 'a', by: 'x'}, undefined, noIcon), /but the part lists no owners/);
  assert.throws(() => approvalChip('t', null as never, undefined, noIcon), /an approval is \{label/);
});

test('the chip\'s size and parts: the icon grows with the text, the chip sits on the 4px grid and holds the icon and the label', () => {
  const s = approvalSize('確認', ROLES, widthOf);
  assert.equal(approvalIcon(ROLES), 16);
  assert.equal(approvalIcon({...ROLES, note: 24}), 28);
  assert.equal(s.w % 4, 0);
  assert.equal(s.h % 4, 0);
  assert.ok(s.w >= 2 * 8 + 16 + 4 + 2 * ROLES.note);
  const c = approvalAt({label: '確認', icon: 'gate', glyph: BUNDLED_ICONS.gate, tone: 'changed'}, 100, 50, ROLES, widthOf);
  assert.deepEqual([c.x + c.w / 2, c.y + c.h / 2].map(Math.round), [100, 50]);
  const p = approvalParts(c, ROLES);
  assert.ok(p.icon.x >= c.x && p.icon.y >= c.y && p.icon.y + p.icon.size <= c.y + c.h);
  assert.ok(p.text.x > p.icon.x + p.icon.size && p.text.y < c.y + c.h);
  const svg = renderApproval(c, 'blue', NO_TONES, ROLES);
  assert.match(svg, /<rect [^>]*rx="8"[^>]*stroke-width="2"\/>/);
  assert.match(svg, /data-icon="gate"/);
  assert.match(svg, /font-weight="700"[^>]*>確認<\/text>/);
  assert.match(renderApproval({...c, tone: 'danger'}, 'blue', NO_TONES, ROLES), /stroke-dasharray="6,4"/, 'a dashed tone stays dashed');
  assert.doesNotMatch(renderApproval({...c, tone: 'danger'}, 'blue', NO_TONES, ROLES, true), /stroke-dasharray/, 'dimmed: muted, no dash');
});

test('steps({approvals}): the chips on the band, the owner a chip takes its colour from in the legend, the errors', () => {
  const s = steps([{title: 'a', by: 'ai'}, {title: 'b', by: 'ai'}, {title: 'c'}], {owners: OWNERS, approvals: [{after: 2, label: '人が確認', by: 'human'}]});
  assert.deepEqual(s.approvals?.map(a => [a.after, a.label, a.tone]), [[2, '人が確認', 'accent']]);
  assert.deepEqual(s.owners?.map(o => o.id), ['ai', 'human'], 'human colours only the chip, and is listed');
  const own = steps([{title: 'a', by: 'ai'}, {title: 'b', by: 'ai'}], {owners: OWNERS, approvals: [{after: 1, label: 'x', by: 'human', tone: 'danger'}]});
  assert.deepEqual(own.owners?.map(o => o.id), ['ai'], 'a chip with its own tone does not show its owner\'s colour');
  assert.equal(steps([{title: 'a'}, {title: 'b'}]).approvals, undefined);
  const two = [{title: 'a'}, {title: 'b'}];
  assert.throws(() => steps(two, {approvals: [{after: 2, label: 'x'}]}), /approvals\[0\]: after must be a step 1\.\.1/);
  assert.throws(() => steps(two, {approvals: [{after: 0, label: 'x'}]}), /after must be a step/);
  assert.throws(() => steps([...two, {title: 'c'}], {approvals: [{after: 1, label: 'x'}, {after: 1, label: 'y'}]}), /approvals\[1\]: the arrow after step 1 already has an approval/);
  assert.throws(() => steps(two, {arrows: false, approvals: [{after: 1, label: 'x'}]}), /but arrows is false/);
  assert.throws(() => steps(two, {approvals: [{after: 1, label: 'x', by: 'human'}]}), /steps\(\): approvals\[0\]: approval by "human", but the part lists no owners/);
  assert.throws(() => steps(two, {approvals: {after: 1} as never}), /approvals is a list/);
});

test('layout: a gap with a chip widens to its chip, the others keep the row\'s gap; each chip sits on its arrow between the boxes, clear of them, the arrowhead left out', async () => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(steps([{title: '下書き'}, {title: '照合'}, {title: '判断'}, {title: '送付'}], {approvals: [{after: 2, label: '人が確認'}, {after: 3, label: '承認'}]})));
  const row = laidOut.laidOut.find(b => b.type === 'row') as LaidOutRow;
  const gaps = row.children.slice(1).map((c, i) => c.x - (row.children[i]!.x + row.children[i]!.w));
  const chips = row.approvals ?? [];
  assert.equal(chips.length, 2);
  for (const c of chips) assert.ok(gaps[c.after - 1]! >= c.w + APPROVAL_ARM_IN + APPROVAL_ARM_OUT - 4, `gap ${gaps[c.after - 1]} for the chip of ${c.w}`);
  assert.ok(gaps[0]! <= 20, `the gap with no chip keeps the row's gap: ${gaps[0]}`);
  assert.deepEqual(new Set(row.children.map(c => c.w)).size, 1, 'the boxes stay as wide as each other');
  for (const c of chips) {
    const l = row.children[c.after - 1]!, r = row.children[c.after]!, arrow = row.arrows[c.after - 1]!;
    assert.ok(c.x >= l.x + l.w + APPROVAL_ARM_IN - 1 && c.x + c.w <= r.x - APPROVAL_ARM_OUT + 1, `chip ${c.label} between its boxes, the arrowhead clear`);
    assert.ok(c.y < arrow.y1 && c.y + c.h > arrow.y1, 'on the arrow');
  }
  assert.deepEqual(verdict.problems, []);
  // a row with no chip keeps its gap
  const plain = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(steps([{title: 'a'}, {title: 'b'}])));
  const p = plain.laidOut.laidOut.find(b => b.type === 'row') as LaidOutRow;
  assert.equal(p.approvals, undefined);
  assert.ok(p.children[1]!.x - p.children[0]!.x - p.children[0]!.w <= 20, 'the declared gap');
});

test('a row too narrow for the chips is an error that says the width it needs', async () => {
  const items = Array.from({length: 6}, (_, i) => ({title: `手順${i + 1}`}));
  await assert.rejects(checkDiagram(diagram({theme: 'blue', title: 't', width: 600}).add(steps(items, {approvals: [{after: 1, label: 'あいうえおかきくけこさしすせそた'}]}))), /steps\(\): the approval chips need gaps of \d+px after step 1 between the 6 steps, which leaves the steps under 80px in a row \d+px wide: the row needs \d+px/);
  const ctx = {roles: ROLES, widthOf};
  assert.deepEqual(approvalGaps({children: [], approvals: []}, 16, 900, ctx), []);
  const chip = {after: 2, label: '確認', icon: 'gate', glyph: BUNDLED_ICONS.gate, tone: 'changed' as const};
  const need = Math.ceil((approvalSize('確認', ROLES, widthOf).w + APPROVAL_ARM_IN + APPROVAL_ARM_OUT) / 4) * 4;
  assert.deepEqual(approvalGaps({children: [{} as never, {} as never, {} as never], approvals: [chip]}, 16, 900, ctx), [0, need - 16], 'only the gap after step 2');
  assert.deepEqual(approvalGaps({children: [{} as never, {} as never, {} as never], approvals: [chip]}, 400, 900, ctx), [0, 0], 'a wider gap stays');
});

test('legend: \'auto\' lists the owner only a chip is coloured by; the figure checks pass', async () => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', legend: 'auto'}).add(steps([{title: 'a', by: 'ai'}, {title: 'b', by: 'ai'}], {owners: OWNERS, approvals: [{after: 1, label: '確認', by: 'human'}]})));
  const legend = laidOut.laidOut.find(b => b.type === 'legend') as LaidOutLegend;
  assert.deepEqual(legend.items.map(i => i.owner), ['ai', 'human']);
  assert.deepEqual(verdict.warnings.filter(w => w.startsWith('[legend')), []);
});

test('a spec\'s approvals: the schema, after is an arrow there is, one chip per arrow, one line, by names an owner', async () => {
  const spec = (part: object) => ({version: 1, title: 't', parts: [part]});
  const part = {type: 'steps', owners: OWNERS, items: [{title: '下書き', by: 'ai'}, {title: '照合', by: 'ai'}, {title: '判断', by: 'human'}], approvals: [{after: 2, label: '人が確認', by: 'human', icon: 'key'}]};
  assert.deepEqual(validateSpec(spec(part)), []);
  const at = (p: object) => validateSpec(spec(p)).map(x => `${x.path}: ${x.message}`);
  assert.deepEqual(at({...part, approvals: [{after: 3, label: 'a'}, {after: 1, label: 'b', by: 'zz'}, {after: 1, label: 'd'}]}), [
    'parts[0].approvals[1].by: "zz" is not an owner (owners: ai, human)',
    'parts[0].approvals[0].after: is step 3, but the last arrow leaves step 2 (there are 3 steps)',
    'parts[0].approvals[2].after: the arrow after step 1 already has an approval (one chip per arrow)',
  ]);
  assert.ok(at({...part, approvals: [{after: 1, label: 'b\nc'}]}).some(m => m.startsWith('parts[0].approvals[0].label')), 'one line');
  assert.ok(at({...part, approvals: [{after: 1, label: 'あ'.repeat(17)}]}).some(m => m.startsWith('parts[0].approvals[0].label')));
  assert.ok(at({...part, approvals: [{after: 1}]}).some(m => m.startsWith('parts[0].approvals[0]')), 'label is required');
  assert.ok(at({...part, approvals: [{after: 1, label: 'a', icon: 'shield'}]}).some(m => m.startsWith('parts[0].approvals[0].icon')), 'a bundled icon only');
  assert.deepEqual(Object.keys(approvalProps()), ['label', 'icon', 'by', 'tone']);
  const r = await renderSpec(spec(part));
  assert.match(r.svg ?? '', /data-icon="key"/);
  assert.match(r.svg ?? '', />人が確認<\/text>/);
});

test('PowerPoint: the chip is native shapes over its arrow (a rounded frame holding the label, the icon a freeform), grouped', async () => {
  const part = {type: 'steps', owners: OWNERS, items: [{title: '下書き', by: 'ai'}, {title: '照合', by: 'ai'}, {title: '判断', by: 'human'}], approvals: [{after: 2, label: '人が確認', by: 'human'}]};
  const r = await renderDeckPptxEdge({slides: [{title: 'p', figure: {version: 1, title: 't', parts: [part]}}]}, realEngine(), {rasterize: () => PNG});
  assert.deepEqual(r.issues, []);
  const xml = unzipEntry(Buffer.from(r.pptx as Uint8Array), 'ppt/slides/slide1.xml').toString();
  assert.equal((xml.match(/<p:pic>/g) ?? []).length, 0);
  assert.match(xml, /<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\d+" name="approval: 人が確認"\/>.*?prst="roundRect".*?人が確認.*?name="icon gate"/s);
  // after the arrows: drawn over them
  assert.ok(xml.lastIndexOf('row-arrow-1') < xml.indexOf('name="approval: 人が確認"'));
  const c = approvalAt({label: '確認', icon: 'ring', glyph: {vb: [0, 0, 24], body: '<circle r="2"/>'}, tone: 'changed'}, 50, 50, ROLES, widthOf);
  const ctx = {ld: {day: 'blue', roles: ROLES}, tones: NO_TONES, fonts: {sans: 'x', mono: 'y'}, next: (() => { let n = 10; return () => n++; })()} as never;
  assert.equal(approvalDrawable(c, ctx), false, 'a project icon of circles: the figure stays a picture');
  assert.equal(approvalDrawable({...c, glyph: BUNDLED_ICONS.gate}, ctx), true);
  assert.match(approvalXml({...c, glyph: BUNDLED_ICONS.gate}, ctx), /name="approval: 確認"/);
});

test('the dark appearance: the chip is recoloured with the figure and passes the checks (contrast included); every tone a chip takes', async () => {
  const {renderDiagram} = await import('../lib/dsl/render.ts');
  for (const tone of ['changed', 'accent', 'danger', 'muted', 'new', 'removed', 'plain', 'c1', 'c6'] as const) {
    for (const appearance of ['light', 'dark'] as const) {
      const {svg, verdict} = await renderDiagram(diagram({theme: 'blue', title: 't', medium: 'doc', appearance}).add(steps([{title: 'a'}, {title: 'b'}], {approvals: [{after: 1, label: '確認', tone}]})), {name: 'x.svg', budget: 'cacheOnly'});
      assert.deepEqual(verdict.problems, [], `${tone} ${appearance}`);
      assert.match(svg, /data-icon="gate"/);
    }
  }
});

test('review fixes: a fill slide searches a smaller scale; owners are checked before approvals; dimmed chips; the chip in the checks', async () => {
  const {findFillScale} = await import('../lib/slide-fill.ts');
  const {TooWideError} = await import('../lib/too-wide.ts');
  // a scale whose chips do not fit is "too big", as for a math part: the search settles below it
  const scale = await findFillScale(1000, 1.8, async s => { if (s > 1.3) throw new TooWideError('too wide'); return 100; });
  assert.ok(scale > 1.2 && scale <= 1.3, String(scale));
  await assert.rejects(findFillScale(1000, 1.8, async s => { if (s > 1.3) throw new Error('other'); return 100; }), /other/);
  const items = Array.from({length: 6}, (_, i) => ({title: `手順${i + 1}`}));
  await assert.rejects(checkDiagram(diagram({theme: 'blue', title: 't', width: 600}).add(steps(items, {approvals: [{after: 1, label: 'あいうえおかきくけこさしすせそた'}]}))), (e: unknown) => e instanceof TooWideError);
  assert.throws(() => steps([{title: 'a'}, {title: 'b'}], {owners: {} as never, approvals: [{after: 1, label: 'x', by: 'a'}]}), /owners lists 2 to 4 owners/);
  // spotlight on one step: a chip between two dimmed steps is dimmed, one beside the lit step is not
  const {renderDiagram} = await import('../lib/dsl/render.ts');
  const four = [{title: 'a'}, {title: 'b'}, {title: 'c'}, {title: 'd'}];
  const {svg} = await renderDiagram(diagram({theme: 'blue', title: 't', spotlight: 's#4'}).add(steps(four, {id: 's', approvals: [{after: 1, label: '前', tone: 'danger'}, {after: 3, label: '後', tone: 'danger'}]})), {name: 'x.svg', budget: 'cacheOnly'});
  const chipRect = (label: string) => svg.match(new RegExp(`<rect [^>]*stroke-width="2"[^>]*/>\\s*<g [^>]*>.*?</g>\\s*<text [^>]*>${label}</text>`, 's'))?.[0] ?? '';
  assert.doesNotMatch(chipRect('前'), /stroke-dasharray/, 'between two dimmed steps: muted, not the danger dash');
  assert.match(chipRect('後'), /stroke-dasharray="6,4"/, 'beside the lit step: its own tone');
  // the chip's text size and rect are seen by the checks and the inventory
  const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(steps([{title: 'a'}, {title: 'b'}], {approvals: [{after: 1, label: '確認'}]})));
  const row = laidOut.laidOut.find(b => b.type === 'row') as LaidOutRow;
  assert.equal(row.approvals?.[0]?.size, ROLES.note);
  const {rowOutputDefinition} = await import('../lib/row-output.ts');
  assert.ok(rowOutputDefinition.verify?.rects?.(row as never).some(r => r.label === 'approval: 確認'));
  assert.ok([...(rowOutputDefinition.textSizes?.(row as never) ?? [])].includes(ROLES.note));
});

test('D4 reviewed: one chip in a row of 5 with a way back widens only its own gap; the boxes lose a fifth of that, not four gaps\' worth', async () => {
  const items = [{title: '申込書を受け取る', by: 'ai'}, {title: '記入もれを調べる', by: 'ai'}, {title: '書類を照らす', by: 'ai'}, {title: '可否を決める', by: 'human'}, {title: '会員証を送る', by: 'ai'}];
  const fig = (approvals?: {after: number; label: string; by: string}[]) => diagram({theme: 'blue', title: 't', legend: 'auto'}).add(steps(items, {numbered: true, owners: OWNERS, loopBack: {from: 4, to: 2, label: '差し戻し'}, ...(approvals ? {approvals} : {})}));
  const rowOf = async (approvals?: {after: number; label: string; by: string}[]) => { const r = await checkDiagram(fig(approvals)); return {row: r.laidOut.laidOut.find(b => b.type === 'row') as LaidOutRow, verdict: r.verdict}; };
  const gapsOf = (row: LaidOutRow) => row.children.slice(1).map((c, i) => c.x - (row.children[i]!.x + row.children[i]!.w));
  const plain = (await rowOf()).row, {row, verdict} = await rowOf([{after: 4, label: '承認', by: 'human'}]);
  const g0 = gapsOf(plain), g1 = gapsOf(row), chip = row.approvals![0]!;
  for (const k of [0, 1, 2]) assert.ok(g1[k]! >= 16 && g1[k]! <= g0[k]!, `the gap without a chip keeps the row's gap (16, or the 4px the grid spreads): ${g1[k]} vs ${g0[k]}`);
  assert.ok(g1[3]! >= chip.w + APPROVAL_ARM_IN + APPROVAL_ARM_OUT - 4);
  const lost = plain.children[0]!.w - row.children[0]!.w;
  assert.ok(lost <= Math.ceil((g1[3]! - g0[3]!) / 5 / 4) * 4 + 4, `each box loses about a fifth of the widening: ${lost}`);
  assert.ok(row.children.at(-1)!.x + row.children.at(-1)!.w <= row.x + row.w);
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual(verdict.warnings.filter(w => w.startsWith('[text-narrow-wrap')), []);
});

test('D4 reviewed, review fix: a hand-made cols row with chips is an error (its column edges are shared, one gap cannot widen)', async () => {
  const {row: rowOf, box} = await import('../lib/dsl.ts');
  const r = rowOf([box({title: 'a'}), box({title: 'b'})], {cols: 2});
  const chip = {after: 1, label: '確認', icon: 'gate', glyph: BUNDLED_ICONS.gate, tone: 'changed' as const};
  await assert.rejects(checkDiagram(diagram({theme: 'blue', title: 't'}).add({...r, approvals: [chip]} as never)), /approval chips go on a row without cols/);
});
