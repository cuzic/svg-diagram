import {escapeXml} from './xml-escape.ts';
import {MARK, PALETTE, EMOJI_RE, FILLED_ARROW_LENGTH, STRONG_TRIM, isColourTone, textColorOf, runColorOf} from './tokens.ts';
import {CODE_PAD} from './layout-table.ts';
import type {ToneEnv} from './tokens.ts';
import type {Point, Theme, EmphasisTone, LineStyle, Arrow, Align} from './types/core.ts';
import type {WrappedRun, Span} from './types/text-bands.ts';

import {must} from './must.ts';
// one emoji as it draws: with its skin tone or variation selector, and the pictographs a zero-width joiner joins to it, in one <tspan>
export const EMOJI_G = new RegExp(`(?:${EMOJI_RE.source})(?:[\\u{1F3FB}-\\u{1F3FF}\\u{FE0F}]|\\u{200D}\\p{Extended_Pictographic}\\u{FE0F}?)*`, 'gu');


export function snap4(n: number): number {
  return Math.round(n / 4) * 4;
}


export {XML_ESC, escapeXml, escapeAttr} from './xml-escape.ts';

// Wraps emoji codepoints in <tspan class="emoji">, using the SAME EMOJI_RE
// lint-svg.ts checks against — generated text can never trip that check.
export function emojiSpan(text: string): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(EMOJI_G)) {
    out += escapeXml(text.slice(last, m.index));
    out += `<tspan class="emoji">${escapeXml(m[0])}</tspan>`;
    last = (m.index ?? 0) + m[0].length;
  }
  out += escapeXml(text.slice(last));
  return out;
}


export const resolveTextColor = textColorOf;


export {resolveBoxStyle} from './box-style.ts';
export type {BoxStyle} from './box-style.ts';

export const resolveLineColor = textColorOf;


// One line made of bold / coloured pieces: what has the line's own look stays plain text of the <text>, every other piece is a
// <tspan>. No whitespace goes between the tags (it would be drawn); an emoji inside a piece nests in it, so it keeps the piece's weight.
// A dimmed box keeps the bold but loses the colours (its text is all muted).
// A line with a ground (ADR 0151 D3) places every piece at its own x (`x0`: the line's start), as a table cell's code does; the words on
// the ground are in the body colour.
export function spanTspans(spans: (Span & {x?: number})[], run: WrappedRun, color: string, day: Theme, tones: ToneEnv, dim?: boolean, x0?: number): string {
  return spans.map(sp => {
    const fill = dim ? color : sp.mark ? PALETTE.text : sp.tone ? resolveTextColor(tones, sp.tone, day) : color;
    const attrs = `${x0 !== undefined ? ` x="${Math.round((x0 + (sp.x ?? 0)) * 100) / 100}"` : ''}${sp.bold && run.weight !== 700 ? ' font-weight="700"' : ''}${fill !== color ? ` fill="${fill}"` : ''}`;
    return attrs ? `<tspan${attrs}>${emojiSpan(sp.text)}</tspan>` : emojiSpan(sp.text);
  }).join('');
}


export function runLineOrigin(
  run: WrappedRun,
  {originX, w, align}: {originX: number; w: number; align: Align},
): {lx: number; anchor: 'start' | 'middle' | 'end'} {
  // A step badge indents the title run, and a left icon can indent multiple runs.
  const indent = run.indent ?? 0;
  const runOriginX = originX + indent;
  const runW = w - indent;
  if (align === 'center') return {lx: runOriginX + runW / 2, anchor: 'middle'};
  if (align === 'right') return {lx: runOriginX + runW, anchor: 'end'};
  return {lx: runOriginX, anchor: 'start'};
}


export function renderTextRuns(
  wrappedRuns: WrappedRun[],
  {originX, originY, w, align, day, tones, dim, boxTone, ink}: {originX: number; originY: number; w: number; align: Align; day: Theme; tones: ToneEnv; dim?: boolean; boxTone?: EmphasisTone; /** a banded group title's colour, for every run and span (ADR 0143) */ ink?: string},
): string {
  const parts: string[] = [], grounds: string[] = [];
  for (const run of wrappedRuns) {
    // the dimmed look comes first: a solid box that is dimmed is a white box, so its (white) text would vanish
    const color = dim ? PALETTE.muted : ink ?? runColorOf(tones, run.tone, boxTone, day);
    const cls = run.mono ? ' class="mono"' : '';
    const {lx, anchor} = runLineOrigin(run, {originX, w, align});
    const anchorAttr = anchor === 'start' ? '' : ` text-anchor="${anchor}"`;
    run.lines.forEach((line, i) => {
      const y = originY + must(run.lineYs[i]);
      const lw = run.lineWs?.[i];
      if (lw !== undefined) { // a line with a ground: its start found here, no anchor (it would move each placed piece); the grounds go before all the text
        const x0 = anchor === 'middle' ? lx - lw / 2 : anchor === 'end' ? lx - lw : lx, spans = must(run.lineSpans?.[i]);
        // the ground covers the glyphs' line box, as a table cell's code (from a text size above the baseline to 4px below it); not when dimmed
        if (!dim) for (const sp of spans) if (sp.mark) grounds.push(`<path d="${rrPath(x0 + (sp.x ?? 0) - CODE_PAD, y - run.size, (sp.w ?? 0) + 2 * CODE_PAD, run.size + 4, {tl: 3, tr: 3, bl: 3, br: 3})}" fill="${MARK.light}"/>`);
        parts.push(`<text x="${Math.round(x0 * 100) / 100}" y="${y}"${cls} font-size="${run.size}" font-weight="${run.weight}" fill="${color}">${spanTspans(spans, run, color, day, tones, dim || isColourTone(boxTone) || ink !== undefined, x0)}</text>`);
        return;
      }
      const content = run.lineSpans ? spanTspans(must(run.lineSpans[i]), run, color, day, tones, dim || isColourTone(boxTone) || ink !== undefined) : emojiSpan(line); // on c1..c6 an em.* colour takes the fill's text colour
      parts.push(`<text x="${lx}" y="${y}"${anchorAttr}${cls} font-size="${run.size}" font-weight="${run.weight}" fill="${color}">${content}</text>`);
    });
  }
  return [...grounds, ...parts].join('\n  ');
}


export function lineAttrs(line: LineStyle | undefined): string {
  return line === 'dashed' ? ' stroke-dasharray="6,4"' : line === 'dotted' ? ' stroke-dasharray="2,5" stroke-linecap="round"' : '';
}


/** A plain (not strong, not dimmed) connector in a line tone of its own gets a head of that colour (ADR 0051): `dsl-arrow-accent` ... */
export const tonedHead = (c: {dim?: boolean; weight?: string; line?: string; tone?: string; arrow?: string}): 'accent' | 'muted' | 'danger' | undefined =>
  !c.dim && c.weight !== 'strong' && c.line !== 'double' && c.arrow !== 'none' && (c.tone === 'accent' || c.tone === 'muted' || c.tone === 'danger') ? c.tone : undefined;
export function arrowMarkers(arrow: Arrow | undefined, dim = false, strong = false, tone?: 'accent' | 'muted' | 'danger'): string {
  const id = `dsl-arrow${tone ? `-${tone}` : ''}${strong ? '-strong' : ''}${dim ? '-dim' : ''}`;
  return `${arrow === 'start' || arrow === 'both' ? ` marker-start="url(#${id})"` : ''}${arrow === 'end' || arrow === 'both' ? ` marker-end="url(#${id})"` : ''}`;
}


// A strong line stops STRONG_TRIM short of the end(s) that carry an arrowhead, so the head's tip lands on the box edge.
export function trimEnds(a: number, b: number, arrow: Arrow | undefined): [number, number] {
  const dir = Math.sign(b - a), len = Math.abs(b - a);
  if (len < STRONG_TRIM * 3) return [a, b];
  return [arrow === 'start' || arrow === 'both' ? a + dir * STRONG_TRIM : a, arrow === 'end' || arrow === 'both' ? b - dir * STRONG_TRIM : b];
}


export function trimPoints(points: Point[], arrow: Arrow): Point[] {
  const pts = points.map(p => ({...p}));
  const pull = (tip: Point, prev: Point): void => {
    const len = Math.hypot(tip.x - prev.x, tip.y - prev.y);
    if (len < STRONG_TRIM * 3) return;
    tip.x -= (tip.x - prev.x) / len * STRONG_TRIM;
    tip.y -= (tip.y - prev.y) / len * STRONG_TRIM;
  };
  if (arrow === 'end' || arrow === 'both') pull(must(pts[pts.length - 1]), must(pts[pts.length - 2]));
  if (arrow === 'start' || arrow === 'both') pull(must(pts[0]), must(pts[1]));
  return pts;
}


// An arrow whose head is a shape, not a marker (a marker on a leftward end is not turned by every renderer). The line stops inside the head.
/** A hop over another line: a bump of height `r` toward `side`, at a point on one of the runs (ADR 0028). */
export interface PathCut {x: number; y: number; side: {x: number; y: number}; r: number}
function cutPath(pts: {x: number; y: number}[], cuts: readonly PathCut[]): string {
  const f = (n: number): string => String(snap4(n));
  const first = must(pts[0]);
  let d = `M${f(first.x)},${f(first.y)}`;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const here = cuts.filter(c => Math.abs((c.x - a.x) * uy - (c.y - a.y) * ux) < 0.5 && (c.x - a.x) * ux + (c.y - a.y) * uy > 0 && (c.x - a.x) * ux + (c.y - a.y) * uy < len)
      .sort((p, q) => (p.x - a.x) * ux + (p.y - a.y) * uy - ((q.x - a.x) * ux + (q.y - a.y) * uy));
    for (const c of here) {
      d += ` L${f(c.x - ux * c.r)},${f(c.y - uy * c.r)} Q${f(c.x + c.side.x * 2 * c.r)},${f(c.y + c.side.y * 2 * c.r)} ${f(c.x + ux * c.r)},${f(c.y + uy * c.r)}`;
    }
    d += ` L${f(b.x)},${f(b.y)}`;
  }
  return d;
}

export function arrowPath(points: {x: number; y: number}[], color: string, line: LineStyle | undefined, width = 2, headAt: 'end' | 'both' = 'end', end: 'arrow' | 'bar' = 'arrow', cuts?: readonly PathCut[]): string {
  const pts = points.map(p => ({...p}));
  const heads: string[] = [];
  const head = (tip: {x: number; y: number}, from: {x: number; y: number}): {x: number; y: number} => {
    const dx = Math.sign(tip.x - from.x), dy = Math.sign(tip.y - from.y), L = FILLED_ARROW_LENGTH, W = 5, tx = snap4(tip.x), ty = snap4(tip.y); // the head hangs off the snapped tip, so it is symmetric about its line
    heads.push(`<path d="M${tx},${ty} L${tx - dx * L - dy * W},${ty - dy * L + dx * W} L${tx - dx * L + dy * W},${ty - dy * L - dx * W} z" fill="${color}"/>`);
    return {x: tip.x - dx * (L - 2), y: tip.y - dy * (L - 2)};
  };
  const n = pts.length;
  if (end === 'bar') { // a cutting arrow: no head, a bar across the end, just short of the box it cuts
    const tip = must(points[n - 1]), from = must(points[n - 2]), dx = Math.sign(tip.x - from.x), dy = Math.sign(tip.y - from.y), W = 10, off = 3;
    const bx = snap4(tip.x - dx * off), by = snap4(tip.y - dy * off);
    pts[n - 1] = {x: tip.x - dx * off, y: tip.y - dy * off};
    heads.push(`<path d="M${bx - dy * W},${by + dx * W} L${bx + dy * W},${by - dx * W}" fill="none" stroke="${color}" stroke-width="3"/>`);
    return `<path d="M${pts.map(p => `${snap4(p.x)},${snap4(p.y)}`).join(' L')}" fill="none" stroke="${color}" stroke-width="${width}"${lineAttrs(line === 'solid' ? undefined : line)}/>\n  ${heads.join('\n  ')}`;
  }
  pts[n - 1] = head(must(points[n - 1]), must(points[n - 2]));
  if (headAt === 'both') pts[0] = head(must(points[0]), must(points[1]));
  if (cuts?.length) return `<path d="${cutPath(pts, cuts)}" fill="none" stroke="${color}" stroke-width="${width}"${lineAttrs(line === 'solid' ? undefined : line)}/>\n  ${heads.join('\n  ')}`;
  return `<path d="M${pts.map(p => `${snap4(p.x)},${snap4(p.y)}`).join(' L')}" fill="none" stroke="${color}" stroke-width="${width}"${lineAttrs(line === 'solid' ? undefined : line)}/>\n  ${heads.join('\n  ')}`;
}


// ---- sequence() / table() renderers (geometry comes from seq-table.ts) ------
export const LH_EM = 1.4;


export function strokeLine(d: string, color: string, line: LineStyle | undefined, arrow: Arrow | undefined, width = 2): string {
  if (line === 'double') {
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="6"/>\n  <path d="${d}" fill="none" stroke="${PALETTE.bg}" stroke-width="2"${arrowMarkers(arrow)}/>`;
  }
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"${lineAttrs(line)}${arrowMarkers(arrow)}/>`;
}


/** Lines of text from `top`, each baseline a whole pixel; or one line on an exact `baseline` (a word centred on its chip, ADR 0118 D5). */
export function textLines(
  lines: string[],
  {x, top, size, weight = 400, anchor = 'start', fill, mono = false, baseline}: {x: number; top: number; size: number; weight?: number; anchor?: 'start' | 'middle' | 'end'; fill: string; mono?: boolean; baseline?: number},
): string {
  const a = anchor === 'middle' ? ' text-anchor="middle"' : anchor === 'end' ? ' text-anchor="end"' : '';
  const cls = mono ? ' class="mono"' : '';
  return lines.map((l, k) =>
    `<text x="${Math.round(x)}" y="${baseline !== undefined && k === 0 ? baseline : Math.round(top + size + k * size * LH_EM)}"${a}${cls} font-size="${size}" font-weight="${weight}" fill="${fill}">${emojiSpan(l)}</text>`).join('\n  ');
}


// Rounded rectangle path; `r` per corner so table sections can round only the outer corners.
export function rrPath(x: number, y: number, w: number, h: number, {tl = 0, tr = 0, br = 0, bl = 0}: {tl?: number; tr?: number; br?: number; bl?: number} = {}): string {
  const X = Math.round(x), Y = Math.round(y), W = Math.round(w), H = Math.round(h);
  return `M${X + tl},${Y} H${X + W - tr} ${tr ? `A${tr},${tr} 0 0 1 ${X + W},${Y + tr}` : ''} V${Y + H - br} ${br ? `A${br},${br} 0 0 1 ${X + W - br},${Y + H}` : ''} H${X + bl} ${bl ? `A${bl},${bl} 0 0 1 ${X},${Y + H - bl}` : ''} V${Y + tl} ${tl ? `A${tl},${tl} 0 0 1 ${X + tl},${Y}` : ''} Z`;
}

