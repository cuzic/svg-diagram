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

test('D2: past 940 the widths between a height-bound and a width-bound one are bisected; a width with a new check is passed over, not the end', async () => {
  // a figure whose height falls as it widens: h = 400000 / width; held back by its height below about 1080 in the box 1168 x 430
  const tried: number[] = [];
  const draw = async (width: number | null): Promise<Drawn<number>> => {
    const w = width ?? 940;
    tried.push(w);
    return {ok: true, w, h: 400000 / w * 1.16, value: w, flags: w === 1056 ? ['text-mid-word-break'] : []};
  };
  const r = await fillSearch(box, cap, draw);
  assert.ok(r.ok);
  assert.ok(tried.includes(1168), 'the width with a new check at 1056 did not end the search');
  assert.ok(tried.length <= 1 + 2 + 4, `${tried.length} drawings`);
  const best = Math.sqrt(400000 * 1.16 * box.w / box.h); // where it fills both
  assert.ok(Math.abs((r.width ?? 940) - best) / best < 0.03, `chose ${r.width}, best ${best}`);
});
