// geoMap()'s layout (ADR 0126 D3–D7, D9): the frame and the scale from the range, the outlines and roads clipped and thinned, the
// dotted order of visits between the markers, the names in the first free of eight places beside their marker (else in the list under
// the map), the scale bar and the north mark, and what is under the map. Every size that is not text is multiplied by geometryScale.
import {textWidth} from './atoms.ts';
import type {PublicEnv, TextItem} from './band-def.ts';
import {clipLine, distortion, KM_PER_DEG, lonFrom, MAX_LAT, nearLon0, niceLength, requiredRange, simplify, unwrapLine, wrapLon} from './geo.ts';
import type {XY} from './geo.ts';
import {must} from './must.ts';
import type {FontFamily, Rect, Roles} from './types/core.ts';
import type {GeoMapBand, GeoMapRoute, GeoMapText, GeoRouteTone, LaidOutGeoMap} from './types/geo-map.ts';
import {wrapText} from './wrap.ts';

type Lang = 'ja' | 'en';
const MI = 1.609344;
const MAX_DRAWN = 2000;
const DEFAULT_TONES: readonly GeoRouteTone[] = ['text', 'accent', 'muted'];
const WORDS = {
  ja: {north: '北 ↑', dotted: '点線は立ち寄る順で、実際の道の形ではない', solid: '実線は道の形', join: '。', route: (n: number) => `経路 ${n}`},
  en: {north: 'N ↑', dotted: 'Dotted lines show the order of visits, not the actual roads.', solid: 'Solid lines follow the roads.', join: ' ', route: (n: number) => `Route ${n}`},
} as const;

/** The note under the map (D7 3): what the dotted and the solid lines are. */
export function geoMapNote(lang: Lang, dotted: boolean, solid: boolean): string {
  const w = WORDS[lang];
  return [dotted ? w.dotted : '', solid ? w.solid : ''].filter(Boolean).join(w.join);
}
export const northText = (lang: Lang): string => WORDS[lang].north;
export const routeLabel = (data: GeoMapBand, i: number): string => data.routes?.[i]?.label ?? WORDS[data.lang ?? 'ja'].route(i + 1);
const isDotted = (r: {path?: unknown}): boolean => r.path === undefined;

/** A scale length as written: '10 km', '500 m', '0.2 mi'. */
export function scaleText(length: number, unit: 'km' | 'mi'): string {
  if (unit === 'km' && length < 1) return `${Math.round(length * 1000)} m`;
  return `${+length.toPrecision(3)} ${unit}`;
}
/** Every scale text there can be (measured before the layout knows the scale). */
const scaleTexts = () => (['km', 'mi'] as const).flatMap(u => [-2, -1, 0, 1, 2, 3, 4].flatMap(e => [1, 2, 5].map(m => scaleText(m * 10 ** e, u))));

/** Every text the layout measures: [text, size, weight, font]. */
export function geoMapTexts(data: GeoMapBand, roles: Roles): [string, number, number, FontFamily][] {
  const lang = data.lang ?? 'ja', N = roles.note, out: [string, number, number, FontFamily][] = [];
  data.places.forEach((p, i) => out.push([p.label, N, 700, 'sans'], [String(i + 1), N, 700, 'sans']));
  out.push([northText(lang), N, 700, 'sans']);
  for (const t of scaleTexts()) out.push([t, N, 400, 'sans']);
  (data.routes ?? []).forEach((_, i) => out.push([routeLabel(data, i), N, 400, 'sans']));
  const routes = data.routes ?? [];
  const note = geoMapNote(lang, routes.some(isDotted), routes.some(r => !isDotted(r)));
  if (note) out.push([note, N, 400, 'sans']);
  if (data.source) out.push([data.source, N, 400, 'sans']);
  return out;
}

const overlaps = (a: Rect, b: Rect, tol = 0.5): boolean =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > tol && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > tol;
/** A line as small squares along it (as plane() does), so a diagonal does not block its whole bounding box. */
function squares(out: Rect[], pts: readonly XY[], side: number): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i] as XY, [bx, by] = pts[i + 1] as XY, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (1.5 * side)));
    for (let j = i ? 1 : 0; j <= n; j++) out.push({x: ax + (bx - ax) * j / n - side / 2, y: ay + (by - ay) * j / n - side / 2, w: side, h: side});
  }
}

/** The eight places a name is tried at, in order (D4): right, left, up, down, then the four corners, each g clear of the marker's square. */
export function labelSpots(mx: number, my: number, w: number, h: number, R0: number, g: number): (Rect & {anchor: GeoMapText['anchor']})[] {
  const d = R0 + g;
  return ([[mx + d, my - h / 2, 'start'], [mx - d - w, my - h / 2, 'end'], [mx - w / 2, my - d - h, 'middle'], [mx - w / 2, my + d, 'middle'],
    [mx + d, my - d - h, 'start'], [mx - d - w, my - d - h, 'end'], [mx + d, my + d, 'start'], [mx - d - w, my + d, 'end']] as const)
    .map(([x, y, anchor]) => ({x, y, w, h, anchor}));
}

export function layoutGeoMap(data: GeoMapBand, env: PublicEnv): {laid: LaidOutGeoMap; h: number; texts: TextItem[]} {
  const {x: x0, y: y0, w: W, roles, widthOf} = env;
  const gs = env.geometryScale ?? 1, lang: Lang = data.lang ?? 'ja', N = roles.note;
  const r = 0.8 * N, R0 = r + gs, g = 4 * gs, inset = 6 * gs, lh = N + 6;
  const width = (t: string, weight: number) => textWidth(widthOf, t, N, weight);
  const wrap = (t: string, max: number): string[] => (t ? wrapText(t, {maxWidth: Math.max(1, max), atomWidth: a => widthOf(a, N, 400, 'sans'), mode: env.wrap}) : []);
  const routes = data.routes ?? [], legendOn = data.legend !== false, units = data.units ?? 'km';

  // D3 2: the margins keep every marker clear of the north mark (top right) and the scale (bottom right)
  const barH = lh + 2 * gs + 6 * gs, scaleH = units === 'both' ? 2 * barH + 4 * gs : barH, northH = lh + 4 * gs;
  const p = Math.max(28 * gs, R0 + g), pT = Math.max(p, inset + northH + g + R0), pB = Math.max(p, inset + scaleH + g + R0);

  // D2, D3 1: the range that must be shown, its middle and its size in km
  const roadLines = routes.flatMap(rt => (rt.path ? [rt.path] : []));
  const range = requiredRange(data.places, roadLines, data.bounds && {...data.bounds});
  const {lat0, lon0} = range, cos0 = Math.cos(lat0 * Math.PI / 180);
  const nsKm = (range.north - range.south) * KM_PER_DEG, ewKm = (range.east - range.west) * KM_PER_DEG * cos0;

  // what is under the map, but the list: the legend, the note and the source (D7)
  const dotted = routes.some(isDotted), solid = routes.some(rt => !isDotted(rt));
  const showLegend = legendOn && (routes.length >= 2 || routes.some(rt => rt.label !== undefined));
  const noteLines = legendOn ? wrap(geoMapNote(lang, dotted, solid), W) : [];
  const sourceLines = wrap(data.source ?? '', W);
  const sample = 24 * gs, legendItems = showLegend ? routes.map((_, i) => ({i, w: sample + 6 * gs + width(routeLabel(data, i), 400)})) : [];
  const legendRows: (typeof legendItems)[] = [];
  for (const it of legendItems) {
    const row = legendRows.at(-1), used = row ? row.reduce((a, c) => a + c.w + 16 * gs, 0) : 0;
    if (row && used + it.w <= W) row.push(it); else legendRows.push([it]);
  }
  const blocks = [legendRows.length * lh, noteLines.length * lh, sourceLines.length * lh].filter(Boolean);
  const footerBase = blocks.length ? 8 * gs + blocks.reduce((a, c) => a + c, 0) + 4 * gs * (blocks.length - 1) : 0;

  // D3 3: the frame's height
  const Hmin = Math.min(240 * gs, W), Hmax = Math.min(600 * gs, 1.4 * W), floor = pT + pB + 2 * R0;
  let H = data.height !== undefined ? data.height * gs : Math.max(Hmin, Math.min(Hmax, (W - 2 * p) * (nsKm / ewKm) + pT + pB));
  const budget = env.canvas ? env.canvas.height - y0 - (env.padY ?? 0) - footerBase : Infinity;
  if (env.canvas) H = data.height !== undefined ? Math.min(H, budget) : Math.max(Hmin, Math.min(H, budget));
  H = Math.max(H, floor);

  const place = (H: number) => {
    const Wi = W - 2 * p, Hi = H - pT - pB, s = Math.min(Wi / ewKm, Hi / nsKm);
    const cx = x0 + p + Wi / 2, cy = y0 + pT + Hi / 2;
    const proj = (lon: number, lat: number): XY => [cx + s * (lon - lon0) * KM_PER_DEG * cos0, cy - s * (lat - lat0) * KM_PER_DEG];
    const latAt = (y: number) => lat0 + (cy - y) / (s * KM_PER_DEG);
    const laid: LaidOutGeoMap = {type: 'geoMap', x: x0, y: y0, w: W, h: 0, frame: {x: x0, y: y0, w: W, h: H}, k: s, outlines: [], routes: [], plates: [], bars: [],
      markers: [], listMarkers: [], samples: [], texts: [], boxes: [], listed: [], notes: [], size: N, scale: gs, ...(data.id ? {id: data.id} : {})};
    const text = (t: string, x: number, top: number, weight: 400 | 700, tone: 'text' | 'muted', anchor: GeoMapText['anchor'] = 'start') =>
      laid.texts.push({x, y: top + lh / 2 + 0.35 * N, text: t, size: N, weight, anchor, tone});

    // D2: the east–west scale drift at the top and bottom of the shown latitudes
    const top = latAt(y0), bottom = latAt(y0 + H), e = distortion(lat0, bottom, top);
    if (e > 0.05) {
      const ns = Math.min(MAX_LAT, top) - Math.max(-MAX_LAT, bottom);
      laid.notes.push({rule: 'geo-map-distorted', severity: 'warn', message: `geoMap: 範囲の上端と下端で東西の縮尺が ${(e * 100).toFixed(1)}% ずれる(中央の緯度 ${Math.round(lat0)} 度、南北 ${+ns.toFixed(1)} 度)。範囲を狭めるか、地図を分ける`});
    }

    // D6: the outlines and the roads, continuous, projected, clipped to the frame and ±85°, then thinned to at most 2000 points
    const clip = {x0, x1: x0 + W, y0: Math.max(y0, proj(lon0, MAX_LAT)[1]), y1: Math.min(y0 + H, proj(lon0, -MAX_LAT)[1])};
    const cut = (line: readonly (readonly number[])[]) => clipLine(nearLon0(unwrapLine(line), lon0).map(([lon, lat]) => proj(lon, lat)), clip);
    const outlinePieces = (data.outlines ?? []).map(cut), roadPieces = routes.map(rt => (rt.path ? cut(rt.path) : []));
    outlinePieces.forEach((pieces, i) => {
      if (!pieces.length) laid.notes.push({rule: 'geo-map-outline-outside', severity: 'info', message: `geoMap: outlines[${i}] は表示する範囲の外にあり、描かない。要らなければ除く`});
    });
    const all = [...outlinePieces, ...roadPieces].flat(), count = (ls: XY[][]) => ls.reduce((a, l) => a + l.length, 0), before = count(all);
    let eps = 0.5, thin = all.map(l => simplify(l, eps));
    while (count(thin) > MAX_DRAWN && eps < 4) { eps *= 2; thin = all.map(l => simplify(l, eps)); }
    if (count(thin) < before) {
      const heavy = count(thin) > MAX_DRAWN ? '。線が重い。範囲を狭めるか、粗いデータを使う' : '';
      laid.notes.push({rule: 'geo-map-simplified', severity: 'info', message: `geoMap: 輪郭の点 ${before} を ${count(thin)} に間引いた(誤差 ${eps}px まで)${heavy}`});
    }
    const nOut = outlinePieces.reduce((a, ps) => a + ps.length, 0);
    laid.outlines = thin.slice(0, nOut);
    let rest = thin.slice(nOut);
    const roads = roadPieces.map(ps => { const mine = rest.slice(0, ps.length); rest = rest.slice(ps.length); return mine; });

    // the markers at their true place (D4: never moved)
    const at = data.places.map(pl => proj(lonFrom(range.west, wrapLon(pl.lon)), pl.lat));
    const ids = new Map(data.places.flatMap((pl, i) => (pl.id === undefined ? [] : [[pl.id, i] as const])));

    // D5: the routes; a stretch two or three dotted routes share is drawn side by side, offset left of the lower-to-higher number
    const lineSquares: Rect[] = [];
    const shared = new Map<string, number[]>();
    const legs = routes.map((rt, i) => {
      if (!isDotted(rt)) return [];
      const seen = new Set<string>(), out: [number, number][] = [];
      rt.through.forEach((id, j) => {
        if (!j) return;
        const a = must(ids.get(must(rt.through[j - 1]))), b = must(ids.get(id)), lo = Math.min(a, b), hi = Math.max(a, b), key = `${lo}-${hi}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push([lo, hi]);
        shared.set(key, [...(shared.get(key) ?? []), i]);
      });
      return out;
    });
    routes.forEach((rt, i) => {
      const third = i === 2, tone = rt.tone ?? must(DEFAULT_TONES[i]);
      const route: GeoMapRoute = {label: routeLabel(data, i), tone, dotted: isDotted(rt), gap: (third ? 10 : 6) * gs, width: (isDotted(rt) || !third ? 3 : 2) * gs, lines: [], paths: must(roads[i])};
      for (const [lo, hi] of must(legs[i])) {
        const [ax, ay] = must(at[lo]), [bx, by] = must(at[hi]), d = Math.hypot(bx - ax, by - ay);
        const list = must(shared.get(`${lo}-${hi}`)), w = 3 * gs;
        // two routes: ∓(w/2 + 1), three: −(w + 2), 0, +(w + 2) (D5)
        const o = (list.indexOf(i) - (list.length - 1) / 2) * (w + 2 * gs);
        if (d - 2 * R0 < 6 * gs) continue; // the same test for every route on the stretch (D5), not by its own t
        const t = Math.sqrt(R0 * R0 - o * o);
        const ux = (bx - ax) / d, uy = (by - ay) / d, nx = uy, ny = -ux;
        route.lines.push({x1: ax + o * nx + t * ux, y1: ay + o * ny + t * uy, x2: bx + o * nx - t * ux, y2: by + o * ny - t * uy});
      }
      for (const l of route.lines) squares(lineSquares, [[l.x1, l.y1], [l.x2, l.y2]], 4 * gs);
      for (const pts of route.paths) squares(lineSquares, pts, 4 * gs);
      laid.routes.push(route);
    });

    // D7: the scale bar (bottom right) and the north mark (top right), each on a plate of the page colour
    const right = x0 + W - inset, maxPx = 0.25 * W;
    const bars = (units === 'both' ? ['km', 'mi'] as const : [units] as const).map(u => {
      const perUnit = u === 'km' ? s : s * MI, len = niceLength(maxPx / perUnit), t = scaleText(len, u);
      return {px: len * perUnit, t, tw: width(t, 400)};
    });
    const plateW = Math.max(...bars.map(b => Math.max(b.px, b.tw))) + 4 * gs, plateBottom = y0 + H - inset;
    const scalePlate = {x: right - plateW, y: plateBottom - scaleH, w: plateW, h: scaleH};
    bars.forEach((b, j) => {
      const yb = plateBottom - (bars.length - 1 - j) * (barH + 4 * gs), c = right - 2 * gs - Math.max(b.px, b.tw) / 2;
      laid.bars.push({x1: c - b.px / 2, x2: c + b.px / 2, y: yb - 0.75 * gs, tick: yb - 6 * gs});
      text(b.t, c, yb - 8 * gs - lh, 400, 'muted', 'middle');
    });
    const north = northText(lang), northW = width(north, 700) + 4 * gs, northPlate = {x: right - northW, y: y0 + inset, w: northW, h: northH};
    laid.texts.push({x: right - 2 * gs, y: y0 + inset + northH / 2 + 0.35 * N, text: north, size: N, weight: 700, anchor: 'end', tone: 'text'});
    laid.plates.push(scalePlate, northPlate);
    laid.boxes.push({label: bars.map(b => b.t).join(' / '), ...scalePlate}, {label: north, ...northPlate});

    // D4: numbers a later marker would cover are not drawn
    const nw = data.places.map((_, i) => width(String(i + 1), 700));
    laid.markers = at.map(([mx, my], i) => ({cx: mx, cy: my, r, n: i + 1, ...(data.places[i]?.tone ? {tone: data.places[i]?.tone} : {}), number: true}));
    laid.markers.forEach((m, j) => {
      // one warning per lower marker: it names the first marker over it, and whether its number is left out
      let first: {k: number; d: number; covers: boolean} | undefined;
      for (let k = j + 1; k < laid.markers.length; k++) {
        const o = must(laid.markers[k]), d = Math.hypot(o.cx - m.cx, o.cy - m.cy);
        const covers = overlaps({x: o.cx - R0, y: o.cy - R0, w: 2 * R0, h: 2 * R0}, {x: m.cx - must(nw[j]) / 2, y: m.cy - 0.8 * N, w: must(nw[j]), h: 1.5 * N}, 0);
        if (covers) m.number = false;
        if ((covers || d < 1.5 * r) && (!first || (covers && !first.covers))) first = {k, d, covers};
      }
      if (!first) return;
      const a = must(data.places[j]), b = must(data.places[first.k]);
      laid.notes.push({rule: 'geo-map-markers-overlap', severity: 'warn', message: `geoMap: ${j + 1}「${a.label}」と ${first.k + 1}「${b.label}」の印が重なる(中心の間 ${Math.round(first.d)}px${m.number ? '' : `。${j + 1} の番号は描かない`})。bounds で範囲を狭めるか、地図を分ける`});
    });

    // D4: each name in the first of eight places free of the hard obstacles (fewest outline squares when two or more are free)
    const markerSquares = at.map(([mx, my]) => ({x: mx - R0, y: my - R0, w: 2 * R0, h: 2 * R0}));
    const soft: Rect[] = [];
    for (const l of laid.outlines) squares(soft, l, 4 * gs);
    const hard: Rect[] = [...markerSquares, ...lineSquares, scalePlate, northPlate];
    const inner = {x: x0 + 4 * gs, y: y0 + 4 * gs, x1: x0 + W - 4 * gs, y1: y0 + H - 4 * gs};
    data.places.forEach((pl, i) => {
      if (data.labels === 'list') { laid.listed.push(i); return; }
      const [mx, my] = must(at[i]), w = width(pl.label, 700), h = lh;
      const free = labelSpots(mx, my, w, h, R0, g).filter(b =>
        b.x >= inner.x - 0.5 && b.y >= inner.y - 0.5 && b.x + b.w <= inner.x1 + 0.5 && b.y + b.h <= inner.y1 + 0.5 && !hard.some(o => overlaps(b, o)));
      const pick = free.length < 2 ? free[0] : free.map(b => ({b, n: soft.filter(o => overlaps(b, o)).length})).reduce((a, c) => (c.n < a.n ? c : a)).b;
      if (!pick) { laid.listed.push(i); return; }
      hard.push(pick);
      laid.boxes.push({label: pl.label, x: pick.x, y: pick.y, w: pick.w, h: pick.h});
      text(pl.label, pick.anchor === 'start' ? pick.x : pick.anchor === 'end' ? pick.x + w : pick.x + w / 2, pick.y, 700, 'text', pick.anchor);
    });

    // D7: under the map, top down: the list, the legend, the note, the source
    let y = y0 + H + 8 * gs, any = false;
    const gap = () => { if (any) y += 4 * gs; any = true; };
    if (laid.listed.length) {
      gap();
      const items = laid.listed.map(i => ({i, w: 2 * R0 + g + width(must(data.places[i]).label, 700)}));
      const colW = Math.max(...items.map(it => it.w)), cols = Math.max(1, Math.min(3, Math.floor((W + 24 * gs) / (colW + 24 * gs))));
      const rowH = Math.max(2 * R0, lh), pitch = rowH + 4 * gs;
      items.forEach((it, j) => {
        const lx = x0 + (j % cols) * (colW + 24 * gs), top = y + Math.floor(j / cols) * pitch, pl = must(data.places[it.i]);
        laid.listMarkers.push({cx: lx + R0, cy: top + rowH / 2, r, n: it.i + 1, ...(pl.tone ? {tone: pl.tone} : {}), number: true});
        laid.texts.push({x: lx + 2 * R0 + g, y: top + rowH / 2 + 0.35 * N, text: pl.label, size: N, weight: 700, anchor: 'start', tone: 'text'});
        laid.boxes.push({label: `${it.i + 1} ${pl.label}`, x: lx, y: top, w: it.w, h: rowH});
      });
      y += Math.ceil(items.length / cols) * pitch - 4 * gs;
    }
    if (legendRows.length) {
      gap();
      for (const row of legendRows) {
        let lx = x0;
        for (const it of row) {
          laid.samples.push({x1: lx + 1.5 * gs, x2: lx + sample - 1.5 * gs, y: y + lh / 2, route: it.i});
          text(routeLabel(data, it.i), lx + sample + 6 * gs, y, 400, 'text');
          laid.boxes.push({label: routeLabel(data, it.i), x: lx, y, w: it.w, h: lh});
          lx += it.w + 16 * gs;
        }
        y += lh;
      }
    }
    for (const lines of [noteLines, sourceLines]) {
      if (!lines.length) continue;
      gap();
      lines.forEach((t, j) => text(t, x0, y + j * lh, 400, 'muted'));
      laid.boxes.push({label: lines.join(''), x: x0, y, w: Math.max(...lines.map(t => width(t, 400))), h: lines.length * lh});
      y += lines.length * lh;
    }
    laid.h = (any ? y : y0 + H) - y0;
    return laid;
  };

  let laid = place(H);
  // D3 3: on a canvas, a list that pushes the band past the budget makes the map shorter by the overflow; a shorter map can send
  // more names to the list, so again, at most four times (what still overflows is core's slide-canvas-overflow)
  for (let h = H, n = 0; env.canvas && laid.listed.length && n < 4 && h > floor && laid.h - footerBase > budget + 0.5; n++) {
    h = Math.max(floor, h - (laid.h - footerBase - budget));
    laid = place(h);
  }
  if (laid.listed.length && data.labels !== 'list') {
    const names = laid.listed.map(i => `${i + 1} ${must(data.places[i]).label}`).join('、');
    laid.notes.push({rule: 'geo-map-listed', severity: 'info', message: `geoMap: ${laid.listed.length} か所の名前を図の下の一覧に送った(${names})。範囲を広げるか labels: 'list' にする`});
  }
  if (dotted && !legendOn) laid.notes.push({rule: 'geo-map-unexplained', severity: 'warn', message: 'geoMap: 点線(立ち寄る順で、道の形ではない)の説明が図に無い。legend を消さないか、本文で説明して accept する'});
  if ((data.outlines?.length || solid) && !data.source) laid.notes.push({rule: 'geo-map-no-source', severity: 'info', message: 'geoMap: 輪郭・道の座標の出典が無い。OpenStreetMap 由来なら source に書く(表示が要る)'});
  return {laid, h: laid.h, texts: laid.texts};
}
