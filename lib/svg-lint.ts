// The checks on a rendering — low-contrast text, content past the canvas, text over text, text out of its box, a shape over a text — done
// on the SVG's own geometry instead of in a browser. The boxes are what a browser reports (lib/svg-geom.ts); the text boxes come from the
// same font files the layout is measured with, so no browser is started. lib/lint-browser.ts is the same five checks in Chromium, kept as
// `lint --engine browser` and as the reference this is tested against (test/svg-lint.test.ts).
import {apply, closest, computeStyles, elements, IDENTITY, multiply, parseColor, parseTransform, parseXml, textOf, type El, type Matrix, type RGBA, type Style} from './svg-dom.ts';
import {boxOf, isShape, outlineOf, placeRuns, sampleAlong, textBoxOf, transformBox, unionBox, type Box, type Outline, type TextBoxFn} from './svg-geom.ts';

import {must} from './must.ts';
export interface RenderChecks {
  contrast: {txt: string; delta: number; fg: string; bg: string}[];
  /** dx / dy: how far the drawing reaches past the right / bottom edge (negative when inside); left / top: past the left / top edge, only when it does. */
  overflow: {dx: number; dy: number; left?: number; top?: number} | null;
  textOverlap: {a: string; b: string; ratio: number}[];
  containerOverflow: {txt: string; over: number}[];
  covered: {txt: string; by: string; how: 'covers' | 'crosses'}[];
}

const NOT_DRAWN: ReadonlySet<string> = new Set(['defs', 'marker', 'clipPath', 'mask', 'pattern', 'symbol', 'linearGradient', 'radialGradient', 'filter', 'title', 'desc', 'metadata', 'style', 'script']);
const SIZED: ReadonlySet<string> = new Set(['rect', 'circle', 'ellipse', 'path', 'line', 'polygon', 'polyline', 'text', 'image']);

interface Item {el: El; tag: string; style: Style; outline: Outline | null; user: Box | null; screen: Box | null; toScreen: Matrix; /** to the root's user space */ m: Matrix}

const luminance = (c: RGBA) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
const over = (fg: RGBA, bg: RGBA): RGBA => ({r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1});
/** A colour the way a browser prints a computed one. */
const css = (c: RGBA) => c.a === 1 ? `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})` : `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${+c.a.toFixed(3)})`;
const fixed = (n: number, d: number) => Number(n.toFixed(d));
// A line of text is judged in a box by where its letters reach (INK_TOP above the baseline, INK_BOTTOM below it: a descender of g y p), not by
// its line box: the line box adds the font's ascent and descent (about 1.45em in Noto Sans JP), most of it empty above the letters, so a chip
// whose letters sit 4px inside its edges read as spilling out. More than one line keeps the whole box. (lib/lint-browser.ts does the same.)
const INK_TOP = 0.88, INK_BOTTOM = 0.25;
const inkBox = (bb: Box, em: number, base: number | null): Box => base === null ? bb : {x: bb.x, y: base - INK_TOP * em, w: bb.w, h: (INK_TOP + INK_BOTTOM) * em};

const NOWHERE: Box = {x: 0, y: 0, w: -1, h: -1}; // a clip that shows nothing
const intersect = (b: Box, c: Box | null): Box | null => {
  if (!c) return b;
  const x = Math.max(b.x, c.x), y = Math.max(b.y, c.y), w = Math.min(b.x + b.w, c.x + c.w) - x, h = Math.min(b.y + b.h, c.y + c.h) - y;
  return w < 0 || h < 0 ? null : {x, y, w, h};
};
/** A nested <svg>'s viewport (in its parent's space) and the map from its viewBox into it (preserveAspectRatio as written, default xMidYMid meet).
 *  shortcut: a nested <svg> without a numeric width and height (a percentage, or left out) is only moved to its x / y (box.w -1: not clipped,
 *  its viewBox not applied; a browser clips it at 100% of its parent's viewport); size it from the parent's viewport when one is drawn.
 *  shortcut: a <g clip-path> is not cut to its clip (only an <image>'s one-rect crop is); no emitter here draws past such a clip. */
function nestedViewport(el: El): {box: Box; m: Matrix} {
  const n = (k: string) => parseFloat(el.attrs[k] ?? ''), x = n('x') || 0, y = n('y') || 0, w = n('width'), h = n('height');
  if (!(w > 0 && h > 0) || /%/.test(`${el.attrs['width']}${el.attrs['height']}`)) return {box: {x, y, w: -1, h: -1}, m: [1, 0, 0, 1, x, y]};
  const v = (el.attrs['viewBox'] ?? '').trim().split(/[\s,]+/).map(Number);
  if (v.length !== 4 || !v.every(Number.isFinite) || !(must(v[2]) > 0 && must(v[3]) > 0)) return {box: {x, y, w, h}, m: [1, 0, 0, 1, x, y]};
  const [vx, vy, vw, vh] = v as [number, number, number, number], par = el.attrs['preserveAspectRatio'] ?? '';
  let sx = w / vw, sy = h / vh, tx = 0, ty = 0;
  if (!/^\s*none\b/.test(par)) {
    const s = /\bslice\b/.test(par) ? Math.max(sx, sy) : Math.min(sx, sy), a = /x(Min|Mid|Max)Y(Min|Mid|Max)/.exec(par);
    const f = (k: string | undefined) => k === 'Min' ? 0 : k === 'Max' ? 1 : 0.5;
    tx = (w - vw * s) * f(a?.[1]); ty = (h - vh * s) * f(a?.[2]); sx = sy = s;
  }
  return {box: {x, y, w, h}, m: [sx, 0, 0, sy, x + tx - vx * sx, y + ty - vy * sy]};
}

/** null when there is no <svg>; throws (with the reason) for XML it cannot read, and when a font file for the text boxes cannot be found. */
export function lintGeometry(src: string, measure: TextBoxFn): RenderChecks | null {
  let root: El;
  try { root = parseXml(src); } catch (e) { if ((e as Error).message === 'no <svg> element') return null; throw new Error(`not well-formed XML (${(e as Error).message})`); }
  const styles = computeStyles(root);

  const vbm = /^\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*$/.exec(root.attrs['viewBox'] ?? '');
  const vb = vbm ? {x: +must(vbm[1]), y: +must(vbm[2]), w: +must(vbm[3]), h: +must(vbm[4])} : null;
  const attrPx = (n: string) => { const m = /^\s*([\d.]+)(px)?\s*$/.exec(root.attrs[n] ?? ''); return m ? parseFloat(must(m[1])) : 0; };
  const W = vb?.w || attrPx('width'), H = vb?.h || attrPx('height');
  // the viewBox → viewport mapping (preserveAspectRatio "xMidYMid meet"): the identity when the two sizes agree
  let view: Matrix = IDENTITY;
  if (vb?.w && vb.h && attrPx('width') && attrPx('height')) {
    const s = Math.min(attrPx('width') / vb.w, attrPx('height') / vb.h);
    view = [s, 0, 0, s, (attrPx('width') - vb.w * s) / 2 - vb.x * s, (attrPx('height') - vb.h * s) / 2 - vb.y * s];
  }
  const vp = {w: W, h: H};

  // an <image> cropped by a clip-path to one rect (image({crop})) is drawn only inside that rect
  const byId = new Map<string, El>();
  const index = (el: El) => { const id = el.attrs['id']; if (id) byId.set(id, el); for (const c of el.children) if (typeof c !== 'string') index(c); };
  index(root);
  const clipped = (el: El, box: Box): Box => {
    const id = /^url\(#([^)]+)\)$/.exec(el.attrs['clip-path'] ?? '')?.[1], clip = id ? byId.get(id) : undefined;
    const kids = clip?.children.filter((c): c is El => typeof c !== 'string') ?? [];
    const r = kids.length === 1 && kids[0]?.tag === 'rect' ? kids[0] : undefined;
    if (!r) return box;
    const n = (k: string) => parseFloat(r.attrs[k] ?? '0') || 0, x = Math.max(box.x, n('x')), y = Math.max(box.y, n('y'));
    return {x, y, w: Math.max(0, Math.min(box.x + box.w, n('x') + n('width')) - x), h: Math.max(0, Math.min(box.y + box.h, n('y') + n('height')) - y)};
  };
  const items: Item[] = [];
  const walk = (el: El, ctm: Matrix, drawn: boolean, clip: Box | null) => {
    const hidden = !drawn || NOT_DRAWN.has(el.tag) || el.attrs['display'] === 'none' || /display\s*:\s*none/.test(el.attrs['style'] ?? '');
    let m = el === root ? ctm : multiply(ctm, parseTransform(el.attrs['transform']));
    // a nested <svg> (a chat avatar's face): its children are in its own viewBox, placed at its x / y, and cut to its viewport unless overflow is visible
    const port = el === root || el.tag !== 'svg' ? null : nestedViewport(el);
    if (port) {
      // the style property wins over the attribute. shortcut: a stylesheet rule for overflow is not read; read it if an emitter writes one
      const overflow = [...(el.attrs['style'] ?? '').matchAll(/(?:^|;)\s*overflow\s*:\s*(\w+)/g)].at(-1)?.[1] ?? el.attrs['overflow'] ?? '';
      if (port.box.w >= 0 && !/^(visible|auto)$/.test(overflow)) clip = intersect(transformBox(port.box, m), clip) ?? NOWHERE;
      m = multiply(m, port.m);
    }
    if (!hidden && SIZED.has(el.tag)) {
      const style = must(styles.get(el));
      const toScreen = multiply(view, m);
      let outline: Outline | null = null, local: Box | null;
      if (el.tag === 'text') local = textBoxOf(el, styles, measure);
      else if (el.tag === 'image') { const n = (k: string) => parseFloat(el.attrs[k] ?? '0') || 0; local = n('width') && n('height') ? clipped(el, {x: n('x'), y: n('y'), w: n('width'), h: n('height')}) : null; }
      else { outline = isShape(el) ? outlineOf(el, vp) : null; local = outline?.box ?? null; }
      // a transformed element's box is the box of its own box's corners (as a browser reports it), not of its outline's points
      const user = local && intersect(transformBox(local, m), clip);
      items.push({el, tag: el.tag, style, outline, user, screen: user && transformBox(user, view), toScreen, m});
    }
    for (const c of el.children) if (typeof c !== 'string') walk(c, m, !hidden, clip);
  };
  walk(root, IDENTITY, true, null);

  const result: RenderChecks = {contrast: [], overflow: null, textOverlap: [], containerOverflow: [], covered: []};
  // a copy of a text drawn for decoration (the shadow / outer outlines of a wordart) is marked data-decor: it is not a label, so it is not
  // judged as one for contrast and overlap (it still counts for overflow); an author's aria-hidden does not buy that exemption
  const decorative = (el: El): boolean => !!closest(el, e => e.attrs['data-decor'] !== undefined);
  const texts = items.filter(i => i.tag === 'text' && i.user && i.user.w > 0 && !decorative(i.el));

  // a transparent diagram has no page rectangle: it is judged against the page colour it was drawn for (data-assumed-bg), else white
  const am = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(root.attrs['data-assumed-bg'] ?? '');
  const page: RGBA = am ? {r: parseInt(must(am[1]), 16), g: parseInt(must(am[2]), 16), b: parseInt(must(am[3]), 16), a: 1} : {r: 255, g: 255, b: 255, a: 1};
  // 1. contrast: the colour behind a text's centre is the page colour with every filled shape that holds the centre painted over it, in order
  const shapes = items.filter(i => ['rect', 'circle', 'ellipse', 'polygon', 'path'].includes(i.tag) && i.user && i.style.fill !== 'none')
    .map(i => { const c = parseColor(i.style.fill, i.style.color); return c ? {box: must(i.user), c: {...c, a: c.a * i.style.fillOpacity * i.style.opacity}} : null; })
    .filter((x): x is {box: Box; c: RGBA} => x !== null);
  for (const t of texts) {
    const txt = textOf(t.el).trim();
    if (!txt) continue;
    const b = must(t.user), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    // an <image>'s pixels are unknown, so text drawn on one is judged by what is between them: it needs an opaque shape behind the whole
    // text (a plate); without one the contrast cannot be checked and is reported
    const at = items.indexOf(t);
    const pic = items.findLastIndex((i, k) => k < at && i.tag === 'image' && i.user && cx >= i.user.x && cx <= i.user.x + i.user.w && cy >= i.user.y && cy <= i.user.y + i.user.h);
    if (pic >= 0 && !items.slice(pic + 1, at).some(i => ['rect', 'circle', 'ellipse', 'polygon', 'path'].includes(i.tag) && i.user && i.style.fill !== 'none'
      && i.style.fillOpacity * i.style.opacity >= 0.9 && (parseColor(i.style.fill, i.style.color)?.a ?? 0) >= 0.9
      && b.x >= i.user.x - 1 && b.x + b.w <= i.user.x + i.user.w + 1 && b.y >= i.user.y - 1 && b.y + b.h <= i.user.y + i.user.h + 1)) {
      result.contrast.push({txt: txt.slice(0, 40), delta: 0, fg: css(parseColor(t.style.fill, t.style.color) ?? {r: 0, g: 0, b: 0, a: 1}), bg: 'image (no opaque plate behind the text)'});
      continue;
    }
    // each piece (a placed tspan, or a text node) is judged on the ground behind its own centre (ADR 0151 D4: a ground under part of a
    // line); the pieces of one colour on one ground are one group, so a text of one colour on one ground is judged as one, as before
    const groundAt = (x: number, y: number): RGBA => {
      let bg: RGBA = page;
      for (const s of shapes) if (x >= s.box.x && x <= s.box.x + s.box.w && y >= s.box.y && y <= s.box.y + s.box.h) bg = over(s.c, bg);
      return bg;
    };
    const byGround = new Map<string, {style: Style; txt: string; bg: RGBA}>();
    for (const r of placeRuns(t.el, styles, measure)) {
      if (!r.s.trim()) continue;
      const pb = transformBox({x: r.x, y: r.y - r.ascent, w: r.w, h: r.ascent + r.descent}, t.m), bg = groundAt(pb.x + pb.w / 2, pb.y + pb.h / 2);
      const key = `${r.style.fill}|${bg.r},${bg.g},${bg.b}`, g = byGround.get(key) ?? {style: r.style, txt: '', bg};
      g.txt += r.s;
      byGround.set(key, g);
    }
    const groups = [...byGround.values()];
    for (const g of groups) {
      const bg = g.bg, tc = parseColor(g.style.fill, g.style.color);
      if (!tc) continue;
      const d = Math.abs(luminance(tc) - luminance(bg));
      // an outlined letter reads by its rim when its fill is too close to the ground (a white letter with a dark outline)
      // (a hairline or a faint stroke is not a rim: the outer half of the stroke must be at least 3% of the text, and 1px)
      // (opaque means the stroke colour's own alpha and every enclosing <g opacity> too, not only stroke-opacity)
      let shown = t.style.strokeOpacity;
      for (let e: El | null = t.el; e; e = e.parent) shown *= styles.get(e)?.opacity ?? 1;
      const strokeColour = t.style.stroke !== 'none' ? parseColor(t.style.stroke, t.style.color) : null;
      const seen = t.style.strokeWidth / 2 >= Math.max(1, 0.03 * t.style.fontSize) && shown * (strokeColour?.a ?? 1) >= 0.9;
      const rim = seen ? strokeColour : null;
      if (d < 70 && !(rim && Math.abs(luminance(rim) - luminance(bg)) >= 70)) result.contrast.push({txt: (groups.length > 1 ? g.txt.trim() : txt).slice(0, 40), delta: fixed(d, 0), fg: css(tc), bg: `rgb(${bg.r | 0},${bg.g | 0},${bg.b | 0})`});
    }
  }

  // 2. content past the canvas on any side (the box of everything drawn, without strokes), from the viewBox's origin
  const all = unionBox(items.map(i => i.user)), ox = vb?.x ?? 0, oy = vb?.y ?? 0;
  if (all) {
    const left = all.x < ox - 2, top = all.y < oy - 2;
    if (left || top || all.y + all.h > oy + H + 2 || all.x + all.w > ox + W + 2) {
      result.overflow = {dx: fixed(all.x + all.w - ox - W, 0), dy: fixed(all.y + all.h - oy - H, 0), ...(left ? {left: fixed(ox - all.x, 0)} : {}), ...(top ? {top: fixed(oy - all.y, 0)} : {})};
    }
  }

  // the baseline (on the screen) of a text of one line, and its largest font size there (a larger tspan reaches higher); null for more lines, or a turned text
  const lineOf = (el: El, m: Matrix, size: number): {em: number; base: number | null} => {
    const runs = placeRuns(el, styles, measure), y = runs[0]?.y;
    return {em: Math.max(size, ...runs.map(r => r.style.fontSize)) * m[3], base: y !== undefined && runs.every(r => r.y === y) && !m[1] && !m[2] ? m[3] * y + m[5] : null};
  };
  // 3. text over text
  const labelled = items.flatMap(i => i.tag === 'text' && i.screen && i.screen.w && i.screen.h && textOf(i.el).trim() && !decorative(i.el)
    ? [{txt: textOf(i.el).trim().slice(0, 30), bb: i.screen, ...lineOf(i.el, i.toScreen, i.style.fontSize)}] : []);
  for (let i = 0; i < labelled.length; i++) for (let j = i + 1; j < labelled.length; j++) {
    const a = must(labelled[i]).bb, b = must(labelled[j]).bb;
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix <= 0 || iy <= 0) continue;
    const ratio = (ix * iy) / Math.min(a.w * a.h, b.w * b.h);
    if (ratio > 0.3) result.textOverlap.push({a: must(labelled[i]).txt, b: must(labelled[j]).txt, ratio: fixed(ratio, 2)});
  }

  // 4. text out of the smallest box that holds its centre (rects, and badge groups as one box)
  const containers: Box[] = [];
  for (const el of elements(root)) {
    if (el.tag === 'g' && el.attrs['data-badge'] !== undefined && !closest(el, e => NOT_DRAWN.has(e.tag))) {
      const inside = items.filter(i => i.screen && closest(i.el, e => e === el));
      const b = unionBox(inside.map(i => i.screen));
      if (b?.w && b.h) containers.push(b);
    }
  }
  for (const i of items) if (i.tag === 'rect' && i.screen && i.screen.w && i.screen.h && !(i.style.fill === 'none' && i.style.stroke === 'none')) containers.push(i.screen);
  const PAD = 4;
  for (const t of labelled) {
    const bb = inkBox(t.bb, t.em, t.base), cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2;
    let best: Box | null = null;
    for (const r of containers) {
      if (cx < r.x || cx > r.x + r.w || cy < r.y || cy > r.y + r.h) continue;
      if (r.w * r.h < bb.w * bb.h) continue;
      if (!best || r.w * r.h < best.w * best.h) best = r;
    }
    if (!best) continue;
    const o = Math.max(best.x + PAD - bb.x, (bb.x + bb.w) - (best.x + best.w - PAD), best.y + PAD - bb.y, (bb.y + bb.h) - (best.y + best.h - PAD));
    if (o > 3) result.containerOverflow.push({txt: t.txt, over: fixed(o, 1)});
  }

  // 5. a shape painted after a text covers it, or a line runs through it (data-allow-cover on the shape or an ancestor excuses it)
  items.forEach((t, i) => {
    if (t.tag !== 'text' || !t.screen || !t.screen.w || !textOf(t.el).trim()) return;
    const tb = t.screen, tr = tb.x + tb.w, tbm = tb.y + tb.h;
    for (let j = i + 1; j < items.length; j++) {
      const sh = must(items[j]);
      if (sh.tag === 'text' || !sh.screen || (!sh.screen.w && !sh.screen.h) || closest(sh.el, e => e.attrs['data-allow-cover'] !== undefined)) continue;
      const sr = sh.screen.x + sh.screen.w, sb = sh.screen.y + sh.screen.h;
      const ow = Math.min(tr, sr) - Math.max(tb.x, sh.screen.x), oh = Math.min(tbm, sb) - Math.max(tb.y, sh.screen.y);
      if (ow < 0 || oh < 0) continue; // (a vertical or horizontal line has a zero-width box: it can still run through the text)
      const fill = sh.style.fill !== 'none', stroke = sh.style.stroke !== 'none' && sh.style.strokeWidth > 0, op = sh.style.opacity * sh.style.fillOpacity;
      if (fill && op >= 0.5 && ow >= 3 && oh >= 3 && ow * oh >= 30) { result.covered.push({txt: textOf(t.el).trim(), by: sh.tag, how: 'covers'}); break; }
      if (stroke && !fill && sh.tag !== 'rect' && sh.outline) {
        const hit = sh.outline.polylines.some(pl => sampleAlong(pl.map(([x, y]) => apply(sh.toScreen, x, y)), 3)
          .some(([x, y]) => x >= tb.x && x <= tr && y >= tb.y + 2 && y <= tbm - 2));
        if (hit) { result.covered.push({txt: textOf(t.el).trim(), by: sh.tag, how: 'crosses'}); break; }
      }
    }
  });
  return result;
}
export {boxOf};
