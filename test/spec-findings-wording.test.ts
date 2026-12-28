// #744: findings of a JSON spec name their fix in the spec's own fields, not as the DSL or the CLI writes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {inSpecWording} from '../lib/spec-result.ts';
import {renderSpec} from '../lib/spec-render.ts';

const parts = new Set(['causeTree']);

test('a DSL call becomes the spec field it sets; one the spec cannot write stays', () => {
  assert.equal(inSpecWording("diagram({accept: {'toc-ude-count': '部分図のため'}}) で許容する", parts), 'spec の最上位に "accept": {"toc-ude-count": "部分図のため"} で許容する');
  assert.equal(inSpecWording('causeTree({roleTags: true}) で役割を文字にする', parts), 'causeTree の部品に "roleTags": true で役割を文字にする');
  assert.equal(inSpecWording("diagram({legend: 'auto'}) を付ける", parts), 'spec の最上位に "legend": "auto" を付ける');
  assert.equal(inSpecWording('gantt({today: x}) と diagram({tones: {}})', parts), 'gantt({today: x}) と diagram({tones: {}})');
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
});
