import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setImmediate} from 'node:timers/promises';
import {test} from 'node:test';
import {causeTree} from '../lib/bands/cause.ts';
import {validateDeck, type DeckSpec} from '../lib/deck-spec.ts';
import {figureReserve, futureSlideWork} from '../lib/edge-deck-work.ts';
import {fitLineScale} from '../lib/layout-cause-fit.ts';
import {createLayoutWith} from '../lib/layout-core.ts';
import {deckTooHeavyIssue, edgeBudget, EDGE_HEAVY_UNITS, layoutTooHeavyIssue, LAYOUT_BUDGET_MESSAGE, LAYOUT_BUDGET_RULE, LAYOUT_PART_WORK, LAYOUT_SLIDE_WORK, LayoutTooHeavy, LayoutBudgetReached, LayoutWorkBudget, placementWork, reportEdgeWork, type LayoutWork} from '../lib/layout-work-budget.ts';
import {renderBrowserDiagramWithCore} from '../lib/legacy-core.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {renderDeckPptxEdgeWith} from '../lib/pptx-deck-edge-core.ts';
import {renderDeckPptxEdge as renderSelectedDeck} from '../lib/pptx-deck-selective-edge.ts';
import {layoutBudgetWarning, planSelectedFigureWithWork, renderPptxEdgeWith} from '../lib/pptx-edge-core.ts';
import * as pptxEdge from '../lib/pptx-edge.ts';
import {planFigureEdge, renderPptxEdge} from '../lib/pptx-edge.ts';
import * as selectedPptxEdge from '../lib/pptx-selective-edge.ts';
import {planSelectedFigureEdge, renderPptxEdge as renderSelectedPptx} from '../lib/pptx-selective-edge.ts';
import {planFigureWithWork} from '../lib/pptx-edge-plan.ts';
import {causePptx} from '../lib/pptx/cause-band.ts';
import {statesPptx} from '../lib/pptx/states-band.ts';
import {flowPptx} from '../lib/pptx/flow-band.ts';
import {tablePptx} from '../lib/pptx/table-band.ts';
import {stateDiagramPart} from '../lib/spec-parts/selective/state-diagram.ts';
import {pdpcPart} from '../lib/spec-parts/selective/pdpc.ts';
import {chevronPart} from '../lib/spec-parts/selective/chevron.ts';
import {tablePart} from '../lib/spec-parts/selective/table.ts';
import {searchRoute} from '../lib/route-search.ts';
import {guardedEngine, renderEdgeResult, unusedSpecEdge} from '../lib/spec-edge-core.ts';
import {renderSpecEdge} from '../lib/spec-edge.ts';
import {causeTreePart} from '../lib/spec-parts/selective/cause-tree.ts';
import {prepareVerifiedSpecRender} from '../lib/spec-selective.ts';
import {renderSpecEdge as renderSelectedSpec} from '../lib/spec-selective-edge.ts';
import {partCatalog, specToDiagram} from '../lib/spec.ts';
import {layoutCauseBand, searchStats} from '../lib/toc.ts';
import type {Roles} from '../lib/types/core.ts';
import {randomCrts} from './helpers/random-crt.ts';
import {realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

const figure = randomCrts(102)[101]!;
const band = causeTree(figure.nodes, figure.links, {tree: 'crt', dir: figure.dir});
const roles = {body: 14, note: 12} as Roles;
const widthOf = (label: string, size: number) => label.length * size;
const env = {wrap: 'phrase', keepWords: false} as const;

test('0094 D1: 上限と等しい試行は通り、次の試行は始める前に止まる', () => {
  const budget = new LayoutWorkBudget(4);
  budget.add(10);
  assert.equal(budget.used, 0);
  budget.trial(() => budget.add(4));
  assert.equal(budget.used, 4);
  assert.equal(budget.exceeded, false);
  let called = false;
  assert.throws(() => budget.trial(() => { called = true; }, 1), LayoutBudgetReached);
  assert.equal(called, false);
  assert.equal(budget.exceeded, true);
  assert.throws(() => budget.check(), LayoutBudgetReached);
});

test('0094 D1: 計数を加えても図は同じで、上限を超えた後は帯の配置を始めない', () => {
  const normal = layoutCauseBand(band, 0, 0, 1800, widthOf, roles, env);
  const budget = new LayoutWorkBudget(Infinity);
  const measured = layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: budget});
  assert.deepEqual(measured, normal);
  assert.ok(budget.used > 0);
  const exact = new LayoutWorkBudget(budget.used);
  assert.deepEqual(layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: exact}), normal);
  assert.equal(exact.exceeded, false);
  const short = new LayoutWorkBudget(budget.used - 1);
  try { layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: short}); }
  catch (error) { if (!(error instanceof LayoutBudgetReached)) throw error; }
  assert.equal(short.exceeded, true);
  const {layouts} = searchStats;
  assert.throws(() => layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: short}), LayoutBudgetReached);
  assert.equal(searchStats.layouts, layouts);
});

test('0094 D1: 行の探索の手数を数える', () => {
  const budget = new LayoutWorkBudget(Infinity);
  const {rowSearchCalls} = searchStats;
  const moves = searchStats.moves;
  const add = budget.add.bind(budget), charges: number[] = [];
  budget.add = units => { charges.push(units); add(units); };
  layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: budget});
  assert.ok(searchStats.rowSearchCalls > rowSearchCalls);
  assert.ok(searchStats.moves > moves);
  assert.equal(charges.filter(units => units === 15_000).length, 2);
});

test('0094 A1-1: D12/D13 の試行は中の配置を数える', t => {
  const {nodes, links, dir} = randomCrts(43)[42]!;
  const aside = causeTree(nodes, links, {tree: 'crt', dir});
  const budget = new LayoutWorkBudget(Infinity);
  const additions: number[] = [];
  const trial = budget.trial.bind(budget);
  t.mock.method(budget, 'trial', (draw: () => unknown) => {
    const before = budget.total;
    const result = trial(draw);
    additions.push(budget.total - before);
    return result;
  });
  layoutCauseBand(aside, 0, 0, 1800, widthOf, roles, {...env, work: budget});
  // The tree does not search for another order. Moving the arrows aside accounts for real placements and routes.
  assert.ok(additions.some(units => units > 1000));
  assert.ok(!additions.includes(19));
});

test('0094 D1: A* の歩数を数える', () => {
  const budget = new LayoutWorkBudget(Infinity);
  const box = {x: 250, y: 150, w: 100, h: 100};
  const bounds = {x: 0, y: 0, w: 600, h: 400};
  const route = budget.trial(() => searchRoute({x: 100, y: 200}, {x: 500, y: 200}, [box], [], bounds, {}, budget));
  assert.ok(route);
  assert.equal(budget.used, 192);
});

test('0094 D2: 簡易の描画は順序と行を探索しない', () => {
  const simplified = {wrap: 'phrase', keepWords: false, work: new LayoutWorkBudget(Infinity, Infinity, true)} as const;
  const {laid} = searchStats;
  const {rowSearchCalls} = searchStats;
  const figure = layoutCauseBand(band, 0, 0, 1800, widthOf, roles, simplified);
  assert.equal(searchStats.laid - laid, 0);
  assert.equal(searchStats.rowSearchCalls, rowSearchCalls);
  // Pin the route with the required box detours still enabled.
  assert.equal(createHash('sha256').update(JSON.stringify(figure.edges.map(e => e.points))).digest('hex').slice(0, 16), '4794e6039c562b1c');
});

const emptySpec = {version: 1, title: 'Table', parts: [partCatalog().find(p => p.type === 'table')?.example]};
const pptxOptions = {rasterize: () => new Uint8Array([0])};
const selectOptions = {...pptxOptions, parts: [causeTreePart], bands: {cause: causePptx}};
const specFigure = randomCrts(2)[1]!;
const crt = {...emptySpec, title: 'Cause tree', parts: [{type: 'causeTree', dir: 'auto', nodes: specFigure.nodes.map(n => ({...n, label: n.id})), links: specFigure.links}]};
const withoutWork = <T extends {work: unknown}>({work: _work, ...drawing}: T) => drawing;

for (const [index, hash] of [[79, '6666064b045c3524'], [104, '7c9be145e1ed0f33']] as const) {
  test(`0094 D2: 1920 canvas の簡易描画は first だけを作る (CRT #${index})`, async () => {
    const {nodes, links} = randomCrts(index + 1)[index]!;
    const spec = {version: 1, title: 't', canvas: {width: 1920, height: 1080, minText: 18}, parts: [{type: 'causeTree', nodes, links}]};
    const engine = guardedEngine(realEngine());
    const layouts = searchStats.layouts;
    const result = await renderEdgeResult(spec, engine, 6000, (measure, maxHeight, work) =>
      renderBrowserDiagramWithCore(specToDiagram(spec), {measure, maxHeight}, work), new LayoutWorkBudget(Infinity, Infinity, true));
    assert.ok(result.svg, JSON.stringify(result.issues));
    assert.equal(searchStats.layouts - layouts, 1);
    assert.equal(createHash('sha256').update(result.svg).digest('hex').slice(0, 16), hash);
  });
}

test('0094 D3: PPTX Edge の公開入口は計数器を取る計画関数を公開しない', () => {
  assert.equal('planFigureWithWork' in pptxEdge, false);
  assert.equal('planSelectedFigureWithWork' in selectedPptxEdge, false);
});

for (const selected of [false, true]) {
  test(`0094 D1/D2: 探索の上限を超えた単体 PPTX と plan は簡易描画を返す (selective=${selected})`, async t => {
    const {nodes, links} = specFigure;
    const spec = {version: 1, title: 't', parts: [{type: 'causeTree', dir: 'auto', nodes, links}]};
    const engine = realEngine(), guarded = guardedEngine(engine);
    const draw = (work?: LayoutWork) => selected
      ? planSelectedFigureWithWork(spec, guarded, selectOptions, undefined, undefined, work)
      : planFigureWithWork(spec, guarded, {}, undefined, undefined, work);
    const pptx = () => selected ? renderSelectedPptx(spec, engine, selectOptions) : renderPptxEdge(spec, engine, pptxOptions);
    const plan = () => selected ? planSelectedFigureEdge(spec, guarded, selectOptions) : planFigureEdge(spec, guarded);
    const meter = new LayoutWorkBudget(Infinity);
    const normal = await draw(meter);
    assert.ok(!('issues' in normal));
    const limit = meter.used - 1;
    const short = new LayoutWorkBudget(limit);
    await assert.rejects(() => draw(short), LayoutBudgetReached);
    assert.equal(short.exceeded, true);

    const simple = await draw(new LayoutWorkBudget(Infinity, Infinity, true));
    assert.ok(!('issues' in simple));
    assert.ok(simple.findings.length > 0);
    let requestLimit = meter.used;
    t.mock.getter(LayoutWorkBudget.prototype, 'tooHeavy', () => false);
    t.mock.getter(LayoutWorkBudget.prototype, 'exceeded', function (this: LayoutWorkBudget) { return this.used > requestLimit; });
    assert.deepEqual(withoutWork(await plan()), normal);
    assert.deepEqual((await pptx()).warnings, []);

    requestLimit = limit;
    const expectedPptx = await renderPptxEdgeWith(pptxOptions, draw, new LayoutWorkBudget(Infinity, Infinity, true));
    assert.ok(expectedPptx.pptx, JSON.stringify(expectedPptx.issues));
    assert.deepEqual(expectedPptx.warnings, [layoutBudgetWarning(0)]);
    const exported = await pptx();
    assert.deepEqual(exported.warnings, expectedPptx.warnings);
    assert.deepEqual(withoutWork(exported), withoutWork(expectedPptx));
    const planned = await plan();
    assert.ok(!('issues' in planned));
    assert.deepEqual(planned.findings, [`[${LAYOUT_BUDGET_RULE}] ${LAYOUT_BUDGET_MESSAGE}`, ...simple.findings]);
    assert.deepEqual(withoutWork(planned), {...simple, findings: planned.findings});
  });
}

test('0094 D2: 単体 PPTX は警告欄を返す', async () => {
  const result = await renderPptxEdge(emptySpec, realEngine(), pptxOptions);
  assert.ok(result.pptx, JSON.stringify(result.issues));
  assert.deepEqual(result.warnings, []);
});

test('0094 D3: デッキは合図が issues に変わっても枚を巻き戻す', async () => {
  const engine = realEngine();
  const planned = await planFigureEdge(emptySpec, engine);
  assert.ok(!('issues' in planned));
  const slides = ['first', 'second', 'third'].map(title => ({title, figure: {...emptySpec, title}}));
  const calls: string[] = [];
  const result = await renderDeckPptxEdgeWith({fit: 'width', slides}, engine, pptxOptions, {
    validate: () => [],
    async plan(spec, _engine, _width, _size, work?: LayoutWork) {
      const {title} = spec as {title: string};
      calls.push(`${title}:${work?.simplified ? 'simple' : 'normal'}`);
      if (title === 'second' && !work?.simplified) {
        assert.ok(work);
        assert.throws(() => work.trial(() => {}, 1_000_000), LayoutBudgetReached);
        return {issues: [{path: '', message: 'abandoned plan'}]};
      }
      return planned;
    },
  }, new LayoutWorkBudget(100));
  assert.ok(result.pptx, JSON.stringify(result.issues));
  assert.deepEqual(calls, ['first:normal', 'second:normal', 'second:simple', 'third:simple']);
  const warning = result.warnings.find(w => w.path === 'slides[1]');
  assert.deepEqual(warning, layoutBudgetWarning(1, 2));
  assert.match(warning?.message ?? '', /交差の少ない並び.*2〜3 枚目/);
});

test('0094 D1: 配置し直しと bunsetsu-soft の catch は中断を投げ直す', () => {
  const exhausted = new LayoutWorkBudget(0);
  const data = specToDiagram({...emptySpec, canvas: {width: 1280, height: 360}});
  const trials: number[] = [];
  assert.throws(() => fitLineScale(data, lines => {
    trials.push(lines.drop);
    if (lines.exchange) {
      lines.taller = true;
      return {contentHeight: 400};
    }
    exhausted.trial(() => {}, 1);
    return {contentHeight: 350};
  }), LayoutBudgetReached);
  assert.deepEqual(trials, [0, 0]);
  assert.equal(fitLineScale(data, lines => {
    if (lines.exchange) { lines.taller = true; return {contentHeight: 400}; }
    assert.equal(lines.drop, 0);
    return {contentHeight: 350};
  }).contentHeight, 350);

  let attempts = 0;
  const unexpected = (): never => { throw new Error('layout ran past the interruption'); };
  const layout = createLayoutWith({
    fitLineScale() { attempts++; exhausted.check(); return unexpected(); },
    resolveConnect: unexpected, resolve: unexpected, childrenOf: unexpected, hasChildrenHandler: unexpected,
    stackWidthOf: unexpected, scopesOf: unexpected, buildInventory: unexpected,
  });
  assert.throws(() => layout({...data, wrap: 'bunsetsu-soft'}, roles, widthOf, undefined, exhausted), LayoutBudgetReached);
  assert.equal(attempts, 1);
});

test('0094 D1: PPTX の両方の計画処理は上限を超えた後に検証を始めない', async () => {
  const engine = realEngine(), exhausted = new LayoutWorkBudget(0);
  assert.throws(() => exhausted.trial(() => {}, 1), LayoutBudgetReached);
  await assert.rejects(planFigureWithWork({}, engine, {}, undefined, undefined, exhausted), LayoutBudgetReached);
  await assert.rejects(planSelectedFigureWithWork({}, engine, selectOptions, undefined, undefined, exhausted), LayoutBudgetReached);
});

for (const path of ['fill', 'auto columns', 'document width']) {
  test(`0094 D3: ${path} の途中で生じた issues と警告を捨てる`, async () => {
    const engine = realEngine();
    const planned = await planFigureEdge(emptySpec, engine);
    assert.ok(!('issues' in planned));
    const figure = {...emptySpec, title: 'stop'};
    const slide = path === 'fill' ? {figure} : {columns: [{figure: emptySpec}, {figure}]};
    const input = {fit: path === 'document width' ? 'width' : 'fill', slides: [slide]};
    const failure = {issues: [{path: '', message: 'abandoned attempt'}]};
    const services: Parameters<typeof renderDeckPptxEdgeWith>[3] = {
      validate: validateDeck,
      async plan(spec, _engine, _width, _size, work) {
        if (work?.simplified || !work) return planned;
        const {title, width} = spec as typeof emptySpec & {width?: number};
        if (title === 'stop') {
          if (!work.exceeded) assert.throws(() => work.trial(() => {}, 1), LayoutBudgetReached);
          return failure;
        }
        return path === 'document width' && width !== undefined ? failure : planned;
      },
    };
    const render = (work: LayoutWork) => renderDeckPptxEdgeWith(input, engine, pptxOptions, services, work);
    const result = await render(new LayoutWorkBudget(0));
    assert.ok(result.pptx, JSON.stringify(result.issues));
    assert.deepEqual(withoutWork(result), withoutWork(await render(new LayoutWorkBudget(Infinity, Infinity, true))));
    assert.ok(result.warnings.every(w => !w.message.includes('abandoned attempt')));
  });
}

test('0094 D3: 列を順に描き直し、中断の合図よりエンジンのエラーを優先する', async () => {
  const engine = realEngine();
  const planned = await planFigureEdge(emptySpec, engine);
  assert.ok(!('issues' in planned));
  const cycle = {version: 1, title: 'Cycle', parts: [partCatalog().find(p => p.type === 'cycle')?.example]};
  const input = {slides: [{columns: [{figure: cycle}, {figure: {...cycle, title: 'Second'}}]}]};
  const failure = new Error('second column failed');
  for (const fail of [false, true]) {
    let completed = false;
    const result = renderDeckPptxEdgeWith(input, engine, pptxOptions, {
      validate: validateDeck,
      async plan(spec, _engine, _width, size, work) {
        if (work?.simplified || !work) { assert.equal(completed, true); return planned; }
        if (size === undefined) return planned;
        if ((spec as typeof cycle).title === 'Cycle') work.trial(() => {}, 1);
        await setImmediate();
        completed = true;
        if (fail) throw failure;
        return planned;
      },
    }, new LayoutWorkBudget(0));
    if (fail) await assert.rejects(result, failure);
    else assert.deepEqual((await result).issues, []);
    assert.equal(completed, true);
  }
});

for (const selected of [false, true]) {
  test(`0094 D5: SVG の境目と同じ isolate での簡易描画 (selective=${selected})`, async () => {
    const engine = guardedEngine(realEngine());
    const draw = selected ? prepareVerifiedSpecRender(crt, selectOptions)
      : (measure: typeof engine.measure, maxHeight: number, work?: LayoutWork) => renderBrowserDiagramWithCore(specToDiagram(crt), {measure, maxHeight}, work);
    const render = (work: LayoutWork | null) => renderEdgeResult(crt, engine, 6000, draw, work);
    const meter = new LayoutWorkBudget(Infinity);
    const normal = await render(null);
    assert.ok(normal.svg);
    assert.deepEqual(withoutWork(await render(meter)), withoutWork(normal));
    assert.ok(meter.used > 0);
    assert.deepEqual(withoutWork(await render(new LayoutWorkBudget(meter.used))), withoutWork(normal));
    const simplified = await render(new LayoutWorkBudget(Infinity, Infinity, true));
    assert.ok(simplified.svg);
    const [finding] = simplified.findings;
    assert.equal(finding?.rule, LAYOUT_BUDGET_RULE);
    assert.equal(finding?.severity, 'info');
    assert.equal(finding?.path, null);
    assert.ok(simplified.problems.length <= normal.problems.length);
    assert.deepEqual(withoutWork(await render(new LayoutWorkBudget(meter.used - 1))), withoutWork(simplified));
    await renderSpecEdge(emptySpec, engine);
    assert.deepEqual(withoutWork(await render(new LayoutWorkBudget(meter.used - 1))), withoutWork(simplified));
  });

  test(`0094 D3: PPTX とデッキは SVG と同じ境目を守る (selective=${selected})`, async () => {
    const engine = realEngine(), guarded = guardedEngine(engine);
    const plan: Parameters<typeof renderDeckPptxEdgeWith>[3]['plan'] = (spec, text, width, size, work) => selected
      ? planSelectedFigureWithWork(spec, text, selectOptions, width, size, work)
      : planFigureWithWork(spec, text, {}, width, size, work);
    const single = (work: LayoutWork | null) => renderPptxEdgeWith(pptxOptions, w => plan(crt, guarded, undefined, undefined, w), work);
    const input = {fit: 'width', slides: [{figure: crt}, {figure: crt}, {figure: crt}]};
    const deck = (work: LayoutWork | null) => renderDeckPptxEdgeWith(input, engine, pptxOptions, {validate: validateDeck, plan}, work);
    const meter = new LayoutWorkBudget(Infinity);
    const standard = await single(meter);
    assert.ok(standard.pptx);
    assert.ok(meter.used > 0);
    assert.deepEqual(withoutWork(standard), withoutWork(await single(null)));
    assert.deepEqual(standard, await single(new LayoutWorkBudget(meter.used)));
    const short = await single(new LayoutWorkBudget(meter.used - 1));
    assert.ok(short.pptx);
    assert.deepEqual(withoutWork(short), withoutWork(await single(new LayoutWorkBudget(Infinity, Infinity, true))));
    assert.match(short.warnings[0]?.message ?? '', /交差の少ない並び.*1 枚目/);

    const request = new LayoutWorkBudget(Infinity);
    const standardDeck = await deck(request);
    assert.ok(standardDeck.pptx, JSON.stringify(standardDeck.issues));
    assert.equal(request.used, meter.used * 3);
    assert.deepEqual(withoutWork(standardDeck), withoutWork(await deck(null)));
    assert.deepEqual(standardDeck, await deck(new LayoutWorkBudget(request.used)));
    const late = await deck(new LayoutWorkBudget(request.used - 1));
    assert.ok(late.pptx);
    for (const i of [1, 2]) {
      const file = `ppt/slides/slide${i}.xml`;
      assert.deepEqual(unzipEntry(Buffer.from(late.pptx), file), unzipEntry(Buffer.from(standardDeck.pptx), file));
    }
    assert.match(late.warnings.find(w => w.path === 'slides[2]')?.message ?? '', /交差の少ない並び.*3 枚目/);
    assert.deepEqual(withoutWork(await deck(new LayoutWorkBudget(0))), withoutWork(await deck(new LayoutWorkBudget(Infinity, Infinity, true))));
  });

  test(`0094 D3: 全公開入口が要求ごとに計数する (selective=${selected})`, async t => {
    t.mock.getter(LayoutWorkBudget.prototype, 'tooHeavy', () => false);
    t.mock.getter(LayoutWorkBudget.prototype, 'exceeded', function (this: LayoutWorkBudget) { return this.used > 100_000; });
    const engine = realEngine();
    const part = crt.parts[0]!;
    const rename = (id: string) => `other-${id}`;
    const other = {...part, nodes: part.nodes.map(n => ({...n, id: rename(n.id)})), links: part.links.map(({from, to}) => ({from: typeof from === 'string' ? rename(from) : from.map(rename), to: rename(to)}))};
    const heavy = {...crt, parts: [part, other]};
    const svg = () => selected ? renderSelectedSpec(heavy, engine, selectOptions) : renderSpecEdge(heavy, engine);
    const pptx = () => selected ? renderSelectedPptx(heavy, engine, selectOptions) : renderPptxEdge(heavy, engine, pptxOptions);
    const deck = () => {
      const input = {fit: 'width', slides: Array.from({length: 4}, () => ({figure: heavy}))};
      return selected ? renderSelectedDeck(input, engine, selectOptions) : renderDeckPptxEdge(input, engine, pptxOptions);
    };
    assert.ok((await svg()).findings.some(f => f.rule === LAYOUT_BUDGET_RULE));
    assert.ok((await pptx()).warnings.some(f => f.message.includes('交差の少ない並び')));
    const exported = await deck();
    assert.ok(exported.warnings.some(f => f.message.includes('交差の少ない並び')));
    assert.deepEqual(await deck(), exported);
    const light = {...crt, parts: [{...part, nodes: part.nodes.slice(0, 1), links: []}]};
    const clean = selected ? await renderSelectedSpec(light, engine, selectOptions) : await renderSpecEdge(light, engine);
    assert.ok(clean.svg);
    assert.equal(clean.findings.some(f => f.rule === LAYOUT_BUDGET_RULE), false);
  });
}

test('0094 D1: 状態遷移図・PDPC・関連図は全部の量だけ、なぜなぜ分析は探索も数える', async () => {
  const engine = guardedEngine(realEngine());
  for (const type of ['stateDiagram', 'pdpc', 'relationDiagram', 'whyWhyTree']) {
    const spec = {...emptySpec, parts: [partCatalog().find(p => p.type === type)?.example]};
    const diagram = specToDiagram(spec);
    const meter = new LayoutWorkBudget(Infinity);
    const normal = await renderBrowserDiagramWithCore(diagram, {measure: engine.measure}, meter);
    assert.equal(meter.used, 0, type);
    assert.ok(meter.total > 0, type);
    if (type !== 'whyWhyTree') {
      const simple = await renderBrowserDiagramWithCore(diagram, {measure: engine.measure}, new LayoutWorkBudget(Infinity, Infinity, true));
      assert.equal(simple.svg, normal.svg, type);
      assert.deepEqual(simple.verdict, normal.verdict, type);
    }
  }
  const why = new LayoutWorkBudget(Infinity);
  layoutCauseBand({...band, layerFrom: 'effect'}, 0, 0, 1800, widthOf, roles, {...env, work: why});
  assert.ok(why.used > 0);
});

test('0094 A1-4: 入口の計数器と issues は要求をまたいで共有しない', () => {
  const first = edgeBudget();
  first.add(1);
  assert.equal(edgeBudget().total, 0);
  assert.notEqual(layoutTooHeavyIssue(), layoutTooHeavyIssue());
});

test('0094 A1-2: 予備は今の図に限り、まだ配置していない帯にも配る', () => {
  const budget = new LayoutWorkBudget(Infinity, 100);
  budget.add(30);
  budget.beginFigure(3);
  budget.beginBand();
  assert.throws(() => budget.add(20), LayoutBudgetReached);
  assert.equal(budget.used, 0);
  assert.equal(budget.total, 50);
});

test('0094 A1-7: 配置の計数と予備の見積もりは同じ配置単位を使う', () => {
  const budget = new LayoutWorkBudget(Infinity);
  budget.place(20, 32);
  assert.equal(placementWork(20, 32), 5568);
  assert.equal(budget.total, placementWork(20, 32));
});

test('0094 A1-4: 単体の簡易描画も同じ全部の上限で断る', async () => {
  const engine = guardedEngine(realEngine());
  const work = new LayoutWorkBudget(5, 10);
  let calls = 0;
  const result = await renderEdgeResult(emptySpec, engine, 6000, async (_measure, _height, mode) => {
    calls++;
    assert.ok(mode);
    if (calls === 1) mode.trial(() => mode.add(6));
    mode.add(5);
    throw new Error('過負荷で止まるはず');
  }, work);
  assert.equal(calls, 2);
  assert.equal(result.svg, null);
  assert.deepEqual(result.issues, [{path: '', message: '図が大きすぎて、時間内に描けない。図を分けるか、帯や節を減らす', work: result.work}]);
});

test('0094 A1-3: 簡易の fitLineScale は全部の倍率を一度に外す', () => {
  const data = specToDiagram({...emptySpec, canvas: {width: 1920, height: 1080}});
  const tries: number[] = [];
  const result = fitLineScale(data, lines => {
    tries.push(lines.drop);
    lines.seen = 3;
    return {contentHeight: lines.drop === 0 ? 1300 : 1150};
  }, 1200, new LayoutWorkBudget(Infinity, Infinity, true));
  assert.deepEqual(tries, [0, 3]);
  assert.deepEqual(result, {contentHeight: 1150, heightFit: true});
});

test('0094 A1-4: デッキの仕上げは各枚の描画前に計上し、超えたら全体を断る', async () => {
  const engine = realEngine();
  const planned = await planFigureEdge(emptySpec, engine);
  assert.ok(!('issues' in planned));
  const draws: number[] = [];
  const budget = new LayoutWorkBudget(Infinity, LAYOUT_SLIDE_WORK * 2 - 1);
  const deck = await renderDeckPptxEdgeWith({fit: 'width', slides: [{figure: emptySpec}, {figure: emptySpec}]}, engine, pptxOptions, {
    validate: () => [],
    async plan() { draws.push(budget.total); return planned; },
  }, budget);
  assert.ok(draws.length > 0);
  assert.deepEqual([...new Set(draws)], [LAYOUT_SLIDE_WORK]);
  assert.equal(deck.pptx, null);
  assert.deepEqual(deck.slides, []);
  assert.deepEqual(deck.issues, [{path: '', message: 'デッキが重すぎて、時間内に描けない。デッキを分ける', work: deck.work}]);
});

for (const columns of [false, true]) {
  test(`0094 A1-7: 後の枚の必須作業を予備に取る (列の図=${columns})`, async () => {
    const engine = realEngine();
    const planned = await planFigureEdge(emptySpec, engine);
    assert.ok(!('issues' in planned));
    const first = {...emptySpec, title: 'First'};
    const last = columns ? {columns: [{figure: emptySpec}, {figure: emptySpec}]} : {figure: emptySpec};
    const budget = new LayoutWorkBudget(Infinity, 2 * LAYOUT_SLIDE_WORK + (columns ? 4900 : 3900));
    const calls: boolean[] = [];
    const result = await renderDeckPptxEdgeWith({fit: 'width', slides: [{figure: first}, last]}, engine, pptxOptions, {
      validate: validateDeck,
      async plan(spec, _engine, _width, _size, work) {
        assert.ok(work);
        work.beginFigure(1);
        work.beginBand();
        if ((spec as typeof first).title === first.title) {
          calls.push(work.simplified);
          work.add(1000);
          if (!work.simplified) work.trial(() => work.add(1000), 1000);
        } else {
          work.add(900);
        }
        return planned;
      },
    }, budget);
    assert.ok(result.pptx, JSON.stringify(result.issues));
    assert.deepEqual(calls, [false, true]);
    assert.equal(budget.used, 1000);
    assert.deepEqual(result.warnings[0], layoutBudgetWarning(0, 1));
  });
}

test('0094 A1-4: 配置し直しと bunsetsu-soft は全部の上限の合図を投げ直す', () => {
  const data = specToDiagram({...emptySpec, canvas: {width: 1280, height: 360}});
  const budget = new LayoutWorkBudget(Infinity, 1);
  assert.throws(() => fitLineScale(data, lines => {
    if (lines.drop) budget.add(2);
    lines.seen = 2;
    return {contentHeight: 400};
  }), LayoutTooHeavy);
  let calls = 0;
  const unexpected = (): never => { throw new Error('layout ran past the interruption'); };
  const layout = createLayoutWith({
    fitLineScale() { calls++; budget.check(); return unexpected(); },
    resolveConnect: unexpected, resolve: unexpected, childrenOf: unexpected, hasChildrenHandler: unexpected,
    stackWidthOf: unexpected, scopesOf: unexpected, buildInventory: unexpected,
  });
  assert.throws(() => layout({...data, wrap: 'bunsetsu-soft'}, roles, widthOf, undefined, budget), LayoutTooHeavy);
  assert.equal(calls, 1);
});

test('0094 A1-3: 簡易描画で倍率なしに落ちた後は、次の帯も初めから倍率なしで描く', () => {
  const budget = new LayoutWorkBudget(Infinity, Infinity, true);
  const draw = (lineScale?: number) =>
    layoutCauseBand(band, 0, 0, 1800, widthOf, roles, {...env, work: budget, ...(lineScale === undefined ? {} : {lineScale})}, 800, true);
  assert.equal(draw(3).lineScaleDropped, true);
  const layouts = searchStats.layouts;
  const next = draw(3);
  assert.equal(searchStats.layouts - layouts, 1);
  assert.deepEqual(next, {...draw(), lineScaleDropped: true});
});

test('0094 A1-4: SVG の catch は計数器から独立した全部の上限の合図を投げ直す', async () => {
  const engine = guardedEngine(realEngine());
  const outcome = await renderEdgeResult(emptySpec, engine, 6000, async () => {
    throw new LayoutTooHeavy();
  }, new LayoutWorkBudget(Infinity));
  assert.equal(outcome.issues[0]?.message, '図が大きすぎて、時間内に描けない。図を分けるか、帯や節を減らす');
});

test('0094 A1-4: 2 つの PPTX plan とデッキは全部の上限の合図を受け渡す', async () => {
  const engine = realEngine(), guarded = guardedEngine(engine);
  class Signal extends LayoutWorkBudget {
    override add(): void { throw new LayoutTooHeavy(); }
  }
  for (const draw of [
    () => planFigureWithWork(crt, guarded, {}, undefined, undefined, new Signal(Infinity)),
    () => planSelectedFigureWithWork(crt, guarded, selectOptions, undefined, undefined, new Signal(Infinity)),
  ]) await assert.rejects(draw, LayoutTooHeavy);

  const outcome = await renderDeckPptxEdgeWith({fit: 'width', slides: [{figure: crt}]}, engine, pptxOptions, {
    validate: () => [],
    async plan() { throw new LayoutTooHeavy(); },
  }, new LayoutWorkBudget(Infinity));
  assert.equal(outcome.pptx, null);
  assert.equal(outcome.issues[0]?.message, 'デッキが重すぎて、時間内に描けない。デッキを分ける');
});

test('0094 A1: 共有の計数器で列を並べ直す順は計測の完了順に依存しない', async () => {
  const engine = realEngine();
  const planned = await planFigureEdge(emptySpec, engine);
  assert.ok(!('issues' in planned));
  const cycle = {version: 1, title: 'First', parts: [partCatalog().find(p => p.type === 'cycle')?.example]};
  const input = {slides: [{columns: [{figure: cycle}, {figure: {...cycle, title: 'Second'}}]}]};
  const order: string[] = [];
  const deck = await renderDeckPptxEdgeWith(input, engine, pptxOptions, {
    validate: validateDeck,
    async plan(spec, _engine, _width, size) {
      const {title} = spec as typeof cycle;
      if (size !== undefined) {
        if (title === 'First') await setImmediate();
        order.push(title);
      }
      return planned;
    },
  }, new LayoutWorkBudget(Infinity, Infinity, true));
  assert.ok(deck.pptx);
  assert.deepEqual(order, ['First', 'Second']);
});

test('0094 A2: SVG デッキは仕上げと各枚の図を 1 つの上限で数える', async t => {
  const {renderDeckSpecEdge} = await import('../lib/spec-edge.ts');
  assert.equal(typeof renderDeckSpecEdge, 'function');
  const engine = realEngine();
  const figure = await renderSpecEdge(emptySpec, engine);
  assert.ok(figure.svg);
  assert.ok(figure.work.total > 0);
  assert.equal(figure.work.heavy, false);

  const slides = [{figure: emptySpec}, {}, {figure: emptySpec}];
  const deck = await renderDeckSpecEdge(slides, engine);
  assert.deepEqual(deck.slides.map(slide => slide?.svg ?? null), [figure.svg, null, figure.svg]);
  assert.equal(deck.work.total, figure.work.total * 2 + LAYOUT_SLIDE_WORK * 3);
  assert.deepEqual(deck.issues, []);

  const limit = deck.work.total - 1;
  t.mock.getter(LayoutWorkBudget.prototype, 'tooHeavy', function (this: LayoutWorkBudget) { return this.total > limit; });
  const refused = await renderDeckSpecEdge(slides, engine);
  assert.deepEqual(refused.slides, []);
  assert.equal(refused.work.total, deck.work.total);
  assert.equal(refused.issues[0]?.message, 'デッキが重すぎて、時間内に描けない。デッキを分ける');
  assert.deepEqual(refused.issues[0]?.work, refused.work);
});

test('0094 A2: 後続の枚の予備と作業量の境目', () => {
  const estimate = figureReserve(crt, 'width', 1);
  assert.ok(estimate > 1000);
  assert.equal(figureReserve(undefined, 'width', 1), 0);
  assert.deepEqual(futureSlideWork([crt, crt, undefined], spec => figureReserve(spec, 'width', 1)),
    [estimate + 2 * LAYOUT_SLIDE_WORK, LAYOUT_SLIDE_WORK, 0]);

  const meter = new LayoutWorkBudget(Infinity);
  const invalid = unusedSpecEdge([{path: 'parts', message: '部品を足す'}]);
  assert.deepEqual(invalid.work, {total: 0, heavy: false});
  assert.equal(invalid.svg, null);
  meter.add(EDGE_HEAVY_UNITS);
  assert.deepEqual(reportEdgeWork(meter), {total: EDGE_HEAVY_UNITS, heavy: false});
  meter.add(1);
  const report = reportEdgeWork(meter);
  assert.deepEqual(report, {total: EDGE_HEAVY_UNITS + 1, heavy: true});
  assert.equal(deckTooHeavyIssue(report).work, report);
});

test('0094 A2: Edge の通常結果と作業量による拒否は同じ形の work を返す', async t => {
  const {EDGE_HEAVY_UNITS, EDGE_TIME_LIMIT_MS} = await import('../lib/spec-edge.ts');
  assert.equal(EDGE_TIME_LIMIT_MS, 20_000);
  assert.ok(EDGE_HEAVY_UNITS > 0);
  const engine = realEngine();
  const deck = {slides: [{figure: emptySpec}]};
  const draws = [
    () => renderSpecEdge(emptySpec, engine),
    () => renderSelectedSpec(crt, engine, selectOptions),
    () => planFigureEdge(emptySpec, engine),
    () => planSelectedFigureEdge(crt, engine, selectOptions),
    () => renderPptxEdge(emptySpec, engine, pptxOptions),
    () => renderSelectedPptx(crt, engine, selectOptions),
    () => renderDeckPptxEdge(deck, engine, pptxOptions),
    () => renderSelectedDeck({slides: [{figure: crt}]}, engine, selectOptions),
  ];
  for (const draw of draws) {
    const {work} = await draw();
    assert.ok(work.total > 0);
    assert.equal(work.heavy, work.total > EDGE_HEAVY_UNITS);
  }
  const add = LayoutWorkBudget.prototype.add;
  t.mock.method(LayoutWorkBudget.prototype, 'add', function (this: LayoutWorkBudget) { add.call(this, 1_000_000_000); });
  for (const draw of draws) {
    const refused = await draw();
    assert.deepEqual(refused.work, {total: 1_000_000_000, heavy: true});
    assert.ok('issues' in refused);
    assert.deepEqual(refused.issues[0]?.work, refused.work);
  }
});

test('0094 A2-3: 判断ラダーの幅の試しは文字量を全部の量に数える', async () => {
  const example = partCatalog().find(part => part.type === 'decisionLadder')!.example;
  const spec = {...emptySpec, parts: [example]};
  const draw = (work?: LayoutWork) => renderBrowserDiagramWithCore(specToDiagram(spec), {measure: realEngine().measure}, work);
  const counter = new LayoutWorkBudget(Infinity);
  const original = await draw();
  const counted = await draw(counter);
  assert.equal(counted.svg, original.svg);
  assert.equal(counter.used, 0);
  assert.ok(counter.total > LAYOUT_SLIDE_WORK);
});

test('0094 A2-3: 折れ線の点と経路に沿った検査を全部の量に数える', async () => {
  const example = partCatalog().find(part => part.type === 'lines')!.example;
  const spec = {...emptySpec, parts: [example]};
  const measure = realEngine().measure;
  const original = await renderBrowserDiagramWithCore(specToDiagram(spec), {measure});
  const counter = new LayoutWorkBudget(Infinity);
  const counted = await renderBrowserDiagramWithCore(specToDiagram(spec), {measure}, counter);
  assert.equal(counted.svg, original.svg);
  assert.equal(counter.used, 0);
  assert.ok(counter.total > LAYOUT_SLIDE_WORK);
});

test('0094 A2-3: 箱ひげ図の観測値を全部の量に数える', async () => {
  const example = partCatalog().find(part => part.type === 'boxplot')!.example;
  const spec = {...emptySpec, parts: [example]};
  const measure = realEngine().measure;
  const original = await renderBrowserDiagramWithCore(specToDiagram(spec), {measure});
  const counter = new LayoutWorkBudget(Infinity);
  const counted = await renderBrowserDiagramWithCore(specToDiagram(spec), {measure}, counter);
  assert.equal(counted.svg, original.svg);
  assert.equal(counter.used, 0);
  assert.ok(counter.total > LAYOUT_SLIDE_WORK);
});

test('0094 A2-3: 複合グラフとマインドマップの描画を全部の量に数える', async () => {
  const measure = realEngine().measure;
  for (const type of ['combo', 'mindmap']) {
    const example = partCatalog().find(part => part.type === type)!.example;
    const spec = {...emptySpec, parts: [example]};
    const counter = new LayoutWorkBudget(Infinity);
    const counted = await renderBrowserDiagramWithCore(specToDiagram(spec), {measure}, counter);
    assert.equal(counted.svg, (await renderBrowserDiagramWithCore(specToDiagram(spec), {measure})).svg);
    assert.equal(counter.used, 0);
    assert.ok(counter.total > 1000, type);
  }
});

// ADR 0094 A3-1: the exported paths must all reach real layout work, beyond the fixed part/slide charges.
test('0094 A3-1: edge の export の一覧を固定する', () => {
  const {exports} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {exports: Record<string, unknown>};
  assert.deepEqual(Object.keys(exports).filter(key => key.endsWith('/edge')).sort(), [
    './pptx/deck/edge', './pptx/deck/selective/edge', './pptx/edge', './pptx/selective/edge', './spec/edge', './spec/selective/edge',
  ]);
});

for (const selected of [false, true]) {
  test(`0094 A3-1: 原因ツリー・状態遷移図・PDPC の計数が各入口に届く (selective=${selected})`, async () => {
    const engine = realEngine();
    const opts = {...pptxOptions, parts: [causeTreePart, stateDiagramPart, pdpcPart], bands: {cause: causePptx, states: statesPptx}};
    for (const type of ['causeTree', 'stateDiagram', 'pdpc']) {
      const spec = {...emptySpec, title: type, parts: [partCatalog().find(p => p.type === type)!.example]};
      const svg = selected ? await renderSelectedSpec(spec, engine, opts) : await renderSpecEdge(spec, engine);
      const pptx = selected ? await renderSelectedPptx(spec, engine, opts) : await renderPptxEdge(spec, engine, pptxOptions);
      const input = {fit: 'width', slides: [{title: type, figure: spec}]};
      const deck = selected ? await renderSelectedDeck(input, engine, opts) : await renderDeckPptxEdge(input, engine, pptxOptions);
      assert.deepEqual(svg.issues, [], type);
      assert.deepEqual(pptx.issues, [], type);
      assert.deepEqual(deck.issues, [], type);
      assert.ok(svg.work.total > LAYOUT_PART_WORK, `${type} SVG: ${svg.work.total}`);
      assert.ok(pptx.work.total > LAYOUT_PART_WORK, `${type} PPTX: ${pptx.work.total}`);
      assert.ok(deck.work.total > LAYOUT_SLIDE_WORK + LAYOUT_PART_WORK, `${type} deck: ${deck.work.total}`);
    }
  });

  test(`0094 A3-1: 領域と地図の図にも計数が届く (selective=${selected})`, async () => {
    const engine = realEngine();
    const opts = {...pptxOptions, parts: [stateDiagramPart, pdpcPart, chevronPart, tablePart], bands: {cause: causePptx, states: statesPptx, chevron: flowPptx, table: tablePptx}};
    const draw = (input: unknown) => selected ? renderSelectedDeck(input, engine, opts) : renderDeckPptxEdge(input, engine, pptxOptions);
    const spec = {...emptySpec, title: 'PDPC', parts: [partCatalog().find(p => p.type === 'pdpc')!.example]};
    const area = await draw({fit: 'width', slides: [{title: '領域', areas: ['a b'], cells: [{area: 'a', figure: spec}, {area: 'b', text: '本文'}]}]});
    assert.deepEqual(area.issues, []);
    assert.ok(area.work.total > LAYOUT_SLIDE_WORK + LAYOUT_PART_WORK);
    const sections = [{id: 'a', title: '第1部'}, {id: 'b', title: '第2部'}];
    const slides = [{title: '図', section: 'a', figure: spec}, {title: '地図', section: 'b'}];
    const plain = await draw({fit: 'width', sections, slides});
    const mapped = await draw({fit: 'width', sections, slides: [slides[0], {...slides[1], map: {}}]});
    assert.deepEqual(plain.issues, []);
    assert.deepEqual(mapped.issues, []);
    // The map's generated figure is a chevron, which has only a fixed part charge.
    assert.ok(mapped.work.total >= plain.work.total + LAYOUT_PART_WORK);
    assert.ok(mapped.work.total > 2 * (LAYOUT_SLIDE_WORK + LAYOUT_PART_WORK));
  });
}

test('0094 D1: 合図が吸収されても入口は描画後に超過を確認する', async () => {
  const engine = guardedEngine(realEngine());
  const plan = await planFigureWithWork(emptySpec, engine, {});
  assert.ok(!('issues' in plan));
  for (const swallowedIssue of [false, true]) {
    const budget = new LayoutWorkBudget(1);
    const modes: boolean[] = [];
    const result = await renderPptxEdgeWith(pptxOptions, async work => {
      assert.ok(work);
      modes.push(work.simplified);
      if (work.simplified) return plan;
      // Simulate a caller that consumes the interruption, returning a plan or issues instead.
      try { work.trial(() => work.add(2)); } catch (error) {
        assert.ok(error instanceof LayoutBudgetReached);
      }
      return swallowedIssue ? {issues: [{path: '', message: 'swallowed'}]} : plan;
    }, budget);
    assert.deepEqual(modes, [false, true]);
    assert.ok(result.pptx);
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.warnings, [layoutBudgetWarning(0)]);
  }
});

// The same real plans are hashed by parity.ts and calibrate.ts. The limits below put the
// fixtures at the two stopping points without depending on the provisional edge limits.
const a3 = new Map(readFileSync(new URL('../bench/edge-budget/a3.jsonl', import.meta.url), 'utf8').trim().split('\n').map(line => {
  const {name, call} = JSON.parse(line) as {name: string; call: [string, DeckSpec]};
  return [name, call[1]];
}));
const a3Deck = (name: string) => a3.get(`A3 ${name}`)!;
const a3Figure = (name: string) => a3Deck(name).slides[0]!.figure as {parts: unknown[]};
function drawDeck(input: unknown, budget: LayoutWork | null, widths: (number | null)[] = []) {
  return renderDeckPptxEdgeWith(input, realEngine(), pptxOptions, {
    validate: validateDeck,
    plan(spec, engine, width, size, work) {
      widths.push(width ?? (spec as {width?: number}).width ?? null);
      return planFigureWithWork(spec, engine, {}, width, size, work);
    },
  }, budget);
}

test('0094 A3-2: fillWidth の探索と広い側の二分法まで used に数え、超過した枚の警告を省く', async () => {
  const input = a3Deck('fillWidth search');
  const budget = new LayoutWorkBudget(Infinity);
  const widths: (number | null)[] = [];
  const original = await drawDeck(input, budget, widths);
  assert.ok(original.pptx);
  assert.ok(original.warnings.some(w => w.message.includes('[deck-fill-width]')));
  assert.deepEqual(widths.slice(0, 4), [500, null, 1056, 1168]);
  assert.ok(widths.slice(4).some(w => w && w > 1056 && w < 1168));
  const own = new LayoutWorkBudget(Infinity);
  await drawDeck({...input, fit: 'width'}, own);
  // The default and wider plans all have the same geometry for this tree.
  const one = new LayoutWorkBudget(Infinity);
  const {width: _width, ...unbounded} = input.slides[0]!.figure as Record<string, unknown>;
  await drawDeck({fit: 'width', slides: [{figure: unbounded}]}, one);
  assert.equal(budget.used, own.used + (widths.length - 1) * one.used);
  assert.equal(budget.total, own.total + (widths.length - 1) * (one.total - LAYOUT_SLIDE_WORK));
  const short = new LayoutWorkBudget(budget.used - 1);
  const result = await drawDeck(input, short);
  assert.ok(result.pptx);
  assert.deepEqual(result.warnings[0], layoutBudgetWarning(0));
  assert.ok(!result.warnings.some(w => w.message.includes('[deck-fill-width]')));
  const simple: (number | null)[] = [];
  await drawDeck(input, new LayoutWorkBudget(Infinity, Infinity, true), simple);
  assert.deepEqual(simple, [500]);
});

test('0094 A3-2: fillWidth の探索を必須作業の予備に含めない', async () => {
  // All four layouts have the same cost here. Only one placement's mandatory work is reserved.
  const input = a3Deck('fillWidth reserve');
  const one = new LayoutWorkBudget(Infinity);
  await drawDeck({...input, fit: 'width'}, one);
  const total = LAYOUT_SLIDE_WORK + 4 * (one.total - LAYOUT_SLIDE_WORK);
  const limit = total + one.total - LAYOUT_SLIDE_WORK - one.used;
  const budget = new LayoutWorkBudget(Infinity, limit);
  const result = await drawDeck(input, budget);
  assert.equal(budget.simplified, false);
  assert.equal(budget.used, 4 * one.used);
  assert.equal(result.work.total, total);
  assert.deepEqual(withoutWork(result), withoutWork(await drawDeck(input, null)));
  const short = new LayoutWorkBudget(Infinity, limit - 1);
  await drawDeck(input, short);
  assert.equal(short.simplified, true);
});

test('0094 A3-2: 後の枚の幅指定の図に fillWidth の予備を取らない', async () => {
  const input = a3Deck('future reserve');
  const first = new LayoutWorkBudget(Infinity);
  await drawDeck({slides: input.slides.slice(0, 1)}, first);
  assert.ok(first.used > 0);
  const written = input.slides[1]!.figure;
  const future = LAYOUT_SLIDE_WORK + figureReserve(written, 'width', 1);
  const limit = first.total + first.total - LAYOUT_SLIDE_WORK - first.used + future;
  const budget = new LayoutWorkBudget(Infinity, limit);
  const result = await drawDeck(input, budget);
  assert.equal(budget.simplified, false);
  assert.ok(result.pptx);
  assert.deepEqual(withoutWork(result), withoutWork(await drawDeck(input, null)));
});

test('0094 A3-2: 列の図に幅を書いたときの予備は指定幅での配置 1 回分', () => {
  const written = a3Figure('fillWidth reserve');
  assert.equal(figureReserve(written, 'fill', 2), figureReserve(written, 'width', 1));
});

test('0094 A3-2: 地図の図と領域の図を展開してから後の枚の予備を数える', async () => {
  const input = a3Deck('map');
  const area = {title: '領域', areas: ['a b'], cells: [{area: 'a', figure: emptySpec}, {area: 'b', figure: emptySpec}]};
  const budget = new LayoutWorkBudget(Infinity);
  const future: number[] = [];
  const add = budget.add.bind(budget);
  budget.add = units => {
    if (units === LAYOUT_SLIDE_WORK) future.push(budget.future);
    add(units);
  };
  const result = await drawDeck({...input, fit: 'width', slides: [...input.slides, area]}, budget);
  assert.ok(result.pptx, JSON.stringify(result.issues));
  const cells = LAYOUT_SLIDE_WORK + 2 * figureReserve(emptySpec, 'width', 2);
  assert.deepEqual(future, [cells + LAYOUT_SLIDE_WORK + LAYOUT_PART_WORK, cells, 0]);
});

test('0094 A3-2: 簡易描画は原因ツリーと whyWhyTree を既定幅だけで描き、自動の列でも他の図の探索を保つ', async () => {
  const figure = {...emptySpec, parts: [partCatalog().find(p => p.type === 'whyWhyTree')!.example]};
  const widths: (number | null)[] = [];
  const input = {slides: [{figure}, ...a3Deck('auto columns').slides]};
  const result = await drawDeck(input, new LayoutWorkBudget(Infinity, Infinity, true), widths);
  assert.ok(result.pptx, JSON.stringify(result.issues));
  // whyWhyTree, causeTree, then PDPC (one plan per width, shared by the seven choices of shares).
  assert.deepEqual(widths.slice(0, 4), [null, null, null, 827]);
  assert.equal(new Set(widths.slice(2)).size, widths.length - 2);
});

test('0094 A3-5: 簡易描画でも原因ツリーと 940 で描けない 1 行のフローは広い幅で描く', async () => {
  const input = {slides: [a3Deck('future reserve').slides[0], ...a3Deck('wide flow').slides]};
  const widths: (number | null)[] = [];
  const result = await drawDeck(input, new LayoutWorkBudget(0), widths);
  assert.ok(result.pptx, JSON.stringify(result.issues));
  assert.deepEqual(result.warnings[0], layoutBudgetWarning(0, 1));
  assert.deepEqual(widths.slice(-2), [null, 1056]);
  assert.deepEqual(result.slides[1], (await drawDeck(input, null)).slides[1]);
});

test('0094 A3-2 n1: 簡易描画の警告は図のある最後の枚で終わる', async () => {
  const result = await drawDeck({slides: [a3Deck('future reserve').slides[0], ...a3Deck('auto columns').slides,
    {title: 'まとめ', lead: '本文'}]}, new LayoutWorkBudget(0));
  assert.ok(result.pptx);
  assert.deepEqual(result.warnings[0], layoutBudgetWarning(0, 1));
});

function drawSpec(spec: unknown, budget: LayoutWork) {
  return renderEdgeResult(spec, guardedEngine(realEngine()), 6000, (measure, maxHeight, work) =>
    renderBrowserDiagramWithCore(specToDiagram(spec), {measure, maxHeight}, work), budget);
}

test('0094 A3-2: wrap なしで文節が収まらなければ再試行し、中断時は phrase の分を足さない', async () => {
  const spec = a3Figure('phrase retry');
  const normal = new LayoutWorkBudget(Infinity);
  let passes = 0;
  const begin = normal.beginPass.bind(normal);
  normal.beginPass = bands => { passes++; begin(bands); };
  const result = await drawSpec(spec, normal);
  assert.ok(result.svg);
  assert.equal(passes, 2);
  assert.ok(normal.used > 0);
  const stopped = await drawSpec(spec, new LayoutWorkBudget(Infinity, 0));
  assert.equal(stopped.svg, null);
  assert.equal(stopped.work.total, LAYOUT_PART_WORK);
});

test('0094 A3-2: 状態遷移図のヒントは total だけに数え、簡易描画では配置を省く', async () => {
  const spec = a3Figure('states hint');
  const normal = new LayoutWorkBudget(Infinity);
  const before = await drawSpec(spec, normal);
  assert.ok(before.findings.some(f => f.rule === 'states-outer-hint'));
  assert.equal(normal.used, 0);
  const after = await drawSpec(spec, new LayoutWorkBudget(Infinity, Infinity, true));
  assert.equal(after.svg, before.svg);
  assert.ok(!after.findings.some(f => f.rule === 'states-outer-hint'));
  assert.ok(after.work.total < before.work.total);
});

test('0094 A3-2 m1: 状態遷移図のヒントの中断後は次の帯の作業量を足さない', async () => {
  const states = a3Figure('states hint');
  const spec = {...states, parts: [...states.parts, ...emptySpec.parts]};
  const simple = await drawSpec(spec, new LayoutWorkBudget(Infinity, Infinity, true));
  // Two bands: while still placing the first, the reserve is twice its mandatory work.
  const budget = new LayoutWorkBudget(Infinity, 3 * (simple.work.total - LAYOUT_PART_WORK));
  let stoppedAt = 0;
  const check = budget.check.bind(budget);
  budget.check = () => {
    if (budget.exceeded && !stoppedAt) stoppedAt = budget.total;
    check();
  };
  const result = await drawSpec(spec, budget);
  assert.ok(stoppedAt > simple.work.total - LAYOUT_PART_WORK);
  assert.ok(result.svg);
  assert.equal(result.work.total, stoppedAt + simple.work.total);
});
