// Greedy line-wrapping over pre-measured break atoms (see measure.ts),
// with basic Japanese kinsoku shori (禁則処理 — line-breaking prohibitions):
// a line must not START with closing punctuation / small kana, and must not
// END with opening punctuation.
//
// This exists because every hand-authored multi-line label in this deck so
// far was split into <text> lines by eyeballing character counts, which at
// least once produced a break in the middle of a word ("独自" / "の表現" —
// day2-10-conformity-bias.svg, found during design review) instead of at a
// legal boundary. Wrapping from measured atoms with kinsoku rules applied
// makes that class of mistake structurally unavailable.
//
// Not a full Unicode line-breaking implementation (hanging only for 「、」「。」 in a padding the caller gives,
// no JIS X 4051 completeness) — covers the two rules that matter for this
// deck's short UI-label-style text: don't orphan closing punctuation at a
// line start, don't strand opening punctuation at a line end.

import {graphemes, splitAtoms} from './atoms.ts';
import {must} from './must.ts';
import type {WrapMode, WrapOptions} from './types/core.ts';

/** The marks that may hang past a line's end (ADR 0120 D2, amended 2026-12): the Japanese comma and full stop. */
const HANGS: ReadonlySet<string> = new Set(['、', '。', '，', '．', '､', '｡']);
const CANNOT_START_LINE: ReadonlySet<string> = new Set(
  '、。，．・：；！？」』）〕】〉》ゝゞーぁぃぅぇぉっゃゅょァィゥェォッャュョ'.split(''),
);
const CANNOT_END_LINE: ReadonlySet<string> = new Set('「『（〔【〈《'.split(''));
/** A word wider than a line is broken after these first (a URL, a path, a host and port), then between its characters (ADR 0120 D1). */
const BREAK_AFTER: ReadonlySet<string> = new Set('/-.:_?&=#,;@~+\\|'.split(''));

const isWhitespace = (atom: string): boolean => /^\s+$/.test(atom);

export type {WrapMode} from './types/core.ts';

const isHiragana = (atom: string): boolean => { if ([...atom].length !== 1) return false; const c = must(atom.codePointAt(0)); return c >= 0x3041 && c <= 0x309f; };
const CLAUSE_END: ReadonlySet<string> = new Set('、。，．！？'.split(''));

const endsInDigit = (t: string): boolean => /[0-9０-９]$/.test(t);

const isWideDigit = (t: string): boolean => /^[０-９]$/.test(t);

/** Per atom: does it continue the atom before it (one unit for breaking) because of the script runs ('phrase' / 'bunsetsu') or, in 'bunsetsu', a hiragana that follows a character?
 *  'number': a counter after a number (2回目, 60分, 50％, #745), the first link let go when the unit is wider than a line. */
function runGlueOf(atoms: {text: string}[], mode: WrapMode): (boolean | 'number')[] {
  const phrase = mode === 'phrase' || mode === 'bunsetsu';
  return atoms.map((a, i) => {
    if (!phrase || i === 0) return false;
    const prev = must(atoms[i - 1]).text;
    if (scriptRun(a.text) !== '' && scriptRun(a.text) === scriptRun(prev)) return true;
    if (isWideDigit(a.text) && isWideDigit(prev)) return true; // １２: full-width digits are one atom each
    if (endsInDigit(prev) && (scriptRun(a.text) !== '' || a.text === '％')) return 'number'; // (a half-width % is in the number's own atom)
    return mode === 'bunsetsu' && isHiragana(a.text) && !isWhitespace(prev) && prev !== '\n' && !CLAUSE_END.has(prev);
  });
}

/** The widest unit a text can be broken into under `mode` (at least one atom), for sizing a box that should not split a word; 0 for an empty text. */
export function longestUnitWidth(atoms: string[], atomWidth: (atom: string) => number, mode: WrapMode): number {
  const glue = runGlueOf(atoms.map(text => ({text})), mode);
  let best = 0, cur = 0;
  atoms.forEach((a, i) => {
    if (isWhitespace(a) || a === '\n') { best = Math.max(best, cur); cur = 0; return; }
    cur = glue[i] === true ? cur + atomWidth(a) : (best = Math.max(best, cur), atomWidth(a));
  });
  return Math.max(best, cur);
}

// The script run a one-character atom belongs to: 'k' katakana (with ー ・ and half-width kana), 'h' kanji; '' for anything else.
function scriptRun(atom: string): 'k' | 'h' | '' {
  if ([...atom].length !== 1) return '';
  const c = must(atom.codePointAt(0));
  if (c === 0x30f5 || c === 0x30f6) return 'h'; // ヵ ヶ read as kanji (5ヶ月)
  if ((c >= 0x30a1 && c <= 0x30ff) || (c >= 0xff66 && c <= 0xff9f)) return 'k';
  if ((c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf) || c === 0x3005) return 'h';
  return '';
}

// wrapStyledAtoms(atoms, {maxWidth, atomWidth, mode}) -> one atom list per rendered line, so whatever an atom carries (a weight, a
// tone: see layout.ts styledAtoms) stays with it onto its line. An atom with `glue` belongs to the atom before it (a Latin word
// that a bold/colour span boundary cut in two): the two are one unit for breaking, so a word is never split between lines;
// a unit wider than a line is broken after a symbol, then between characters, and starts a line of its own (ADR 0120 D1; the
// pieces' widths come from atomWidth, so a caller whose atoms carry a width of their own passes breakLong: false and keeps such a
// unit whole). A mark that may not start a line takes the unit before it along to the next line rather than hang past the line's
// end (ADR 0120 D2). Trailing whitespace atoms are dropped.
// `hang`: room past maxWidth (the padding inside the frame) where a line-ending 「、」「。」 may sit instead of taking the unit before
// it to the next line (ADR 0120 D2, amended): closing brackets and the other marks still go to the next line.
export function wrapStyledAtoms<A extends {text: string; glue?: boolean}>(input: A[], {maxWidth, atomWidth, mode, breakLong = true, hang = 0}: {maxWidth: number; atomWidth: (atom: A) => number; mode: WrapMode; breakLong?: boolean; hang?: number}): A[][] {
  const startsLine = new Set<A>();
  const atoms = breakLong ? breakOverlongUnits(input, atomWidth, maxWidth, startsLine) : input;
  const widthOfAll = (as: readonly A[]): number => as.reduce((s, a) => s + atomWidth(a), 0);
  const lines: A[][] = [];
  let cur: A[] = [];
  let starts: number[] = []; // where in `cur` each unit begins
  let curWidth = 0;
  let dropped: A | undefined; // the white space a break dropped: kept when the unit before it goes on with a mark
  let mustBreak = false; // white space that did not fit: the next unit starts a new line (through the kinsoku below, not by itself)
  let hardBreakBeforeLast = false; // the last line starts after an explicit \n: its length is the author's
  let lastLineStart = 0; // index in `atoms` of the first atom of the line being built (the orphan fix needs what stood just before it)
  // phrase mode: atom i continues atom i-1 when both sit in one katakana / kanji run (until such a unit is wider than a line: then it breaks per character)
  const runGlue = runGlueOf(atoms, mode);

  for (let i = 0; i < atoms.length; i++) {
    const atom = must(atoms[i]);
    if (atom.text === '\n') { lines.push(cur); cur = []; starts = []; curWidth = 0; mustBreak = false; hardBreakBeforeLast = true; continue; } // explicit line break
    if (isWhitespace(atom.text)) {
      if (cur.length === 0) continue; // don't start a line with whitespace
      const w = atomWidth(atom);
      if (!mustBreak && curWidth + w <= maxWidth) { starts.push(cur.length); cur.push(atom); curWidth += w; }
      else { mustBreak = true; dropped = atom; }
      continue;
    }

    let unit = [atom];
    let j = i;
    while (j + 1 < atoms.length && (must(atoms[j + 1]).glue || runGlue[j + 1])) unit.push(must(atoms[++j]));
    let w = unit.reduce((s, a) => s + atomWidth(a), 0);
    if (w > maxWidth && j > i && runGlue.slice(i + 1, j + 1).includes('number')) {
      // too long for any line: first let the number go from its counter (2026 / 年度事業計画書, not 2026年度事業 / 計画書)
      for (let k = i + 1; k <= j; k++) if (runGlue[k] === 'number') runGlue[k] = false;
      j = i;
      unit = [atom];
      while (j + 1 < atoms.length && (must(atoms[j + 1]).glue || runGlue[j + 1])) unit.push(must(atoms[++j]));
      w = unit.reduce((s, a) => s + atomWidth(a), 0);
    }
    if (w > maxWidth && j > i) {
      // too long for any line: fall back to the characters (span-glued pieces still stay together)
      for (let k = i + 1; k <= j; k++) runGlue[k] = false;
      j = i;
      unit = [atom];
      while (j + 1 < atoms.length && must(atoms[j + 1]).glue) unit.push(must(atoms[++j]));
      w = unit.reduce((s, a) => s + atomWidth(a), 0);
    }
    const start = i;
    i = j;
    if (startsLine.has(atom) && cur.length) { // a broken overlong word starts its own line (with any opening brackets before it)
      const m = bracketsOut();
      lines.push(cur); cur = m.carry; starts = m.at; curWidth = widthOfAll(cur); hardBreakBeforeLast = false; mustBreak = false;
    }
    const broken = mustBreak;
    mustBreak = false;
    if (cur.length === 0 || (!broken && curWidth + w <= maxWidth)) {
      if (cur.length === 0) lastLineStart = start;
      starts.push(cur.length);
      cur.push(...unit);
      curWidth += w;
      continue;
    }
    let moved: {carry: A[]; at: number[]} | null;
    // a 「、」「。」 alone (no mark after it) hangs in the padding when it fits there
    const hangs = !broken && unit.length === 1 && HANGS.has(atom.text) && !CANNOT_START_LINE.has(atoms[i + 1]?.text ?? '');
    if (hangs && curWidth + w <= maxWidth + hang) { starts.push(cur.length); cur.push(atom); curWidth += w; continue; }
    if (CANNOT_START_LINE.has(atom.text)) {
      // A katakana run the mark opens ('・テスト') is not dragged along: the run starts afresh after it.
      const cut = unit.findIndex((a, k) => k > 0 && !a.glue);
      if (cut > 0) {
        i = i - unit.length + cut; // the next iteration starts at the run's first character
        runGlue[i + 1] = false;
        unit = unit.slice(0, cut);
        const uw = widthOfAll(unit);
        if (!broken && curWidth + uw <= maxWidth) { starts.push(cur.length); cur.push(...unit); curWidth += uw; continue; } // the mark alone fits
      }
      let incoming = widthOfAll(unit); // the mark and the marks right after it (「、」」) come onto the carried line too (only those atoms: a span-glued piece after them is not counted)
      for (let k = i + 1; k < atoms.length && CANNOT_START_LINE.has(must(atoms[k]).text); k++) incoming += atomWidth(must(atoms[k]));
      moved = pushOut(incoming);
      if (moved && broken && dropped && moved.carry.length && widthOfAll(moved.carry) + atomWidth(dropped) + widthOfAll(unit) <= maxWidth) { moved.at.push(moved.carry.length); moved.carry.push(dropped); }
      if (!moved) { while (starts.length > 1 && isWhitespace(must(cur[must(starts.at(-1))]).text)) curWidth -= atomWidth(must(cur[must(starts.at(-1))])), cur.length = must(starts.pop()); starts.push(cur.length); cur.push(...unit); curWidth += widthOfAll(unit); continue; } // a line of one character: the mark hangs on it
    } else moved = bracketsOut();
    lines.push(cur);
    cur = [...moved.carry, ...unit];
    starts = [...moved.at, moved.carry.length];
    curWidth = widthOfAll(cur);
    lastLineStart = start;
    hardBreakBeforeLast = false;
  }

  /** The units at the end of the line that go to the next line with a mark that may not start one: the unit before the mark (and any
   *  marks and opening brackets before that); when the line is that unit alone, its last piece (after a symbol, else its last character). Null: nothing can go. */
  function pushOut(incoming: number): {carry: A[]; at: number[]} | null {
    let b = starts.length - 1;
    while (b > 0 && (CANNOT_START_LINE.has(must(cur[must(starts[b])]).text) || isWhitespace(must(cur[must(starts[b])]).text))) b--; // (not a line that starts with white space)
    // opening brackets before unit c go too, over any white space between (not the line's first unit: the line would be empty)
    const withBrackets = (c: number): number => {
      while (c > 1) {
        const t = must(cur[must(starts[c - 1])]).text;
        if (isWhitespace(t)) c--;
        else if (CANNOT_END_LINE.has(t)) c--;
        else break;
      }
      while (c < starts.length - 1 && isWhitespace(must(cur[must(starts[c])]).text)) c++; // (not a line that starts with white space)
      return c;
    };
    b = withBrackets(b);
    // in 'phrase' a hiragana is a unit of its own: the mark takes the whole bunsetsu before it (a unit and the hiragana after it, grouped as
    // runGlueOf(…, 'bunsetsu') does) when that, its opening brackets and the marks after the mark fit a line and two characters or more stay
    if (mode === 'phrase' && b > 0) {
      const glued = runGlueOf(cur, 'bunsetsu');
      let c = b;
      while (c > 0 && glued[must(starts[c])]) c--;
      if (c < b && !CANNOT_START_LINE.has(must(cur[must(starts[c])]).text)) {
        c = withBrackets(c);
        const solid = cur.slice(0, must(starts[c])).filter(a => !CANNOT_END_LINE.has(a.text) && !isWhitespace(a.text));
        // (not at an ASCII bracket either, which the kinsoku sets leave out: no line that starts with ')' or ends with '(')
        const head = must(cur[must(starts[c])]).text, tail = solid.at(-1)?.text ?? '';
        if (c > 0 && graphemes(solid.map(a => a.text).join('')).filter(g => /[\p{L}\p{N}]/u.test(g)).length >= 2 && /^[\p{L}\p{N}\p{Ps}\p{Pi}]/u.test(head) && !/[\p{Ps}\p{Pi}"']$/u.test(tail)
          && widthOfAll(cur.slice(must(starts[c]))) + incoming <= maxWidth) b = c;
      }
    }
    // the line keeps what stands before unit b, unless that is only opening brackets and white space (a bracket would end the line)
    const from = must(starts[b]);
    if (b > 0 && !cur.slice(0, from).every(a => CANNOT_END_LINE.has(a.text) || isWhitespace(a.text))) {
      const carry = cur.splice(from), at = starts.splice(b).map(s => s - from);
      while (starts.length > 1 && isWhitespace(must(cur[must(starts.at(-1))]).text)) cur.length = must(starts.pop()); // (the line does not end with a space)
      return {carry, at};
    }
    // else unit b (with the marks after it) is the line: its last atom goes, or, for a unit of one atom, the atom's last piece
    const end = starts[b + 1] ?? cur.length, rest = starts.slice(b + 1);
    let at = end - 1;
    while (at > from + 1 && (CANNOT_START_LINE.has(must(cur[at]).text) || isWhitespace(must(cur[at]).text))) at--; // (not a line that starts with 「ー」 or a space)
    if (!breakLong || CANNOT_START_LINE.has(must(cur[at]).text)) return null; // (a word kept whole, or nothing but a mark to send: the mark hangs)
    if (end - from >= 2) { starts = starts.slice(0, b + 1); return {carry: cur.splice(at), at: [0, ...rest.map(s => s - at)]}; }
    const only = cur[from];
    if (!only || !breakLong) return null;
    const gs = graphemes(only.text);
    if (gs.length < 2) return null;
    let k = gs.length - 1;
    for (let x = gs.length - 1; x >= 1; x--) if (BREAK_AFTER.has(must(gs[x - 1]))) { k = x; break; }
    cur[from] = {...only, text: gs.slice(0, k).join('')};
    starts = starts.slice(0, b + 1);
    return {carry: [{...only, text: gs.slice(k).join(''), glue: false}, ...cur.splice(from + 1)], at: [0, ...rest.map(s => s - from)]};
  }
  /** Opening brackets at the end of the line go to the next line with what follows them. */
  function bracketsOut(): {carry: A[]; at: number[]} {
    while (starts.length > 1 && isWhitespace(must(cur[must(starts.at(-1))]).text)) cur.length = must(starts.pop());
    if (cur.every(a => CANNOT_END_LINE.has(a.text))) return {carry: [], at: []}; // a line of brackets only: nothing to carry them with
    // a unit of brackets or white space only: in 'bunsetsu' a hiragana continues the bracket before it ('「あ'), and that unit is not carried (#720)
    const bracketOrSpace = (u: number): boolean => cur.slice(must(starts[u]), starts[u + 1] ?? cur.length).every(a => CANNOT_END_LINE.has(a.text) || isWhitespace(a.text));
    let b = starts.length;
    while (b > 1 && bracketOrSpace(b - 1)) b--; // (over white space between brackets: '（ 「')
    while (b < starts.length && isWhitespace(must(cur[must(starts[b])]).text)) b++; // (the carried line does not start with white space)
    const from = starts[b];
    return from === undefined ? {carry: [], at: []} : {carry: cur.splice(from), at: starts.splice(b).map(s => s - from)};
  }
  if (cur.length) lines.push(cur);
  const runGlued = new Set(atoms.filter((_, k) => runGlue[k])); // still part of a whole katakana / kanji run: the orphan fix must not split it

  // An orphan: the wrap left a single character alone on the last line ("書いて出" / "す"). Bring the last character of the
  // line above down with it, so the last line has two. (Not after an explicit line break; not when it would put a prohibited
  // character at a line start or end, or make the last line wider than the line.)
  if (lines.length >= 2 && !hardBreakBeforeLast) {
    const last = must(lines[lines.length - 1]), prev = must(lines[lines.length - 2]);
    const solo = last.length === 1 && [...must(last[0]).text].length === 1 && !isWhitespace(must(last[0]).text) && !must(last[0]).glue;
    if (solo) {
      let at = prev.length - 1;
      while (at >= 0 && isWhitespace(must(prev[at]).text)) at--;
      let keep = at - 1; // the last atom the line keeps: a bracket there would end it ('（ ' + '}a')
      while (keep >= 0 && isWhitespace(must(prev[keep]).text)) keep--;
      // The orphan stood after a space in the source when the atom before it there is white space (a wrap at a space drops it): 'G' + ' ' + 'H', not 'GH'.
      const sep = atoms[lastLineStart - 1], moved = prev[at], gap = prev.slice(at + 1);
      const between = gap.length ? gap : (sep && isWhitespace(sep.text) ? [sep] : []);
      if (moved && at >= 2 && !moved.glue && !prev[at + 1]?.glue && !runGlued.has(moved) && keep >= 0 && !CANNOT_END_LINE.has(must(prev[keep]).text) && !CANNOT_START_LINE.has(moved.text)
        && atomWidth(moved) + between.reduce((w, a) => w + atomWidth(a), 0) + atomWidth(must(last[0])) <= maxWidth) {
        prev.length = at;            // drops the moved atom and the white space after it ...
        last.unshift(moved, ...between); // ... which both go to the front of the last line
      } else if (moved && HANGS.has(moved.text) && at >= 3 && prev.reduce((w, a) => w + atomWidth(a), 0) > maxWidth) {
        // a line that ends with a hung 「、」: the character before the mark comes down with it ('…け、' / 'こ' -> '…く' / 'け、こ'),
        // not out of what the mode keeps whole (a katakana / kanji run, a bunsetsu: 'テスト、' stays whole, ADR 0120 D2), and not a space
        // before the mark ('あ（ ( 。' / 'B' stays: moving the space would start the last line with it, #720)
        const ch = must(prev[at - 1]), before = must(prev[at - 2]);
        if (!ch.glue && !runGlued.has(ch) && !isWhitespace(ch.text) && !CANNOT_START_LINE.has(ch.text) && !CANNOT_END_LINE.has(before.text) && !isWhitespace(before.text)
          && atomWidth(ch) + atomWidth(moved) + between.reduce((w, a) => w + atomWidth(a), 0) + atomWidth(must(last[0])) <= maxWidth) {
          prev.length = at - 1;
          last.unshift(ch, moved, ...between);
        }
      }
    }
  }

  for (const line of lines) while (line.length && isWhitespace(must(line[line.length - 1]).text)) line.pop();
  if (mode !== 'char') keepDotWithWord(lines, atoms, atomWidth, maxWidth);
  return lines;
}

/** 「JDK・ / Python を」: a line that ends with 「・」 before a line that starts with a Latin word gives the word before 「・」 (and the 「・」)
 *  to the next line, when the next line still fits and this line keeps something; never across a written line break. Done after the wrap,
 *  so it only ever joins what fits: no line grows past `maxWidth` and the line count stays. */
function keepDotWithWord<A extends {text: string}>(lines: A[][], atoms: readonly A[], atomWidth: (atom: A) => number, maxWidth: number): void {
  const kind = (t: string): string => /^[A-Za-z0-9]/.test(t) ? 'latin' : scriptRun(t);
  const widthOf = (as: readonly A[]): number => as.reduce((w, a) => w + atomWidth(a), 0);
  for (let k = 0; k + 1 < lines.length; k++) {
    const line = must(lines[k]), next = must(lines[k + 1]);
    const first = next[0], dot = line.length - 1;
    if (!first || line[dot]?.text !== '・' || kind(first.text) !== 'latin') continue;
    const at = atoms.indexOf(first) - 1;
    if (at < 0 || must(atoms[at]).text !== '・') continue; // 「・」 right before the next line (not a written break, not 「・ Python」)
    const word = kind(line[dot - 1]?.text ?? '');
    if (word === '') continue;
    let from = dot;
    while (from > 0 && line[from - 1]?.text !== '・' && kind(must(line[from - 1]).text) === word) from--; // (back to the 「・」 before, not past it)
    while (from > 0 && CANNOT_END_LINE.has(must(line[from - 1]).text)) from--; // 「（P1・」: its opening bracket goes with it
    let keep = from;
    while (keep > 0 && isWhitespace(must(line[keep - 1]).text)) keep--;
    if (keep === 0 || CANNOT_START_LINE.has(must(line[from]).text) || CANNOT_END_LINE.has(must(line[keep - 1]).text) || widthOf(line.slice(from)) + widthOf(next) > maxWidth) continue;
    next.unshift(...line.slice(from));
    line.length = keep;
  }
}

/** `atoms` with each unit (an atom and the atoms glued to it) wider than `maxWidth` cut into pieces: after each BREAK_AFTER mark, and a piece
 *  still too wide into its characters. A piece keeps the atom it came from (its weight, tone); the pieces of one cut word are not glued,
 *  so the wrap may break between them, and the first is put in `startsLine`. */
function breakOverlongUnits<A extends {text: string; glue?: boolean}>(atoms: A[], atomWidth: (atom: A) => number, maxWidth: number, startsLine: Set<A>): A[] {
  const out: A[] = [];
  for (let i = 0; i < atoms.length;) {
    let j = i + 1;
    while (j < atoms.length && must(atoms[j]).glue) j++;
    const unit = atoms.slice(i, j);
    i = j;
    // the cheap checks first: graphemes() is slow, and white space and \n are never measured here (wrapStyledAtoms skips \n)
    if (unit.every(a => isWhitespace(a.text) || a.text === '\n') || unit.reduce((s, a) => s + atomWidth(a), 0) <= maxWidth) { out.push(...unit); continue; }
    const chars = unit.flatMap((a, k) => isWhitespace(a.text) || a.text === '\n' ? [] : graphemes(a.text).map(g => ({g, k})));
    if (chars.length < 2 || chars.length !== unit.reduce((n, a) => n + graphemes(a.text).length, 0)) { out.push(...unit); continue; }
    // the atoms of chars[from, to), one per source atom
    const piece = (from: number, to: number): A[] => {
      const res: A[] = [];
      for (let c = from; c < to;) {
        const k = must(chars[c]).k;
        let d = c;
        while (d < to && must(chars[d]).k === k) d++;
        res.push({...must(unit[k]), text: chars.slice(c, d).map(x => x.g).join(''), glue: res.length > 0});
        c = d;
      }
      return res;
    };
    const pieces: A[][] = [];
    let s = 0;
    // (not after a thousands comma or the one decimal point of a number: "12,000.5" is one; "192.0.2.10" has several points and breaks)
    const digit = (x: number): boolean => /^[0-9]$/.test(chars[x]?.g ?? '');
    const points = (x: number): number => { let a = x, b = x; while (a > 0 && /^[0-9.,]$/.test(must(chars[a - 1]).g)) a--; while (b + 1 < chars.length && /^[0-9.,]$/.test(must(chars[b + 1]).g)) b++; return chars.slice(a, b + 1).filter(c => c.g === '.').length; };
    const inNumber = (c: {g: string}, x: number): boolean => digit(x - 1) && digit(x + 1) && (c.g === ',' || (c.g === '.' && points(x) === 1));
    chars.forEach((c, x) => { if (BREAK_AFTER.has(c.g) && !inNumber(c, x)) { pieces.push(piece(s, x + 1)); s = x + 1; } });
    if (s < chars.length) pieces.push(piece(s, chars.length));
    const first = out.length;
    for (const p of pieces) {
      if (p.reduce((w, a) => w + atomWidth(a), 0) <= maxWidth) out.push(...p);
      else for (const a of p) for (const g of graphemes(a.text)) out.push({...a, text: g, glue: false});
    }
    const head = out[first];
    if (head) startsLine.add(head);
  }
  return out;
}

// wrapAtoms(atoms, {maxWidth, atomWidth, mode}) -> string[] (one per rendered line)
// atomWidth: (atomText) => number, typically from measureAtoms()'s `width`.
export function wrapAtoms(atoms: string[], {maxWidth, atomWidth, mode, breakLong}: WrapOptions): string[] {
  return wrapStyledAtoms(atoms.map(text => ({text})), {maxWidth, atomWidth: a => atomWidth(a.text), mode, ...(breakLong === undefined ? {} : {breakLong})}).map(line => line.map(a => a.text).join('').trimEnd());
}

/** `atoms` with each atom wider than `maxWidth` that has several characters (a URL, a path, a long Latin word) cut into one atom per grapheme (a joined emoji or a letter with its marks stays whole), so that wrapAtoms breaks it by character instead of placing it whole. */
export function breakOverlongAtoms(atoms: string[], atomWidth: (atom: string) => number, maxWidth: number): string[] {
  return atoms.flatMap(a => {
    if ([...a].length < 2 || atomWidth(a) <= maxWidth) return [a];
    const parts = graphemes(a);
    return parts.length > 1 ? parts : [a];
  });
}

// Convenience wrapper: wraps a plain string (splitting it into atoms first).
export function wrapText(text: string, opts: WrapOptions): string[] {
  return wrapAtoms(splitAtoms(text), opts);
}

// wrapBalanced(text, opts) -> like wrapText, but a title that needs 2+ lines is broken so the lines come out alike in length:
// the narrowest line width that still gives the same number of lines as the greedy wrap (which fills each line and leaves only
// a stub on the last). The width never goes below the widest unbreakable unit (a katakana / kanji run, a word), so nothing is split
// that the greedy wrap kept whole. Among widths within about two characters of that narrowest one, a wrap whose breaks all follow a
// clause mark (、。：…) is preferred. Every legal break and the kinsoku rules are the wrapper's own; an explicit \n is kept (blank
// lines too), and each paragraph between them is balanced on its own. One-line text comes back as wrapText gives it.
const CLAUSE_MARKS = '、。，．：；！？';
const isDigit = (a: string | undefined): boolean => a !== undefined && /^[0-9０-９]$/.test(a);
// A break after the clause mark `mark` is refused when the next atom cannot start a line (closing bracket, another mark), or the mark is a decimal / thousands sign between digits.
const breakForbidden = (before: string | undefined, mark: string, next: string | undefined): boolean =>
  next === undefined || CANNOT_START_LINE.has(next) || CLAUSE_MARKS.includes(next) || ((mark === '，' || mark === '．' || mark === ',' || mark === '.') && isDigit(before) && isDigit(next));
export function wrapBalanced(text: string, opts: WrapOptions): string[] {
  const parts = text.split('\n');
  if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop(); // a trailing \n adds no empty last line
  return parts.flatMap(part => {
    if (part === '') return [''];
    const greedy = wrapText(part, opts);
    if (greedy.length < 2) return greedy;
    const atoms = splitAtoms(part);
    const widest = (lines: string[]) => Math.max(...lines.map(l => splitAtoms(l).reduce((n, a) => n + opts.atomWidth(a), 0)));
    let lo = Math.min(opts.maxWidth, longestUnitWidth(atoms, opts.atomWidth, opts.mode)), hi = opts.maxWidth, best = greedy; // `hi` always wraps into greedy.length lines or fewer
    for (let k = 0; k < 24 && hi - lo > 0.25; k++) {
      const mid = (lo + hi) / 2, lines = wrapText(part, {...opts, maxWidth: mid});
      if (lines.length <= greedy.length && widest(lines) <= opts.maxWidth) { hi = mid; best = lines; } else lo = mid;
    }
    // two lines: a break right after a clause mark, when neither side is much wider than the balanced wrap's widest line
    if (best.length === 2 && CLAUSE_MARKS.includes(best[0]?.at(-1) ?? '')) return best;
    if (best.length === 2) {
      const tol = 2 * Math.max(0, ...atoms.filter(a => [...a].length === 1).map(a => opts.atomWidth(a))); // about two characters: a Latin word is one atom but not one character
      const limit = Math.min(opts.maxWidth, widest(best) + tol), at = (n: number) => atoms.slice(0, n).reduce((w, a) => w + opts.atomWidth(a), 0);
      const total = at(atoms.length);
      let pick = -1, pickW = Infinity;
      atoms.forEach((a, n) => {
        const w = Math.max(at(n + 1), total - at(n + 1));
        if (CLAUSE_MARKS.includes(a) && n + 1 < atoms.length && !breakForbidden(atoms[n - 1], a, atoms[n + 1]) && w <= limit && w < pickW) { pick = n + 1; pickW = w; }
      });
      if (pick > 0) {
        const lines = [wrapText(atoms.slice(0, pick).join(''), opts), wrapText(atoms.slice(pick).join('').trimStart(), opts)];
        if (lines.every(l => l.length === 1)) return lines.map(l => l[0] ?? '');
      }
    }
    return best;
  });
}
