import assert from 'node:assert/strict';
import test from 'node:test';
import {causeTree} from '../lib/dsl/cause.ts';
import {rolesAt} from '../lib/tokens.ts';
import {inFrame, layerRank, layoutCauseBand, layoutCauseBandOnce, searchHooks, searchStats} from '../lib/toc.ts';
import {randomCrts} from './helpers/random-crt.ts';

const figures = randomCrts(3);
function tree(i: number, dir: 'right' | 'left', returns?: 'outer') {
  const {nodes, links} = figures[i]!;
  return causeTree(nodes, [...links, {from: nodes.at(-1)!.id, to: nodes[0]!.id}], {
    dir, fold: true, maxNodeW: 'auto', ...(returns === undefined ? {} : {returns}),
  });
}

const y = 21;
const widthOf = (text: string, size: number) => [...text].length * size;
const roles = rolesAt(false, 1);
const env = {wrap: 'char', keepWords: false} as const;
const layout = (band: ReturnType<typeof tree>, width: number, budget?: number) =>
  layoutCauseBand(band, 17, y, width, widthOf, roles, env, budget, true);
test.afterEach(() => { delete searchHooks.keepDropped; });

test('the layer cut preserves the selected figure, including retries at the canvas height budget', () => {
  const band = tree(1, 'right');
  const limit = layout(band, 1500).h;
  const base = layoutCauseBandOnce(band, 17, y, 1500, widthOf, roles, env, limit + y, true, undefined, false, true);
  const frame = {layers: layerRank(base.nodes.map(n => n.x)), loose: 0, fits: undefined};
  let eligible = 0;
  searchHooks.keepDropped = a => {
    assert.ok(a.size.h <= limit + 0.5, 'a tall placement must go through the original fit retry');
    const layers = layerRank(band.nodes.map(n => a.lay.nodes.get(n.id)!.x));
    assert.ok(!inFrame({...frame, layers}, frame), 'the candidate must have different layers');
    eligible++;
    return false;
  };
  const pruned = layout(band, 1500, limit + y);
  assert.ok(eligible > 0, 'this order search encounters placements with different layers');

  searchHooks.keepDropped = () => true;
  assert.deepEqual(pruned, layout(band, 1500, limit + y));
});

test('the layer cut is disabled while choosing outer returns', () => {
  const band = tree(2, 'left', 'outer');
  const before = searchStats.laid;
  searchHooks.keepDropped = () => assert.fail('outer returns must finish their routing before the frame check');
  const picked = layout(band, 2000);
  assert.ok(searchStats.laid > before, 'the figure runs the order search');
  assert.ok(picked.edges.some(e => e.outer));
});
