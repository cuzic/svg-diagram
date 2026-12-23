import {PALETTE, runColorOf} from './tokens.ts';
import type {ToneEnv} from './tokens.ts';
import type {Theme, Roles} from './types/core.ts';
import type {LaidOutTable, LaidOutTableCell, TableBadgeBox} from './types/sequence-table-swimlane.ts';
import {CODE_PAD, TBL} from './layout-table.ts';
import {lineH} from './seq-table-text.ts';
import {iconSvg} from './icon-svg.ts';
import {LH_EM, emojiSpan, snap4, textLines, rrPath, resolveBoxStyle} from './emit-common.ts';
import {pillSvg} from './badge.ts';
import {tableBadgeColors, tableBadgeRect} from './table-badge.ts';
import {must} from './must.ts';

/** A table cell's badge (ADR 0114): its word in a rounded box of its tone (the pill primitive for one line; a rounded box when it wraps). */
function tableBadgeSvg(b: TableBadgeBox, top: number, day: Theme, tones: ToneEnv): string {
  // x and width on the 4px grid; y a whole pixel, the box centred on the ink of the row's text line (tableBadgeRect)
  const c = tableBadgeColors(b.tone, day, tones), {x, y, w, h} = tableBadgeRect(b);
  const stroke = {stroke: c.stroke, sw: 2, ...(c.dashed ? {dash: '6,4'} : {})};
  // one line: the word centred on the box (pillSvg); wrapped lines sit as a cell's text does: the first baseline a text size below the cell's top
  if (b.lines.length === 1) return pillSvg({x, y, w, h, fill: c.fill, ...stroke, cx: x + w / 2, text: c.text, size: b.size, labelHtml: emojiSpan(must(b.lines[0]))});
  const st = c.stroke ? ` stroke="${c.stroke}" stroke-width="2"${c.dashed ? ' stroke-dasharray="6,4"' : ''}` : '';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${c.fill}"${st}/>\n  ${textLines(b.lines, {x: x + w / 2, top, size: b.size, weight: 700, anchor: 'middle', fill: c.text})}`;
}

/**
 * A cell's lines with inline code (ADR 0138): each piece a tspan at its own x from the layout (a viewer's fonts differ in width from the
 * measuring ones, so the pieces and their grounds stay together only if each piece is placed, not run on), code ones monospace; on a
 * plain cell each code piece sits on a `code` ground, all drawn before the text (not when dimmed: the ground would turn muted).
 */
function codeLines(c: LaidOutTableCell, x: number, anchor: 'start' | 'middle' | 'end', size: number, weight: number, fill: string, dim: boolean): string {
  const grounds: string[] = [], out: string[] = [];
  (c.lineSpans ?? []).forEach((spans, k) => {
    const y = Math.round(c.top + size + k * size * LH_EM), lw = c.lineWs?.[k] ?? 0;
    const x0 = anchor === 'middle' ? x - lw / 2 : anchor === 'end' ? x - lw : x;
    // the ground covers the glyphs' line box: from a text size above the baseline to 4px below it; drawn before any of the cell's text
    // (a path, as the table's other shapes: the ground follows the glyphs, off the 4px grid)
    if (c.codeGround && !dim) for (const sp of spans) if (sp.code) grounds.push(`<path d="${rrPath(x0 + sp.x - CODE_PAD, y - size, sp.w + 2 * CODE_PAD, size + 4, {tl: 3, tr: 3, bl: 3, br: 3})}" fill="${PALETTE.code}"/>`);
    const at = (n: number): string => String(Math.round(n * 100) / 100);
    out.push(`<text x="${at(x0)}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}">${spans.map(sp => `<tspan x="${at(x0 + sp.x)}"${sp.code ? ' class="mono"' : ''}>${emojiSpan(sp.text)}</tspan>`).join('')}</text>`);
  });
  return [...grounds, ...out].join('\n  ');
}

/** The stretches from y0 to y1 a column's rule runs: all of it, but for the note rows that span every column (ADR 0138). */
export function columnRuns(band: LaidOutTable, y0: number, y1: number): [number, number][] {
  const out: [number, number][] = [];
  let a = y0;
  for (const r of band.rows) if (r.note && r.y >= y0 && r.y < y1) { if (r.y > a) out.push([a, r.y]); a = r.y + r.h; }
  if (a < y1) out.push([a, y1]);
  return out;
}

export function renderTable(band: LaidOutTable, day: Theme, tones: ToneEnv, roles: Roles): string {
  const parts: string[] = [];
  const R = 8;
  const last = band.rows.length - 1;
  const titled = !!band.titleBar;
  if (titled) {
    const t = band.titleBar as NonNullable<LaidOutTable['titleBar']>;
    parts.push(`<path d="${rrPath(band.x, t.y, band.w, t.h, {tl: R, tr: R})}" fill="${PALETTE[day].accent}"/>`);
    parts.push(textLines(t.lines, {x: band.x + 12, top: t.y + 8, size: roles.title, weight: 700, fill: PALETTE.bg}));
  }
  band.rows.forEach((row, i) => {
    const top = i === 0 && !titled, bottom = i === last;
    const corners = {tl: top ? R : 0, tr: top ? R : 0, bl: bottom ? R : 0, br: bottom ? R : 0};
    const fill = row.header ? PALETTE[day].soft : row.tone ? resolveBoxStyle(tones, row.tone, day).fill : PALETTE.bg;
    parts.push(`<path d="${rrPath(band.x, row.y, band.w, row.h, corners)}" fill="${fill}"/>`);
    // row-heading cell: always soft, whatever the row's tone; only the outer left corners round
    if (band.rowHeader && !row.header && !row.note) parts.push(`<path d="${rrPath(band.x, row.y, must(band.colW[0]), row.h, {tl: corners.tl, bl: corners.bl})}" fill="${PALETTE[day].soft}"/>`);
    if (i > 0 || titled) parts.push(`<path d="M${Math.round(band.x)},${Math.round(row.y)} H${Math.round(band.x + band.w)}" stroke="${PALETTE.border}" stroke-width="2"/>`);
  });
  const y0 = must(band.rows[0]).y, y1 = must(band.rows[last]).y + must(band.rows[last]).h;
  for (let i = 1; i < band.colX.length; i++) {
    for (const [a, b] of columnRuns(band, y0, y1)) parts.push(`<path d="M${Math.round(must(band.colX[i]))},${Math.round(a)} V${Math.round(b)}" stroke="${PALETTE.border}" stroke-width="2"/>`);
  }
  const firstBody = band.rows.findIndex(r => !r.header);
  if (band.rowHeader && firstBody >= 0) {
    for (const [a, b] of columnRuns(band, must(band.rows[firstBody]).y, y1)) parts.push(`<path d="M${Math.round(must(band.colX[1]))},${Math.round(a)} V${Math.round(b)}" stroke="${PALETTE.text}" stroke-width="3"/>`);
  }
  if (band.rowCurve?.points.length) {
    const c = band.rowCurve;
    parts.push(`<path d="M${snap4(must(band.colX[1]) + 8)},${snap4(c.midY)} H${snap4(band.x + band.w - 8)}" fill="none" stroke="${PALETTE.muted}" stroke-width="1.5" stroke-dasharray="4,4"/>`);
    if (c.points.length > 1) parts.push(`<polyline points="${c.points.map(p => `${snap4(p.x)},${snap4(p.y)}`).join(' ')}" fill="none" stroke="${PALETTE[day].accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`);
    for (const p of c.points) { const x = snap4(p.x), y = snap4(p.y); parts.push(`<path d="M${x - 4},${y} A4,4 0 1 0 ${x + 4},${y} A4,4 0 1 0 ${x - 4},${y}" fill="${PALETTE.bg}" stroke="${PALETTE[day].accent}" stroke-width="2.5"/>`); }
  }
  for (const row of band.rows) {
    for (const c of row.cells) {
      // on a c1..c6 row the text is the row tone's text colour (a row-heading cell keeps its soft fill and the cell's own tone)
      const onRow = band.rowHeader && !row.header && !row.note && c === row.cells[0] ? undefined : row.tone;
      const withIcon = c.icon !== undefined, indent = withIcon ? TBL.iconSize + TBL.iconGap : 0;
      const left = c.x + 12 + indent, right = c.x + c.w - 12;
      const anchor = c.align === 'center' ? 'middle' : c.align === 'right' ? 'end' : 'start';
      const x = c.align === 'center' ? (left + right) / 2 : c.align === 'right' ? right : left;
      if (c.badge) parts.push(tableBadgeSvg(c.badge, c.top, day, tones));
      if (c.lineSpans) parts.push(codeLines(c, x, anchor, roles.body, c.bold ? 700 : 400, runColorOf(tones, c.tone, onRow, day), !!band.dim));
      else if (c.lines.length) parts.push(textLines(c.lines, {x, top: c.top, size: roles.body, weight: c.bold ? 700 : 400, anchor, fill: runColorOf(tones, c.tone, onRow, day), mono: c.mono}));
      if (c.icon) {
        // beside left-aligned text: at the cell's left edge; beside centred / right-aligned text: just before its first line; alone: where the text would stand
        const before = (tx: number) => tx - TBL.iconGap - TBL.iconSize;
        const ix = c.align === 'left' ? c.x + 12
          : c.lines.length ? (c.align === 'center' ? before(x - (c.lineW ?? 0) / 2) : before(right - (c.lineW ?? 0)))
          : c.align === 'center' ? c.x + (c.w - TBL.iconSize) / 2 : right - TBL.iconSize;
        const iy = c.top + (lineH(roles.body) - TBL.iconSize) / 2;
        parts.push(iconSvg({glyph: c.icon.glyph, name: c.icon.name, x: ix, y: iy, size: TBL.iconSize, color: runColorOf(tones, c.icon.tone ?? c.tone, onRow, day), labelled: c.lines.length > 0}));
      }
    }
  }
  const top = band.y, h = band.h;
  parts.push(`<path d="${rrPath(band.x, top, band.w, h, {tl: R, tr: R, bl: R, br: R})}" fill="none" stroke="${PALETTE.text}" stroke-width="2.5"/>`);
  return parts.join('\n  ');
}


// wireframe() / screens(): a flat list of primitives with token-key colours (see wireframe.ts)
