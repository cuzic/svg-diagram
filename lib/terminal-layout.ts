// terminal()'s layout (ADR 0137 D2, D3, D7): the gutter (numbers, OK marks), the prompt column, the command column with the copy button's
// gap at its right, the note column; each line's rows (a long command broken with the continuation mark), and the notices.
import {oneLine} from './diagram-description.ts';
import type {PublicEnv} from './band-def.ts';
import {graphemes, textWidth} from './atoms.ts';
import {chunksOf} from './dsl/terminal.ts';
import {LINE_HEIGHT_EM} from './layout-util.ts';
import {scanCommand, SHELLS, unitText, wrapCommand, wrapOutput, type CmdUnit} from './terminal-wrap.ts';
import type {FontFamily, Roles} from './types/core.ts';
import type {LaidOutTerminal, TerminalBand, TerminalCopy, TerminalLine, TerminalNote, TerminalPiece, TerminalRow} from './types/terminal.ts';
import {wrapText} from './wrap.ts';
import {INK_MID} from './badge.ts';

/** Thresholds of the notices (D7, decision 7). */
export const TERMINAL_LIMITS = {longRows: 3, maxRows: 14, noteChars: 20} as const;
const circled = (n: number): string => String.fromCodePoint(0x2460 + n - 1);
const SLOT_LIKE = /<[A-Za-z_][^<>\s]*>|YOUR_|xxx|○○/i;
const snap4 = (v: number): number => Math.round(v / 4) * 4;
const ceil4 = (v: number): number => Math.ceil(v / 4) * 4;
const q = (v: number): number => Math.round(v * 4) / 4;

/** Each line's prompt ('' for none), for cmd lines. */
const promptOf = (data: TerminalBand, line: TerminalLine): string => line.prompt ?? data.prompt ?? SHELLS[data.shell].prompt;
const titleOf = (data: TerminalBand): string => data.title ?? SHELLS[data.shell].name;
/** The command as copied: the pieces joined, unwrapped (D6). */
export const commandText = (line: TerminalLine): string => chunksOf(line.cmd).map(c => typeof c === 'string' ? c : c.slot).join('');
/** The numbers of the cmd lines (D1): `n: true` counts on from the last one. */
export function lineNumbers(data: TerminalBand): (number | undefined)[] {
  let last = 0;
  return data.lines.map(l => {
    if (l.cmd === undefined || l.n === undefined) return undefined;
    last = l.n === true ? last + 1 : l.n;
    return last;
  });
}

/** Every text the layout measures: [text, size, weight, font]. The monospaced ones by character, as they are summed. */
export function terminalTexts(data: TerminalBand, roles: Roles): [string, number, number, FontFamily][] {
  const B = roles.body, out: [string, number, number, FontFamily][] = [], mono = new Set<string>();
  const sh = SHELLS[data.shell];
  for (const s of [' ', sh.mark, sh.comment]) for (const g of graphemes(s)) mono.add(g);
  for (const l of data.lines) {
    for (const s of [l.out, l.comment, l.cmd === undefined ? undefined : promptOf(data, l), l.cmd === undefined ? undefined : commandText(l)]) {
      if (s) for (const g of graphemes(s)) mono.add(g);
    }
    if (l.note) out.push([l.note, B, 400, 'sans']);
  }
  for (const g of mono) out.push([g, B, 400, 'mono']);
  out.push([titleOf(data), B, 700, 'sans'], [SHELLS[data.shell].name, roles.note, 400, 'sans']);
  for (const n of lineNumbers(data)) if (n !== undefined) out.push([String(n), roles.note, 700, 'sans']);
  return out;
}

/** Laid out at x, y in width w. Throws when a unit of a command fits no line (D3): a deck's 'fill' search drops that width. */
export function layoutTerminal(data: TerminalBand, env: PublicEnv): {laid: LaidOutTerminal; h: number} {
  const {x: x0, y: y0, w: W, roles, widthOf} = env;
  const gs = env.geometryScale ?? 1, B = roles.body, N = roles.note, lh = B * LINE_HEIGHT_EM, sh = SHELLS[data.shell];
  const cw = new Map<string, number>();
  const mono = (s: string): number => {
    let w = 0;
    for (const g of graphemes(s)) { let v = cw.get(g); if (v === undefined) { v = widthOf(g, B, 400, 'mono'); cw.set(g, v); } w += v; }
    return w;
  };
  const sans = (s: string, size: number, weight: number) => textWidth(widthOf, s, size, weight);
  const charW = mono(' ');
  const padX = 12 * gs, padY = 8 * gs, gap = 12 * gs, button = 24 * gs;
  const titleH = ceil4(lh + 8 * gs);
  const numbers = lineNumbers(data);
  const hasGutter = data.lines.some((l, i) => numbers[i] !== undefined || l.ok);
  const r = 10 * gs, gutter = hasGutter ? 2 * r + 10 * gs : 0;
  const cmdLines = data.lines.filter(l => l.cmd !== undefined);
  const promptCol = Math.max(0, ...cmdLines.map(l => { const p = promptOf(data, l); return p ? mono(p) + charW : 0; }));
  const left = x0 + padX + gutter, cmdX = left + promptCol, right = x0 + W - padX;
  const notes = data.lines.map(l => l.note ?? '');
  const noteMax = Math.min(Math.max(0, ...notes.map(n => n ? sans(n, B, 400) : 0)), 0.35 * W);
  const noteW = noteMax > 0 ? noteMax : 0;
  const dividerX = noteW ? right - noteW - gap : right;
  const cmdRight = noteW ? dividerX - gap : right;
  const Wc = cmdRight - button - cmdX;
  if (Wc < 8 * charW) throw new Error(`terminal(): 幅 ${Math.round(W)}px ではコマンドの桁が ${Math.round(Wc)}px しかない: width を広げるか、注を短くする`);
  const s = mono(` ${sh.mark}`), indent = 2 * charW;

  const drawn: TerminalRow[] = [], badges: LaidOutTerminal['badges'] = [], oks: LaidOutTerminal['oks'] = [], copies: TerminalCopy[] = [], found: TerminalNote[] = [], outs: string[] = [];
  let top = y0 + titleH + padY, total = 0;
  const baseline = (t: number): number => q(t + lh / 2 + B * INK_MID);
  data.lines.forEach((line, i) => {
    const n = numbers[i], who = n === undefined ? `lines[${i}] の` : `${circled(n)} の`;
    const rows: TerminalPiece[][] = [];
    let rowKind: TerminalRow['kind'] = 'cmd';
    if (line.cmd !== undefined) {
      const chunks = chunksOf(line.cmd);
      const scanned = scanCommand(chunks, data.shell);
      const wrapped = wrapCommand(scanned.units, mono, Wc, Wc - s, Wc - indent - s);
      if ('tooLong' in wrapped) {
        const t = unitText(wrapped.tooLong), short = [...t].length > 24 ? `${[...t].slice(0, 24).join('')}…` : t;
        throw new Error(`terminal(): lines[${i}].cmd: 「${short}」(${[...t].length} 字)が 1 行に入らない: width を広げるか、コマンドを短くする`);
      }
      wrapped.lines.forEach((units, k) => {
        const last = k === wrapped.lines.length - 1;
        // cmd reads the first character after ^ and a line break as escaped: a continuation line starts with a space of its own (D3)
        const lead = k > 0 && data.shell === 'cmd' ? ' ' : '';
        const x = cmdX + (k === 0 ? 0 : data.shell === 'cmd' ? charW : indent);
        rows.push(piecesOf(units, k === 0, lead, last ? '' : ` ${sh.mark}`, x, mono));
      });
      if (wrapped.lines.length > 1) found.push({rule: 'terminal-wrapped', severity: 'info', line: i, measured: wrapped.lines.length, threshold: 1,
        message: `${who}コマンドが ${wrapped.lines.length} 行に折れた。width を広げるか、短いオプションにする(折れたままでよければこのまま)`});
      if (wrapped.lines.length >= TERMINAL_LIMITS.longRows) found.push({rule: 'terminal-long-command', severity: 'warn', line: i, measured: wrapped.lines.length, threshold: TERMINAL_LIMITS.longRows - 1,
        message: `${who}コマンドが ${wrapped.lines.length} 行に折れた。受講者が打ち間違えやすい。スクリプトにするか、手順を分ける`});
      const like = chunks.find((c): c is string => typeof c === 'string' && SLOT_LIKE.test(c));
      if (like) found.push({rule: 'terminal-slot-like', severity: 'info', line: i, measured: 1, threshold: 0,
        message: `${who}コマンドの「${SLOT_LIKE.exec(like)?.[0]}」は置き換える所に見える。slot(…) で印を付ける`});
      if (scanned.slotSpace) found.push({rule: 'terminal-slot-space', severity: 'info', line: i, measured: 1, threshold: 0,
        message: `${who}コマンドの置き換える所の見本に空白がある。引用符で囲む(空白を入れて写すと 2 つの引数になる)`});
      copies.push({text: commandText(line), slots: chunks.flatMap(c => typeof c === 'string' ? [] : [c.hint === undefined ? c.slot : oneLine(c.hint)]), ...(n === undefined ? {} : {n}), line: i,
        rect: {x: cmdX + Wc, y: top, w: button, h: lh}});
    } else if (line.out !== undefined) {
      rowKind = 'out';
      outs.push(line.out);
      for (const t of wrapOutput(line.out, mono, cmdRight - cmdX)) rows.push([{s: t, x: cmdX, w: mono(t), tone: 'muted'}]);
    } else {
      rowKind = 'comment';
      const limit = cmdRight - left;
      const wrapped = wrapText(`${sh.comment} ${line.comment ?? ''}`, {maxWidth: Math.max(1, limit), atomWidth: mono, mode: env.wrap});
      for (const t of wrapped) rows.push([{s: t, x: left, w: mono(t), tone: 'muted'}]);
    }
    const noteLines = line.note ? wrapText(line.note, {maxWidth: Math.max(1, noteW), atomWidth: a => widthOf(a, B, 400, 'sans'), mode: env.wrap}) : [];
    if (line.note && [...line.note].length > TERMINAL_LIMITS.noteChars) found.push({rule: 'terminal-note-long', severity: 'info', line: i, measured: [...line.note].length, threshold: TERMINAL_LIMITS.noteChars,
      message: `lines[${i}] の注が ${[...line.note].length} 字ある。注は ${TERMINAL_LIMITS.noteChars} 字までの一言にする。説明はスライドの lead かノートへ`});
    rows.forEach((pieces, k) => drawn.push({kind: rowKind, line: i, y: baseline(top + k * lh), pieces}));
    if (line.cmd !== undefined) {
      const p = promptOf(data, line);
      if (p) drawn.push({kind: 'prompt', line: i, y: baseline(top), pieces: [{s: p, x: left, w: mono(p), tone: 'muted'}]});
    }
    noteLines.forEach((t, k) => drawn.push({kind: 'note', line: i, y: baseline(top + k * lh), pieces: [{s: t, x: dividerX + gap, w: sans(t, B, 400), tone: 'text'}]}));
    const cx = x0 + padX + gutter / 2 - 2 * gs, cy = top + lh / 2;
    if (n !== undefined) badges.push({cx, cy, r, w: Math.max(2 * r, sans(String(n), N, 700) + 6 * gs), n});
    if (line.ok) oks.push({cx, cy, r: r - gs});
    const height = Math.max(rows.length, noteLines.length);
    total += height;
    top += height * lh;
  });
  if (total > TERMINAL_LIMITS.maxRows) found.push({rule: 'terminal-too-many-lines', severity: 'warn', measured: total, threshold: TERMINAL_LIMITS.maxRows,
    message: `ターミナルの行が ${total} 行ある。${TERMINAL_LIMITS.maxRows} 行までにする(手順を 2 つの図かスライドに分ける)`});
  const h = ceil4(top + padY - y0);
  const title = titleOf(data);
  const laid: LaidOutTerminal = {
    type: 'terminal', ...(data.id === undefined ? {} : {id: data.id}), x: snap4(x0), y: y0, w: W, h, shell: data.shell, size: B, noteSize: N,
    bar: {x: snap4(x0), y: y0, w: W, h: titleH, title, label: data.title === undefined ? '' : sh.name, titleY: baseline(y0 + (titleH - lh) / 2), titleSize: B},
    ...(noteW ? {divider: {x: q(dividerX), y1: y0 + titleH, y2: y0 + h}} : {}),
    drawn, badges, oks, copies, notes: found, outs, scale: gs,
  };
  return {laid, h};
}

/** One row of a command: the units with the spaces between them, the slots as their own pieces, the continuation mark muted. */
function piecesOf(units: readonly CmdUnit[], first: boolean, lead: string, mark: string, x0: number, mono: (s: string) => number): TerminalPiece[] {
  const out: TerminalPiece[] = [];
  let x = x0;
  const put = (s: string, tone: TerminalPiece['tone'], slot?: true) => {
    if (!s) return;
    const prev = out.at(-1), w = mono(s);
    if (prev && !slot && !prev.slot && prev.tone === tone) { prev.s += s; prev.w += w; }
    else out.push({s, x, w, tone, ...(slot ? {slot} : {})});
    x += w;
  };
  put(lead, 'text');
  units.forEach((u, j) => {
    if (j > 0 || first) put(u.gap, 'text');
    for (const seg of u.segs) put(seg.s, 'text', seg.slot);
  });
  put(mark, 'muted');
  return out;
}
