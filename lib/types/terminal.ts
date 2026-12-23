// The types of terminal() (ADR 0137): command-line steps drawn as a terminal window. The input holds the lines as written; the layout
// works out the columns, the wrapped rows and the notices. Commands, output and prompts sit under keys that are not read as prose
// (lib/term-rules.ts TEXT_KEYS: `cmd`, `out`, `prompt`, `slot`), the comments, notes and title under keys that are (D8).
import type {Dimmed, Rect} from './core.ts';

export type TerminalShell = 'powershell' | 'bash' | 'cmd';

/** A place the learner replaces with their own value (D1): drawn on the theme's soft ground with an accent underline. */
export interface TerminalSlot {
  /** The sample value, drawn and copied as it is (60 characters at most). */
  slot: string;
  /** What to put there ('自分の名前'): read out, in the PowerPoint alt text and in the copy notice, not drawn (30 characters at most). */
  hint?: string;
}
export type TerminalChunk = string | TerminalSlot;

/** One line of the window: exactly one of `cmd`, `out` and `comment`. */
export interface TerminalLine {
  /** A command: a string, or strings and slot(…) pieces (300 characters in all). */
  cmd?: string | readonly TerminalChunk[];
  /** Output (200 characters at most), in the muted colour. */
  out?: string;
  /** A comment line, after the shell's comment mark (80 characters at most). */
  comment?: string;
  /** cmd only: a number in the left gutter; true counts on from the last one, a number (1 to 20) sets it. */
  n?: true | number;
  /** cmd only: this line's prompt instead of the window's (20 characters at most; '' for none). */
  prompt?: string;
  /** out only: the expected output mark in the left gutter. */
  ok?: true;
  /** cmd and out: a short note in the right column (40 characters at most). */
  note?: string;
}

export interface TerminalOpts {
  id?: string;
  /** The shell: its prompt, continuation mark, comment mark and quoting rules. */
  shell: TerminalShell;
  /** The window's title (40 characters at most). Default: the shell's name. */
  title?: string;
  /** The prompt of every cmd line instead of the shell's (20 characters at most; '' for none). */
  prompt?: string;
}

export interface TerminalInput extends TerminalOpts {
  lines: readonly TerminalLine[];
}

export interface TerminalBand extends Omit<TerminalOpts, 'id'> {
  type: 'terminal';
  id?: string;
  lines: TerminalLine[];
}

/** A run of one drawn row: its characters (`s`, never `text`: the generic text checks do not read a terminal, D7), where it starts, its colour. */
export interface TerminalPiece {s: string; x: number; w: number; tone: 'text' | 'muted'; /** Drawn as a slot (soft ground, accent underline). */ slot?: true}
/** One drawn row of a line: `y` is its baseline. Sans rows (the note column) are the notes'. */
export interface TerminalRow {kind: 'cmd' | 'out' | 'comment' | 'prompt' | 'note'; /** The index in `lines`. */ line: number; y: number; pieces: TerminalPiece[]}

/** A notice the layout raised (D7); `line` is the index in `lines`. */
export interface TerminalNote {rule: 'terminal-wrapped' | 'terminal-long-command' | 'terminal-too-many-lines' | 'terminal-slot-like' | 'terminal-slot-space' | 'terminal-note-long'; severity: 'info' | 'warn'; message: string; line?: number; measured: number; threshold: number}

/** A command the HTML layer can copy (D6): the command unwrapped, its slots (hints or samples), its number, and the button's gap. */
export interface TerminalCopy {text: string; slots: string[]; n?: number; /** Its line in `lines`. */ line: number; rect: Rect}

export interface LaidOutTerminal extends Rect, Dimmed {
  type: 'terminal';
  id?: string;
  shell: TerminalShell;
  size: number;
  noteSize: number;
  /** The title bar. */
  bar: Rect & {title: string; label: string; titleY: number; titleSize: number};
  /** The note column's divider (x), when there is one. */
  divider?: {x: number; y1: number; y2: number};
  /** The drawn rows (not `rows` / `lines`: those keys are read as prose by the text checks). */
  drawn: TerminalRow[];
  /** Number badges in the gutter. */
  badges: {cx: number; cy: number; r: number; /** Wider than 2r for a number that needs it (a pill). */ w: number; n: number}[];
  /** OK marks in the gutter. */
  oks: {cx: number; cy: number; r: number}[];
  copies: TerminalCopy[];
  notes: TerminalNote[];
  /** Output lines with pictographs (for the missing-glyph check). */
  outs: string[];
  scale: number;
}
