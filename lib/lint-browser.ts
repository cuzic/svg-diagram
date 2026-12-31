// The checks on the rendering, done in a real browser: the original implementation, kept as `lint --engine browser` and as the
// oracle the geometry engine (lib/svg-lint.ts) is tested against. Takes an SVG's text and a page of a launched Chromium.
import type {Page} from 'playwright-chromium';
import type {RenderChecks} from './svg-lint.ts';

export async function browserChecks(page: Page, src: string): Promise<RenderChecks | null> {
  await page.setContent(`<body style="margin:0">${src}</body>`);
  return page.evaluate(() => {
    const svg = document.querySelector('svg') as SVGSVGElement | null;
    if (!svg) return null;
    const vb = svg.viewBox.baseVal;
    const W = vb.width || +svg.getAttribute('width')!;
    const H = vb.height || +svg.getAttribute('height')!;

    type RGBA = {r: number; g: number; b: number; a: number};
    const parseColor = (c: string): RGBA | null => {
      const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/.exec(c);
      return m ? {r: +m[1]!, g: +m[2]!, b: +m[3]!, a: m[4] === undefined ? 1 : +m[4]} : null;
    };
    const luminance = (c: RGBA) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    const compositeOver = (fg: RGBA, bg: RGBA): RGBA => ({
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a),
      a: 1,
    });

    // an <image> cropped by a clip-path to one rect (image({crop})) is drawn only inside that rect
    const picBox = (im: SVGGraphicsElement): {x: number; y: number; width: number; height: number} => {
      const q = im.getBBox(), id = /^url\(["']?#([^)"']+)["']?\)$/.exec(im.getAttribute('clip-path') ?? '')?.[1];
      const r = id ? document.getElementById(id) : null, kids = r ? [...r.children] : [];
      if (kids.length !== 1 || kids[0]?.tagName !== 'rect') return q;
      const c = (kids[0] as SVGGraphicsElement).getBBox(), x = Math.max(q.x, c.x), y = Math.max(q.y, c.y);
      return {x, y, width: Math.max(0, Math.min(q.x + q.width, c.x + c.width) - x), height: Math.max(0, Math.min(q.y + q.height, c.y + c.height) - y)};
    };
    const shapes = ([...svg.querySelectorAll('rect,circle,ellipse,polygon,path')] as SVGGraphicsElement[]).map(e => {
      let bb: DOMRect;
      try { bb = e.getBBox(); } catch { return null; }
      const cs = getComputedStyle(e);
      const c = parseColor(cs.fill);
      if (!c || cs.fill === 'none') return null;
      const a = c.a * parseFloat(cs.fillOpacity || '1') * parseFloat(cs.opacity || '1');
      return {bb, c: {...c, a}};
    }).filter((x): x is {bb: DOMRect; c: RGBA} => x !== null);

    const am = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(svg.getAttribute('data-assumed-bg') ?? '');
    const page = am ? {r: parseInt(am[1]!, 16), g: parseInt(am[2]!, 16), b: parseInt(am[3]!, 16), a: 1} : {r: 255, g: 255, b: 255, a: 1};
    const contrast: {txt: string; delta: number; fg: string; bg: string}[] = [];
    for (const t of svg.querySelectorAll('text')) {
      if (t.closest('[data-decor]')) continue; // decoration (a wordart's shadow / outer outlines), not a label
      let bb: DOMRect;
      try { bb = t.getBBox(); } catch { continue; }
      if (!bb.width) continue;
      const txt = (t.textContent || '').trim();
      if (!txt) continue;
      const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
      // text on an <image> needs an opaque shape between them (its pixels are unknown): same rule as svg-lint.ts
      const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      const pics = ([...svg.querySelectorAll('image')] as SVGGraphicsElement[]).filter(im => {
        const q = picBox(im);
        return before(im, t) && cx >= q.x && cx <= q.x + q.width && cy >= q.y && cy <= q.y + q.height;
      });
      const pic = pics[pics.length - 1];
      if (pic) {
        const plated = ([...svg.querySelectorAll('rect,circle,ellipse,polygon,path')] as SVGGraphicsElement[]).some(e => {
          if (!before(pic, e) || !before(e, t)) return false;
          const cs = getComputedStyle(e), c = parseColor(cs.fill), q = e.getBBox();
          return !!c && cs.fill !== 'none' && c.a * parseFloat(cs.fillOpacity || '1') * parseFloat(cs.opacity || '1') >= 0.9
            && bb.x >= q.x - 1 && bb.x + bb.width <= q.x + q.width + 1 && bb.y >= q.y - 1 && bb.y + bb.height <= q.y + q.height + 1;
        });
        if (!plated) { contrast.push({txt: txt.slice(0, 40), delta: 0, fg: getComputedStyle(t).fill, bg: 'image (no opaque plate behind the text)'}); continue; }
      }
      const groundAt = (x: number, y: number) => {
        let bg = {...page};
        for (const s of shapes) {
          const q = s.bb;
          if (x >= q.x && x <= q.x + q.width && y >= q.y && y <= q.y + q.height) bg = compositeOver(s.c, bg);
        }
        return bg;
      };
      // each piece (a text node, as its characters are laid out) is judged on the ground behind its own centre (same rule as svg-lint.ts);
      // the pieces of one colour on one ground are one group
      const toText = t.getScreenCTM()?.inverse();
      const groups = new Map<string, {fill: string; g: string; bg: RGBA}>();
      const walker = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!(n.textContent ?? '').trim()) continue;
        const fill = getComputedStyle(n.parentElement as Element).fill, range = document.createRange();
        range.selectNodeContents(n);
        const q = range.getBoundingClientRect(), p = toText && q.width ? new DOMPoint(q.x + q.width / 2, q.y + q.height / 2).matrixTransform(toText) : {x: cx, y: cy};
        const bg = groundAt(p.x, p.y), key = `${fill}|${bg.r},${bg.g},${bg.b}`, e = groups.get(key) ?? {fill, g: '', bg};
        e.g += n.textContent ?? '';
        groups.set(key, e);
      }
      const parts = [...groups.values()];
      for (const {fill, g, bg} of parts) {
        const tc = parseColor(fill);
        if (!tc) continue;
        const d = Math.abs(luminance(tc) - luminance(bg));
        let shown = parseFloat(getComputedStyle(t).strokeOpacity || '1'); // every enclosing opacity counts, and the stroke colour's own alpha
        for (let e: Element | null = t; e && svg.contains(e); e = e.parentElement) shown *= parseFloat(getComputedStyle(e).opacity || '1');
        const rim = parseColor(getComputedStyle(t).stroke), cs = getComputedStyle(t), seen = parseFloat(cs.strokeWidth) / 2 >= Math.max(1, 0.03 * parseFloat(cs.fontSize)) && shown * (rim?.a ?? 1) >= 0.9, rimReads = rim && seen && Math.abs(luminance(rim) - luminance(bg)) >= 70; // an outlined letter reads by its rim
        if (d < 70 && !rimReads) {
          contrast.push({txt: (parts.length > 1 ? g.trim() : txt).slice(0, 40), delta: +d.toFixed(0), fg: fill, bg: `rgb(${bg.r | 0},${bg.g | 0},${bg.b | 0})`});
        }
      }
    }

    // a cropped picture (an <image> clipped to one rect) counts only as far as its clip
    let bbAll: {x: number; y: number; width: number; height: number} | null;
    // (and so does a group clipped to one rect: a zoom window, a blurred region, which draw the picture again, larger, inside the clip)
    const croppedPics = ([...svg.querySelectorAll('image[clip-path], g[clip-path]')] as SVGGraphicsElement[])
      // (only those in the root's own space: getBBox() is in the element's user space, so one inside a nested <svg> (a chat avatar's face) stays in the root's box)
      .filter(e => !e.closest('defs, clipPath, mask, pattern, marker, symbol') && e.ownerSVGElement === svg);
    // a nested <svg> that clips (overflow not visible: a chat avatar's face) counts only inside its viewport: getBBox() does not clip, so it is
    // measured on the screen (its content, and its viewport through its parent's matrix) and brought back into the root's user space
    const toUser = svg.getScreenCTM()?.inverse();
    const clipping = ([...svg.querySelectorAll('svg')] as SVGSVGElement[]).filter(e => toUser && !e.closest('defs, clipPath, mask, pattern, marker, symbol')
      && getComputedStyle(e).display !== 'none' && !/^(visible|auto)$/.test(getComputedStyle(e).overflow) && e.width.baseVal.value > 0 && e.height.baseVal.value > 0);
    const ports = clipping.filter(e => !clipping.some(o => o !== e && o.contains(e))); // the outermost clipping one cuts everything inside it
    const userBox = (pts: DOMPoint[]) => {
      const q = pts.map(p => p.matrixTransform(toUser!)), xs = q.map(p => p.x), ys = q.map(p => p.y);
      return {x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys)};
    };
    const corners = (r: {x: number; y: number; width: number; height: number}) => [new DOMPoint(r.x, r.y), new DOMPoint(r.x + r.width, r.y), new DOMPoint(r.x, r.y + r.height), new DOMPoint(r.x + r.width, r.y + r.height)];
    const portBoxes = ports.map(e => {
      const parent = (e.parentElement as unknown as SVGGraphicsElement).getScreenCTM(), own = e.getScreenCTM();
      if (!parent || !own) return null;
      let inner: {x: number; y: number; width: number; height: number};
      try { inner = e.getBBox(); } catch { return null; }
      if (!inner.width && !inner.height) return null;
      const v = userBox(corners({x: e.x.baseVal.value, y: e.y.baseVal.value, width: e.width.baseVal.value, height: e.height.baseVal.value}).map(p => p.matrixTransform(parent)));
      const c = userBox(corners(inner).map(p => p.matrixTransform(own)));
      const x = Math.max(v.x, c.x), y = Math.max(v.y, c.y), w = Math.min(v.x + v.width, c.x + c.width) - x, h = Math.min(v.y + v.height, c.y + c.height) - y;
      return w < 0 || h < 0 ? null : {x, y, width: w, height: h};
    });
    const hiddenForBox = [...croppedPics, ...ports] as (SVGGraphicsElement | SVGSVGElement)[];
    const written = new Map(hiddenForBox.map(e => [e, e.style.display])); // an author's own inline display is put back as it was
    for (const im of hiddenForBox) im.style.display = 'none';
    try { bbAll = svg.getBBox(); } catch { bbAll = null; }
    for (const e of ports) e.style.display = written.get(e) ?? '';
    for (const q of portBoxes) {
      if (!q) continue;
      if (!bbAll?.width) { bbAll = q; continue; }
      const x = Math.min(bbAll.x, q.x), y = Math.min(bbAll.y, q.y);
      bbAll = {x, y, width: Math.max(bbAll.x + bbAll.width, q.x + q.width) - x, height: Math.max(bbAll.y + bbAll.height, q.y + q.height) - y};
    }
    for (const im of croppedPics) {
      im.style.display = written.get(im) ?? '';
      const q = picBox(im);
      if (!bbAll?.width) { bbAll = {x: q.x, y: q.y, width: q.width, height: q.height}; continue; }
      const x = Math.min(bbAll.x, q.x), y = Math.min(bbAll.y, q.y);
      bbAll = {x, y, width: Math.max(bbAll.x + bbAll.width, q.x + q.width) - x, height: Math.max(bbAll.y + bbAll.height, q.y + q.height) - y};
    }
    // on all four sides, from the viewBox's origin (as lib/svg-lint.ts)
    const left = !!bbAll && bbAll.x < vb.x - 2, top = !!bbAll && bbAll.y < vb.y - 2;
    const overflow = bbAll && (left || top || bbAll.y + bbAll.height > vb.y + H + 2 || bbAll.x + bbAll.width > vb.x + W + 2)
      ? {dx: +(bbAll.x + bbAll.width - vb.x - W).toFixed(0), dy: +(bbAll.y + bbAll.height - vb.y - H).toFixed(0), ...(left ? {left: +(vb.x - bbAll.x).toFixed(0)} : {}), ...(top ? {top: +(vb.y - bbAll.y).toFixed(0)} : {})}
      : null;

    const texts = [...svg.querySelectorAll('text')].map(t => {
      if (t.closest('[data-decor]')) return null;
      const bb = t.getBoundingClientRect();
      const txt = (t.textContent || '').trim();
      if (!txt || !bb.width || !bb.height) return null;
      // the baseline of a text of one line (null for more, or a turned text), on the screen, and its largest font size there (a larger tspan reaches higher): as lineOf() in lib/svg-lint.ts
      const u = t.getBBox(), k = bb.height / (u.height || bb.height), y = t.getStartPositionOfChar(0).y;
      const size = Math.max(...[t, ...t.querySelectorAll('tspan')].map(e => parseFloat(getComputedStyle(e).fontSize)));
      const base = t.getStartPositionOfChar(t.getNumberOfChars() - 1).y === y && Math.abs(bb.width / u.width - k) < 0.01 * k ? bb.y + (y - u.y) * k : null;
      return {txt: txt.slice(0, 30), bb, em: size * k, base};
    }).filter((x): x is {txt: string; bb: DOMRect; em: number; base: number | null} => x !== null);

    const textOverlap: {a: string; b: string; ratio: number}[] = [];
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i]!.bb, b = texts[j]!.bb;
        const ix = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const iy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        if (ix <= 0 || iy <= 0) continue;
        const minArea = Math.min(a.width * a.height, b.width * b.height);
        const ratio = (ix * iy) / minArea;
        if (ratio > 0.3) {
          textOverlap.push({a: texts[i]!.txt, b: texts[j]!.txt, ratio: +ratio.toFixed(2)});
        }
      }
    }

    const rects = [...svg.querySelectorAll('rect,g[data-badge]')].map(r => {
      const cs = getComputedStyle(r);
      if (r.tagName !== 'g' && cs.fill === 'none' && cs.stroke === 'none') return null; // a badge group is the container of its own label
      const bb = r.getBoundingClientRect();
      if (!bb.width || !bb.height) return null;
      return bb;
    }).filter((x): x is DOMRect => x !== null);

    const containerOverflow: {txt: string; over: number}[] = [];
    const PAD = 4;
    for (const t of texts) {
      // judged by where its letters reach, as inkBox() in lib/svg-lint.ts does (0.88em above the baseline, 0.25em below it)
      const bb = t.base === null ? t.bb : new DOMRect(t.bb.x, t.base - 0.88 * t.em, t.bb.width, 1.13 * t.em);
      const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
      let best: DOMRect | null = null;
      for (const r of rects) {
        if (cx < r.x || cx > r.x + r.width || cy < r.y || cy > r.y + r.height) continue;
        const area = r.width * r.height;
        if (area < bb.width * bb.height) continue;
        if (!best || area < best.width * best.height) best = r;
      }
      if (!best) continue;
      const over = Math.max(
        best.x + PAD - bb.x,
        (bb.x + bb.width) - (best.x + best.width - PAD),
        best.y + PAD - bb.y,
        (bb.y + bb.height) - (best.y + best.height - PAD),
      );
      if (over > 3) containerOverflow.push({txt: t.txt, over: +over.toFixed(1)});
    }

    // A shape painted AFTER a text (so on top of it) must not cover the text, and a line must not run through it.
    // (A background drawn before the text is fine, and so is a shape marked data-allow-cover on itself or an ancestor.)
    const covered: {txt: string; by: string; how: 'covers' | 'crosses'}[] = [];
    {
      const items = ([...svg.querySelectorAll('rect,circle,ellipse,path,line,polygon,polyline,text')] as SVGGeometryElement[]).filter(e => !e.closest('defs,marker'));
      const info = items.map(e => {
        const cs = getComputedStyle(e);
        return {e, tag: e.tagName.toLowerCase(), bb: e.getBoundingClientRect(),
          fill: cs.fill !== 'none', stroke: cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0,
          op: parseFloat(cs.opacity) * parseFloat(cs.fillOpacity || '1')};
      });
      info.forEach((t, i) => {
        if (t.tag !== 'text' || !t.bb.width || !t.e.textContent!.trim()) return;
        for (let j = i + 1; j < info.length; j++) {
          const sh = info[j]!;
          if (sh.tag === 'text' || !sh.bb.width && !sh.bb.height || sh.e.closest('[data-allow-cover]')) continue;
          const ow = Math.min(t.bb.right, sh.bb.right) - Math.max(t.bb.left, sh.bb.left);
          const oh = Math.min(t.bb.bottom, sh.bb.bottom) - Math.max(t.bb.top, sh.bb.top);
          if (ow < 0 || oh < 0) continue; // (a vertical or horizontal line has a zero-width box: it can still run through the text)
          if (sh.fill && sh.op >= 0.5 && ow >= 3 && oh >= 3 && ow * oh >= 30) { covered.push({txt: t.e.textContent.trim(), by: sh.tag, how: 'covers'}); break; }
          if (sh.stroke && !sh.fill && sh.tag !== 'rect' && sh.e.getTotalLength) { // a stroke-only line/path: does it run through the text box?
            const len = sh.e.getTotalLength(), m = sh.e.getScreenCTM()!;
            let hit = false;
            for (let l = 0; l <= len && !hit; l += 3) {
              const pt = sh.e.getPointAtLength(l);
              const x = pt.x * m.a + pt.y * m.c + m.e, y = pt.x * m.b + pt.y * m.d + m.f;
              hit = x >= t.bb.left && x <= t.bb.right && y >= t.bb.top + 2 && y <= t.bb.bottom - 2;
            }
            if (hit) { covered.push({txt: t.e.textContent.trim(), by: sh.tag, how: 'crosses'}); break; }
          }
        }
      });
    }

    return {contrast, overflow, textOverlap, containerOverflow, covered};
  });
}
