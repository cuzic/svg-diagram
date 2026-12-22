// geoMap() (ADR 0126 D1, D8): the input of a simple map, checked. The checks return {path, message} so that the DSL throws them and the
// spec part (D12) lists them at its own place in the spec. Every check depends on the input only (not on the width or the canvas).
import {clipLine, lonFrom, lonSpan, MAX_LAT, nearLon0, requiredRange, unwrapLine, wrapLon} from '../geo.ts';
import type {Declares, HandleOf} from '../strict.ts';
import type {GeoBounds, GeoMapBand, GeoMapOpts} from '../types/geo-map.ts';
import {withHandle} from './shared.ts';
export type {GeoBounds, GeoMapBand, GeoMapOpts, GeoPlace, GeoPoint, GeoRoute, GeoRouteTone} from '../types/geo-map.ts';

export interface GeoMapIssue {path: string; message: string}

const PLACE_TONES: readonly unknown[] = ['accent', 'muted', 'danger'];
const ROUTE_TONES: readonly unknown[] = ['text', 'accent', 'muted', 'danger', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'];
const MAX_POINTS = 20000, MAX_LINE = 5000, MAX_OUTLINES = 200;
const len = (s: string): number => [...s].length;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const show = (v: unknown): string => (typeof v === 'string' ? `'${v}'` : String(v));
const polar = (lat: number): string => `緯度 ${lat} は極に近すぎて、この地図では描けない(±${MAX_LAT} 度まで)`;
/** The width of a longitude span written west to east (west > east crosses the date line, as a GeoJSON bbox does). */
const spanOf = (west: number, east: number): number => (east < west ? east + 360 : east) - west;

/** Every problem of a geoMap() input, with the place in the input it is at (`places[1].lat`, `outlines[0][3]`). */
export function geoMapIssues(input: {[K in 'places' | 'routes' | 'outlines' | 'bounds' | 'height' | 'units' | 'labels' | 'legend' | 'lang' | 'source']?: unknown}): GeoMapIssue[] {
  const out: GeoMapIssue[] = [];
  const add = (path: string, message: string) => out.push({path, message});
  const text = (path: string, v: unknown, max: number, required = false) => {
    if (v === undefined && !required) return;
    if (typeof v !== 'string' || v.trim() === '') add(path, required ? '文字で書く(空にしない)' : '文字で書く(空にしない。要らなければ消す)');
    else if (len(v) > max) add(path, `${max} 字まで(${len(v)} 字ある)`);
  };
  const oneOf = (path: string, v: unknown, list: readonly unknown[]) => { if (v !== undefined && !list.includes(v)) add(path, `${path.replace(/.*\./, '')} は ${list.join('・')} のどれか`); };
  const {height, units, labels, legend, lang, source, bounds} = input;
  if (height !== undefined && !(num(height) && height >= 120 && height <= 2000)) add('height', 'height は 120〜2000 の数で書く(地図の枠の高さ、px)');
  oneOf('units', units, ['km', 'mi', 'both']);
  oneOf('labels', labels, ['auto', 'list']);
  if (legend !== undefined && typeof legend !== 'boolean') add('legend', 'legend は true か false');
  oneOf('lang', lang, ['ja', 'en']);
  text('source', source, 80);

  // a point of an outline or a road: [lon, lat] or [lon, lat, height]
  let points = 0;
  const line = (path: string, v: unknown, road: boolean): boolean => {
    if (!Array.isArray(v) || v.length < 2) { add(path, Array.isArray(v) ? '線には 2 点以上が要る' : '線は [経度, 緯度] の点の配列で書く'); return false; }
    if (v.length > MAX_LINE) { add(path, `1 本の線は ${MAX_LINE} 点まで(${v.length} 点ある)`); return false; }
    points += v.length;
    const before = out.length;
    v.forEach((p: unknown, j) => {
      const at = `${path}[${j}]`;
      if (!Array.isArray(p) || p.length < 2 || p.length > 3 || !p.every(num)) { add(at, '点は [経度, 緯度] の 2 つ(高さを足すなら 3 つ)の数で書く'); return; }
      const [lon, lat] = p as number[] as [number, number];
      if (lon < -180 || lon > 180) add(at, `[${lon}, ${lat}] の 1 つ目(経度)${lon} が範囲の外。点は [経度, 緯度] の順で書く`);
      else if (lat < -90 || lat > 90) add(at, `[${lon}, ${lat}] の 2 つ目(緯度)${lat} が範囲の外。点は [経度, 緯度] の順で書く`);
      else if (road && Math.abs(lat) > MAX_LAT) add(at, polar(lat));
    });
    return out.length === before;
  };

  // places
  const places = input.places;
  if (!Array.isArray(places) || places.length < 1 || places.length > 30) {
    add('places', `places は 1〜30 か所(${Array.isArray(places) ? `${places.length} か所ある` : '地点の配列で書く'})`);
    return out;
  }
  const ids = new Map<string, number>();
  places.forEach((p: {[K in 'id' | 'lat' | 'lon' | 'label' | 'tone']?: unknown} | undefined, i) => {
    const at = `places[${i}]`;
    if (!p || typeof p !== 'object') { add(at, '地点は {lat, lon, label} で書く'); return; }
    text(`${at}.label`, p.label, 20, true);
    oneOf(`${at}.tone`, p.tone, PLACE_TONES);
    if (p.id !== undefined) {
      if (typeof p.id !== 'string' || p.id === '') add(`${at}.id`, 'id は文字で書く');
      else if (ids.has(p.id)) add(`${at}.id`, `id '${p.id}' が places[${ids.get(p.id)}] と places[${i}] にある。別の id にする`);
      else ids.set(p.id, i);
    }
    const {lat, lon} = p;
    if (!num(lat)) add(`${at}.lat`, `${show(lat)} は緯度ではない。数で書く`);
    else if (lat < -90 || lat > 90) add(`${at}.lat`, `${lat} は緯度の範囲(−90〜90)の外${num(lon) && lon >= -90 && lon <= 90 ? '。lat と lon を取り違えていないか確かめる' : ''}`);
    else if (Math.abs(lat) > MAX_LAT) add(`${at}.lat`, polar(lat));
    if (!num(lon)) add(`${at}.lon`, `${show(lon)} は経度ではない。数で書く`);
    else if (lon < -180 || lon > 180) add(`${at}.lon`, `${lon} は経度の範囲(−180〜180)の外`);
  });

  // routes
  const routes = input.routes;
  const paths: number[][][] = [];
  if (routes !== undefined) {
    if (!Array.isArray(routes) || routes.length > 3) add('routes', `routes は 0〜3 本(${Array.isArray(routes) ? `${routes.length} 本ある` : '経路の配列で書く'})`);
    else routes.forEach((r: {[K in 'through' | 'path' | 'label' | 'tone']?: unknown} | undefined, i) => {
      const at = `routes[${i}]`;
      if (!r || typeof r !== 'object') { add(at, '経路は {through, label} で書く'); return; }
      text(`${at}.label`, r.label, 20);
      oneOf(`${at}.tone`, r.tone, ROUTE_TONES);
      const through = r.through;
      if (!Array.isArray(through) || through.length < 2) add(`${at}.through`, 'through には地点を 2 つ以上書く');
      else through.forEach((id: unknown, j) => {
        if (typeof id !== 'string' || !ids.has(id)) add(`${at}.through[${j}]`, `${show(id)} は places の id に無い`);
        else if (j > 0 && through[j - 1] === id) add(`${at}.through[${j}]`, `'${id}' が続けて 2 回ある。1 つにする`);
      });
      if (r.path !== undefined && line(`${at}.path`, r.path, true)) paths.push(r.path as number[][]);
    });
  }

  // outlines
  const outlines = input.outlines;
  const lines: number[][][] = [];
  if (outlines !== undefined) {
    if (!Array.isArray(outlines) || outlines.length > MAX_OUTLINES) add('outlines', `outlines は ${MAX_OUTLINES} 本まで(${Array.isArray(outlines) ? `${outlines.length} 本ある` : '線の配列で書く'})`);
    else outlines.forEach((l: unknown, i) => { if (line(`outlines[${i}]`, l, false)) lines.push(l as number[][]); });
  }
  if (points > MAX_POINTS) add('outlines', `輪郭と道の点が ${points}。${MAX_POINTS} までにする(粗いデータを使うか、範囲の外の線を除く)`);

  // bounds
  let box: GeoBounds | undefined;
  if (bounds !== undefined) {
    const b = bounds as Record<string, unknown>;
    const keys = ['west', 'south', 'east', 'north'] as const;
    if (!b || typeof b !== 'object' || !keys.every(k => num(b[k]))) add('bounds', 'bounds は {west, south, east, north} の 4 つの数(度)で書く');
    else {
      const {west, south, east, north} = b as unknown as GeoBounds, before = out.length;
      for (const k of ['west', 'east'] as const) if (b[k] as number < -180 || b[k] as number > 180) add(`bounds.${k}`, `${b[k]} は経度の範囲(−180〜180)の外`);
      for (const k of ['south', 'north'] as const) {
        const v = b[k] as number;
        if (v < -90 || v > 90) add(`bounds.${k}`, `${v} は緯度の範囲(−90〜90)の外`);
        else if (Math.abs(v) > MAX_LAT) add(`bounds.${k}`, polar(v));
      }
      if (south >= north) add('bounds', `bounds の south ${south} が north ${north} 以上。2 つを入れ替える`);
      if (west === east) add('bounds', `bounds の west と east が同じ ${west}。東西に幅を持たせる`);
      else if (spanOf(west, east) > 180) {
        const swap = spanOf(east, west) < 180 ? '。west と east を取り違えていないか確かめる(日付変更線をまたぐときだけ west > east)' : '';
        add('bounds', `bounds が経度 ${Math.round(spanOf(west, east))} 度に広がる。簡易地図は狭い範囲向け。地図を分ける${swap}`);
      }
      if (out.length === before) box = {west, south, east, north};
    }
  }
  if (out.length) return out;

  // what depends on the range (still the input only)
  const ps = places as {lat: number; lon: number; label: string}[];
  if (box) {
    const {west, south, north} = box, east = box.east < west ? box.east + 360 : box.east;
    ps.forEach((p, i) => {
      const lon = lonFrom(west, wrapLon(p.lon));
      if (p.lat < south || p.lat > north || lon > east) add(`places[${i}]`, `「${p.label}」(${p.lat}, ${p.lon})が bounds の外。bounds を広げるか、地点を外す`);
    });
  } else {
    const {west, east} = lonSpan([...ps.map(p => p.lon), ...paths.flatMap(l => unwrapLine(l).map(q => q[0]))]);
    if (east - west > 180) add('places', `地点が経度 ${Math.round(east - west)} 度に広がる。簡易地図は狭い範囲向け。地図を分ける`);
  }
  if (out.length) return out;
  const range = requiredRange(ps, paths, box);
  // judged by the segments, as the layout clips them (D6): a line that crosses the range with every point outside it is not swapped
  const frame = {x0: range.west, x1: range.east, y0: range.south, y1: range.north};
  const crosses = (l: readonly (readonly number[])[]) => clipLine(nearLon0(unwrapLine(l), range.lon0), frame).length > 0;
  // the whole data swapped, not one far line of a bundle of coastlines: an error only when no outline as written crosses the range
  if (lines.some(crosses)) return out;
  lines.forEach((l, i) => {
    if (!l.every(q => Math.abs(q[0] as number) <= 90)) return;
    if (crosses(l.map(([lon, lat]) => [lat as number, lon as number]))) add(`outlines[${i}]`, 'この線は地図の範囲に入らないが、2 つの数を入れ替えると入る。点は [経度, 緯度] の順で書く');
  });
  return out;
}

/**
 * A simple map from latitudes and longitudes (ADR 0126): numbered markers with their names beside them (or in a list under the map
 * when there is no room), the order of visits as dotted lines (or a road's shape as a solid line), outlines the author passes, a
 * distance scale and a north mark. North is up; the scale is true north–south everywhere and east–west at the middle latitude.
 *   geoMap({places: [{id: 'a', lat: 35.10, lon: 138.20, label: '駅前'}, {id: 'b', lat: 35.32, lon: 138.31, label: '展望台'}], routes: [{through: ['a', 'b']}]})
 */
export function geoMap<const Id extends string = never>(opts: GeoMapOpts & {id?: Id}): GeoMapBand & Declares<Id> & HandleOf<Id>;
export function geoMap(opts: GeoMapOpts): GeoMapBand {
  const issue = geoMapIssues(opts)[0];
  if (issue) throw new Error(`geoMap(): ${issue.path}: ${issue.message}`);
  const {id, places, routes, outlines, bounds, ...rest} = opts;
  const band: GeoMapBand = {type: 'geoMap', ...rest, places: places.map(p => ({...p})),
    ...(routes === undefined ? {} : {routes: routes.map(r => ({...r, through: [...r.through], ...(r.path ? {path: r.path.map(q => [...q] as const)} : {})}))}),
    ...(outlines === undefined ? {} : {outlines: outlines.map(l => l.map(q => [...q] as const))}),
    ...(bounds === undefined ? {} : {bounds: {...bounds}}), ...(id === undefined ? {} : {id})};
  return withHandle(band, id);
}
