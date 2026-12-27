// terminal() as PowerPoint shapes (ADR 0137 D5): the frame, the title bar, the badges, the OK marks and the divider are shapes; each
// prompt is a text box of its own, so a command selected and copied in PowerPoint has no prompt in it; each command is one text box
// (not wrapped by PowerPoint) with a paragraph per drawn row, the continuation mark the last character of the row, the continuation
// indent the paragraph's marL; a slot is an underlined, highlighted run. The monospaced face is BIZ UDGothic whatever the deck's font.
import type {LaidOutOf} from '../band-table.ts';
import {badgeTextKey} from '../badge.ts';
import {OK_GREEN} from '../emit-terminal.ts';
import {LINE_HEIGHT_EM} from '../layout-util.ts';
import {PALETTE} from '../tokens.ts';
import type {TerminalRow} from '../types/terminal.ts';
import type {PptxAdapter} from './adapter.ts';
import {freeformPathXml} from './line-shapes.ts';
import {boxTextXml, geomShapeXml, lineXml, namedAs, roundGeomXml} from './prims.ts';
import {groupXml} from './shapes.ts';
import {DEFAULT_MONO_FONT} from './slide-core.ts';
import {runXml} from './text.ts';
import {emu, hex, roundRectAdj, sp, xfrm, type Fonts} from './xml.ts';

const NO_LINE = '<a:ln><a:noFill/></a:ln>';

export const terminalPptx: PptxAdapter<LaidOutOf<'terminal'>> = (b, ctx) => {
  const fonts: Fonts = {...ctx.fonts, mono: DEFAULT_MONO_FONT};
  const accent = PALETTE[ctx.ld.day].accent, soft = PALETTE[ctx.ld.day].soft;
  const lh = b.size * LINE_HEIGHT_EM, pitch = `<a:lnSpc><a:spcPts val="${Math.round(lh * 75)}"/></a:lnSpc>`;
  const out: string[] = [];
  const frame = {x: b.x, y: b.y, w: b.w, h: b.h};
  out.push(geomShapeXml(ctx.next(), 'terminal', frame, `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${roundRectAdj(frame)}"/></a:avLst></a:prstGeom>`, {fill: PALETTE.code, stroke: PALETTE.border, widthPx: 1.5 * b.scale}));
  const bar = {x: b.bar.x, y: b.bar.y, w: b.bar.w, h: b.bar.h};
  const barAdj = Math.round(8 / Math.min(bar.w, bar.h) * 100000);
  const head = [{text: b.bar.title, x: b.x + 12 * b.scale, y: b.bar.titleY, anchor: 'start' as const, size: b.bar.titleSize, bold: true, color: PALETTE.text},
    ...(b.bar.label ? [{text: b.bar.label, x: b.x + b.w - 12 * b.scale, y: b.bar.titleY, anchor: 'end' as const, size: b.noteSize, bold: false, color: PALETTE.text}] : [])];
  out.push(geomShapeXml(ctx.next(), namedAs('title', b.bar.title), bar, `<a:prstGeom prst="round2SameRect"><a:avLst><a:gd name="adj1" fmla="val ${barAdj}"/><a:gd name="adj2" fmla="val 0"/></a:avLst></a:prstGeom>`, {fill: PALETTE.border}, boxTextXml(bar, head, ctx.fonts, {noWrap: true})));
  if (b.divider) out.push(lineXml(ctx.next(), 'divider', {x: b.divider.x, y: b.divider.y1}, {x: b.divider.x, y: b.divider.y2}, PALETTE.border, b.scale));

  // one text box per line and kind: the rows of a command (or an output, a comment, a note) are its paragraphs
  const groups = new Map<string, TerminalRow[]>();
  for (const row of b.drawn) {
    const key = `${row.line}:${row.kind}`;
    groups.set(key, [...groups.get(key) ?? [], row]);
  }
  for (const rows of groups.values()) {
    const first = rows[0], x0 = first?.pieces[0]?.x;
    if (!first || x0 === undefined) continue;
    const mono = first.kind !== 'note', size = b.size;
    const paras = rows.map(row => {
      const runs = row.pieces.map(p => runXml(p.s, size, false, mono, hex(p.tone === 'muted' ? PALETTE.muted : PALETTE.text), fonts, p.slot ? {underline: accent, highlight: soft} : undefined)).join('');
      const marL = (row.pieces[0]?.x ?? x0) - x0;
      return `<a:p><a:pPr algn="l"${marL > 0.5 ? ` marL="${emu(marL)}"` : ''} indent="0">${pitch}</a:pPr>${runs}</a:p>`;
    }).join('');
    const w = Math.max(...rows.map(r => r.pieces.reduce((e, p) => Math.max(e, p.x + p.w), 0))) - x0 + 8;
    // a command is named and described as one line (as typed and copied), its slots' hints in the alt text (D1)
    const copy = first.kind === 'cmd' ? b.copies.find(c => c.line === first.line) : undefined;
    const top = first.y - lh * 0.8, text = copy?.text ?? rows.map(r => r.pieces.map(p => p.s).join('')).join(' ');
    out.push(sp(ctx.next(), namedAs(first.kind, text), `${xfrm({x: x0, y: top, w, h: rows.length * lh})}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>${NO_LINE}`,
      `<a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras}`,
      copy?.slots.length ? `${copy.text}(置き換える: ${copy.slots.join('、')})` : undefined));
  }
  for (const g of b.badges) {
    const r = {x: g.cx - g.w / 2, y: g.cy - g.r, w: g.w, h: 2 * g.r};
    const line = {text: String(g.n), x: g.cx, y: g.cy + b.noteSize * 0.375, anchor: 'middle' as const, size: b.noteSize, bold: true, color: PALETTE[badgeTextKey(accent)]};
    out.push(geomShapeXml(ctx.next(), namedAs('step', String(g.n)), r, roundGeomXml(g.w > 2 * g.r ? 'pill' : 'ellipse', r.w, r.h), {fill: accent}, boxTextXml(r, [line], ctx.fonts, {noWrap: true})));
  }
  for (const o of b.oks) {
    // the circle as four quarter arcs (cubic, k = 0.5523) and the check, one freeform
    const {cx, cy, r} = o, k = 0.5523 * r, c = r * 0.5;
    out.push(freeformPathXml(ctx.next(), 'ok', [
      {op: 'M', pts: [{x: cx - r, y: cy}]},
      {op: 'C', pts: [{x: cx - r, y: cy - k}, {x: cx - k, y: cy - r}, {x: cx, y: cy - r}]},
      {op: 'C', pts: [{x: cx + k, y: cy - r}, {x: cx + r, y: cy - k}, {x: cx + r, y: cy}]},
      {op: 'C', pts: [{x: cx + r, y: cy + k}, {x: cx + k, y: cy + r}, {x: cx, y: cy + r}]},
      {op: 'C', pts: [{x: cx - k, y: cy + r}, {x: cx - r, y: cy + k}, {x: cx - r, y: cy}]},
      {op: 'M', pts: [{x: cx - c, y: cy}]}, {op: 'L', pts: [{x: cx - c + c * 0.7, y: cy + c * 0.7}]}, {op: 'L', pts: [{x: cx - c + c * 2, y: cy + c * 0.7 - c * 1.3}]},
    ], OK_GREEN, 1.5 * b.scale));
  }
  return groupXml(ctx.next(), namedAs('terminal', b.bar.title, b.id), frame, out.join(''));
};

