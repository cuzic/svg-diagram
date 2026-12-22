import test from 'node:test';
import assert from 'node:assert/strict';
import {box, checkDiagram, closeMeasurer, diagram, pyramid, renderDiagram, screens, sequence, wf, wireframe} from '../lib/dsl.ts';
import {canvasFindings} from '../lib/canvas-findings.ts';
import {primTextSizes} from '../lib/emit-wireframe.ts';
import {smallTextSources} from '../lib/fit.ts';
import {canvasFontScale} from '../lib/tokens.ts';
import type {LaidOutBand} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

const canvas = {width: 1664, height: 700, minText: 32, fit: 'content'} as const;
const seq = (opts: object = {}) => diagram({theme: 'blue', title: 't', ...opts}).add(
  sequence([{id: 'u', label: '利用者', icon: 'person'}, {id: 'f', label: '相手'}], [{from: 'u', to: 'f', label: '入力'}]));
const iconOf = async (opts: object) => {
  const band = (await checkDiagram(seq(opts))).laidOut.laidOut.find(b => b.type === 'sequence') as {heads: {icon?: {size: number}}[]};
  return band.heads[0]!.icon!.size;
};

test('sequence: on a canvas the participant icon grows with the text; off a canvas it stays 20px', async () => {
  assert.equal(await iconOf({canvas}), Math.round(20 * canvasFontScale(32)));
  assert.equal(await iconOf({}), 20);
});

test('sequence: reports its text sizes, so a canvas figure of a sequence alone has no slide-min-text (was a phantom 14px)', async () => {
  const r = await renderDiagram(seq({canvas}), {name: 's.svg', budget: 'cacheOnly'});
  const sizes = [...r.svg.matchAll(/font-size="(\d+)"/g)].map(m => Number(m[1]));
  assert.ok(Math.min(...sizes) >= 32, String(sizes));
  assert.deepEqual(r.verdict.findings.filter(f => f.rule === 'slide-min-text'), []);
});

test('a canvas figure of parts that report no text sizes is not taken to have 14px text', async () => {
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', canvas}).add(pyramid(['上', '中', '下'])));
  assert.deepEqual(verdict.findings.filter(f => f.rule === 'slide-min-text'), []);
});

test('slide-min-text names the parts whose text is under the minimum', () => {
  const small = {...box({id: 'a', title: '小さい'}), type: 'box', x: 0, y: 0, w: 100, h: 40} as unknown as LaidOutBand;
  const big = {...box({title: '大きい'}), type: 'box', x: 0, y: 0, w: 100, h: 40} as unknown as LaidOutBand;
  const sizes = (b: LaidOutBand) => b === small ? [12, 30] : [32];
  const sources = smallTextSources({laidOut: [small, big], connects: [{label: 'x'}] as never, roles: {connectLabel: 14} as never}, sizes, 32);
  assert.deepEqual(sources, ['box「a」の 12px', 'connect のラベルの 14px']);
  const [f] = canvasFindings({width: 1280, height: 720, minText: 32}, 12, undefined, sources).filter(x => x.rule === 'slide-min-text');
  assert.match(f!.message, /最小の文字が 12px\(box「a」の 12px、connect のラベルの 14px\)/);
});

test('slide-min-text lists a repeated part once and at most five, then the rest as a count', () => {
  const plain = Array.from({length: 3}, () => ({type: 'box'}) as unknown as LaidOutBand);
  const named = Array.from({length: 6}, (_, i) => ({type: 'box', id: `b${i}`}) as unknown as LaidOutBand);
  const sources = smallTextSources({laidOut: [...plain, ...named]}, () => [12], 32);
  assert.equal(sources.filter(s => s === 'box の 12px').length, 1);
  const [f] = canvasFindings({width: 1280, height: 720, minText: 32}, 12, undefined, sources).filter(x => x.rule === 'slide-min-text');
  assert.match(f!.message, /\(box の 12px、box「b0」の 12px、box「b1」の 12px、box「b2」の 12px、box「b3」の 12px、ほか 2 件\)/);
});

// parts that draw fixed-size text report it (a curve's axis labels now grow with the text: test/canvas-icon-scale.test.ts), so the canvas check still sees it (the 14px of the old fallback was right for these)
for (const [name, part] of [
  ['wireframe', () => wireframe(wf.btn('送信'), {title: 'S'})],
  ['screens', () => screens([{title: '画面一覧', root: wf.text('内容')}])],
] as const) {
  test(`slide-min-text: a canvas figure of a ${name} warns and names it`, async () => {
    const d = diagram({theme: 'blue', title: 't', canvas: {width: 1664, height: 900, minText: 32, fit: 'content'}}).add(part() as never);
    const r = await renderDiagram(d, {name: 'w.svg', budget: 'cacheOnly'});
    const smallest = Math.min(...[...r.svg.matchAll(/font-size="(\d+)"/g)].map(m => Number(m[1])));
    const [f] = r.verdict.findings.filter(x => x.rule === 'slide-min-text');
    assert.ok(f, `${name}: smallest text ${smallest}px, no slide-min-text`);
    assert.match(f.message, new RegExp(`最小の文字が ${smallest}px\\(.*${name}`));
  });
}

test('primTextSizes: the sizes of a wireframe\'s text, badge and pill prims, not of its shapes', () => {
  const prims = [
    {k: 'rect', x: 0, y: 0, w: 10, h: 10, r: 0, fill: null, stroke: null, sw: 1},
    {k: 'text', s: 'a', x: 0, y: 0, size: 14, weight: 400, fill: 'text'},
    {k: 'badge', cx: 0, cy: 0, r: 8, w: 8, shape: 'circle', label: '1', aria: '1', size: 12, fill: 'accent'},
    {k: 'pill', x: 0, y: 0, w: 20, h: 10, label: 'b', size: 13, fill: 'bg', stroke: null, text: 'text'},
  ] as never;
  assert.deepEqual(primTextSizes({prims}), [14, 12, 13]);
});
