import test from 'node:test';
import assert from 'node:assert/strict';
import {splitAtoms} from '../lib/atoms.ts';
import {wrapText, type WrapMode} from '../lib/wrap.ts';
import {box, row} from '../lib/dsl.ts';

const opts = (maxWidth: number, mode: WrapMode = 'phrase') => ({maxWidth, atomWidth: (a: string) => 10 * [...a].length, mode});

test('phrase wrapping keeps a katakana run whole', () => {
  assert.deepEqual(wrapText('作業アプリ', opts(40)), ['作業', 'アプリ']);
  assert.deepEqual(wrapText('LLフック', opts(40)), ['LL', 'フック']);
});

test('phrase wrapping keeps a kanji run whole', () => {
  assert.deepEqual(wrapText('これは独自表現', opts(50)), ['これは', '独自表現']);
});

test('a run wider than a line still breaks per character', () => {
  assert.deepEqual(wrapText('アプリケーション', opts(50)), ['アプリケー', 'ション']);
});

test("'char' mode may break inside a katakana run", () => {
  assert.deepEqual(wrapText('開発アプリ', opts(40, 'char')), ['開発ア', 'プリ']);
});

test('atoms are unchanged: only the breaking differs', () => {
  assert.deepEqual(splitAtoms('アプリ'), ['ア', 'プ', 'リ']);
});

test('row({cols: 12}) with unplaced children shares the grid equally', () => {
  const r = row([box({title: 'a'}), box({title: 'b'}), box({title: 'c'})], {cols: 12});
  assert.deepEqual(r.children.map(c => c.span), [4, 4, 4]);
  const placed = row([box({title: 'a', span: 1}), box({title: 'b'})], {cols: 12});
  assert.deepEqual(placed.children.map(c => c.span), [1, undefined]);
});

test('a prohibited line-start that opens a katakana run keeps only itself on the line', () => {
  assert.deepEqual(wrapText('設計・テスト工程', opts(50)), ['設計・', 'テスト工程']);
});

test('the orphan fix does not split a katakana run', () => {
  assert.deepEqual(wrapText('これはアプリ用', opts(60)), ['これはアプリ', '用']);
});

test('row({cols: 12}) with one unplaced child spans the grid', () => {
  assert.deepEqual(row([box({title: 'a'})], {cols: 12}).children.map(c => c.span), [12]);
});

test('a line that ends with 「・」 before a Latin word gives it the word before 「・」 when that fits; never a longer line, never another line', () => {
  assert.deepEqual(wrapText('言語は JDK・Python を使う', opts(160)), ['言語は JDK・Python を', '使う']);
  assert.deepEqual(wrapText('ここは JDK・Python', opts(100)), ['ここは', 'JDK・Python']);
  assert.deepEqual(wrapText('言語は JDK・Python を使う', opts(120)), ['言語は JDK・', 'Python を使う'], 'JDK・ does not fit the next line');
  assert.deepEqual(wrapText('対象は保守・Linux', opts(80)), ['対象は', '保守・Linux']);
  assert.deepEqual(wrapText('対象（P1・P2）', opts(70)), ['対象', '（P1・P2）'], 'an opening bracket goes with the word');
  assert.deepEqual(wrapText('対象は保守・\nLinux', opts(80)), ['対象は保守・', 'Linux'], 'not across a written line break');
  assert.deepEqual(wrapText('アプリ・サーバー', opts(60)), ['アプリ・サー', 'バー'], 'a katakana word after 「・」: as before');
  for (const [text, width] of [['JDK・データ・Go', 80], ['（P1・データ・P2）', 80], ['あいうー・Python を', 100], ['あいう・・Python を', 100], ['JDK・ Python', 50]] as const)
    for (const line of wrapText(text, opts(width)).slice(1)) assert.doesNotMatch(line, /^[・ー]/, `${text} ${width}`);
  assert.deepEqual(wrapText('JDK・データ・Go', opts(80)), ['JDK・', 'データ・Go'], 'back to the 「・」 before, not past it');
});

test('a number keeps the counter after it on its line (#745), in phrase and bunsetsu but not char', () => {
  assert.deepEqual(wrapText('相手と、2回目のお茶', opts(50)), ['相手と、', '2回目の', 'お茶']);
  assert.deepEqual(wrapText('お茶は60分', {...opts(40), mode: 'bunsetsu'}), ['お茶は', '60分']);
  assert.deepEqual(wrapText('全体の50％', opts(40)), ['全体の', '50％']);
  assert.deepEqual(wrapText('相手と、2回目', opts(50, 'char')), ['相手と、2', '回目']);
});

test('a number and its counter too wide for a line part first at the number, not inside the word after it (#749 review)', () => {
  assert.deepEqual(wrapText('2026年度事業計画書', opts(80)), ['2026', '年度事業計画書']);
  assert.deepEqual(wrapText('期間は１２回', opts(40)), ['期間は', '１２回']);
  assert.deepEqual(wrapText('期間は5ヶ月', opts(50)), ['期間は', '5ヶ月']);
});
