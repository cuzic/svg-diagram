import {PALETTE, colorOf, runColorOf, type ToneEnv} from '../tokens.ts';
import type {Theme} from '../types/core.ts';
import {resolveBoxStyle} from '../box-style.ts';
import type {ChartTable, TableCell, TableRule} from './chart-table.ts';
import {LINE_HEIGHT_EM} from '../layout-util.ts';
import type {LaidOutDiagram} from '../types/index.ts';
import type {LaidOutTable} from '../types/sequence-table-swimlane.ts';
import {emu, hex, solidFill, attr, type Fonts} from './xml.ts';
import {breakSpaces, runXml} from './text.ts';
import {DEFAULT_MONO_FONT} from './slide-core.ts';
import type {Span} from '../types/text-bands.ts';

/** How many grid columns a cell covers: the layout gives x/w only, so match them back against the column grid. */
function spanOf(b: LaidOutTable, c: {x: number; w: number}): number {
  const start = b.colX.findIndex(x => Math.abs(x - c.x) < 1);
  let span = 1, covered = start >= 0 ? (b.colW[start] ?? c.w) : c.w;
  while (start >= 0 && covered + 1 < c.w && start + span < b.colW.length) covered += (b.colW[start + span++] ?? 0);
  return span;
}

/**
 * A table as a PowerPoint table, drawn as the svg draws it (emit-tables.ts renderTable): the title bar in the accent with white text, the
 * header row and a row heading column soft, a row of a tone that tone's fill; thin border-coloured lines inside, a dark frame around and a
 * dark line after the row heading column; each cell's text in its own colour, at the svg's place (the top inset puts the first baseline
 * where the svg has it). Not mapped: the rounded corners (a table's are square) and a cell's icon.
 */
export function tableXml(id: number, b: LaidOutTable, ld: LaidOutDiagram, tones: ToneEnv, fonts: Fonts): string {
  const day = ld.day, size = ld.roles.body, n = b.colW.length;
  const cols = b.colW.map(w => `<a:gridCol w="${emu(w)}"/>`).join('');
  const ln = (tag: string, color: string, w: number) => `<a:${tag} w="${emu(w)}" cap="flat" cmpd="sng" algn="ctr">${solidFill(color)}<a:prstDash val="solid"/><a:round/><a:headEnd type="none" w="med" len="med"/><a:tailEnd type="none" w="med" len="med"/></a:${tag}>`;
  const OUTER: [string, number] = [PALETTE.text, 2.5], INNER: [string, number] = [PALETTE.border, 2], HEADING: [string, number] = [PALETTE.text, 3];
  const firstBody = b.rows.findIndex(r => !r.header);
  // inline code (ADR 0138): its own run in BIZ UDGothic (whatever the deck's font), on a plain cell highlighted with the code ground
  // (highlight comes after the fill and before latin in a:rPr)
  const codeRun = (text: string, o: {size: number; bold: boolean; color: string; ground: boolean}): string => {
    const run = runXml(text, o.size, o.bold, true, hex(o.color), {...fonts, mono: DEFAULT_MONO_FONT});
    return o.ground ? run.replace('<a:latin', `<a:highlight><a:srgbClr val="${hex(PALETTE.code)}"/></a:highlight><a:latin`) : run;
  };
  const cell = (lines: readonly string[], o: {lineSpans?: readonly (readonly Span[])[]; ground?: boolean; col: number; span: number; first: boolean; last: boolean; top: number; rowY: number; fill: string; color: string; bold: boolean; mono: boolean; align: 'l' | 'ctr' | 'r'; size: number; marL: number; body: boolean}): string => {
    const pitch = o.size * LINE_HEIGHT_EM;
    // the svg's first baseline is at top + size; PowerPoint puts it 0.8 of the line pitch below the text area's top
    const marT = Math.max(0, o.top + o.size - pitch * 0.8 - o.rowY);
    const end = o.col + o.span;
    const heading = (edge: 'L' | 'R') => b.rowHeader && o.body && (edge === 'L' ? o.col === 1 : end === 1);
    const left = o.col === 0 ? OUTER : heading('L') ? HEADING : INNER, right = end === n ? OUTER : heading('R') ? HEADING : INNER;
    const top = o.first ? OUTER : INNER, bottom = o.last ? OUTER : INNER;
    const runOf = (line: string, i: number): string => {
      const spans = o.lineSpans?.[i];
      if (!spans) return runXml(line, o.size, o.bold, o.mono, hex(o.color), fonts);
      const tail = line.slice(spans.map(sp => sp.text).join('').length); // the spaces breakSpaces put back at the line's end
      const plain = (t: string): string => runXml(t, o.size, o.bold, o.mono, hex(o.color), fonts);
      // the space put back at the line's end is plain text, never highlighted code
      return spans.map(sp => sp.code ? codeRun(sp.text, {...o, ground: !!o.ground}) : plain(sp.text)).join('') + (tail ? plain(tail) : '');
    };
    const runs = (lines.length ? lines : ['']).map((line, i) => `${i ? '<a:br/>' : ''}${runOf(line, i)}`).join('');
    const span = o.span > 1 ? ` gridSpan="${o.span}"` : '';
    const merged = Array.from({length: o.span - 1}, () => '<a:tc hMerge="1"><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ja-JP"/></a:p></a:txBody><a:tcPr/></a:tc>').join('');
    return `<a:tc${span}><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${o.align}"><a:lnSpc><a:spcPts val="${Math.round(pitch * 75)}"/></a:lnSpc></a:pPr>${runs}</a:p></a:txBody><a:tcPr marL="${emu(o.marL)}" marR="${emu(12)}" marT="${emu(marT)}" marB="0">${ln('lnL', ...left)}${ln('lnR', ...right)}${ln('lnT', ...top)}${ln('lnB', ...bottom)}${solidFill(o.fill)}</a:tcPr></a:tc>${merged}`;
  };
  const rows: string[] = [];
  const t = b.titleBar;
  if (t) rows.push(`<a:tr h="${emu(t.h)}">${cell(t.lines, {col: 0, span: n, first: true, last: false, top: t.y + 8, rowY: t.y, fill: PALETTE[day].accent, color: PALETTE.bg, bold: true, mono: false, align: 'l', size: ld.roles.title, marL: 12, body: false})}</a:tr>`);
  b.rows.forEach((row, ri) => {
    const rowFill = row.header ? PALETTE[day].soft : row.tone ? resolveBoxStyle(tones, row.tone, day).fill : PALETTE.bg;
    const cells = row.cells.map(c => {
      const col = Math.max(0, b.colX.findIndex(x => Math.abs(x - c.x) < 1)), span = spanOf(b, c);
      const heading = b.rowHeader && !row.header && !row.note && col === 0;
      return cell(c.align === 'left' ? breakSpaces(c.text, c.lines) : c.lines, {
        ...(c.lineSpans ? {lineSpans: c.lineSpans, ground: !!c.codeGround} : {}),
        col, span, first: ri === 0 && !t, last: ri === b.rows.length - 1, top: c.top, rowY: row.y,
        fill: heading ? PALETTE[day].soft : rowFill, color: runColorOf(tones, c.tone, heading ? undefined : row.tone, day),
        bold: c.bold, mono: c.mono, align: c.align === 'center' ? 'ctr' : c.align === 'right' ? 'r' : 'l', size, marL: 12, body: ri >= firstBody && firstBody >= 0,
      });
    }).join('');
    rows.push(`<a:tr h="${emu(row.h)}">${cells}</a:tr>`);
  });
  const y = t?.y ?? b.y;
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${attr(b.id ?? `table-${id}`)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${emu(b.x)}" y="${emu(y)}"/><a:ext cx="${emu(b.w)}" cy="${emu(b.h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/><a:tblGrid>${cols}</a:tblGrid>${rows.join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}

/** A side of a chart table's cell: its rule, or none. */
function ruleXml(tag: string, rule: TableRule | undefined, day: Theme): string {
  if (!rule) return `<a:${tag} w="0"><a:noFill/></a:${tag}>`;
  return `<a:${tag} w="${emu(rule.sw)}" cap="flat" cmpd="sng" algn="ctr">${solidFill(colorOf(rule.stroke, day))}<a:prstDash val="${rule.dash ? 'dash' : 'solid'}"/><a:round/><a:headEnd type="none" w="med" len="med"/><a:tailEnd type="none" w="med" len="med"/></a:${tag}>`;
}

/**
 * A chart that is a table (harvey, compare, heatmap: ./chart-table.ts), or a Gantt chart's frame (./frame-tables.ts), as a PowerPoint table: each cell's text, fill and rules as
 * the svg draws them. No table style: every cell says its own fill and sides. What the table does not hold (a Harvey ball, a legend) the
 * caller draws over it.
 */
export function chartTableXml(id: number, name: string, t: ChartTable, day: Theme, fonts: Fonts): string {
  const cols = t.colW.map(w => `<a:gridCol w="${emu(w)}"/>`).join('');
  // the cell that covers column j of row i (a cell spanning to the right covers the null cells after it)
  const at = (i: number, j: number): TableCell | undefined => {
    const row = t.cells[i];
    if (!row) return undefined;
    for (let k = Math.min(j, row.length - 1); k >= 0; k--) { const c = row[k]; if (c) return k + (c.span ?? 1) > j ? c : undefined; }
    return undefined;
  };
  // a side two cells share is drawn by both: a rule only one of them asks for is given to the other too (which side wins when they
  // differ is up to the renderer, and a missing side can drop the line)
  const sides = (c: TableCell, i: number, j: number): Pick<TableCell, 'l' | 'r' | 't' | 'b'> => ({
    l: c.l ?? (j > 0 ? at(i, j - 1)?.r : undefined), r: c.r ?? at(i, j + (c.span ?? 1))?.l,
    t: c.t ?? (i > 0 ? at(i - 1, j)?.b : undefined), b: c.b ?? at(i + 1, j)?.t,
  });
  // an empty cell (and a merged one) holds a 1pt paragraph with no insets, so PowerPoint never grows a short row (a padding row) to
  // the height of a line of text it does not hold
  const EMPTY = '<a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:lnSpc><a:spcPts val="100"/></a:lnSpc></a:pPr><a:endParaRPr lang="ja-JP" sz="100"/></a:p></a:txBody>';
  const rows = t.cells.map((row, i) => {
    const cells = row.map((c, j) => {
      if (c === null) return `<a:tc hMerge="1">${EMPTY}<a:tcPr marL="0" marR="0" marT="0" marB="0"/></a:tc>`;
      const color = hex(colorOf(c.ink, day));
      const size = c.size ?? t.size, pitch = c.pitch ?? t.pitch, lnSpc = `<a:lnSpc><a:spcPts val="${Math.round(pitch * 75)}"/></a:lnSpc>`;
      const runs = c.lines.map((line, k) => `${k ? '<a:br/>' : ''}${runXml(line, size, !!c.bold, false, color, fonts)}`).join('');
      const algn = c.align === 'start' ? 'l' : c.align === 'end' ? 'r' : 'ctr';
      const padX = c.padX ?? 2, padY = c.padY ?? 0;
      // PowerPoint puts a line's baseline 0.8 of its pitch below the line's top: a bottom inset of padY puts the last baseline padY above the bottom
      const marT = c.valign === 'top' ? padY : 0, marB = c.valign === 'bottom' ? Math.max(0, padY - pitch * 0.2) : 0;
      const anchor = c.valign === 'top' ? 't' : c.valign === 'bottom' ? 'b' : 'ctr';
      const fill = !c.fill ? '<a:noFill/>' : c.fill.op === undefined || c.fill.op >= 1 ? solidFill(colorOf(c.fill.key, day))
        : `<a:solidFill><a:srgbClr val="${hex(colorOf(c.fill.key, day))}"><a:alpha val="${Math.round(c.fill.op * 100000)}"/></a:srgbClr></a:solidFill>`;
      const span = c.span && c.span > 1 ? ` gridSpan="${c.span}"` : '';
      const {l, r, t: top, b} = sides(c, i, j), rules = `${ruleXml('lnL', l, day)}${ruleXml('lnR', r, day)}${ruleXml('lnT', top, day)}${ruleXml('lnB', b, day)}`;
      if (!runs) return `<a:tc${span}>${EMPTY}<a:tcPr marL="0" marR="0" marT="0" marB="0">${rules}${fill}</a:tcPr></a:tc>`;
      return `<a:tc${span}><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr algn="${algn}">${lnSpc}</a:pPr>${runs}</a:p></a:txBody><a:tcPr marL="${emu(c.align === 'start' ? padX : 2)}" marR="${emu(c.align === 'end' ? padX : 2)}" marT="${emu(marT)}" marB="${emu(marB)}" anchor="${anchor}">${rules}${fill}</a:tcPr></a:tc>`;
    }).join('');
    return `<a:tr h="${emu(t.rowH[i] ?? 0)}">${cells}</a:tr>`;
  });
  const w = t.colW.reduce((a, b) => a + b, 0), h = t.rowH.reduce((a, b) => a + b, 0);
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${attr(name)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${emu(t.x)}" y="${emu(t.y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr/><a:tblGrid>${cols}</a:tblGrid>${rows.join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
}
