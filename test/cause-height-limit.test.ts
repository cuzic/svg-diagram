import assert from 'node:assert/strict';
import {test, type TestContext} from 'node:test';
import {causeDefinition} from '../lib/bands/cause.ts';
import {closeMeasurer} from '../lib/dsl.ts';
import {fitLineScale} from '../lib/layout-cause-fit.ts';
import type {LayoutCtx} from '../lib/layout-ctx.ts';
import {planFigureEdge} from '../lib/pptx-edge.ts';
import {planSelectedFigureEdge} from '../lib/pptx-selective-edge.ts';
import {MAX_EDGE_HEIGHT, renderSpecEdge} from '../lib/spec-edge.ts';
import {planFindings} from '../lib/spec-edge-core.ts';
import {causeTreePart} from '../lib/spec-parts/selective/cause-tree.ts';
import {renderSpec} from '../lib/spec-render.ts';
import {renderSpecEdge as renderSelectedEdge} from '../lib/spec-selective-edge.ts';
import {renderSpec as renderSelectedNode} from '../lib/spec-selective-node.ts';
import type {DiagramData} from '../lib/types/core.ts';
import type {LaidOutBand} from '../lib/types/index.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';

test.after(() => closeMeasurer());

const ruleOf = (finding: string | {rule?: string}) => typeof finding === 'string' ? /^\[([^\]]+)\]/.exec(finding)?.[1] : finding.rule;

test('planFindings: 上限内への再配置で描いた PPTX プランに倍率の所見を足す', () => {
  const verdict = {
    ok: false, warnings: ['warn'], problems: ['problem'], issues: [],
    findings: [
      {rule: 'cause-line-scale-dropped', message: '線の倍率を外した', severity: 'info' as const},
      {rule: 'edge-bends', message: '折れが多い', severity: 'info' as const},
    ],
  };
  assert.deepEqual(planFindings(verdict), ['warn', 'problem']);
  assert.deepEqual(planFindings(verdict, true), ['warn', 'problem', '[cause-line-scale-dropped] 線の倍率を外した']);
});

// Record the layouts made by the real hook, without re-running the heavy fixture or pinning any measured heights.
function observeRetries(t: TestContext) {
  const observed = {attempts: [] as {drop: number; height: number}[], selected: [] as LaidOutBand[]};
  const definition = causeDefinition as {fitLineScale: typeof fitLineScale};
  t.mock.method(definition, 'fitLineScale', <T extends {contentHeight?: number}>(
    data: DiagramData, layout: (lines: LayoutCtx['lines']) => T, maxHeight?: number,
  ): T => {
    const selected = fitLineScale(data, lines => {
      const result = layout(lines);
      assert.ok(result.contentHeight !== undefined);
      observed.attempts.push({drop: lines.drop, height: result.contentHeight});
      return result;
    }, maxHeight);
    assert.ok('laidOut' in selected && Array.isArray(selected.laidOut));
    observed.selected = selected.laidOut;
    return selected;
  });
  return observed;
}

test('0070 U7: SVG と PPTX の 6 つの入口が高さの上限をレイアウトに渡す', async t => {
  const spec = {
    version: 1, title: 'Cause trees', canvas: {width: 1280, height: 360, minText: 24, fit: 'content'},
    parts: ['a', 'b'].map(prefix => ({
      type: 'causeTree', dir: 'up',
      nodes: [0, 1, 2].map(i => ({id: prefix + i, label: 'Node ' + i})),
      links: [0, 1].map(i => ({from: prefix + i, to: prefix + (i + 1)})),
    })),
  };
  const engine = realEngine(), parts = [causeTreePart];
  const entries = [
    ['renderSpecEdge', (maxHeight?: number) => renderSpecEdge(spec, engine, {maxHeight})],
    ['planFigureEdge', (maxHeight?: number) => planFigureEdge(spec, engine, {maxHeight})],
    ['renderSpecEdge (selective)', (maxHeight?: number) => renderSelectedEdge(spec, engine, {parts, maxHeight})],
    ['planSelectedFigureEdge', (maxHeight?: number) => planSelectedFigureEdge(spec, engine, {parts, maxHeight})],
    ['renderSpec (Node)', (maxHeight?: number) => renderSpec(spec, {config: {measure: 'font', fonts: JA_FONTS}, maxHeight})],
    ['renderSpec (Node selective)', (maxHeight?: number) => renderSelectedNode(spec, {parts, fonts: JA_FONTS, maxHeight})],
  ] as const;
  for (const [name, draw] of entries) await t.test(name, async t => {
    const {attempts} = observeRetries(t);
    const original = await draw();
    assert.ok('height' in original && original.height > 0);
    const scaled = attempts[0]!, unscaled = attempts.at(-1)!;
    assert.equal(original.height, scaled.height);
    assert.ok(!original.findings.map(ruleOf).includes('cause-line-scale-dropped'));
    assert.equal(unscaled.drop, spec.parts.length);
    assert.ok(spec.canvas.height < unscaled.height && unscaled.height < scaled.height);
    const maxHeight = (scaled.height + unscaled.height) / 2;
    const expected = attempts.find(attempt => attempt.height <= maxHeight);
    assert.ok(expected);

    const constrained = await draw(maxHeight);
    assert.ok('height' in constrained && constrained.height > 0, JSON.stringify('issues' in constrained ? constrained.issues : []));
    assert.equal(constrained.height, expected.height);
    assert.ok('svg' in constrained ? constrained.svg : constrained.plan);
    assert.ok(constrained.findings.map(ruleOf).includes('cause-line-scale-dropped'));
    assert.ok(constrained.findings.map(ruleOf).includes('slide-canvas-overflow'));
    assert.deepEqual(await draw(original.height), original);
  });
});

test('0070 U7: 3840×2160 の原因ツリー 4 帯を edge の既定の上限内で描く', async t => {
  const parts = Array.from({length: 4}, (_, band) => {
    const id = (layer: number, lane: number) => `n${band}_${layer}_${lane}`;
    const nodes = Array.from({length: 7}, (_, layer) =>
      [0, 1, 2].map(lane => ({id: id(layer, lane), label: `Node ${layer} ${lane}`}))).flat();
    const links = Array.from({length: 6}, (_, layer) => [
      {from: layer % 2 === 0 ? [id(layer, 0), id(layer, 1)] : id(layer, 0), to: id(layer + 1, 0)},
      {from: id(layer, 1), to: id(layer + 1, 1)},
      {from: id(layer, 2), to: id(layer + 1, 2)},
      {from: id(layer, 0), to: id(layer + 1, 1)},
      {from: id(layer, 2), to: id(layer + 1, 1)},
    ]).flat();
    links.push({from: id(0, 0), to: id(1, 2)});
    return {type: 'causeTree', tree: 'crt', dir: 'up', nodes, links};
  });
  const spec = {version: 1, title: 'Cause trees', canvas: {width: 3840, height: 2160, minText: 24, fit: 'content'}, parts};
  const observed = observeRetries(t);
  const result = await planFigureEdge(spec, realEngine());
  const {attempts, selected} = observed;
  assert.ok(attempts.every(attempt => attempt.height > spec.canvas.height));
  assert.ok(attempts.find(attempt => attempt.drop === 1)!.height > MAX_EDGE_HEIGHT);
  const expected = attempts.find(attempt => attempt.height <= MAX_EDGE_HEIGHT);
  assert.ok(expected && expected.drop < parts.length);
  assert.ok(!('issues' in result), JSON.stringify('issues' in result ? result.issues : []));
  assert.ok(result.height <= MAX_EDGE_HEIGHT);
  assert.equal(result.height, expected.height);
  const dropped = selected.filter(band => band.type === 'cause').map(band => band.lineScaleDropped === true);
  assert.deepEqual(dropped, parts.map((_, i) => i < expected.drop));
  assert.ok(result.findings.map(ruleOf).includes('cause-line-scale-dropped'));
});
