// The geometry of geoMap() (ADR 0126 D2, D3, D6, D7): the projection (equirectangular with the cosine of the middle latitude), the
// continuous longitudes across the date line, the range that must be shown, clipping a line to the frame (Liang–Barsky) and thinning
// it (Douglas–Peucker), and the length of the scale bar. Pure: no I/O, no data shipped.

/** The mean radius of the Earth (km). */
export const EARTH_R = 6371.0088;
const RAD = Math.PI / 180;
/** km per degree of latitude (and of longitude on the equator). */
export const KM_PER_DEG = EARTH_R * RAD;
/** The highest latitude the map draws (D2). */
export const MAX_LAT = 85;

export type XY = [number, number];

/** A longitude in [-180, 180). */
export const wrapLon = (l: number): number => ((l + 180) % 360 + 360) % 360 - 180;

/** A line's longitudes made continuous: each point is moved by a multiple of 360 to be nearest the point before it (D2 1). */
export function unwrapLine(line: readonly (readonly number[])[]): XY[] {
  const out: XY[] = [];
  let prev: number | undefined;
  for (const p of line) {
    let lon = p[0] as number;
    if (prev !== undefined) lon += 360 * Math.round((prev - lon) / 360);
    out.push([lon, p[1] as number]);
    prev = lon;
  }
  return out;
}

/** The shortest longitude span holding every longitude: the circle less its widest gap (D2 2). `east` may pass 180 (179.5 → 180.2). */
export function lonSpan(lons: readonly number[]): {west: number; east: number} {
  const s = [...new Set(lons.map(wrapLon))].sort((a, b) => a - b);
  const first = s[0] as number, last = s[s.length - 1] as number;
  // the gap over the date line first: on a tie the span that does not cross it wins
  let gap = first + 360 - last, west = first, east = last;
  for (let i = 0; i + 1 < s.length; i++) {
    const g = (s[i + 1] as number) - (s[i] as number);
    if (g > gap) { gap = g; west = s[i + 1] as number; east = (s[i] as number) + 360; }
  }
  return {west, east};
}

/** A longitude moved into the span that starts at `west` (a longitude west of it is taken 360 further east). */
export const lonFrom = (west: number, lon: number): number => (lon < west ? lon + 360 : lon);

export interface GeoRange {west: number; east: number; south: number; north: number}

/** The range that must be shown (D3 1): `bounds`, or the places and the road points; at least 2 km each way around its middle. */
export function requiredRange(places: readonly {lat: number; lon: number}[], paths: readonly (readonly (readonly number[])[])[], bounds?: GeoRange): GeoRange & {lat0: number; lon0: number} {
  let r: GeoRange;
  if (bounds) {
    r = {west: bounds.west, east: bounds.east < bounds.west ? bounds.east + 360 : bounds.east, south: bounds.south, north: bounds.north};
  } else {
    const pts = [...places.map(p => [p.lon, p.lat] as XY), ...paths.flatMap(unwrapLine)];
    const {west, east} = lonSpan(pts.map(p => p[0]));
    const lats = pts.map(p => p[1]);
    r = {west, east, south: Math.min(...lats), north: Math.max(...lats)};
  }
  const lat0 = (r.south + r.north) / 2, cos0 = Math.cos(lat0 * RAD);
  const halfLat = 1 / KM_PER_DEG, halfLon = 1 / (KM_PER_DEG * cos0);
  if ((r.north - r.south) * KM_PER_DEG < 2) r = {...r, south: lat0 - halfLat, north: lat0 + halfLat};
  const mid = (r.west + r.east) / 2;
  if ((r.east - r.west) * KM_PER_DEG * cos0 < 2) r = {...r, west: mid - halfLon, east: mid + halfLon};
  return {...r, lat0, lon0: (r.west + r.east) / 2};
}

/** A continuous line moved by the multiple of 360 that brings the middle of its longitude span nearest lon0 (D2 5). */
export function nearLon0(line: readonly XY[], lon0: number): XY[] {
  const lons = line.map(p => p[0]), mid = (Math.min(...lons) + Math.max(...lons)) / 2;
  const k = 360 * Math.round((lon0 - mid) / 360);
  return line.map(([x, y]) => [x + k, y]);
}

/** How far the east–west scale drifts at the top and bottom of the shown latitudes (D2): max |cos φ / cos φ₀ − 1|, within ±85°. */
export function distortion(lat0: number, south: number, north: number): number {
  const c0 = Math.cos(lat0 * RAD), at = (lat: number) => Math.abs(Math.cos(Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * RAD) / c0 - 1);
  return Math.max(at(south), at(north));
}

/** A polyline clipped to a rectangle, one segment at a time (Liang–Barsky): a line that leaves and comes back is split (D6). */
export function clipLine(line: readonly XY[], box: {x0: number; y0: number; x1: number; y1: number}): XY[][] {
  const out: XY[][] = [];
  let cur: XY[] = [];
  const close = () => { if (cur.length > 1) out.push(cur); cur = []; };
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i] as XY, [bx, by] = line[i + 1] as XY;
    const dx = bx - ax, dy = by - ay;
    let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax - box.x0], [dx, box.x1 - ax], [-dy, ay - box.y0], [dy, box.y1 - ay]] as const) {
      if (p === 0) { if (q < 0) ok = false; continue; }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (!ok || t0 > t1) { close(); continue; }
    const a: XY = [ax + t0 * dx, ay + t0 * dy], b: XY = [ax + t1 * dx, ay + t1 * dy];
    const last = cur[cur.length - 1];
    if (!last || t0 > 0 || last[0] !== a[0] || last[1] !== a[1]) { close(); cur.push(a); }
    cur.push(b);
    if (t1 < 1) close();
  }
  close();
  return out;
}

/** Douglas–Peucker with tolerance eps (px), without recursion (a path has up to 5000 points). */
function dp(line: readonly XY[], eps: number): XY[] {
  if (line.length < 3) return [...line];
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop() as [number, number];
    const [ax, ay] = line[a] as XY, [bx, by] = line[b] as XY, len = Math.hypot(bx - ax, by - ay);
    let far = -1, best = eps;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = line[i] as XY;
      const d = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (d > best) { best = d; far = i; }
    }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return line.filter((_, i) => keep[i]);
}

/** A line thinned to eps px. A closed line is split at the point farthest from its start and each half thinned (D6). */
export function simplify(line: readonly XY[], eps: number): XY[] {
  const first = line[0] as XY, last = line[line.length - 1] as XY;
  if (line.length > 3 && first[0] === last[0] && first[1] === last[1]) {
    let far = 1, best = -1;
    line.forEach(([x, y], i) => { const d = Math.hypot(x - first[0], y - first[1]); if (d > best) { best = d; far = i; } });
    return [...dp(line.slice(0, far + 1), eps), ...dp(line.slice(far), eps).slice(1)];
  }
  return dp(line, eps);
}

/** The longest 1, 2 or 5 × 10ⁿ not over `max` (in the unit of max). */
export function niceLength(max: number): number {
  const p = 10 ** Math.floor(Math.log10(max));
  return [5, 2, 1].map(m => m * p).find(v => v <= max * (1 + 1e-9)) ?? p;
}
