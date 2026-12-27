import {band} from '../band-def.ts';
import type {BandDef, DiagramFindings, WithBandDef} from '../band-def.ts';
import {oneLine} from '../diagram-description.ts';
import {chunksOf, terminal as build} from '../dsl/terminal.ts';
import {renderTerminal} from '../emit-terminal.ts';
import {at} from '../finding-rules.ts';
import {layoutTerminal, lineNumbers, terminalTexts} from '../terminal-layout.ts';
import {terminalRules} from '../terminal-rules.ts';
import {SHELLS} from '../terminal-wrap.ts';
import {missingGlyphs} from '../text-rules.ts';
import type {Finding} from '../types/verdicts.ts';
import type {LaidOutTerminal, TerminalBand, TerminalInput} from '../types/terminal.ts';

/**
 * What the layout noticed (D7), once per figure. `terminal-wrapped` carries a flag of its own, `terminal-wrapped@<band>:<line>`: the
 * deck's 'fill' search compares flags (lib/deck-layout.ts fillFlags), so a width that breaks one more command is not taken. The band
 * number counts the terminals in `laidOut`, where every band ends up flat (a group's, a row's): the same at every width.
 */
const terminalFindings: DiagramFindings = d => {
  const out: Finding[] = [];
  let k = 0;
  for (const b of d.laidOut) {
    if (b.type !== 'terminal') continue;
    for (const n of b.notes) {
      out.push({...at(b), rule: n.rule, severity: n.severity, message: n.message,
        data: {band: b.id ?? 'terminal', measured: n.measured, threshold: n.threshold, ...(n.rule === 'terminal-wrapped' ? {flag: `terminal-wrapped@${k}:${n.line}`} : {})}});
    }
    // every drawn row (output, comment, note; commands, prompts and slots already refuse pictographs; the title bar is read by the figure-wide
    // check): a pictograph outside the emoji set has no glyph in the text font (D1)
    const glyphs = missingGlyphs(b.drawn.flatMap(r => r.pieces.map(p => ({text: p.s}))));
    if (glyphs.length) out.push({...at(b), rule: 'glyph-missing', severity: 'warn', message: `ターミナルの文字に、絵文字として扱われない絵記号がある（${glyphs.map(g => `「${g}」`).join('')}）。通常の文字のフォントで描かれ、字形が無いと空白になる。✓ ✗ などの字に置き換える`});
    k++;
  }
  return out;
};

/** 'PowerShell「acme を入れる」: ① acme --version(入っているか)、出力 acme 2.1.0(期待する出力)、…'. Slots are read with their hint. */
function describeTerminal(data: TerminalBand): string {
  const numbers = lineNumbers(data), name = SHELLS[data.shell].name;
  const parts = data.lines.map((l, i) => {
    const note = l.note ? `(${oneLine(l.note)})` : '';
    if (l.comment !== undefined) return `注釈 ${oneLine(l.comment)}`;
    if (l.out !== undefined) return `出力 ${l.out}${l.ok ? '(期待する出力)' : ''}${note}`;
    const n = numbers[i];
    const cmd = chunksOf(l.cmd).map(c => typeof c === 'string' ? c : `${c.slot}${c.hint ? `[置き換える: ${oneLine(c.hint)}]` : '[置き換える所]'}`).join('');
    return `${n === undefined ? 'コマンド' : String.fromCodePoint(0x2460 + n - 1)} ${cmd}${note}`;
  });
  return `${name}${data.title ? `「${oneLine(data.title)}」` : ''}の画面: ${parts.join('、')}`;
}

const definition = {
  type: 'terminal',
  svgDefs: () => ({mono: true}),
  textSizes: laid => [laid.size, laid.noteSize, laid.bar.titleSize],
  measure(data, {atoms, roles}) {
    for (const [text, size, weight, font] of terminalTexts(data, roles)) atoms(text, size, weight, font);
  },
  layout: (data, env) => layoutTerminal(data, env),
  emit: (laid, {theme}) => renderTerminal(laid, theme),
  describe: data => ['structure', describeTerminal(data)],
  copyTargets: laid => laid.copies,
  rules: terminalRules,
  verify: {diagramFindings: terminalFindings},
} satisfies BandDef<TerminalBand, LaidOutTerminal>;

/** Builds a terminal band for renderBands(). */
export function terminal<const Id extends string = never>(input: TerminalInput & {id?: Id}): WithBandDef<ReturnType<typeof build<Id>>, LaidOutTerminal> {
  const data = build<Id>(input);
  return band<typeof data, LaidOutTerminal>(definition, data);
}
export {slot} from '../dsl/terminal.ts';

/** @internal Definition used by the full renderer. */
export const terminalDefinition: BandDef<TerminalBand, LaidOutTerminal> = definition;
