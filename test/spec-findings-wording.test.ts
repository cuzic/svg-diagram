// #744: findings of a JSON spec name their fix in the spec's own fields, not as the DSL or the CLI writes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldsOf, inSpecWording} from '../lib/spec-result.ts';
import {renderSpec} from '../lib/spec-render.ts';

const parts = new Set(['causeTree']);

test('a DSL call becomes the spec field it sets; one the spec cannot write stays', () => {
  assert.equal(inSpecWording("diagram({accept: {'toc-ude-count': '部分図のため'}}) で許容する", parts), 'spec の最上位に "accept": {"toc-ude-count": "部分図のため"} で許容する');
  assert.equal(inSpecWording('causeTree({roleTags: true}) で役割を文字にする', parts, false, () => true), 'causeTree の部品に "roleTags": true で役割を文字にする');
  assert.equal(inSpecWording("diagram({legend: 'auto'}) を付ける", parts), 'spec の最上位に "legend": "auto" を付ける');
  assert.equal(inSpecWording('gantt({today: x}) と diagram({tones: {}})', parts), 'gantt({today: x}) と diagram({tones: {}})');
});

test('texts with a colon or a quote stay whole in the JSON (#750 review m2)', () => {
  assert.equal(inSpecWording("diagram({accept: {'r': '部分図, note: 参照'}})", parts), 'spec の最上位に "accept": {"r": "部分図, note: 参照"}');
  assert.equal(inSpecWording(`diagram({accept: {'r': "it's ok"}})`, parts), `spec の最上位に "accept": {"r": "it's ok"}`);
});

test('a field the part does not have in the spec is not offered (#750 review M1)', () => {
  const fields = (type: string, key: string) => type === 'causeTree' && key === 'roleTags';
  assert.equal(inSpecWording('causeTree({roleTags: true}) と causeTree({mirrorOf: x})', parts, false, fields), 'causeTree の部品に "roleTags": true と causeTree({mirrorOf: x})');
});

test('a parenthesis that says more than the CLI route keeps the rest (#750 review m1)', () => {
  assert.equal(inSpecWording("（diagram({tones: {}}) か .svg-diagram.json の \"tones\" で色を変える。または片方を solid にする）", parts, true), '（diagram({tones: {}}) で色を変える。または片方を solid にする）');
});

test('what only the CLI or a project file does is left out for a host without them (noCli), kept for the CLI', () => {
  assert.equal(inSpecWording(`許容するなら diagram({accept: {'r': '理由'}}) か .svg-diagram.json の {"accept": {"r": "理由"}}（詳しくは check --explain r）`, parts, true), '許容するなら spec の最上位に "accept": {"r": "理由"}');
  assert.equal(inSpecWording('どちらかに揃える（揃える語を .svg-diagram.json の "terms" に書くと、全ての図で見張る）', parts, true), 'どちらかに揃える');
  assert.equal(inSpecWording('どちらかに揃える（揃える語を .svg-diagram.json の "terms" に書くと、全ての図で見張る）', parts), 'どちらかに揃える（揃える語を .svg-diagram.json の "terms" に書くと、全ての図で見張る）');
  assert.equal(inSpecWording('accept で許容する（確認は preview --gray）', parts, true), 'accept で許容する');
});

test('a causeTree spec: roleTags is a field, and its findings say how to write their fix in the spec', async () => {
  const spec = (extra: object) => ({version: 1, title: 't', parts: [{type: 'causeTree', tree: 'crt', ...extra, nodes: [{id: 'r', label: '根っこ', role: 'root'}, {id: 'u', label: '困りごと', role: 'ude'}], links: [{from: 'r', to: 'u'}]}]});
  const before = await renderSpec(spec({}) as never);
  const text = before.findings.map(f => f.message).join('\n');
  assert.doesNotMatch(text, /causeTree\(\{|diagram\(\{/);
  assert.match(text, /"roleTags": true/);
  const tagged = await renderSpec(spec({roleTags: {root: '真因'}}) as never);
  assert.deepEqual(tagged.issues, []);
  assert.ok(!tagged.findings.some(f => f.rule === 'toc-role-indistinct'));
  assert.match(tagged.svg ?? '', /真因/);
});

test('drawn on the edge (MCP: no CLI, no project file), the fixes leave out .svg-diagram.json and the CLI commands', async () => {
  const {renderSpecEdge} = await import('../lib/spec-edge.ts');
  const {realEngine} = await import('./helpers/text-engine.ts');
  const r = await renderSpecEdge({version: 1, title: 'T', legend: 'auto', parts: [{type: 'mindmap', root: {label: 'R', children: [{label: 'A', tone: 'new'}, {label: 'B', tone: 'accent'}]}}]}, realEngine());
  const text = r.findings.map(f => `${f.message} ${f.fix ?? ''}`).join('\n');
  assert.ok(r.findings.some(f => f.rule === 'legend-swatch-identical'), text);
  assert.doesNotMatch(text, /\.svg-diagram\.json|check --|preview --/);
  assert.doesNotMatch(text, /diagram\(\{tones\}\)|（または/, 'the spec has no tones: only retuning one tone is left');
  assert.match(text, /片方のトーンを替える/);
});

test('fieldsOf reads the fields from the parts\' schemas', () => {
  const has = fieldsOf([{type: 'causeTree', schema: {type: 'object', properties: {roleTags: {}}}}]);
  assert.equal(has('causeTree', 'roleTags'), true);
  assert.equal(has('causeTree', 'mirrorOf'), false);
  assert.equal(has('quadrant', 'roleTags'), false);
});
