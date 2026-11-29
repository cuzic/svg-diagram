import assert from 'node:assert/strict';
import {test} from 'node:test';
import {layoutCloudBand} from '../lib/cloud.ts';
import {cloud, diagram, renderDiagram} from '../lib/dsl.ts';
import {graphemes, splitAtoms} from '../lib/atoms.ts';
import {ROLES} from '../lib/tokens.ts';
import {measureNode} from '../lib/tree.ts';
import {breakOverlongAtoms} from '../lib/wrap.ts';
import type {WrapMode} from '../lib/types/core.ts';

// A word with no break in it (a URL, a long katakana run) must not widen a cloud box past its column: the boxes would overlap.
const PAD_X = 14; // lib/tree.ts
const COLUMN = 220; // the default maxNodeW
const URL_LIKE = `https://example.com/${'a'.repeat(44)}`;
const KATAKANA = 'ア'.repeat(80);
const ASSUMPTION = `https://example.com/${'x'.repeat(300)}`;

type CloudOut = {type: 'cloud'; w: number; nodes: {key: string; w: number}[]; texts: {text: string; size: number; bold?: boolean}[]};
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

for (const wrap of ['bunsetsu', undefined] as const) {
  for (const [name, d] of [['URL-like', URL_LIKE], ['long katakana', KATAKANA]] as const) {
    test(`cloud: a ${name} box breaks per character (wrap: ${wrap ?? 'default'})`, async () => {
      const r = await renderDiagram(diagram({theme: 'blue', ...(wrap ? {wrap} : {})}).add(cloud({a: 'A', b: 'B', c: 'C', d, d2: 'D2'}, {assumptions: [{on: 'bd', text: ASSUMPTION}]})), {name: 'x', budget: 'cacheOnly'});
      assert.equal(r.verdict.ok, true, JSON.stringify(r.verdict.problems));
      const band = findCloud(r.laidOut);
      for (const n of band.nodes) assert.ok(n.w <= COLUMN, `box ${n.key} is ${n.w}px, wider than its column`);
      assert.ok(band.texts.filter(t => t.text.includes('xxxx')).length > 1, 'the assumption wraps onto several lines');
      assert.ok(band.texts.every(t => t.text.length < ASSUMPTION.length), 'no text keeps a whole long word on one line');
    });
  }
}

// A width function with kerning: a word of several characters is narrower than the sum of its characters, as a shaped word is.
const widthOf = (a: string): number => [...a].length * 8 - ([...a].length > 1 ? 2 : 0);
const env = (wrap: WrapMode) => ({wrap, keepWords: false});

for (const wrap of ['phrase', 'bunsetsu'] as const) {
  for (const maxNodeW of [150, undefined]) {
    test(`layoutCloudBand: boxes and assumptions stay inside their widths (maxNodeW ${maxNodeW ?? 'default'}, ${wrap})`, () => {
      const col = maxNodeW ?? COLUMN, W = 940;
      const band = {a: 'AVAV AVAV', b: 'B', c: `AVAV ${'W'.repeat(60)}`, d: `https://${'ab'.repeat(40)}`, d2: 'ア'.repeat(70), maxNodeW, assumptions: [{on: 'bd' as const, text: ASSUMPTION, injection: `x${ASSUMPTION}`}]};
      const out = layoutCloudBand({type: 'cloud', ...band} as never, 0, 0, W, widthOf as never, ROLES, env(wrap));
      for (const n of out.nodes) assert.ok(n.w <= col, `box ${n.key}: ${n.w} > ${col}`);
      const boxLines = out.texts.filter(t => t.bold);
      // the pieces of a cut word are packed by their own widths: the sum over atoms may exceed the packed width by the kerning of each atom
      for (const t of boxLines) assert.ok(splitAtoms(t.text).reduce((sum, a) => sum + widthOf(a), 0) <= col - 2 * PAD_X + 2 * splitAtoms(t.text).length, `line "${t.text}" is wider than its box`);
      const figW = out.nodes.reduce((m, n) => Math.max(m, n.w), 0) * 3;
      const list = out.texts.filter(t => t.size === ROLES.note && t.text.length > 4);
      assert.ok(list.length >= 4, 'both the assumption and its injection wrap');
      for (const t of list) assert.ok([...t.text].length * 8 <= Math.max(figW, W), `assumption line "${t.text.slice(0, 20)}" is wider than the figure`);
    });
  }
}

test('measureNode with hardWidth: the width is what the wrapper packed (kerned words keep their shaped width), never past maxW', () => {
  const n = measureNode(`AVAV AVAV AVAV ${'W'.repeat(40)}`, undefined, 150, widthOf, ROLES, 'bunsetsu', true, {hardWidth: true});
  assert.ok(n.w <= 150, `w = ${n.w}`);
});

test('breakOverlongAtoms cuts only the multi-character atoms wider than the line, by grapheme', () => {
  const width = (a: string): number => [...a].length * 10;
  assert.deepEqual(breakOverlongAtoms(['ab', 'abcdef', 'あ', ' '], width, 30), ['ab', 'a', 'b', 'c', 'd', 'e', 'f', 'あ', ' ']);
  assert.deepEqual(breakOverlongAtoms(['abc'], width, 30), ['abc'], 'a word exactly at the limit stays whole');
  assert.deepEqual(breakOverlongAtoms(['abcd', ' ', 'efghij', '\n', 'k'], width, 30), ['a', 'b', 'c', 'd', ' ', 'e', 'f', 'g', 'h', 'i', 'j', '\n', 'k'], 'white space and a line break next to an overlong atom are kept');
  const family = '👨‍👩‍👧', decomposed = 'é', thai = 'ก่';
  assert.deepEqual(breakOverlongAtoms([`${family}${decomposed}${thai}${family}`], width, 10), [family, decomposed, thai, family], 'a joined emoji, a letter with its mark and a Thai mark are not split');
});

test('graphemes keeps a joined emoji and a letter with its mark whole', () => {
  assert.deepEqual(graphemes('a👨\u200D👩\u200D👧e\u0301'), ['a', '👨\u200D👩\u200D👧', 'e\u0301']);
});
