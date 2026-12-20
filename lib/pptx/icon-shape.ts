// An icon as PowerPoint freeform shapes (ADR 0096 D2), so a slide with icons stays native shapes rather than a picture. The icon is the
// glyph iconSvg draws (lib/icon-svg.ts): a filled path (`d`, drawn in the colour), or a `body` of paths (a bundled icon: one stroked path).
// Anything else in a body (circles, gradients, colours of its own) cannot be written here: the caller then keeps the figure as a picture.
import type {IconGlyph} from '../icon-store.ts';
import type {PathStep} from './free-line.ts';
import {pathXml, EMPTY_TEXT_BODY} from './free-line.ts';
import {svgPathSteps} from './svg-path.ts';
import {emu, solidFill, sp} from './xml.ts';
import {parseXml, type El} from '../svg-dom.ts';

/** One path of an icon in slide px: its steps, and whether it is filled or stroked (with the line's width in px). */
export interface IconPath {steps: PathStep[]; fill: boolean; strokePx?: number; evenodd?: boolean; /** The line's ends and corners (SVG's stroke-linecap / -linejoin; SVG's defaults butt and miter when absent). */ cap?: string; join?: string}

/** SVG's stroke-linecap and stroke-linejoin as DrawingML's line end (`cap`) and corner element. */
const CAP: Readonly<Record<string, string>> = {butt: 'flat', round: 'rnd', square: 'sq'};
const JOIN: Readonly<Record<string, string>> = {miter: '<a:miter lim="800000"/>', round: '<a:round/>', bevel: '<a:bevel/>'};
/** The line style of a path's attributes. */
const lineOf = (a: Record<string, string>): {cap?: string; join?: string} => ({...(a['stroke-linecap'] ? {cap: a['stroke-linecap']} : {}), ...(a['stroke-linejoin'] ? {join: a['stroke-linejoin']} : {})});

const ATTR = /([a-zA-Z][\w:-]*)="([^"]*)"/g;
/** The attributes a path of a body may have to be written as a shape. */
const KNOWN: ReadonlySet<string> = new Set(['d', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule']);

/** A body's paths with their attributes, or null when it holds anything but `<path …/>` elements with the attributes above. */
function bodyPaths(body: string): Record<string, string>[] | null {
  const out: Record<string, string>[] = [];
  const rest = body.replace(/<path\b([^>]*?)\/>/g, (_m, attrs: string) => {
    const a: Record<string, string> = {};
    for (const [, k, v] of attrs.matchAll(ATTR)) a[k as string] = v as string;
    out.push(a);
    return '';
  });
  if (rest.trim() !== '' || !out.length) return null;
  return out.every(a => Object.keys(a).every(k => KNOWN.has(k)) && a['d'] !== undefined) ? out : null;
}

/** A paint value of a body: `currentColor` (the tone's colour) or none; any other colour is the icon's own, which this does not keep. */
const paintOk = (v: string | undefined): boolean => v === undefined || v === 'none' || v === 'currentColor';

/**
 * The paths of `glyph` drawn `size` px square with its top-left at (x, y), in slide px; null when the glyph cannot be written as shapes
 * (a body with other elements or attributes, a colour of its own, a fixed-colour icon).
 */
export function iconPaths(glyph: IconGlyph, x: number, y: number, size: number): IconPath[] | null {
  const [vx, vy, vs] = glyph.vb, k = size / vs;
  const place = (d: string): PathStep[] => svgPathSteps(d).steps.map(s => ({op: s.op, pts: s.pts.map(p => ({x: x + (p.x - vx) * k, y: y + (p.y - vy) * k}))}));
  try {
    if (glyph.body === undefined) return glyph.d ? [{steps: place(glyph.d), fill: true, ...(glyph.rule ? {evenodd: true} : {})}] : null;
    if (glyph.fixed) return null;
    const paths = bodyPaths(glyph.body);
    if (!paths || !paths.every(a => paintOk(a['fill']) && paintOk(a['stroke']))) return null;
    const out = paths.flatMap((a): IconPath[] => {
      const stroked = a['stroke'] !== undefined && a['stroke'] !== 'none', width = Number(a['stroke-width'] ?? 1), filled = a['fill'] !== 'none';
      // a path with neither fill nor line draws nothing (a hit area some sets keep): no shape for it
      if (!filled && !stroked) return [];
      return [{steps: place(a['d'] as string), fill: filled, ...(stroked ? {strokePx: (Number.isFinite(width) ? width : 1) * k, ...lineOf(a)} : {}), ...(a['fill-rule'] === 'evenodd' ? {evenodd: true} : {})}];
    });
    return out.length ? out : null;
  } catch { return null; } // a `d` the reader cannot read: the figure stays a picture
}

/** One icon path as a freeform shape in `color`: filled, or a line with the path's ends and corners. */
export function iconPathXml(id: number, name: string, p: IconPath, color: string): string {
  const all = p.steps.flatMap(s => s.pts), xs = all.map(q => q.x), ys = all.map(q => q.y);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
  const path = pathXml(p.steps, q => `<a:pt x="${emu(q.x - x)}" y="${emu(q.y - y)}"/>`);
  const ln = p.strokePx !== undefined ? `<a:ln w="${emu(p.strokePx)}" cap="${CAP[p.cap ?? 'butt'] ?? 'flat'}">${solidFill(color)}${JOIN[p.join ?? 'miter'] ?? JOIN['miter']}</a:ln>` : '<a:ln><a:noFill/></a:ln>';
  return sp(id, name, `<a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path w="${emu(w)}" h="${emu(h)}"${p.fill ? '' : ' fill="none"'}>${path}</a:path></a:pathLst></a:custGeom>${p.fill ? solidFill(color) : '<a:noFill/>'}${ln}`, EMPTY_TEXT_BODY);
}

/** An icon as freeform shapes (one per path), each from `next()`; null when it cannot be written as shapes (see iconPaths). */
export function iconShapesXml(next: () => number, name: string, glyph: IconGlyph, x: number, y: number, size: number, color: string): string | null {
  const paths = iconPaths(glyph, x, y, size);
  return paths ? paths.map(p => iconPathXml(next(), `icon ${name}`, p, color)).join('') : null;
}

/** An attribute an icon element (what iconSvg writes) may carry; any other keeps the figure a picture. */
const ICON_ATTRS: ReadonlySet<string> = new Set(['transform', 'fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'd', 'aria-hidden', 'role', 'aria-label', 'data-icon', 'data-part']);
const HEX = /^#[0-9a-fA-F]{6}$/;
const NUM = '(-?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?)';
const PLACE = new RegExp(`^translate\\(${NUM} ${NUM}\\) scale\\(${NUM}\\)$`);

/**
 * An icon as iconSvg writes it into a figure's SVG (a `<g data-icon>` of paths, or one `<path data-icon>`, placed by its transform) as
 * freeform shapes, with the box it draws in; null for anything else in it (a shape other than a path, a colour of its own, a fixed-colour
 * icon), so the figure stays a picture. For figures drawn as shapes from their SVG (lib/pptx/svg-shapes.ts: swimlane, sequence, ...).
 */
export function iconElementXml(el: El, next: () => number): {xml: string; rect: {x: number; y: number; w: number; h: number}} | null {
  const place = PLACE.exec(el.attrs['transform'] ?? '');
  if (!place || Object.keys(el.attrs).some(k => !ICON_ATTRS.has(k))) return null;
  const [tx, ty, k] = [Number(place[1]), Number(place[2]), Number(place[3])];
  const kids = el.tag === 'path' ? [el] : el.tag === 'g' ? el.children.filter((c): c is El => typeof c !== 'string') : [];
  if (el.tag === 'g' && el.children.some(c => typeof c === 'string' ? c.trim() !== '' : c.tag !== 'path')) return null;
  if (!kids.length) return null;
  const name = el.attrs['data-icon'] ?? 'icon', shapes: string[] = [], all: {x: number; y: number}[] = [];
  for (const p of kids) {
    if (p !== el && Object.keys(p.attrs).some(a => !ICON_ATTRS.has(a) || a === 'transform')) return null;
    const fill = p.attrs['fill'] ?? el.attrs['fill'], stroke = p.attrs['stroke'];
    const filled = fill !== undefined && fill !== 'none', stroked = stroke !== undefined && stroke !== 'none';
    if ((filled && !HEX.test(fill)) || (stroked && !HEX.test(stroke)) || (filled && stroked && fill.toLowerCase() !== stroke.toLowerCase())) return null;
    if (!filled && !stroked) continue; // draws nothing (as iconPaths)
    let steps: PathStep[];
    try { steps = svgPathSteps(p.attrs['d'] ?? '').steps; } catch { return null; }
    if (!steps.length) return null;
    const placed = steps.map(s => ({op: s.op, pts: s.pts.map(q => ({x: tx + q.x * k, y: ty + q.y * k}))}));
    all.push(...placed.flatMap(s => s.pts));
    const width = Number(p.attrs['stroke-width'] ?? 1);
    shapes.push(iconPathXml(next(), `icon ${name}`, {steps: placed, fill: filled, ...(stroked ? {strokePx: (Number.isFinite(width) ? width : 1) * k, ...lineOf(p.attrs)} : {}), ...((p.attrs['fill-rule'] ?? el.attrs['fill-rule']) === 'evenodd' ? {evenodd: true} : {})}, (filled ? fill : stroke) as string));
  }
  if (!shapes.length) return null;
  const xs = all.map(q => q.x), ys = all.map(q => q.y), x = Math.min(...xs), y = Math.min(...ys);
  return {xml: shapes.join(''), rect: {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y}};
}

/**
 * What a figure's icons do to its PowerPoint shapes: one warning per icon (by name) that cannot be written as shapes (a project icon with
 * shapes other than paths, or colours of its own), for the CLIs to say. A spec's icons (the bundled ones) always can.
 */
export function iconPictureWarnings(svg: string): string[] {
  let root: El;
  try { root = parseXml(svg); } catch { return []; }
  const bad = new Set<string>();
  const walk = (e: El): void => {
    const name = e.attrs['data-icon'];
    if (name !== undefined) { if (!iconElementXml(e, () => 0)) bad.add(name); return; }
    for (const c of e.children) if (typeof c !== 'string') walk(c);
  };
  walk(root);
  return [...bad].map(n => `icon "${n}" cannot be drawn as PowerPoint shapes (it has shapes other than paths, or colours of its own): the band is placed as a picture. Use an icon of plain paths, such as a bundled one`);
}
