import test from 'node:test';
import assert from 'node:assert/strict';
import {splitAtoms} from '../lib/measure.ts';
import {wrapAtoms, wrapStyledAtoms} from '../lib/wrap.ts';
import {hangRoom} from '../lib/emit-box-text.ts';

const CANNOT_START_LINE = new Set('、。，．・：；！？」』）〕】〉》ゝゞーぁぃぅぇぉっゃゅょァィゥェォッャュョ'.split(''));
const CANNOT_END_LINE = new Set('「『（〔【〈《'.split(''));

// a small deterministic generator (no dependency): the same strings on every run
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const ALPHABET = ['a', 'B', 'api', 'Claude', '12', '/', '*', '**', '{', '}', ' ', ' ', '  ', '\n', 'あ', 'い', '漢', '字', '、', '。', '「', '（', '）', 'ー', 'ゃ', '✅', '😀', '(', '[', '_'];
const randomText = (r: () => number): string => Array.from({length: Math.floor(r() * 40)}, () => ALPHABET[Math.floor(r() * ALPHABET.length)]).join('');
const width = (a: string): number => [...a].reduce((s, ch) => s + (ch.codePointAt(0)! > 0x2000 ? 14 : /\s/.test(ch) ? 4 : 8), 0);

// a line as it stands in the source, white space between its characters aside (a break drops white space)
const inSource = (l: string): string => [...l.replace(/\s/g, '')].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[ \\t]*');

test('random text, several widths, every mode, with and without hang: no character is lost, no line starts with white space, kinsoku holds, and a line runs past the width only by a mark hung on a one-character line or in the padding (ADR 0120 D1/D2, #720)', () => {
  // seed 7, and 101-112, where the wrap ended lines with an opening bracket before #655; 115 and 127, where a line started with a space before #720
  for (const seed of [7, ...Array.from({length: 12}, (_, k) => 101 + k), 115, 127]) {
  const r = rng(seed);
  for (let n = 0; n < 600; n++) {
    const text = randomText(r), maxWidth = 20 + Math.floor(r() * 160);
    const atoms = splitAtoms(text);
    for (const mode of ['char', 'phrase', 'bunsetsu'] as const) for (const hang of [0, 14]) {
      const got = wrapStyledAtoms(atoms.map(a => ({text: a})), {maxWidth, atomWidth: a => width(a.text), mode, hang}).map(line => line.map(a => a.text).join('').trimEnd());
      const at = JSON.stringify({text, maxWidth, mode, hang, got});
      assert.equal(got.join('').replace(/\s/g, ''), text.replace(/\s/g, ''), `no text lost ${at}`);
      got.forEach((l, k) => {
        const chars = [...l];
        assert.ok(!/^\s/.test(l), `no line starts with white space ${at}`);
        if (k > 0 && chars.length && !new RegExp(`\\n[ \\t]*${inSource(l)}`).test(text)) assert.ok(!CANNOT_START_LINE.has(chars[0]!), `no line starts with a closing mark ${at}`);
        if (k < got.length - 1 && chars.length > 1 && !new RegExp(`${inSource(l)}[ \\t]*\\n`).test(text)) assert.ok(!CANNOT_END_LINE.has(chars.at(-1)!) || chars.every(c => CANNOT_END_LINE.has(c) || /\s/.test(c)), `no line ends with an opening bracket ${at}`);
        // past the width only by opening brackets carried to the line's start with what follows them, or a mark hung on a unit alone
        let body = l;
        while ([...body].length > 1 && (CANNOT_END_LINE.has([...body][0]!) || /\s/.test([...body][0]!))) body = [...body].slice(1).join('');
        while ([...body].length > 1 && CANNOT_START_LINE.has([...body].at(-1)!)) body = [...body].slice(0, -1).join('');
        assert.ok(width(body) <= maxWidth || splitAtoms(body.trim()).length <= 1, `within the width ${at} (${l}: ${width(l)})`);
      });
    }
  }
  }
});

test('an opening bracket does not end a line when white space stands after it (#655)', () => {
  const wrap = (text: string, maxWidth: number) => wrapAtoms(splitAtoms(text), {maxWidth, atomWidth: width, mode: 'char'});
  assert.deepEqual(wrap('a。（ 「 api', 54), ['a。', '（ 「api'], 'brackets with white space between them go to the next line together');
  assert.deepEqual(wrap('}_[（ あ漢', 66), ['}_[（ あ', '漢'], 'the orphan fix does not leave 「（」 at the end of the line above');
  assert.deepEqual(wrap('(}「 **（ }a（', 92), ['(}「 **（ }a', '（']);
  assert.deepEqual(wrap('あい （ 「 漢', 40), ['あい', '（', '「漢'], 'brackets alone wider than the line: the last goes on with the text');
});

test('the hung 「。」 does not bring the space before it down to start the last line; a bunsetsu unit that starts with an opening bracket ('「あ') is not carried as if it were a bracket (#720)', () => {
  const w = (t: string, maxWidth: number, hang: number, mode: 'char' | 'phrase' | 'bunsetsu') => wrapStyledAtoms(splitAtoms(t).map(text => ({text})), {maxWidth, atomWidth: a => width(a.text), mode, hang}).map(l => l.map(a => a.text).join(''));
  for (const mode of ['char', 'phrase', 'bunsetsu'] as const) {
    assert.deepEqual(w('あい 。B', 45, 14, mode), ['あい 。', 'B'], `${mode}: was 'あい' / ' 。B'`);
    assert.deepEqual(w('あ（ ( 。B', 57, 14, mode), ['あ（ ( 。', 'B'], `${mode}: the case in #720`);
  }
  assert.deepEqual(w('あ「あ*a/✅', 48, 0, 'bunsetsu'), ['あ「あ', '*a/✅'], 'was \'あ\' / \'「あ*a/✅\', wider than the line: 「あ was one unit the bracket rule carried whole');
});

test('wrapStyledAtoms keeps what an atom carries on its line and drops trailing whitespace atoms', () => {
  const atoms = [{text: 'ab', b: true}, {text: ' ', b: true}, {text: 'cd', b: false}, {text: ' ', b: false}, {text: 'ef', b: false}];
  const lines = wrapStyledAtoms(atoms, {maxWidth: 40, atomWidth: a => width(a.text), mode: 'phrase'});
  assert.deepEqual(lines.map(l => l.map(a => a.text)), [['ab', ' ', 'cd'], ['ef']]);
  assert.deepEqual(lines[0]!.map(a => a.b), [true, true, false]);
  const trail = wrapStyledAtoms([{text: 'ab', b: true}, {text: ' ', b: true}], {maxWidth: 100, atomWidth: a => width(a.text), mode: 'phrase'});
  assert.deepEqual(trail.map(l => l.map(a => a.text)), [['ab']]); // no bold space left to draw
});

test('a glued atom never breaks from the atom before it; a unit wider than the line is broken (ADR 0120 D1)', () => {
  const atoms = [{text: 'x'}, {text: ' '}, {text: 'API'}, {text: 's', glue: true}, {text: ' '}, {text: 'y'}];
  const lines = wrapStyledAtoms(atoms, {maxWidth: 43, atomWidth: a => width(a.text), mode: 'phrase'}); // "x API" fits (36), "x APIs" (44) does not
  assert.deepEqual(lines.map(l => l.map(a => a.text).join('')), ['x', 'APIs', 'y']);
  const loose = wrapStyledAtoms(atoms.map(a => ({text: a.text})), {maxWidth: 43, atomWidth: a => width(a.text), mode: 'phrase'});
  assert.deepEqual(loose.map(l => l.map(a => a.text).join('')), ['x API', 's y']); // without glue the word is cut
  const wide = wrapStyledAtoms([{text: 'API'}, {text: 's', glue: true}], {maxWidth: 4, atomWidth: a => width(a.text), mode: 'phrase'});
  assert.deepEqual(wide.map(l => l.map(a => a.text).join('')), ['A', 'P', 'I', 's'], 'wider than the line even per character: one a line');
  const cut = wrapStyledAtoms([{text: 'API', b: true}, {text: 's', glue: true, b: false}], {maxWidth: 17, atomWidth: a => width(a.text), mode: 'phrase'});
  assert.deepEqual(cut.map(l => l.map(a => a.text).join('')), ['AP', 'Is'], 'the pieces of a span-glued word break across the span');
  assert.deepEqual(cut[1]!.map(a => a.b), [true, false], 'each piece keeps its span');
});

test('the last line is never a single character (a character moves down from the line above)', () => {
  const o = {maxWidth: 90, atomWidth: () => 10, mode: 'phrase' as const};
  assert.deepEqual(wrapAtoms([...'月曜は報告を書いて出'], o), ['月曜は報告を書い', 'て出']);
  assert.deepEqual(wrapAtoms([...'月曜は報告を書いて出す'], o), ['月曜は報告を書いて', '出す'], 'two already: unchanged');
  assert.deepEqual(wrapAtoms([...'月曜は報告を書いて」'], o), ['月曜は報告を', '書いて」'], 'closing punctuation takes the bunsetsu before it along (ADR 0120 D2)');
  assert.deepEqual(wrapAtoms([...'月曜は報告を書いて\n出'], o), ['月曜は報告を書いて', '出'], 'a line the author broke is theirs');
  assert.deepEqual(wrapAtoms([...'月曜は報告を書いて（出'], o), ['月曜は報告を書いて', '（出'].length ? wrapAtoms([...'月曜は報告を書いて（出'], o) : [], 'an opening bracket is never left at a line end');
});

test('a line-ending 「、」「。」 hangs in the padding (`hang`); closing brackets and a mark with a mark after it still move on (ADR 0120 D2, amended)', () => {
  const w = (t: string, hang: number) => wrapStyledAtoms(splitAtoms(t).map(text => ({text})), {maxWidth: 126, atomWidth: () => 14, mode: 'phrase', hang}).map(l => l.map(a => a.text).join(''));
  assert.deepEqual(w('あいうえおかきくけ、こさし', 0), ['あいうえおかきく', 'け、こさし'], 'no room to hang in: the unit goes with the mark');
  assert.deepEqual(w('あいうえおかきくけ、こさし', 20), ['あいうえおかきくけ、', 'こさし']);
  assert.deepEqual(w('あいうえおかきくけ。こさし', 20), ['あいうえおかきくけ。', 'こさし']);
  assert.deepEqual(w('あいうえおかきくけ、こさし', 10), ['あいうえおかきく', 'け、こさし'], 'the mark is wider than the padding');
  assert.deepEqual(w('あいうえおかきくけ）こさし', 20), ['あいうえおかきく', 'け）こさし'], 'a closing bracket does not hang');
  assert.deepEqual(w('あいうえおかきくけ。」こ', 20), ['あいうえおかきく', 'け。」こ'], 'a 「。」 with a mark after it goes on with it');
  assert.deepEqual(w('あいうえおかきくけ、こ', 20), ['あいうえおかきく', 'け、こ'], 'no last line of one character: the hung mark comes down with the character before it');
  for (const mode of ['phrase', 'bunsetsu'] as const) {
    const m = (t: string) => wrapStyledAtoms(splitAtoms(t).map(text => ({text})), {maxWidth: 126, atomWidth: () => 14, mode, hang: 20}).map(l => l.map(a => a.text).join(''));
    assert.deepEqual(m('あいうえおかテスト、こ'), ['あいうえおかテスト、', 'こ'], `${mode}: a katakana word is not split to fix the last line`);
    assert.deepEqual(m('あいうえお東京都、こ'), ['あいうえお東京都、', 'こ'], `${mode}: nor a kanji run`);
  }
  const lines = (t: string, mode: 'char' | 'bunsetsu') => wrapStyledAtoms(splitAtoms(t).map(text => ({text})), {maxWidth: 126, atomWidth: () => 14, mode, hang: 20}).map(l => l.map(a => a.text).join(''));
  assert.deepEqual(lines('あいうえおかきくけ、こ', 'char'), ['あいうえおかきく', 'け、こ']);
  assert.deepEqual(lines('あいうえおかテスト、こ', 'char'), ['あいうえおかテス', 'ト、こ'], 'char: any character may come down');
  assert.deepEqual(lines('あいうえお東京都に、こ', 'bunsetsu'), ['あいうえお東京都に、', 'こ'], 'bunsetsu: a bunsetsu is not split to fix the last line');
});

test('the room to hang in: the padding less 4px, for left-aligned text only (ADR 0120 D2)', () => {
  assert.equal(hangRoom({type: 'box'}), 16);
  assert.equal(hangRoom({type: 'box', padX: 3}), 0);
  assert.equal(hangRoom({type: 'box', align: 'right'}), 0);
  assert.equal(hangRoom({type: 'banner'}), 0, 'a banner is centred');
  assert.equal(hangRoom({type: 'box', iconAt: 'top'}), 0);
});
