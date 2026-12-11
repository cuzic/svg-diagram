// ADR 0096 D4: who does each step. A part lists its owners ({id, label, tone}); a node names its owner with `by` and takes the owner's tone
// (its own tone, focus and highlight win); legend: 'auto' lists each owner under its label, not the tone.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, diagram, flowchart, sequence, steps, swimlane} from '../lib/dsl.ts';
import {figureOwners, resolveOwners, OWNER_TONES, toneLook, type Owner} from '../lib/owners.ts';
import {byField, checkOwners, checkOwnersAcross, ownersField} from '../lib/spec-owners.ts';
import {validateSpec} from '../lib/spec.ts';
import type {LaidOutLegend, LegendItem} from '../lib/types/containers.ts';
import type {SpecIssue} from '../lib/spec-kit.ts';

test.after(() => closeMeasurer());

const OWNERS: Owner[] = [{id: 'ai', label: 'AI の作業', tone: 'accent'}, {id: 'human', label: '人の確認', tone: 'changed'}];
const legendOf = async (...bands: unknown[]): Promise<LegendItem[]> => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue', legend: 'auto'}).add(...(bands as never[])));
  return (laidOut.laidOut.find(b => b.type === 'legend') as LaidOutLegend | undefined)?.items.map(({label, tone, owner}) => ({label, ...(tone ? {tone} : {}), ...(owner ? {owner} : {})})) ?? [];
};
const OWNER_ROWS = [{label: 'AI の作業', tone: 'accent', owner: 'ai'}, {label: '人の確認', tone: 'changed', owner: 'human'}];

test('resolveOwners: a node takes its owner\'s tone, its own tone wins; only the owners that colour a node are used, in their order', () => {
  const r = resolveOwners('t()', OWNERS, [{by: 'human'}, {by: 'ai', tone: 'danger'}, {}, {by: 'human'}], i => `node ${i}`);
  assert.deepEqual(r.tones, ['changed', 'danger', undefined, 'changed']);
  assert.deepEqual(r.used.map(o => o.id), ['human']);
  assert.throws(() => resolveOwners('t()', OWNERS, [{by: 'x'}], i => `node ${i}`), /t\(\): node 0 has by "x", which is not an owner \(owners: ai, human\)/);
  assert.throws(() => resolveOwners('t()', undefined, [{by: 'ai'}], i => `node ${i}`), /but the part lists no owners/);
  assert.throws(() => resolveOwners('t()', [OWNERS[0] as Owner], [], String), /2 to 4 owners/);
  assert.throws(() => resolveOwners('t()', [OWNERS[0] as Owner, {id: 'b', label: 'B', tone: 'accent'}], [], String), /owners "ai" and "b" look the same \(tone accent\)/);
  assert.throws(() => resolveOwners('t()', [OWNERS[0] as Owner, {id: 'b', label: ' ', tone: 'new'}], [], String), /owner "b" needs a label/);
  assert.throws(() => resolveOwners('t()', [OWNERS[0] as Owner, {id: 'b', label: 'B', tone: 'plain' as never}], [], String), /tone plain/);
  assert.throws(() => resolveOwners('t()', [OWNERS[0] as Owner, {id: 'b', label: 'B', tone: 'new'}], [], String), /look the same \(tone new, drawn as accent is\)/, 'accent and new are drawn alike');
  assert.throws(() => resolveOwners('t()', [OWNERS[0] as Owner, {id: 'a:b', label: 'B', tone: 'muted'}], [], String), /must not contain ':'/);
  assert.ok(!OWNER_TONES.includes('plain' as never));
  assert.notEqual(toneLook('accent'), toneLook('changed'));
  assert.equal(toneLook('accent'), toneLook('new'));
  assert.deepEqual([...figureOwners([OWNERS, [OWNERS[0] as Owner]]).keys()], ['ai', 'human']);
  assert.throws(() => figureOwners([OWNERS, [{id: 'ai', label: '別', tone: 'accent'}]]), /owner "ai" is "AI の作業" \(accent\) in one part and "別" \(accent\) in another/);
});

test('each part draws a node in its owner\'s tone and keeps the owners it used for the legend', () => {
  const s = steps([{title: '依頼', by: 'human'}, {title: '下書き', by: 'ai'}, {title: '公開'}], {owners: OWNERS});
  assert.deepEqual(s.children.map(b => b.type === 'box' ? [b.tone, b.by] : []), [['changed', 'human'], ['accent', 'ai'], [undefined, undefined]]);
  assert.deepEqual(s.owners, OWNERS);
  const f = flowchart([{id: 'a', label: '依頼', by: 'human'}, {id: 'b', label: '下書き', by: 'ai', tone: 'danger'}], [{from: 'a', to: 'b'}], {owners: OWNERS});
  assert.deepEqual(f.states.map(x => [x.tone, 'by' in x]), [['changed', false], ['danger', false]]);
  assert.deepEqual(f.owners?.map(o => o.id), ['human'], 'an owner whose only node has its own tone is not listed');
  const q = sequence([{id: 'u', label: '担当', by: 'human'}, {id: 'a', label: '係', by: 'ai'}], [{from: 'u', to: 'a', label: '頼む'}], {owners: OWNERS});
  assert.deepEqual(q.actors.map(a => [a.tone, 'by' in a]), [['changed', false], ['accent', false]]);
  for (const cols of [undefined, 'auto' as const]) {
    const [band] = swimlane([{id: 'h', label: '人'}, {id: 'm', label: '機械'}], [{id: 's1', lane: 'h', title: '依頼', by: 'human'}, {id: 's2', lane: 'm', title: '下書き', by: 'ai'}], {owners: OWNERS, flows: [{from: 's1', to: 's2'}], ...(cols ? {cols} : {})});
    assert.ok(band?.type === 'swimlane');
    assert.deepEqual(band.owners, OWNERS, String(cols));
  }
  // focus and highlight colour the steps themselves: no owner then
  const focused = steps([{title: 'a', by: 'human'}, {title: 'b', by: 'ai'}], {owners: OWNERS, focus: 2});
  assert.equal(focused.owners, undefined);
  const hot = steps([{title: 'a', by: 'human'}, {title: 'b', by: 'ai'}], {owners: OWNERS, highlight: 2});
  assert.deepEqual(hot.owners?.map(o => o.id), ['human']);
  assert.equal(flowchart([{id: 'a', label: 'a', by: 'ai'}, {id: 'b', label: 'b', by: 'human'}], [], {owners: OWNERS, focus: 'a'}).owners, undefined);
  assert.throws(() => steps([{title: 'a', by: 'robot'}, {title: 'b'}], {owners: OWNERS}), /steps\(\): item 1 has by "robot"/);
});

test('legend: \'auto\' lists each owner under its label, not the tone it draws in; once per id across parts; nothing with legend: false', async () => {
  const s = () => steps([{title: '依頼', by: 'human'}, {title: '下書き', by: 'ai'}, {title: '公開'}], {owners: OWNERS});
  assert.deepEqual(await legendOf(s()), OWNER_ROWS);
  // a box of a tone with no owner keeps its tone row, even in an owner's colour (its meaning is not the owner's)
  assert.deepEqual(await legendOf(s(), steps([{title: 'x', tone: 'accent'}, {title: 'y', tone: 'danger'}])), [...OWNER_ROWS, {label: '強調', tone: 'accent'}, {label: '異常・注意', tone: 'danger'}]);
  const lane = () => swimlane([{id: 'h', label: '人'}, {id: 'm', label: '機械'}], [{id: 's1', lane: 'h', title: '依頼', by: 'human'}, {id: 's2', lane: 'm', title: '下書き', by: 'ai'}], {owners: OWNERS, cols: 'auto', flows: [{from: 's1', to: 's2'}]});
  const rows = await legendOf(s(), lane());
  assert.deepEqual(rows.filter(r => r.owner), OWNER_ROWS);
  const {laidOut} = await checkDiagram(diagram({theme: 'blue', legend: false}).add(s()));
  assert.equal(laidOut.laidOut.some(b => b.type === 'legend'), false);
  await assert.rejects(checkDiagram(diagram({theme: 'blue', legend: 'auto'}).add(s(), steps([{title: 'a', by: 'ai'}, {title: 'b'}], {owners: [{id: 'ai', label: '別の名前', tone: 'accent'}, {id: 'x', label: 'X', tone: 'muted'}]}))), /owner "ai" is "AI の作業"/);
});

test('the legend check: owner-coloured nodes need their owner in the legend; an auto legend is complete, events and gateways included', async () => {
  const rules = async (legend: 'auto' | undefined, ...bands: unknown[]) => (await checkDiagram(diagram({theme: 'blue', ...(legend ? {legend} : {})}).add(...(bands as never[])))).verdict.warnings.filter(w => w.startsWith('[legend')).map(w => w.slice(0, w.indexOf(']') + 1));
  const s = () => steps([{title: 'a', by: 'ai'}, {title: 'b', by: 'human'}], {owners: OWNERS});
  assert.deepEqual(await rules(undefined, s()), ['[legend-missing]']);
  assert.deepEqual(await rules('auto', s()), []);
  const marks = () => swimlane([{id: 'x', label: 'X'}, {id: 'y', label: 'Y'}], [{id: 's', lane: 'x', kind: 'start', title: '開始', by: 'ai'}, {id: 'b', lane: 'y', title: 'B', col: 2, by: 'human'}], {owners: OWNERS, flows: [{from: 's', to: 'b'}]});
  assert.deepEqual(await rules('auto', marks()), []);
  const auto = () => swimlane([{id: 'x', label: 'X'}, {id: 'y', label: 'Y'}], [{id: 's', lane: 'x', kind: 'start', title: '開始', by: 'ai'}, {id: 'b', lane: 'y', title: 'B', by: 'human'}], {owners: OWNERS, cols: 'auto', flows: [{from: 's', to: 'b'}]});
  assert.deepEqual(await legendOf(auto()), OWNER_ROWS);
  // an owner id with ':' is refused, not a crash of the legend
  assert.throws(() => steps([{title: 'a', by: 't:ai'}, {title: 'b'}], {owners: [{id: 't:ai', label: 'A', tone: 'accent'}, {id: 'h', label: 'H', tone: 'muted'}]}), /must not contain ':'/);
});

test('a spec\'s owners and by: the schema, each by names an owner, two owners never share a tone, one id is one owner in the figure', () => {
  const spec = (...parts: object[]) => ({version: 1, title: 't', legend: 'auto', parts});
  const ok = [{id: 'ai', label: 'AI', tone: 'accent'}, {id: 'h', label: '人', tone: 'muted'}];
  for (const part of [
    {type: 'steps', owners: ok, items: [{title: 'a', by: 'ai'}, {title: 'b', by: 'h'}]},
    {type: 'flowchart', owners: ok, nodes: [{id: 'a', label: 'a', by: 'ai'}], edges: []},
    {type: 'swimlane', owners: ok, lanes: [{id: 'l', label: 'L'}], steps: [{id: 's', lane: 'l', title: 'a', by: 'h'}]},
    {type: 'sequence', owners: ok, actors: [{id: 'u', label: 'U', by: 'h'}, {id: 'v', label: 'V'}], steps: [{from: 'u', to: 'v', label: 'm'}]},
  ]) assert.deepEqual(validateSpec(spec(part)), [], part.type);
  const at = (...parts: object[]) => validateSpec(spec(...parts)).map(x => `${x.path}: ${x.message}`);
  assert.deepEqual(at({type: 'steps', owners: [ok[0], {id: 'h', label: '人', tone: 'new'}], items: [{title: 'a', by: 'zz'}, {title: 'b'}]}), [
    'parts[0].owners[1].tone: is new, which looks the same as owner "ai"\'s colour (accent and new are drawn alike): give each owner a colour of its own',
    'parts[0].items[0].by: "zz" is not an owner (owners: ai, h)',
  ]);
  assert.deepEqual(at({type: 'sequence', actors: [{id: 'u', label: 'U', by: 'ai'}], steps: [{self: 'u', label: 'm'}]}), ['parts[0].actors[0].by: "ai" names an owner, but the part has no owners']);
  assert.deepEqual(at({type: 'steps', owners: ok, items: [{title: 'a', by: 'ai'}, {title: 'b'}]}, {type: 'steps', owners: [{id: 'ai', label: '別', tone: 'accent'}, ok[1]], items: [{title: 'a'}, {title: 'b'}]}),
    ['parts[1].owners[0]: owner "ai" is "AI" (accent) in parts[0]: one id is one owner in the figure, so give it the same label and tone, or another id']);
  assert.deepEqual(at({type: 'steps', owners: [ok[0]], items: [{title: 'a'}, {title: 'b'}]}).map(x => x.split(':')[0]), ['parts[0].owners']);
  assert.deepEqual(at({type: 'steps', owners: [ok[0], {id: 'a:b', label: 'B', tone: 'danger'}], items: [{title: 'a'}, {title: 'b'}]}), ['parts[0].owners[1].id: "a:b" must not contain \':\'']);
  assert.equal(ownersField('steps').maxItems, 4);
  assert.equal(byField().type, 'string');
  const issues: SpecIssue[] = [];
  checkOwners({owners: [ok[0], ok[0]]}, 'p', issues, [{by: 'nope', path: 'p.n'}]);
  checkOwnersAcross([{owners: ok}, {owners: [{id: 'h', label: '人', tone: 'danger'}]}], issues);
  assert.deepEqual(issues.map(i => i.path), ['p.owners[1].id', 'p.owners[1].tone', 'p.n', 'parts[1].owners[0]']);
});
