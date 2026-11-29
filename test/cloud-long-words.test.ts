import assert from 'node:assert/strict';
import {test} from 'node:test';
import {breakOverlongAtoms} from '../lib/wrap.ts';
import {cloud, diagram, renderDiagram} from '../lib/dsl.ts';

// A word with no break in it (a URL, a long katakana run) must not widen a cloud box past its column: the boxes would overlap.
const URL_LIKE = `https://example.com/${'a'.repeat(44)}`;
const KATAKANA = 'ア'.repeat(80);
const ASSUMPTION = `https://example.com/${'x'.repeat(300)}`;

for (const wrap of ['bunsetsu', undefined] as const) {
  for (const [name, d] of [['URL-like', URL_LIKE], ['long katakana', KATAKANA]] as const) {
    test(`cloud: a ${name} box breaks per character (wrap: ${wrap ?? 'default'})`, async () => {
      const r = await renderDiagram(diagram({theme: 'blue', ...(wrap ? {wrap} : {})}).add(cloud({a: 'A', b: 'B', c: 'C', d, d2: 'D2'}, {assumptions: [{on: 'bd', text: ASSUMPTION}]})), {name: 'x', budget: 'cacheOnly'});
      assert.equal(r.verdict.ok, true, JSON.stringify(r.verdict.problems));
      const nodes = findCloud(r.laidOut);
      for (const n of nodes.nodes) assert.ok(n.w <= 220, `box ${n.key} is ${n.w}px, wider than its column`);
      assert.ok(nodes.texts.every(t => t.text.length < ASSUMPTION.length), 'no text keeps a whole long word on one line: ' + JSON.stringify(nodes.texts.map(t => t.text)));
      assert.ok(nodes.texts.filter(t => t.text.includes('xxxx')).length > 1, 'the assumption wraps onto several lines');
    });
  }
}

type CloudOut = {type: 'cloud'; nodes: {key: string; w: number}[]; texts: {text: string}[]};
function findCloud(v: unknown): CloudOut {
  const seen: unknown[] = [v];
  while (seen.length) {
    const cur = seen.pop();
    if (cur && typeof cur === 'object') {
      if ((cur as {type?: string}).type === 'cloud') return cur as CloudOut;
      seen.push(...Object.values(cur));
    }
  }
  throw new Error('no cloud band in the layout');
}

test('breakOverlongAtoms cuts only the multi-character atoms wider than the line into characters', () => {
  const width = (a: string): number => [...a].length * 10;
  assert.deepEqual(breakOverlongAtoms(['ab', 'abcdef', 'あ', ' '], width, 30), ['ab', 'a', 'b', 'c', 'd', 'e', 'f', 'あ', ' ']);
});
