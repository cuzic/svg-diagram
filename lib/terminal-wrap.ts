// terminal() (ADR 0137 D1, D3): what may be written in a command, how a command is read for its quotes, and where a long one breaks.
// Pure: widths come in as a function. A command breaks only at a run of spaces outside quotes and outside a slot; each broken line
// but the last ends in the shell's continuation mark, so the lines typed as drawn (or pasted from PowerPoint) are still one command.
import {graphemes} from './atoms.ts';
import type {TerminalChunk, TerminalShell} from './types/terminal.ts';

/** Per shell (D3): the escape character outside quotes, the continuation mark, the comment mark, the default prompt, the name. */
export const SHELLS: Readonly<Record<TerminalShell, {escape: string; mark: string; comment: string; prompt: string; name: string}>> = {
  powershell: {escape: '`', mark: '`', comment: '#', prompt: 'PS>', name: 'PowerShell'},
  bash: {escape: '\\', mark: '\\', comment: '#', prompt: '$', name: 'bash'},
  cmd: {escape: '^', mark: '^', comment: 'REM', prompt: '>', name: 'コマンド プロンプト'},
};

const hex = (ch: string): string => `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;
const PICTOGRAPH = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const CURLY: Readonly<Record<string, string>> = {'“': '"', '”': '"', '‘': "'", '’': "'"};

/**
 * What is wrong with the characters of a cmd / out / prompt / slot (D1), or undefined: control and format characters (line breaks, tabs,
 * direction marks, zero-width characters, U+FEFF, tag characters), and spaces other than U+0020; in a command or prompt also emoji, and
 * curly quotes in a command. The drawn text and the copied text must be the same characters.
 */
export function badCharacter(s: string, kind: 'cmd' | 'out' | 'prompt' | 'slot'): string | undefined {
  for (const ch of s) {
    if (ch === '\t') return 'タブ(U+0009)がある: 空白に直す(タブは幅が決まらない)';
    if (/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(ch)) return `見えない文字(${hex(ch)})がある: 消す(描いた文字とコピーした文字が違ってしまう)`;
    if (/\p{Zs}/u.test(ch) && ch !== ' ') return `空白に見える文字(${hex(ch)})がある: 半角の空白に直す(シェルは区切りとして読まない)`;
    if ((kind === 'cmd' || kind === 'slot') && CURLY[ch]) return `${ch} は曲がった引用符: ${CURLY[ch]} に直す`;
  }
  if (kind !== 'out') {
    const m = PICTOGRAPH.exec(s);
    if (m) return `絵文字(${m[0]})は書けない: 打つ文字にする(幅が 1 字分でなく、桁がずれる)`;
  }
  return undefined;
}

/** A piece of a command: its characters, and whether they are a slot's. */
export interface CmdSeg {s: string; slot?: true}
/** What may not be broken (a word, a quoted group, a slot, everything after a form the scan does not read), after the spaces before it. */
export interface CmdUnit {gap: string; segs: CmdSeg[]}
export interface ScannedCommand {
  units: CmdUnit[];
  /** A slot outside quotes whose sample has a space (D7 terminal-slot-space). */
  slotSpace: boolean;
  error?: string;
}

/**
 * The command read for its quotes (D3), as units. Quotes are read across the pieces (a quote may open before a slot and close after it).
 * After bash's `$'`, a `$(` (bash, PowerShell) and PowerShell's `--%`, the rest is not read and not broken.
 */
export function scanCommand(chunks: readonly TerminalChunk[], shell: TerminalShell): ScannedCommand {
  const cs: {ch: string; slot: number}[] = [];
  chunks.forEach((c, k) => { for (const ch of typeof c === 'string' ? c : c.slot) cs.push({ch, slot: typeof c === 'string' ? -1 : k}); });
  const esc = SHELLS[shell].escape, brk: boolean[] = cs.map(() => false);
  let q: string | null = null, open = -1, stop = false, slotSpace = false, error: string | undefined, escaped = -1;
  // where a stop inside "…" fell (a "$(" there): a " after it may close the quotes, none at all is an unclosed quote
  let stoppedIn = -1;
  // PowerShell: right after a quoted word that started a word, a new word starts ('x'#b is x and a comment)
  let quotedWord = false, afterQuoted = -1;
  const starts = shell === 'powershell' ? ' ;&|(){},' : ' ;&|()<>';
  for (let i = 0; i < cs.length && !stop && !error; i++) {
    // a word starts after an unescaped space or an operator: bash and PowerShell read `#` there as a comment (`a;#b`, `a&&#b`)
    const ch = cs[i]?.ch, next = cs[i + 1]?.ch, wordStart = i === 0 || i === afterQuoted || (starts.includes(cs[i - 1]?.ch ?? '') && escaped !== i - 1);
    if (q === null) {
      if (ch === ' ') { if ((cs[i]?.slot ?? -1) < 0) brk[i] = true; else slotSpace = true; continue; }
      if (ch === esc) { escaped = ++i; continue; }
      if (shell !== 'cmd' && ch === '#' && wordStart) error = 'コマンドの中の注釈は comment の行か note に書く(注釈の中で折ると、残りが別のコマンドとして動く)';
      else if ((shell === 'bash' && ch === '$' && next === "'") || (shell !== 'cmd' && ch === '$' && next === '(') || (shell === 'bash' && ch === '`')
        || (shell === 'powershell' && wordStart && ch === '-' && next === '-' && cs[i + 2]?.ch === '%')) stop = true;
      else if (ch === '"' || (ch === "'" && shell !== 'cmd')) { q = ch; open = i; quotedWord = wordStart; }
    } else if (q === '"') {
      if ((shell === 'powershell' && ch === '`') || (shell === 'bash' && ch === '\\')) { i++; continue; }
      // a command inside the quotes ("$(acme get "a b")", bash's "`…`") has quotes of its own: the rest is not read and not broken
      if ((shell !== 'cmd' && ch === '$' && next === '(') || (shell === 'bash' && ch === '`')) { stop = true; stoppedIn = i; continue; }
      if (ch === '"') { if (shell !== 'bash' && next === '"') i++; else { q = null; if (shell === 'powershell' && quotedWord) afterQuoted = i + 1; } }
    } else if (ch === "'") {
      if (shell === 'powershell' && next === "'") i++; else { q = null; if (shell === 'powershell' && quotedWord) afterQuoted = i + 1; }
    }
  }
  // spaces at the end stay with the last word: a break there would leave a line of spaces after a continuation mark
  for (let j = cs.length - 1; j >= 0 && cs[j]?.ch === ' '; j--) brk[j] = false;
  if (!error && stoppedIn >= 0 && !cs.slice(stoppedIn).some(c => c.ch === '"')) error = `引用符 " が閉じていない(${open + 1} 字目): 閉じるか、引用符をエスケープする`;
  if (!error && q !== null && !stop) error = `引用符 ${q} が閉じていない(${open + 1} 字目): 閉じるか、引用符をエスケープする`;
  const units: CmdUnit[] = [];
  let gap = '', cur: CmdUnit | undefined, lastSlot = -2;
  cs.forEach(({ch, slot}, i) => {
    if (brk[i]) { if (cur) { units.push(cur); cur = undefined; } gap += ch; return; }
    if (!cur) { cur = {gap, segs: []}; gap = ''; lastSlot = -2; }
    const seg = cur.segs.at(-1);
    if (seg && slot === lastSlot) seg.s += ch;
    else cur.segs.push(slot < 0 ? {s: ch} : {s: ch, slot: true});
    lastSlot = slot;
  });
  if (cur) units.push(cur);
  return {units, slotSpace, ...(error ? {error} : {})};
}

export const unitText = (u: CmdUnit): string => u.segs.map(s => s.s).join('');

/**
 * The units on lines (D3): the whole command on one line when it fits `full`; else greedily, the first line up to `first`, the others up to
 * `rest` (both already less the room for the mark, and `rest` less the indent). A break drops the run of spaces it falls on.
 * `tooLong`: a unit that fits no line it could land on (the first unit `first`, any other `rest`).
 */
export function wrapCommand(units: readonly CmdUnit[], width: (s: string) => number, full: number, first: number, rest: number): {lines: CmdUnit[][]} | {tooLong: CmdUnit} {
  const uw = units.map(u => width(unitText(u))), gw = units.map(u => width(u.gap));
  if (uw.reduce((a, w, i) => a + w + (gw[i] ?? 0), 0) <= full) return {lines: [units.slice()]};
  const bad = units.find((_, i) => (uw[i] ?? 0) > (i === 0 ? first : rest));
  if (bad) return {tooLong: bad};
  const lines: CmdUnit[][] = [];
  let cur: CmdUnit[] = [], curW = 0, limit = first;
  units.forEach((u, i) => {
    const w = uw[i] ?? 0, g = gw[i] ?? 0;
    // the first unit keeps the spaces before it (a leading indent); a unit that starts a later line drops them
    const add = cur.length || !lines.length ? g + w : w;
    if (cur.length && curW + add > limit) { lines.push(cur); cur = [u]; curW = w; limit = rest; }
    else { cur.push(u); curW += add; }
  });
  if (cur.length) lines.push(cur);
  return {lines};
}

/** Output (D3): broken at spaces (the run of spaces at a break is dropped), and anywhere in a word too long for a line. The first line keeps its indent. */
export function wrapOutput(text: string, width: (s: string) => number, limit: number): string[] {
  const lines: string[] = [];
  let cur = '', gap = '';
  for (const p of text.match(/ +|[^ ]+/g) ?? []) {
    if (p.startsWith(' ')) { if (cur === '' && !lines.length) cur = p; else gap = p; continue; }
    if (cur.trim() !== '' && width(cur + gap + p) <= limit) { cur += gap + p; gap = ''; continue; }
    if (cur.trim() !== '') { lines.push(cur); cur = ''; }
    else if (cur !== '' && width(cur + p) > limit && width(p) <= limit) cur = ''; // an indent that leaves no room for the word
    gap = '';
    let word = p;
    while (width(cur + word) > limit) {
      const gs = graphemes(word);
      let k = 0;
      while (k < gs.length && width(cur + gs.slice(0, k + 1).join('')) <= limit) k++;
      if (k === 0) { if (cur !== '') { cur = ''; continue; } k = 1; }
      lines.push(cur + gs.slice(0, k).join(''));
      cur = '';
      word = gs.slice(k).join('');
    }
    cur += word;
  }
  if (cur !== '' || !lines.length) lines.push(cur);
  return lines;
}
