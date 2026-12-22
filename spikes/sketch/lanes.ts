// node spikes/sketch/lanes.ts: several loops on one board, each with its own depth (32 + 28 x lane, the shorter span nearer the boxes), as steps({loopBack}) does.
// The spec does not take the routes, so they are set on the bands. Prints what today's checks say with one depth for all, and with lanes.
import {specToDiagram} from '../../lib/spec.ts';
import {judge} from './lib.ts';

type Link = {from: string; to: string; label?: string};
const ids = 'abcd';
const at = (id: string) => ids.indexOf(id);
const span = (l: Link) => [Math.min(at(l.from), at(l.to)), Math.max(at(l.from), at(l.to))] as const;
const lanesOf = (links: Link[]) => {
  const lane = new Map<Link, number>();
  for (const l of links.toSorted((x, y) => (span(x)[1] - span(x)[0]) - (span(y)[1] - span(y)[0]))) {
    const [lo, hi] = span(l), within = [...lane].filter(([m]) => span(m)[0] < hi && lo < span(m)[1]);
    lane.set(l, within.length ? Math.max(...within.map(([, n]) => n)) + 1 : 0);
  }
  return lane;
};
async function show(name: string, under: boolean, links: Link[], lanes: boolean, width = 720) {
  const areas = under ? ['a b c d'] : [...ids].map(i => `${i} . .`);
  const side = under ? 'bottom' : 'right', route = under ? 'loop-under' : 'loop-side';
  const d = specToDiagram({version: 1, title: name, width, parts: [{type: 'board', areas, gap: 40, rowGap: 40, nodes: [...ids].map(id => ({id, title: id.toUpperCase()})), links: links.map(l => ({...l, fromSide: side, toSide: side, route: 'elbow'}))}]} as never);
  const lane = lanesOf(links);
  (d.bands as unknown as Record<string, unknown>[]).filter(b => b['type'] === 'connect').forEach((b, i) => { b['route'] = route; b['dip'] = 32 + (lanes ? 28 * (lane.get(links[i] as Link) as number) : 0); delete b['bend']; delete b['bendOffset']; });
  try {
    const r = await judge(d);
    console.log(`${name} ${route} ${lanes ? 'lanes' : 'one depth'}: ${r.errors.length ? 'NG' : 'ok'}`, r.errors.map(e => e.slice(0, 160)), 'warnings:', r.warnings.map(w => w.slice(0, 90)).join(' | '), 'height', /viewBox="[\d.]+ [\d.]+ [\d.]+ ([\d.]+)"/.exec(r.svg)?.[1]);
  } catch (e) { console.log(`${name} ${route}: THROW ${(e as Error).message.slice(0, 200)}`); }
}
const cases: [string, Link[]][] = [
  ['one', [{from: 'd', to: 'a', label: 'OK'}]],
  ['nested', [{from: 'a', to: 'd', label: 'outer'}, {from: 'b', to: 'c', label: 'inner'}]],
  ['same target', [{from: 'a', to: 'd'}, {from: 'b', to: 'd'}]],
  ['one leaves where the other arrives', [{from: 'a', to: 'c'}, {from: 'c', to: 'b'}]],
  ['chained', [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}]],
  ['partly overlapping', [{from: 'a', to: 'c'}, {from: 'b', to: 'd'}]],
  ['apart', [{from: 'a', to: 'b'}, {from: 'c', to: 'd'}]]];
for (const under of [true, false]) for (const [name, links] of cases) for (const lanes of [false, true]) await show(name, under, links, lanes);
process.exit(0);
