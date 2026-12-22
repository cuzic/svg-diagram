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

test('「・」 stays with the word before it, and a Latin word after it stays with it; the line breaks after 「・」 only when the three do not fit', () => {
  assert.deepEqual(wrapText('言語は JDK・Python を使う', opts(160)), ['言語は JDK・Python を', '使う']);
  assert.deepEqual(wrapText('言語は JDK・Python を使う', opts(120)), ['言語は', 'JDK・Python を', '使う']);
  assert.deepEqual(wrapText('言語は JDK・Python を使う', opts(80)), ['言語は JDK・', 'Python を', '使う']);
  assert.deepEqual(wrapText('保守・Linux サーバー', opts(100)), ['保守・Linux', 'サーバー']);
  assert.deepEqual(wrapText('アプリ・サーバー', opts(60)), ['アプリ・', 'サーバー'], 'a katakana word after it may go to the next line');
  assert.deepEqual(wrapText('データ基盤・ETL', opts(40)), ['データ', '基盤・', 'ETL'], 'a word before it is not broken');
  assert.deepEqual(wrapText('設定の管理画面・API', opts(60)), ['設定の', '管理画面・', 'API']);
  assert.deepEqual(wrapText('東京・おおさか', opts(50, 'bunsetsu')), ['東京・', 'おおさか']);
  assert.deepEqual(wrapText('（P1・P2）', opts(50)), ['（P1・', 'P2）'], 'no line of an opening bracket alone');
  assert.deepEqual(wrapText('（P1・P2 共通）', opts(50)), ['（P1・', 'P2', '共通）']);
  assert.deepEqual(wrapText('対応OS・Windows', opts(60)), ['対応OS・', 'Windo', 'ws'], 'a broken word starts its own line');
  assert.deepEqual(wrapText('「アプリ・データ」', opts(30)), ['「アプ', 'リ・', 'デー', 'タ」'], 'a katakana unit wider than a line falls back to its characters');
  assert.deepEqual(wrapText('あ「サーバー・API」', opts(40)), ['あ「サー', 'バー・', 'API」']);
  assert.deepEqual(wrapText('あいデータ・JDK', opts(40)), ['あい', 'データ・', 'JDK'], 'a unit wider than a line is let go after its 「・」 first');
  assert.deepEqual(wrapText('（P1・P2）', opts(30)), ['（P', '1・', 'P2）'], 'no line of an opening bracket alone');
  for (const [text, width] of [['「（データ・）」', 50], ['（「サーバー・クライアント」）', 60], ['「「サーバー・、', 60], ['（「API・」）', 40]] as const)
    for (const line of wrapText(text, opts(width))) assert.ok([...line].length * 10 <= width || /^[^ぁ-んァ-ヶ一-龠A-Za-z0-9]$/.test([...line].at(-1) ?? '') && ([...line].length - 1) * 10 <= width, `${text} ${width}: ${line}`);
});
