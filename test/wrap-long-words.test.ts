// ADR 0120 U1: a word wider than a line is broken after a symbol, then between its characters (D1); a mark that may not start a
// line takes what stands before it to the next line instead of hanging past the line's end (D2).
import test from 'node:test';
import assert from 'node:assert/strict';
import {splitAtoms} from '../lib/atoms.ts';
import {midWordBreaks} from '../lib/text-rules.ts';
import {wrapAtoms, wrapStyledAtoms} from '../lib/wrap.ts';

const w10 = (a: string): number => [...a].length * 10; // every character 10px
const wrap = (text: string, maxWidth: number, mode: 'phrase' | 'char' | 'bunsetsu' = 'phrase') => wrapAtoms(splitAtoms(text), {maxWidth, atomWidth: w10, mode});

test('D1: a URL, a host and port, a path break after their symbols; the word starts a line of its own', () => {
  assert.deepEqual(wrap('URL https://example.com/a/very/long/path/name 終わり', 150), ['URL', 'https://', 'example.com/a/', 'very/long/path/', 'name 終わり']);
  assert.deepEqual(wrap('192.0.2.10:8080', 100), ['192.0.2.', '10:8080']);
});

test('D1: a piece still wider than the line is broken between characters; a number keeps its decimal point and thousands comma', () => {
  assert.deepEqual(wrap('Supercalifragilistic', 80), ['Supercal', 'ifragili', 'stic']);
  assert.deepEqual(wrap('v1.2.3-rc', 60), ['v1.2.', '3-rc']);
  assert.deepEqual(wrap('合計12,000.50円', 60), ['合計', '12,000', '.50円'], 'a number is not broken after its comma or its one point; wider than the line, it is broken between characters');
});

test('D1: breakLong: false keeps a word whole (the charts drop a label that does not fit instead)', () => {
  assert.deepEqual(wrapAtoms(splitAtoms('Supercalifragilistic x'), {maxWidth: 80, atomWidth: w10, mode: 'phrase', breakLong: false}), ['Supercalifragilistic', 'x']);
});

test('D1: a word that a bold span cuts in two is judged as one, and each piece keeps its span', () => {
  const atoms = [{text: 'https://exa', b: true}, {text: 'mple.com/abc', glue: true, b: false}];
  const lines = wrapStyledAtoms(atoms, {maxWidth: 150, atomWidth: a => w10(a.text), mode: 'phrase'});
  assert.deepEqual(lines.map(l => l.map(a => a.text).join('')), ['https://', 'example.com/abc']);
  assert.deepEqual(lines[1]!.map(a => [a.text, a.b]), [['exa', true], ['mple.', false], ['com/', false], ['abc', false]]);
});

test('D2: a closing mark takes the unit before it along (a katakana or kanji run whole), never hangs past the width', () => {
  assert.deepEqual(wrap('あいうえおかきテスト）です', 100), ['あいうえおかき', 'テスト）です']);
  assert.deepEqual(wrap('これは。」と言った', 40), ['これ', 'は。」と', '言った']);
  for (const lines of [wrap('あいうえおかきテスト）です', 100), wrap('これは。」と言った', 40)]) assert.ok(lines.every(l => w10(l) <= Math.max(100, 40)));
});

test('D2: a line of one unit sends its last piece: after a symbol, else its last character', () => {
  assert.deepEqual(wrap('abcdefgh）', 80), ['abcdefg', 'h）']);
  assert.deepEqual(wrap('192.0.2.10:8080）', 150), ['192.0.2.10:', '8080）']);
  assert.deepEqual(wrap('あ）', 10), ['あ）'], 'a line of one character: the mark hangs, as nothing can go with it');
});

test('D2: an opening bracket goes to the next line before the line is filled, so the next line keeps its width', () => {
  assert.deepEqual(wrap('あいうえ（かきくけこさしす', 50), ['あいうえ', '（かきくけ', 'こさしす']);
  for (const l of wrap('あいうえ（かきくけこさしす', 50)) assert.ok(w10(l) <= 50, l);
});

test('the mid-word rule: a line that is one overlong word is not reported; one letter sent on with a mark is', () => {
  assert.deepEqual(midWordBreaks(wrap('Supercalifragilistic', 80), 'Supercalifragilistic'), []);
  assert.equal(midWordBreaks(wrap('abcdefgh）', 80), 'abcdefgh）').length, 1);
});

test('review round 1: no line starts with white space and a mark; a line of brackets only keeps them; a vertical run of marks moves on', () => {
  assert.deepEqual(wrap('（ 任意 ）。', 60), ['（ 任', '意 ）。']);
  assert.deepEqual(wrap('（（（（（（あ', 30), ['（（（', '（（（', 'あ']);
  assert.equal(midWordBreaks(wrap('abcdefghi jk', 80), 'abcdefghi jk').length, 0, 'a word broken before a space is not a mid-word warning');
});

test('review round 2: the piece sent on is not a mark itself; a space dropped at the break comes back with the unit it went with', () => {
  assert.deepEqual(wrap('サーバー。', 40), ['サー', 'バー。']);
  assert.deepEqual(wrap('（サーバー）', 50), ['（サー', 'バー）']);
  assert.deepEqual(wrap('値は 100 ）。', 60), ['値は', '100 ）。']);
});

test('review round 3: a two-character word does not send a mark on alone; a dropped space comes back only when it fits; breakLong: false never splits a run', () => {
  assert.deepEqual(wrap('キー。', 20), ['キー。'], 'nothing but 「ー」 could go: the mark hangs');
  assert.deepEqual(wrap('ア12 。', 30), ['ア', '12。']);
  assert.deepEqual(wrap('あ ）', 20), ['あ）'], 'a hanging mark takes no space before it');
  assert.deepEqual(wrapAtoms(splitAtoms('データベース）'), {maxWidth: 60, atomWidth: w10, mode: 'phrase', breakLong: false}), ['データベース）']);
});

test('D2 in phrase: a mark takes the whole bunsetsu before it when that fits, not its last hiragana', () => {
  assert.deepEqual(wrap('悪用が確認されていて、外部に公開している？', 100), ['悪用が', '確認されていて、外部', 'に公開している？']);
  assert.deepEqual(wrap('Claude が変更した部分を見て、確かめる', 90), ['Claude が', '変更した部分を', '見て、確かめる']);
  assert.deepEqual(wrap('確認されていて、', 50), ['確認されて', 'いて、'], 'the bunsetsu does not fit a line: the hiragana before the mark go, as before');
});

test('D2 in phrase: the bunsetsu is carried only when it fits with its opening brackets and the marks after the mark, and two characters stay', () => {
  const mixed = (a: string): number => [...a].reduce((s, c) => s + (c.codePointAt(0)! > 0xff ? 10 : 5), 0);
  assert.deepEqual(wrapAtoms(splitAtoms('a「確認されて、'), {maxWidth: 65, atomWidth: mixed, mode: 'phrase'}), ['a「確認され', 'て、'], 'with its bracket it would not fit');
  assert.deepEqual(wrap('あ確認されて、」', 60), ['あ確認され', 'て、」'], 'with the 」 after the mark it would not fit');
  assert.deepEqual(wrap('ア確認されて、', 60), ['ア確認され', 'て、'], 'one character would stay');
});

test('D2 in phrase: the bunsetsu is not carried across an ASCII bracket, nor when only marks would stay', () => {
  const mixed = (a: string): number => [...a].reduce((s, c) => s + (c.codePointAt(0)! > 0xff ? 10 : 5), 0);
  const ph = (t: string, m: number) => wrapAtoms(splitAtoms(t), {maxWidth: m, atomWidth: mixed, mode: 'phrase'});
  for (const [t, m] of [['移行(太い矢印)でつなぎ、場面', 110], ['矢印)です、', 50], ['あい(確認されて、', 80], ['』」スれゃ、', 40]] as const) {
    const got = ph(t, m);
    assert.ok(got.every((l, k) => !/^[)\]}]/.test(l) && (k === got.length - 1 || !/[([{]$/.test(l))), `${t}: ${JSON.stringify(got)}`);
    assert.ok(!(got[0] && /^[』」]+$/.test(got[0])), `${t}: ${JSON.stringify(got)}`);
  }
});

test('D2 in phrase: no line ends with an ASCII quote because of the carry', () => {
  assert.deepEqual(wrap('これは"確認されて、"です', 90), ['これは"確認され', 'て、"です']);
});

test('a unit that fits is kept without splitting it, and white space and \\n are never measured for the long-word cut', () => {
  const widths = (t: string) => { if (t === '\n') throw new Error(`measured ${JSON.stringify(t)}`); return t.length * 10; };
  assert.deepEqual(wrapStyledAtoms([{text: 'ab'}, {text: '\n'}, {text: 'cd'}], {maxWidth: 100, atomWidth: a => widths(a.text), mode: 'phrase'}).map(l => l.map(a => a.text)), [['ab'], ['cd']]);
});
