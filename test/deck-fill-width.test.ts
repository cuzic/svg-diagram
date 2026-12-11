// ADR 0106: a deck's fit 'fill' searches the layout width of a .ts figure that gives none (D1), as it does a spec's, and past 940 it
// bisects between a width held back by its height and one held back by its width (D2).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {renderDeckFigure, drawColumnFigure} from '../lib/deck-render-figure.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {fillSearch, type Drawn} from '../lib/deck-layout.ts';
import {diagram} from '../lib/dsl.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
installResolveHook();
configureMeasure(cfg);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-fill-width-'));
test.after(() => fs.rmSync(dir, {recursive: true, force: true}));

const cell = (r: number, c: number) => ['項目の説明が入ります', 'ここには少し長めの説明の文が入り、折り返します', '短い文', 'もう少し長い説明の文がここに入って、二行か三行に折り返します'][(r + c) % 4];
const tableSource = (opts: string) => `import {diagram, table} from 'svg-diagram';
export default () => diagram({theme: 'blue', title: '仮の表'${opts}}).add(table(
  [{label: '列 A'}, {label: '列 B', flex: 2}, {label: '列 C', flex: 2}, {label: '列 D', flex: 2}, {label: '列 E', flex: 2}],
  ${JSON.stringify(Array.from({length: 6}, (_, r) => Array.from({length: 5}, (_, c) => cell(r, c))))},
));
`;
const file = (name: string, text: string) => { const f = path.join(dir, name); fs.writeFileSync(f, text); return f; };
// a slide's room for its figure under a title and two callouts: wide and low, so a 940 table is held back by its height
const box = {w: 1168, h: 430}, cap = 1.5;
const scale = (lo: {width: number; canvasHeight: number}) => Math.min(box.w / Math.max(96, lo.width), box.h / Math.max(96, lo.canvasHeight), cap);

test('D1: diagram() marks a figure whose author chose its layout width', () => {
  assert.equal(diagram({theme: 'blue'}).widthSet, undefined);
  assert.equal(diagram({theme: 'blue', width: 1100}).widthSet, true);
  assert.equal(diagram({theme: 'blue', width: 'fit'}).widthSet, true);
  assert.equal(diagram({theme: 'blue', canvas: 'slide'}).widthSet, true);
  assert.equal(diagram({day: 1, fill: true, slide: {page: 'slides.md', heading: '仮'}}).widthSet, true);
  assert.equal(diagram({day: 1, slide: {page: 'slides.md', heading: '仮'}}).widthSet, true);
});

test('D1/D2: a .ts table with no width is laid out at the width that draws it largest; one with a width keeps it', async () => {
  const free = file('free.ts', tableSource(''));
  const found = await renderDeckFigure(0, undefined, free, cfg, {fill: {box, cap}});
  assert.ok(found.ok);
  const asIs = await renderDeckFigure(0, undefined, file('fixed.ts', tableSource(', width: 940')), cfg, {fill: {box, cap}});
  assert.ok(asIs.ok);
  assert.equal(asIs.result.laidOut.width, 940, 'an author\'s width is kept');
  const k = scale(found.result.laidOut);
  assert.ok(k > scale(asIs.result.laidOut) * 1.05, `searched ${k} vs as written ${scale(asIs.result.laidOut)}`);
  // the widths past 940, every 20 px: the one found is within 2 % of the best of them
  const loaded = new Map();
  let best = 0;
  for (let w = 940; w <= box.w; w += 20) {
    const r = await renderDeckFigure(0, undefined, free, cfg, {sourceWidth: w, loaded});
    if (r.ok) best = Math.max(best, scale(r.result.laidOut));
  }
  assert.ok(k >= best * 0.98, `found ${k}, best of the sweep ${best}`);
});

test('D1: a column\'s .ts figure is laid out at the width asked when it gives none, and refuses one when it does', async () => {
  const free = await drawColumnFigure(0, 0, undefined, file('col-free.ts', tableSource('')), cfg, 640, () => null);
  assert.ok(free.ok);
  assert.ok(free.value.laidOut.width <= 640);
  const fixed = await drawColumnFigure(0, 0, undefined, file('col-fixed.ts', tableSource(', width: 940')), cfg, 640, () => null);
  assert.equal(fixed.ok, false);
});

test('D2: past 940 the widths between a wide one held back by its height and one held back by its width are bisected; a width with a new check is passed over, not the end', async () => {
  // a figure whose height falls as it widens: h = c / width, filling both sides of the box 1168 x 430 at about 1110
  const c = 1110 * 1110 * box.h / box.w, tried: number[] = [];
  const draw = async (width: number | null): Promise<Drawn<number>> => {
    const w = width ?? 940;
    tried.push(w);
    return {ok: true, w, h: c / w, value: w, flags: w === 1112 ? ['text-mid-word-break'] : []};
  };
  const r = await fillSearch(box, cap, draw);
  assert.ok(r.ok);
  assert.ok(tried.length <= 1 + 2 + 4, `${tried.length} drawings`);
  assert.ok(tried.includes(1112) && tried.some(w => w > 1112 && w < 1168), `the search went on past the width with a new check: ${tried}`);
  assert.ok(r.width !== 1112 && Math.abs((r.width ?? 940) - 1110) / 1110 < 0.015, `chose ${r.width}`);
});

test('D2: a wide width passed over (a new check) is not a bracket end; the widths below the first wide one are not tried', async () => {
  const tried: number[] = [];
  const draw = async (width: number | null): Promise<Drawn<number>> => {
    const w = width ?? 940;
    tried.push(w);
    return {ok: true, w, h: w < 1000 ? 500 : 76, value: w, flags: w === 1056 ? ['text-mid-word-break'] : []};
  };
  const r = await fillSearch(box, cap, draw);
  assert.deepEqual(tried, [940, 1056, 1168]);
  assert.ok(r.ok && r.width === 1168);
});

test('D2: the 1 % rule is against the figure as it is, so a later wide width a little larger than the first is still taken', async () => {
  // scale 1.000 at 940, 1.006 at 1056, 1.014 between (all held back by their height), the room's width held back by its width
  const k = (w: number) => w === 940 ? 1 : w === 1056 ? 1.006 : w < 1150 ? 1.014 : 1;
  const draw = async (width: number | null): Promise<Drawn<number>> => {
    const w = width ?? 940;
    return w >= 1150 ? {ok: true, w: box.w, h: box.h / 2, value: w, flags: []} : {ok: true, w, h: box.h / k(w), value: w, flags: []};
  };
  const r = await fillSearch(box, cap, draw);
  assert.ok(r.ok && r.width !== null && r.width > 1056 && r.width < 1150, `chose ${r.ok ? r.width : r}`);
});

/** The figure's layout width and its scale on the slide, as renderDeck draws it. */
const onSlide = (svg: string) => {
  const m = /<svg viewBox="0 0 ([\d.]+) ([\d.]+)" x="[\d.]+" y="[\d.]+" width="([\d.]+)"/.exec(svg);
  assert.ok(m, 'the figure is placed');
  return {w: Number(m[1]), k: Number(m[3]) / Number(m[1])};
};
const deck = (slides: unknown[]) => { const f = path.join(dir, 'deck.json'); fs.writeFileSync(f, JSON.stringify({slides})); const r = loadDeck(f); assert.ok(r.ok); return r.loaded; };

test('D1: renderDeck lays a .ts figure with no width out for its room, on two slides with different rooms; one with a width, and fit "width", keep it', async () => {
  file('deck-free.ts', tableSource(''));
  file('deck-fixed.ts', tableSource(', width: 940'));
  const callouts = [{label: '要点', text: '仮の要点の文がここに入ります。'}, {label: '注意', text: '仮の注意の文がここに入ります。'}];
  const out = await renderDeck(deck([
    {title: '表', figure: 'deck-free.ts', callouts},
    {title: '表', figure: 'deck-free.ts'},
    {title: '表', figure: 'deck-fixed.ts', callouts},
    {title: '表', figure: 'deck-free.ts', callouts, fit: 'width'},
  ]), cfg);
  assert.deepEqual(out.errors, []);
  const [crowded, tall, fixed, width] = out.slides.map(x => onSlide(x?.svg ?? ''));
  assert.ok(crowded && tall && fixed && width);
  assert.ok(crowded.w > 940 && crowded.k > fixed.k * 1.05, `searched ${JSON.stringify(crowded)} vs written ${JSON.stringify(fixed)}`);
  assert.equal(fixed.w, 940);
  assert.equal(width.w, 940, 'fit "width" is unchanged');
  assert.ok(tall.k >= crowded.k, 'the slide with more room draws it at least as large');
});

test('D1: a .ts figure that cannot be read still says why', async () => {
  const broken = file('broken.ts', "export default () => { throw new Error('仮の失敗'); };\n");
  const r = await renderDeckFigure(0, undefined, broken, cfg, {fill: {box, cap}});
  assert.equal(r.ok, false);
  assert.match(r.ok ? '' : r.errors.join('\n'), /仮の失敗/);
});
