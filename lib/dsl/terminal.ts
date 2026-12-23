// terminal() and slot() (ADR 0137 D1, D9): the input of a terminal window, checked. The checks return {path, message} so that the DSL
// throws them and the spec part lists them at its own place in the spec.
import {badCharacter, scanCommand, SHELLS} from '../terminal-wrap.ts';
import type {Declares, HandleOf} from '../strict.ts';
import type {TerminalBand, TerminalChunk, TerminalInput, TerminalLine, TerminalShell, TerminalSlot} from '../types/terminal.ts';
import {withHandle} from './shared.ts';
export type {TerminalBand, TerminalChunk, TerminalInput, TerminalLine, TerminalOpts, TerminalShell, TerminalSlot} from '../types/terminal.ts';

export interface TerminalIssue {path: string; message: string}

/** The limits (D9), in characters. */
export const TERMINAL_MAX = {lines: 30, cmd: 300, out: 200, comment: 80, note: 40, title: 40, prompt: 20, slot: 60, hint: 30, n: 20} as const;
const len = (s: string): number => [...s].length;
const KINDS = ['cmd', 'out', 'comment'] as const;
const circled = (n: number): string => String.fromCodePoint(0x2460 + n - 1);

/** The pieces of a command, as an array. */
export const chunksOf = (cmd: TerminalLine['cmd']): readonly TerminalChunk[] => typeof cmd === 'string' ? [cmd] : cmd ?? [];

/** Every problem of a terminal() input, with its place in the input (`lines[3].cmd`). */
export function terminalIssues(input: {shell?: unknown; title?: unknown; prompt?: unknown; lines?: unknown}): TerminalIssue[] {
  const out: TerminalIssue[] = [];
  const add = (path: string, message: string) => out.push({path, message});
  const text = (path: string, v: unknown, max: number, kind?: 'out' | 'prompt', empty = false): v is string => {
    if (v === undefined) return false;
    if (typeof v !== 'string' || (!empty && v.trim() === '')) { add(path, empty ? '文字で書く' : '文字で書く(空にしない。要らなければ消す)'); return false; }
    if (len(v) > max) { add(path, `${max} 字まで(${len(v)} 字ある)`); return false; }
    const bad = kind && badCharacter(v, kind);
    if (bad) { add(path, bad); return false; }
    return true;
  };
  const shell = input.shell;
  if (shell !== 'powershell' && shell !== 'bash' && shell !== 'cmd') add('shell', "shell は 'powershell'・'bash'・'cmd' のどれか");
  text('title', input.title, TERMINAL_MAX.title);
  text('prompt', input.prompt, TERMINAL_MAX.prompt, 'prompt', true);
  const lines = input.lines;
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > TERMINAL_MAX.lines) {
    add('lines', `lines は 1〜${TERMINAL_MAX.lines} 行(${Array.isArray(lines) ? `${lines.length} 行ある` : '行の配列で書く'})`);
    return out;
  }
  let last = 0;
  lines.forEach((line: TerminalLine | undefined, i) => {
    const at = `lines[${i}]`;
    if (!line || typeof line !== 'object') { add(at, "行は {cmd}・{out}・{comment} のどれかで書く"); return; }
    const kinds = KINDS.filter(k => line[k] !== undefined);
    if (kinds.length !== 1) { add(at, kinds.length ? `${kinds.join(' と ')} を 1 行に書いている: 1 行に書けるのは cmd・out・comment のどれか 1 つ` : '行に cmd・out・comment のどれも無い: どれか 1 つを書く'); return; }
    const kind = kinds[0];
    if (line.ok !== undefined && (kind !== 'out' || line.ok !== true)) add(`${at}.ok`, kind === 'out' ? 'ok は true だけ' : 'ok は out の行にだけ書ける');
    if (line.n !== undefined && kind !== 'cmd') add(`${at}.n`, 'n は cmd の行にだけ書ける');
    if (line.prompt !== undefined && kind !== 'cmd') add(`${at}.prompt`, 'prompt は cmd の行にだけ書ける');
    if (line.note !== undefined && kind === 'comment') add(`${at}.note`, 'note は cmd と out の行に書ける(comment の行には書けない)');
    text(`${at}.note`, line.note, TERMINAL_MAX.note);
    if (kind === 'out') text(`${at}.out`, line.out, TERMINAL_MAX.out, 'out');
    if (kind === 'comment') text(`${at}.comment`, line.comment, TERMINAL_MAX.comment);
    if (kind !== 'cmd') return;
    text(`${at}.prompt`, line.prompt, TERMINAL_MAX.prompt, 'prompt', true);
    if (line.n !== undefined) {
      const n = line.n === true ? last + 1 : line.n;
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > TERMINAL_MAX.n) add(`${at}.n`, line.n === true ? `番号が ${TERMINAL_MAX.n} を超える(${n}): 手順を分ける` : `n は true か 1〜${TERMINAL_MAX.n} の整数`);
      else if (n <= last) add(`${at}.n`, `${n} は前の ${circled(last)} 以下: 番号は上から増やす`);
      else last = n;
    }
    cmdIssues(`${at}.cmd`, line.cmd, shell as TerminalShell, add);
  });
  return out;
}

function cmdIssues(at: string, cmd: unknown, shell: TerminalShell, add: (path: string, message: string) => void): void {
  const pieces: unknown[] = typeof cmd === 'string' ? [cmd] : Array.isArray(cmd) ? cmd : [];
  if (!pieces.length || !(typeof cmd === 'string' || Array.isArray(cmd))) { add(at, 'cmd は文字か、文字と slot(…) の配列で書く'); return; }
  let total = 0, ok = true;
  pieces.forEach((p, j) => {
    const pat = typeof cmd === 'string' ? at : `${at}[${j}]`;
    if (typeof p === 'string') {
      total += len(p);
      const bad = badCharacter(p, 'cmd');
      if (bad) { add(pat, bad); ok = false; }
      return;
    }
    const s = p as Partial<TerminalSlot> | null;
    if (!s || typeof s !== 'object' || typeof s.slot !== 'string' || s.slot.trim() === '') { add(pat, '置き換える所は slot(見本, 説明) か {slot: 見本, hint: 説明} で書く(見本は空にしない)'); ok = false; return; }
    total += len(s.slot);
    if (len(s.slot) > TERMINAL_MAX.slot) { add(`${pat}.slot`, `${TERMINAL_MAX.slot} 字まで(${len(s.slot)} 字ある)`); ok = false; }
    const bad = badCharacter(s.slot, 'slot');
    if (bad) { add(`${pat}.slot`, bad); ok = false; }
    if (s.hint !== undefined && (typeof s.hint !== 'string' || s.hint.trim() === '' || len(s.hint) > TERMINAL_MAX.hint)) add(`${pat}.hint`, `hint は ${TERMINAL_MAX.hint} 字までの文字`);
    const extra = Object.keys(s).filter(k => k !== 'slot' && k !== 'hint');
    if (extra.length) add(pat, `置き換える所に書けるのは slot と hint だけ(${extra.join('・')} がある)`);
  });
  if (total > TERMINAL_MAX.cmd) { add(at, `${TERMINAL_MAX.cmd} 字まで(${total} 字ある): コマンドを短くするか、スクリプトにする`); return; }
  if (total === 0 || pieces.every(p => typeof p === 'string' && p.trim() === '')) { add(at, 'コマンドが空: 打つ文字を書く'); return; }
  if (!ok || !SHELLS[shell]) return;
  const scanned = scanCommand(pieces as TerminalChunk[], shell);
  if (scanned.error) add(at, scanned.error);
}

/** A place the learner replaces with their own value (D1): `slot('Taro Yamada', '自分の名前')`. */
export const slot = (sample: string, hint?: string): TerminalSlot => hint === undefined ? {slot: sample} : {slot: sample, hint};

/**
 * Command-line steps as a terminal window (ADR 0137): prompts, numbered commands with notes, output with OK marks, slots the learner
 * replaces, and long commands broken with the shell's continuation mark.
 *   terminal({shell: 'bash', lines: [{cmd: 'acme --version', n: true}, {out: 'acme 2.1.0', ok: true}]})
 */
export function terminal<const Id extends string = never>(input: TerminalInput & {id?: Id}): TerminalBand & Declares<Id> & HandleOf<Id>;
export function terminal(input: TerminalInput): TerminalBand {
  const issue = terminalIssues(input)[0];
  if (issue) throw new Error(`terminal(): ${issue.path}: ${issue.message}`);
  const band: TerminalBand = {type: 'terminal', shell: input.shell,
    lines: input.lines.map(l => ({...l, ...(Array.isArray(l.cmd) ? {cmd: l.cmd.map(c => typeof c === 'string' ? c : {...c})} : {})})),
    ...(input.title === undefined ? {} : {title: input.title}), ...(input.prompt === undefined ? {} : {prompt: input.prompt}),
    ...(input.id === undefined ? {} : {id: input.id})};
  return withHandle(band, input.id);
}
