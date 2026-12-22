// ADR 0122 D1: the PPTX writer's slide (DrawingML, the repository's own subset) read back into parts, to be written as a slide of
// Claude's Slides type (write.ts). Each band's shapes are marked with comments as the slide is planned, so a part knows its band (D2).
import type {LaidOutDiagram} from '../types/index.ts';
import {diagramDesc, diagramTitle} from '../diagram-summary.ts';
import {groupSpan} from '../pptx/group-span.ts';
import {swimlaneSpan} from '../pptx/swimlane-span.ts';
import {bandXml} from '../pptx/bands.ts';
import {bandPicture} from '../pptx/image-band.ts';
import {svgShapesXml} from '../pptx/svg-shapes.ts';
import {planSlideWith, fontsOf} from '../pptx/slide-core.ts';
import type {Fonts} from '../pptx/xml.ts';
import {imageRids} from '../pptx/package.ts';
import {evalConnector, type ConnXfrm, type Pt} from '../pptx/geom.ts';
import {at, kid, kids, parse, isEl, type El} from './xml.ts';
import {must} from '../must.ts';

const EMU = 9525;
/** ADR 0122 D2: bands whose lines may become <x-connector> (others, and annotations, are drawn as one <svg>). */
const CONNECTOR_BANDS: ReadonlySet<string> = new Set(['box', 'banner', 'caption', 'row', 'grid', 'group', 'swimlane', 'sequence', 'bpmn', 'classes', 'states', 'tree', 'cause', 'fta', 'bowtie', 'gantt', 'chevron', 'funnel', 'cycle', 'venn', 'concentric', 'emblem', 'valueChain', 'legend', 'connects']);

interface Run {text: string; px: number; bold: boolean; color: string; mono: boolean}
interface Para {align: 'left' | 'center' | 'right'; marL: number; pitch: number; before: number; tabs: {pos: number; align: string}[]; lines: Run[][]}
interface TextFrame {l: number; t: number; r: number; b: number; anchor: 't' | 'ctr' | 'b'; paras: Para[]}
interface Paint {fill?: string; fillAlpha?: number; stroke?: string; strokeW: number; dash: boolean; head: string; tail: string}
type Geo = {k: 'rect'} | {k: 'round'; r: number} | {k: 'ellipse'} | {k: 'path'; subpaths: string[][]; open: boolean; w: number; h: number; segs: Pt[][] | null};
export interface Part {kind: 'shape' | 'line' | 'pic' | 'table'; band: string; name: string; x: number; y: number; w: number; h: number; geo?: Geo; paint?: Paint; text?: TextFrame; pts?: Pt[]; svg?: string; table?: El}

export interface Stats {[k: string]: number}
/** ADR 0122 D2: may this line be an <x-connector> (its band is on the list; an annotation's band is `annot …`, which is not)? */
export const CONNECTOR_BANDS_OF = (p: Part): boolean => CONNECTOR_BANDS.has(p.band);
const bump = (s: Stats, k: string, n = 1): void => { s[k] = (s[k] ?? 0) + n; };

/** An annotation line's picture name (D2): 「注記: its words」, else its kind. A comment may hold neither '--' nor a final '-': such a '-' is written ‐. */
const annotLabel = (label: string | undefined, kind: 'bracket' | 'callout'): string =>
  (label?.trim() ? `注記: ${label.trim()}` : kind === 'bracket' ? '括弧' : '吹き出し').replace(/-(?=-|$)/g, '‐');

/** planSlide, with each band's XML marked by comments so that every part knows its band. */
/** The slide as the PPTX writer plans it, each band's shapes between `<!--band:TYPE-->` and `<!--/band-->` (D1), and each connect's in
 *  `connects` or, for an annotation's line (drawn as a picture, D2), `annot#n <its words>` (the words are the picture's alt text); a connect drawn as no shape at all is marked `<!--lost-->`. */
export function planMarked(ld: LaidOutDiagram, fonts: Fonts = fontsOf()) {
  const title = ld.medium === 'doc' ? diagramTitle(ld) : '';
  const marked: typeof bandXml = (band, ctx, index) => `<!--band:${band.type}-->${bandXml(band, ctx, index)}<!--/band-->`;
  let annots = 0; // each annotation is a picture of its own (D2): its band name starts annot#n, which the picture's name leaves out
  const markConnect = (c: LaidOutDiagram['connects'][number], xml: string): string =>
    /<p:(?:cxnSp|sp)>/.test(xml) ? `<!--band:${c.annot ? `annot#${annots++} ${annotLabel(c.label, c.annot.kind)}` : 'connects'}-->${xml}<!--/band-->` : `<!--lost-->${xml}`;
  return planSlideWith(ld, fonts, marked, {title, desc: title ? diagramDesc(ld) : '', spans: {group: groupSpan, swimlane: swimlaneSpan},
    overlay: {picture: (band, index) => bandPicture(ld, band, index), shapes: svgShapesXml}, markConnect, markLabel: xml => `<!--band:connects-->${xml}<!--/band-->`});
}

const num = (v: string | undefined, d = 0): number => v === undefined ? d : Number(v);
const color = (e: El | undefined): {c?: string; a?: number} => {
  const clr = at(e, 'a:solidFill', 'a:srgbClr');
  if (!clr) return {};
  const alpha = kid(clr, 'a:alpha');
  return {c: '#' + must(clr.attrs['val']).toLowerCase(), ...(alpha ? {a: num(alpha.attrs['val']) / 100000} : {})};
};

function readPaint(spPr: El | undefined): Paint {
  const f = color(spPr), ln = kid(spPr, 'a:ln'), lc = color(ln);
  const end = (n: string): string => kid(ln, n)?.attrs['type'] ?? 'none';
  return {...(f.c ? {fill: f.c} : {}), ...(f.a !== undefined ? {fillAlpha: f.a} : {}), ...(lc.c ? {stroke: lc.c} : {}),
    strokeW: lc.c ? num(ln?.attrs['w'], 12700) / EMU : 0, dash: !!kid(ln, 'a:prstDash') && must(kid(ln, 'a:prstDash')).attrs['val'] !== 'solid', head: end('a:headEnd'), tail: end('a:tailEnd')};
}

function readText(tx: El | undefined, stats: Stats): TextFrame | undefined {
  if (!tx) return undefined;
  const bp = kid(tx, 'a:bodyPr');
  const paras: Para[] = [];
  for (const p of kids(tx, 'a:p')) {
    const pPr = kid(p, 'a:pPr');
    const lines: Run[][] = [[]];
    for (const c of p.children.filter(isEl)) {
      if (c.name === 'a:br') lines.push([]);
      else if (c.name === 'a:r' || c.name === 'a:fld') { // a field (the page number) is read as the text it shows
        const rPr = kid(c, 'a:rPr'), t = kid(c, 'a:t');
        const text = t ? t.children.map(n => 'text' in n ? n.text : '').join('') : '';
        must(lines[lines.length - 1]).push({text, px: num(rPr?.attrs['sz'], 1800) / 100 * 96 / 72, bold: rPr?.attrs['b'] === '1', color: color(rPr).c ?? '#000000',
          mono: /Mono|Code|UDGothic\b/.test(kid(rPr, 'a:latin')?.attrs['typeface'] ?? '') && !/UDPGothic/.test(kid(rPr, 'a:latin')?.attrs['typeface'] ?? '')});
      } else if (c.name !== 'a:pPr' && c.name !== 'a:endParaRPr') bump(stats, 'unread text element ' + c.name);
    }
    if (lines.every(l => !l.length)) continue;
    const algn = pPr?.attrs['algn'];
    paras.push({align: algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left', marL: num(pPr?.attrs['marL']) / EMU,
      pitch: num(at(pPr, 'a:lnSpc', 'a:spcPts')?.attrs['val'], 0) / 100 * 96 / 72, before: num(at(pPr, 'a:spcBef', 'a:spcPts')?.attrs['val'], 0) / 100 * 96 / 72,
      tabs: kids(kid(pPr, 'a:tabLst'), 'a:tab').map(t => ({pos: num(t.attrs['pos']) / EMU, align: t.attrs['algn'] ?? 'l'})), lines});
  }
  if (!paras.length) return undefined;
  const a = bp?.attrs['anchor'];
  return {l: num(bp?.attrs['lIns'], 91440) / EMU, t: num(bp?.attrs['tIns'], 45720) / EMU, r: num(bp?.attrs['rIns'], 91440) / EMU, b: num(bp?.attrs['bIns'], 45720) / EMU,
    anchor: a === 'ctr' ? 'ctr' : a === 'b' ? 'b' : 't', paras};
}

/** A custGeom path list as SVG path data in the box's own px (subpath by subpath), and the straight segments when it is all lines. */
function readPath(cg: El, w: number, h: number, stats: Stats): Geo {
  const subpaths: string[][] = [];
  let open = false, segs: Pt[][] | null = [];
  for (const path of kids(at(cg, 'a:pathLst'), 'a:path')) {
    const sx = w / (num(path.attrs['w'], w * EMU) / EMU || 1) / EMU, sy = h / (num(path.attrs['h'], h * EMU) / EMU || 1) / EMU;
    const pt = (e: El): Pt => ({x: num(e.attrs['x']) * sx, y: num(e.attrs['y']) * sy});
    let cur: string[] | null = null, here: Pt = {x: 0, y: 0}, pts: Pt[] = [], closed = false;
    const flush = (): void => { if (cur) { subpaths.push(cur); if (!closed) open = true; if (segs) segs.push(pts); } cur = null; pts = []; closed = false; };
    for (const c of kids(path)) {
      const ps = kids(c, 'a:pt').map(pt);
      if (c.name === 'a:moveTo') { flush(); here = must(ps[0]); cur = [`M${r1(here.x)} ${r1(here.y)}`]; pts = [here]; }
      else if (c.name === 'a:lnTo') { here = must(ps[0]); cur?.push(`L${r1(here.x)} ${r1(here.y)}`); pts.push(here); }
      else if (c.name === 'a:cubicBezTo') { here = must(ps[2]); cur?.push(`C${ps.map(p => `${r1(p.x)} ${r1(p.y)}`).join(' ')}`); segs = null; }
      else if (c.name === 'a:quadBezTo') { here = must(ps[1]); cur?.push(`Q${ps.map(p => `${r1(p.x)} ${r1(p.y)}`).join(' ')}`); segs = null; }
      else if (c.name === 'a:arcTo') {
        // DrawingML arc: from the current point, on the ellipse wR×hR, from stAng sweeping swAng (60000ths of a degree): as cubic pieces
        const wR = num(c.attrs['wR']) * sx, hR = num(c.attrs['hR']) * sy, st = num(c.attrs['stAng']) / 60000 * Math.PI / 180, sw = num(c.attrs['swAng']) / 60000 * Math.PI / 180;
        const cx = here.x - wR * Math.cos(st), cy = here.y - hR * Math.sin(st);
        const n = Math.max(1, Math.ceil(Math.abs(sw) / (Math.PI / 2))), d = sw / n, k = 4 / 3 * Math.tan(d / 4);
        for (let i = 0; i < n; i++) {
          const a0 = st + d * i, a1 = a0 + d;
          const p1 = {x: cx + wR * (Math.cos(a0) - k * Math.sin(a0)), y: cy + hR * (Math.sin(a0) + k * Math.cos(a0))};
          const p2 = {x: cx + wR * (Math.cos(a1) + k * Math.sin(a1)), y: cy + hR * (Math.sin(a1) - k * Math.cos(a1))};
          here = {x: cx + wR * Math.cos(a1), y: cy + hR * Math.sin(a1)};
          cur?.push(`C${r1(p1.x)} ${r1(p1.y)} ${r1(p2.x)} ${r1(p2.y)} ${r1(here.x)} ${r1(here.y)}`);
        }
        segs = null; bump(stats, 'arcTo → cubic');
      } else if (c.name === 'a:close') { cur?.push('Z'); closed = true; }
      else bump(stats, 'unread path element ' + c.name);
    }
    flush();
  }
  return {k: 'path', subpaths, open, w, h, segs};
}
const r1 = (v: number): number => Math.round(v * 10) / 10;

/** A rounded or plain rectangle drawn as a custGeom (the boxes are): its corner radius, else null. */
function roundRectOf(cg: El, w: number): number | null {
  const paths = kids(at(cg, 'a:pathLst'), 'a:path');
  if (paths.length !== 1) return null;
  const sx = w / (num(must(paths[0]).attrs['w']) / EMU || 1) / EMU;
  const arcs = kids(paths[0]).filter(c => c.name === 'a:arcTo'), others = kids(paths[0]).filter(c => !['a:moveTo', 'a:lnTo', 'a:arcTo', 'a:close'].includes(c.name));
  if (others.length || !arcs.length) return null;
  const rs = new Set(arcs.map(a => a.attrs['wR'] + ',' + a.attrs['hR']));
  if (rs.size !== 1 || arcs.some(a => a.attrs['wR'] !== a.attrs['hR'] || num(a.attrs['swAng']) % 5400000 !== 0)) return null;
  return num(must(arcs[0]).attrs['wR']) * sx;
}

const xfrmOf = (e: El | undefined): {x: number; y: number; w: number; h: number; rot: number; flipH: boolean; flipV: boolean} => {
  const off = kid(e, 'a:off'), ext = kid(e, 'a:ext');
  return {x: num(off?.attrs['x']) / EMU, y: num(off?.attrs['y']) / EMU, w: num(ext?.attrs['cx']) / EMU, h: num(ext?.attrs['cy']) / EMU, rot: num(e?.attrs['rot']), flipH: e?.attrs['flipH'] === '1', flipV: e?.attrs['flipV'] === '1'};
};

/** `lost`: how many of the diagram's connects were drawn as no shape (planMarked). */
export function readSlide(xml: string, pictures: readonly {svg: string}[], stats: Stats): {parts: Part[]; bg?: string; lost: number} {
  const root = parse(xml), sld = kid(root, 'p:sld'), tree = at(sld, 'p:cSld', 'p:spTree');
  const bg = color(at(sld, 'p:cSld', 'p:bg', 'p:bgPr')).c;
  const parts: Part[] = [];
  const bandStack: string[] = [];
  let lost = 0;
  const band = (): string => bandStack[bandStack.length - 1] ?? 'root';
  const walk = (e: El): void => {
    for (const n of e.children) {
      if ('comment' in n) { if (n.comment.startsWith('band:')) bandStack.push(n.comment.slice(5)); else if (n.comment === '/band') bandStack.pop(); else if (n.comment === 'lost') lost++; continue; }
      if (!isEl(n)) continue;
      const name = at(n, n.name === 'p:sp' ? 'p:nvSpPr' : n.name === 'p:cxnSp' ? 'p:nvCxnSpPr' : n.name === 'p:pic' ? 'p:nvPicPr' : n.name === 'p:graphicFrame' ? 'p:nvGraphicFramePr' : 'p:nvGrpSpPr', 'p:cNvPr')?.attrs['name'] ?? '';
      if (n.name === 'p:grpSp') { bump(stats, 'group (flattened)'); walk(n); continue; }
      if (n.name === 'p:nvGrpSpPr' || n.name === 'p:grpSpPr') continue;
      if (n.name === 'p:cxnSp') {
        const spPr = kid(n, 'p:spPr'), x = kid(spPr, 'a:xfrm'), prst = at(spPr, 'a:prstGeom')?.attrs['prst'] ?? '';
        const off = kid(x, 'a:off'), ext = kid(x, 'a:ext');
        const c: ConnXfrm = {prst: prst as ConnXfrm['prst'], offX: num(off?.attrs['x']), offY: num(off?.attrs['y']), extX: num(ext?.attrs['cx']), extY: num(ext?.attrs['cy']),
          rot: num(x?.attrs['rot']) ? 5400000 : 0, flipH: x?.attrs['flipH'] === '1', flipV: x?.attrs['flipV'] === '1', adj: kids(at(spPr, 'a:prstGeom', 'a:avLst'), 'a:gd').map(g => num(g.attrs['fmla']?.split(' ')[1]))};
        if (!/^(straightConnector1|bentConnector[2-5])$/.test(prst)) { bump(stats, 'unread connector ' + prst); continue; }
        parts.push({kind: 'line', band: band(), name, x: 0, y: 0, w: 0, h: 0, pts: evalConnector(c), paint: readPaint(spPr)});
        bump(stats, 'read cxnSp ' + prst);
        continue;
      }
      if (n.name === 'p:sp') {
        const spPr = kid(n, 'p:spPr'), xf = xfrmOf(kid(spPr, 'a:xfrm')), prst = at(spPr, 'a:prstGeom')?.attrs['prst'], cg = kid(spPr, 'a:custGeom');
        if (xf.rot || xf.flipH || xf.flipV) bump(stats, 'shape rotated/flipped (not handled)');
        let geo: Geo;
        if (prst === 'rect') geo = {k: 'rect'};
        else if (prst === 'roundRect') geo = {k: 'round', r: Math.min(xf.w, xf.h) * num(at(spPr, 'a:prstGeom', 'a:avLst', 'a:gd')?.attrs['fmla']?.split(' ')[1], 16667) / 100000};
        else if (prst === 'ellipse') geo = {k: 'ellipse'};
        else if (cg) { const rr = roundRectOf(cg, xf.w); geo = rr !== null ? {k: 'round', r: rr} : readPath(cg, xf.w, xf.h, stats); }
        else { bump(stats, 'unread preset ' + prst); continue; }
        parts.push({kind: 'shape', band: band(), name, ...xf, geo, paint: readPaint(spPr), ...(readText(kid(n, 'p:txBody'), stats) ? {text: must(readText(kid(n, 'p:txBody'), stats))} : {})});
        continue;
      }
      if (n.name === 'p:pic') {
        const xf = xfrmOf(at(n, 'p:spPr', 'a:xfrm'));
        const rid = at(n, 'p:blipFill', 'a:blip')?.attrs['r:embed'] ?? '';
        const i = pictures.findIndex((_, k) => imageRids(k).png === rid);
        if (i < 0) { bump(stats, 'picture not found'); continue; }
        parts.push({kind: 'pic', band: band(), name, ...xf, svg: must(pictures[i]).svg});
        continue;
      }
      if (n.name === 'p:graphicFrame') {
        const off = at(n, 'p:xfrm', 'a:off'), ext = at(n, 'p:xfrm', 'a:ext');
        parts.push({kind: 'table', band: band(), name, x: num(off?.attrs['x']) / EMU, y: num(off?.attrs['y']) / EMU, w: num(ext?.attrs['cx']) / EMU, h: num(ext?.attrs['cy']) / EMU, table: must(at(n, 'a:graphic', 'a:graphicData', 'a:tbl'))});
        continue;
      }
      bump(stats, 'unread element ' + n.name);
    }
  };
  if (tree) walk(tree);
  return {parts, lost, ...(bg ? {bg} : {})};
}
