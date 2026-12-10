// node spikes/sketch/board.ts <outdir>: figures of the hand-drawn kinds, written as spec parts that exist today, and the same links with the
// two routes that connect() has and the board's links do not ('loop-under', 'loop-side'). The spec does not take them, so they are set on the band.
import {mkdirSync, writeFileSync} from 'node:fs';
import {specToDiagram} from '../../lib/spec.ts';
import {judge} from './lib.ts';

const out = process.argv[2] ?? 'out';
mkdirSync(out, {recursive: true});
const retry = {type: 'board', areas: ['send send', 'ask ask', 'one two', 'end end'], cols: [1, 1], rowGap: 40, nodes: [
  {id: 'send', title: '荷物を出す'}, {id: 'ask', title: '受け取れた？', body: '最大 3 日待つ', tone: 'accent'},
  {id: 'one', title: '電話で確かめる', body: '初回なら'}, {id: 'two', title: '営業所に聞く', body: '2 回目からは'}, {id: 'end', title: '再配達を頼む', tone: 'accent'}],
links: [{from: 'send', to: 'ask'}, {from: 'ask', to: 'send', label: '次へ', fromSide: 'right', toSide: 'right', route: 'elbow'}, {from: 'ask', to: 'one', label: 'いいえ'}, {from: 'ask', to: 'two'}, {from: 'one', to: 'end'}, {from: 'two', to: 'end'}]};
const visits = {type: 'board', areas: ['a b c'], gap: 72, nodes: [{id: 'a', title: '店 A', body: '会員', tone: 'accent'}, {id: 'b', title: '店 B', body: '非会員'}, {id: 'c', title: '店 A', body: '会員', tone: 'accent'}],
  links: [{from: 'a', to: 'b', label: '移動'}, {from: 'b', to: 'c', label: '戻る'}, {from: 'a', to: 'c', label: '覚えていた区分を使う', fromSide: 'bottom', toSide: 'bottom', route: 'elbow'}]};
const overlap = (label?: string) => ({type: 'timeline', from: 0, to: 300, unit: '分', step: 100, lanes: ['受付', '来客'], spans: [{from: 50, to: 200, lane: '受付', tone: 'accent', ...(label ? {label} : {})}], events: [{at: 80, label: '1 組目', lane: '来客'}, {at: 150, label: '2 組目', lane: '来客'}]});
const html: string[] = [];
async function show(name: string, part: unknown, width = 440, route?: {from: string; to: string; route: string}) {
  const d = specToDiagram({version: 1, title: name, width, parts: [part]});
  if (route) {
    const c = (d.bands as unknown as Record<string, unknown>[]).find(b => b['type'] === 'connect' && String(b['from']).startsWith(`${route.from}:`) && String(b['to']).startsWith(`${route.to}:`));
    if (!c) throw new Error('no such link');
    c['route'] = route.route;
    if (route.route !== 'elbow') { c['dip'] ??= 24; delete c['bend']; delete c['bendOffset']; }
  }
  try {
    const r = await judge(d);
    console.log(`${name} @${width}: ${r.errors.length ? 'NG' : 'ok'}`, r.errors.map(e => e.slice(0, 230)), 'warnings:', r.warnings.join(' '));
    html.push(`<div>${name} @${width}<br>${r.svg}</div>`);
  } catch (e) { console.log(`${name} @${width}: THROW ${(e as Error).message.slice(0, 250)}`); }
}
for (const w of [440, 720]) {
  await show('retry, elbow (today)', retry, w);
  await show('retry, loop-side', retry, w, {from: 'ask', to: 'send', route: 'loop-side'});
  await show('visits, elbow (today)', visits, w);
  await show('visits, loop-under', visits, w, {from: 'a', to: 'c', route: 'loop-under'});
}
const inset = {...retry, areas: ['send send .', 'ask ask .', 'one two .', 'end end .'], cols: [4, 4, 1]};
await show('retry, loop-side, an empty column at the right', inset, 440, {from: 'ask', to: 'send', route: 'loop-side'});
const short = {...visits, gap: 40, links: visits.links.map(l => l.from === 'a' && l.to === 'b' ? {from: 'a', to: 'b'} : l)};
await show('visits, loop-under, narrower gap, one label less', short, 440, {from: 'a', to: 'c', route: 'loop-under'});
await show('timeline, no span label', overlap());
await show('timeline, span label', overlap('準備中'));
writeFileSync(`${out}/board.html`, `<meta charset="utf-8"><style>body{font:13px sans-serif;display:grid;grid-template-columns:repeat(4,440px);gap:10px}svg{width:430px;height:auto;border:1px solid #ddd}</style>${html.join('')}`);
process.exit(0);
