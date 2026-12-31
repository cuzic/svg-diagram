// Rule inputs reused from their behavioral tests, and focused inputs for the remaining producers.
import {
  bars, bowtie, box, bpmn, canvas, comic, caption, causeTree, concentric, connect, diagram, em,
  faultTree, flowchart, funnel, isIsNot, isIsNotTests, legend, quadrant, raci, row, stat,
  stateDiagram, stateMatrix, steps, swimlane, table, wf, whyWhyTree, wireframe,
} from '../../lib/dsl-pure.ts';
import {blockArrow, calendar, curve, decisionLadder, forest, geoMap, image, node, routeStrip, slot, terminal} from '../../lib/dsl.ts';
import {canvasFindings, docSmallTextFindings} from '../../lib/canvas-findings.ts';
import {wrapFallbackFindings} from '../../lib/document-findings.ts';
import {analysisFindings} from '../../lib/finding-rules.ts';
import {frameLayoutFindings} from '../../lib/layout-metrics.ts';
import {stateMatrixFindings} from '../../lib/state-matrix-rules.ts';
import {tocFindings} from '../../lib/toc-rules.ts';
import {connectorFindings} from '../../lib/verify-connect-crossings.ts';
import {densityRestorationFindings} from '../../lib/verify-density.ts';
import {imageLayoutFindings, imageSizeFindings} from '../../lib/verify-image.ts';
import type {LaidOutImage} from '../../lib/types/image.ts';
import {edgeBendFindings} from '../../lib/verify-edge-bends.ts';
import type {Finding} from '../../lib/types/verdicts.ts';
import type {BandInput, ConnectBand, DiagramOpts, LaidOutBand, LaidOutConnect, LaidOutDiagram, LintTarget, Point, RuleId} from '../../lib/types/index.ts';
import type {CauseLink, CauseNode, CauseOpts} from '../../lib/types/diagrams.ts';

const figure = (parts: BandInput[], opts: Omit<DiagramOpts, 'fill'> = {}) =>
  diagram({theme: 'blue', title: '図', legend: false, ...opts}).add(...parts as never[]);
const N = (id: string, role?: CauseNode['role'], label = id): CauseNode => ({id, label, role});
const tree = (kind: NonNullable<CauseOpts['tree']>, nodes: CauseNode[], links: CauseLink[]) =>
  causeTree(nodes, links, {tree: kind});

interface Case {
  rules: RuleId[];
  input: LintTarget;
  findings?: (input: LintTarget) => Finding[];
}

export function ruleLocationFixtures(): Case[] {
  const cases: Case[] = [];
  const add = (rules: RuleId[], parts: BandInput[], opts?: Omit<DiagramOpts, 'fill'>) => {
    cases.push({rules, input: figure(parts, opts)});
  };

  add(['steps-icon-dropped'], [steps(['受付', '確認', '判断', '実行', '報告', '保管'].map(title => ({title, icon: 'note'})), {iconPosition: 'top'})], {width: 300});
  add(['text-near-rule'], [box({title: '箱の字', padX: 2})]);
  // white and soft fills with one outline colour: no example keeps this firing since ADR 0141
  add(['gray-tone-collision'], [row([box({title: '変更', tone: 'changed'}), box({title: '強調', tone: 'accent'})])]);
  add(['text-narrow-wrap'], [row([node({icon: 'vm', label: '入口', sub: '確認の手順を順に示す補足の文章'}), node({icon: 'vm', label: '本体', sub: '確認の手順'})], {cols: [1, 15]})], {width: 320});

  // An undeclared cycle is rejected by layout. Exercise the authored TOC check directly.
  const cycle = tree('crt', [N('a'), N('b'), N('c', 'ude'), N('orphan')],
    [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}, {from: 'c', to: 'a'}]);
  cases.push({rules: ['toc-parts', 'toc-orphan', 'toc-cycle-undeclared'], input: figure([cycle]),
    findings: () => analysisFindings(cycle, tocFindings(cycle), 'info')});
  add(['toc-chain-only', 'toc-source-has-cause'], [tree('crt',
    [N('a'), N('b', 'root'), N('c', 'ude')], [{from: 'a', to: 'b'}, {from: 'b', to: 'c'}])]);
  add(['toc-no-desired-result', 'toc-injection-to-obstacle'], [tree('frt',
    [N('i', 'injection'), N('o', 'obstacle')], [{from: 'i', to: 'o'}])]);
  add(['toc-nbr-parts', 'toc-nbr-no-tipping'], [tree('nbr',
    [N('i', 'injection'), N('b', 'ude')], [{from: 'i', to: 'b'}])]);
  add(['toc-nbr-tipping-not-and', 'toc-nbr-trim-too-late'], [tree('nbr',
    [N('i', 'injection'), N('t', 'tipping'), N('b', 'ude'), N('x', 'trim')],
    [{from: 'i', to: 't'}, {from: 't', to: 'b'}, {from: 'x', to: 'b', kind: 'blocks'}])]);
  add(['toc-tt-unit'], [tree('tt',
    [N('x', 'precondition'), N('n', 'need'), N('r', 'io')], [{from: ['x', 'n'], to: 'r'}])]);
  add(['toc-prt-bottom-not-action', 'toc-prt-one-to-one', 'toc-obstacle-phrase'], [tree('prt',
    [N('g', 'goal'), N('i1', 'io'), N('i2', 'io'), N('o1', 'obstacle', '時間がない'), N('o2', 'obstacle')],
    [{from: 'o1', to: 'i1'}, {from: 'o2', to: 'i2'}, {from: 'i1', to: 'g'}, {from: 'i2', to: 'g'}])]);
  const crt = tree('crt', [N('c', 'root'), N('u1', 'ude'), N('u2', 'ude')], [{from: 'c', to: 'u1'}, {from: 'c', to: 'u2'}]);
  add(['toc-mirror'], [causeTree([N('i', 'injection'), {...N('d', 'de'), mirrors: 'u1'}],
    [{from: 'i', to: 'd'}], {tree: 'frt', mirrors: crt})]);

  add(['fta-gate-one-input', 'fta-vote-degenerate', 'fta-top-is-leaf'], [
    faultTree({label: 'A', gate: 'and', children: [{label: 'B', kind: 'basic'}]}),
    faultTree({label: 'Vote', gate: 'vote', k: 1, children: [{label: 'B', kind: 'basic'}, {label: 'C', kind: 'basic'}]}),
    faultTree({label: 'D', kind: 'basic'}),
  ]);
  const isIsNotRows = [{dim: 'what', is: 'a', isNot: ''}];
  add(['isisnot-no-isnot', 'isisnot-no-distinct-at-all', 'isisnot-no-hypothesis-stands'], [
    isIsNot(isIsNotRows), isIsNotTests(isIsNotRows, [{text: '仮説', results: ['no']}]),
  ]);
  add(['whywhy-no-root', 'whywhy-measure-without-root', 'whywhy-single-chain', 'whywhy-dig-below-root'], [
    whyWhyTree('問題 A', [{why: 'a', measure: '周知'}]),
    whyWhyTree('問題 B', [{why: 'a', trueCause: true, because: [{why: 'b', trueCause: true}]}]),
  ]);
  // comic-rules.test.ts: the line-break advice of a comic's bubbles comes from the layout, so the input is laid out.
  add(['comic-bubble-wide', 'comic-orphan-line', 'comic-follower-split'], [comic({version: 1, title: '図', layout: '1x2', cast: {me: {name: '私'}}, panels: [
    {id: 'p1', stage: [{who: 'me', at: 'left', expression: 'neutral'}], dialogue: [
      {id: 'd1', who: 'me', kind: 'say', tpl: 'Internationalization-supportあ'},
      {id: 'd2', who: 'me', kind: 'say', tpl: '{a}なの？ご確認ください', slots: {a: {max: 8, prompt: '何か'}}}]},
    {id: 'p2', stage: [], dialogue: []}]}, {aspect: '1:1'})], {width: 480});
  add(['comic-cast-similar'], [comic({version: 1, title: '図', layout: '1x2', cast: {me: {name: '私', preset: 'robot'}, you: {name: 'あなた', preset: 'robot'}}, panels: [
    {id: 'p1', stage: [{who: 'me', at: 'left', expression: 'neutral'}, {who: 'you', at: 'right', expression: 'smile'}], dialogue: []},
    {id: 'p2', stage: [], dialogue: []}]})], {width: 480});
  add(['bowtie-barrier-missing'], [bowtie({top: '頂上', threats: [{label: '脅威'}], consequences: [{label: '結果'}]})]);
  add(['term-variant', 'term-avoid', 'table-sum-mismatch', 'table-share-not-100', 'rowheader-tone-collides', 'semantic-table-warning'], [
    box({title: 'ユーザと担当者'}), box({title: 'ユーザー'}),
    table([{label: '部門'}, {label: '件数'}], [{cells: ['営業', '10'], tone: 'accent'}, ['合計', '20']], {rowHeader: true}),
    table([{label: '区分'}, {label: '構成比'}], [['A', '50%'], ['B', '30%']]),
    raci(['設計'], ['担当', '責任者', '監査'], [['R', 'A', '']]),
  ], {terms: {'責任者': ['担当者']}});
  add(['table-note-rows'], [table([{label: '手順'}, {label: 'コマンド'}], [['版を見る', 'acme --version'], {note: '開き直す'}, {note: 'ここから管理者'}])]);
  add(['text-stock-phrase'], [box({title: '画期的な仕組み'}), box({title: '画期的な方法'})]);
  add(['accept-unknown-rule'], [box({title: '受付'})], {accept: {'no-such-rule': '書き間違い'} as never});
  add(['text-placeholder'], [box({title: 'TBD'}), box({title: '担当: TBD'})]);
  add(['ref-in-figure'], [box({title: '参照 {ref:two}'})]);
  add(['canvas-region-empty'], [canvas('swot', {strengths: ['a'], weaknesses: ['b']}, {requireAll: true})]);
  add(['cjk-line-long', 'box-size-ignored', 'stat-no-source', 'stat-tone-unused', 'draft-status', 'doc-width'], [
    caption('見出し'.repeat(16), {role: 'title'}), row([box({title: 'A', size: 24}), box({title: 'B'}), stat(10, '件', {tone: 'new' as never})]), stat(10, '件'),
  ], {status: 'draft', width: 1000, evidenceCheck: 'info'});
  add(['legend-incomplete'], [
    box({title: '新規', tone: 'new'}), legend([{tone: 'danger', label: '注意'}]),
  ], {legend: undefined});
  add(['legend-swatch-identical'], [
    box({title: '本文'}), legend([{tone: 'new', label: 'A'}, {tone: 'accent', label: 'B'}]),
  ], {legend: undefined});
  add(['a11y-no-title', 'bars-values-hidden', 'bars-thin-bar'], [
    bars([{label: 'a', value: 0.5}, {label: 'b', value: 100}], {dir: 'v', labels: 'none', axis: false, height: 60}),
  ], {title: undefined});
  add(['a11y-text-contrast', 'a11y-nontext-contrast', 'a11y-color-only-emphasis', 'glyph-missing'], [
    row([box({title: '確認 ✅', body: [em.danger('注意')], tone: 'accent'}), box({title: '第二'})]),
  ], {tones: {accent: {fill: '#303030', stroke: '#303030'}}});
  add(['source-wraps'], [box({title: '本文'})], {
    sourceLine: '出典: ' + '総務省統計局の労働力調査と厚生労働省の毎月勤労統計調査をもとに筆者が集計した'.repeat(2),
  });
  add(['chart-axis-mismatch'], [6, 10].map(max => bars([{label: 'x', value: 5}], {unit: '件', dir: 'h', max})));
  add(['text-mid-word-break'], [causeTree(
    [{id: 'a', label: 'コンテキストスイッチングの増加'}, {id: 'b', label: 'リフレッシュ遅延'}],
    [{from: 'a', to: 'b'}], {maxNodeW: 80},
  )], {});
  add(['shrink-narrow-text'], [swimlane([{id: 'l', label: '担当'}],
    Array.from({length: 11}, (_, i) => ({id: `s${i}`, lane: 'l', col: i + 1, title: '在庫を確認する'})),
    {fit: 'shrink'},
  )], {});
  add(['swimlane-lanes', 'one-story'], [
    swimlane(Array.from({length: 7}, (_, i) => ({id: `lane${i}`, label: `役割${i}`})), [{lane: 'lane0', title: '作業'}]),
    swimlane([{id: 'a', label: '担当'}], [{lane: 'a', title: '別の作業'}]),
  ]);
  add(['bpmn-deprecated'], [bpmn([{id: 'a', label: '担当'}], [{id: 'n', lane: 'a', label: '作業'}], [])]);
  add(['swimlane-shared-end'], [swimlane(
    [{id: 'a', label: 'A'}, {id: 'c', label: 'C'}],
    [{id: 'g', lane: 'a', kind: 'xor'}, {id: 'x', lane: 'c', title: 'X', col: 3}, {id: 'y', lane: 'a', title: 'Y', col: 3}],
    {flows: [{from: 'g', to: 'x', bend: 0.3}, {from: 'g', to: 'y'}]},
  )], {});
  add(['swimlane-lane-order'], [swimlane(
    [{id: 'x', label: 'X'}, {id: 'y', label: 'Y'}, {id: 'z', label: 'Z'}, {id: 'end', label: 'END', fixed: true}],
    [{id: 's1', lane: 'x', title: 's1'}, {id: 's2', lane: 'z', title: 's2'}, {id: 's3', lane: 'y', title: 's3'}, {id: 's4', lane: 'end', title: 's4'}],
    {flows: [{from: 's1', to: 's2'}, {from: 's2', to: 's3'}, {from: 's3', to: 's4'}]},
  )], {});
  const axes = {x: {title: 'x'}, y: {title: 'y'}};
  add(['quadrant-item-moved', 'quadrant-size-floor', 'quadrant-empty-cell', 'quadrant-tone-only'], [
    quadrant({...axes, items: [
      ...Array.from({length: 6}, (_, i) => ({label: `長い名前の項目${i}`, at: [0.35, 0.35] as [number, number], size: 1000, tone: 'danger' as const})),
      {label: 'tiny', at: [0.8, 0.8], size: 1, tone: 'muted'},
    ]}),
  ], {});
  add(['ladder-height-bound'], [decisionLadder([1, 2, 3, 4].map(i => ({q: `問い ${i}`, yes: `答え ${i}`})), '最後'), ], {width: 320});
  add(['states-outer-hint'], [stateDiagram([{id: 'a', label: '予約受付'}, {id: 'b', label: '取り置き'}, {id: 'c', label: '貸出中'}], [
    {from: 'a', to: 'b', label: '在庫あり'}, {from: 'b', to: 'c', label: '来館'}, {from: 'a', to: 'c', label: '窓口で即貸出'},
    {from: 'c', to: 'b', label: '延長申請'}, {from: 'c', to: 'a', label: '返却後に再予約'},
  ])], {});
  add(['curve-plot-size'], [curve([{y: 0.2}, {y: 0.9}], {height: 30})], {});
  add(['forest-clipped', 'forest-weight-partial'], [forest([
    {label: '甲', estimate: 1.5, low: 0.9, high: 12, weight: 10}, {label: '乙', estimate: 1.3, low: 1, high: 1.7},
  ], {domain: [0.5, 4]})], {});
  add(['route-strip-padded', 'route-strip-distorted', 'route-strip-narrow', 'route-strip-unexplained'], [routeStrip([{title: '巡回', stops: [
    {at: '9:00', label: '倉庫'}, {at: '9:02', label: '一番'}, {at: '9:04', label: '二番'}, {at: '9:06', label: '三番'}, {at: '17:00', label: '倉庫'},
  ]}], {height: 120, legend: false})], {width: 280});
  add(['calendar-listed', 'calendar-narrow'], [calendar({from: '2031-04-01', to: '2031-04-14', events: [{on: '2031-04-03', label: '説明会'}]})], {width: 360});
  const spot = Array.from({length: 10}, (_, i) => ({id: `p${i}`, lat: 34.2, lon: 133.6, label: `地点${i + 1}`}));
  const zigzag = Array.from({length: 600}, (_, i) => [133.55 + i * 0.0002, 34.21 + (i % 2) * 0.00001] as const);
  add(['geo-map-listed', 'geo-map-markers-overlap', 'geo-map-simplified', 'geo-map-outline-outside', 'geo-map-unexplained', 'geo-map-routes-alike', 'geo-map-no-source'], [geoMap({
    places: [...spot, {id: 'far', lat: 34.25, lon: 133.7, label: '港'}],
    routes: [{through: ['p0', 'far'], tone: 'accent'}, {through: ['far', 'p1'], tone: 'c4'}],
    outlines: [zigzag, [[10, 10], [10.1, 10.1]]], legend: false,
  })], {});
  add(['geo-map-distorted'], [geoMap({places: [{lat: 35, lon: 138, label: '南'}, {lat: 44, lon: 138.1, label: '北'}]})], {});
  add(['terminal-wrapped', 'terminal-long-command', 'terminal-too-many-lines', 'terminal-slot-like', 'terminal-slot-space', 'terminal-note-long'], [terminal({shell: 'bash', lines: [
    {cmd: 'acme deploy --env staging --tag v2.1.0 --message first --wait --timeout 120 --retry 3 --region east --profile training --verbose', note: '本番の前に試しの環境へ入れて動きを確かめておく'},
    {cmd: ['acme login --user ', slot('Taro Yamada')]}, {cmd: 'acme config set name <your-name>'},
    ...Array.from({length: 12}, (_, i) => ({out: `line ${i}`})),
  ]})], {width: 480});
  add(['block-arrow-alone'], [box({title: '段 1'}), blockArrow()], {});
  add(['flowchart-decision-edges'], [flowchart([{id: 'a', label: '確認', kind: 'decision'}, {id: 'b', label: '次'}],
    [{from: 'a', to: 'b'}])], {});
  add(['concentric-label-crossing'], [concentric(['Adopt', 'Trial', 'Assess', 'Hold'].map(label => ({label})), {
    order: 'inner-first', sectors: ['仕事・学び', '人間関係', '成長・健康', '余暇'].map(label => ({label})),
    marks: ['Cloudflare Workers', 'Amazon Web Services'].map(label => ({label, sector: 1, ring: 1})),
  })], {});
  add(['density', 'slide-canvas-overflow'], Array.from({length: 32}, (_, i) => box({title: `項目${i}`, body: '説明'})),
    {canvas: 'slide'});
  add(['funnel-values-rise'], [funnel([{label: 'A', value: 1}, {label: 'B', value: 2}], {scale: 'value'})]);

  add(['wf-callout-no-note', 'wf-note-no-callout', 'wf-callout-gap', 'wf-callout-duplicate', 'wf-callout-order'], [
    wireframe(wf.col([wf.btn('a', {n: 4, h: 80}), wf.btn('b', {n: 2, h: 80}), wf.btn('c', {n: 2, h: 80})]),
      {notes: [{n: 1, title: 'a', text: 'x'}]}),
  ], {});
  const matrix = stateMatrix(['通常', '空'], [{label: '一覧', cells: [wf.text('x'), undefined]}]);
  // The lint rule guards malformed matrix data before layout validates width.
  const ragged = {...matrix, matrix: {...matrix.matrix!, required: ['読み込み中'], rows: [
    ...matrix.matrix!.rows, {label: 'カード', cells: matrix.matrix!.rows[0]!.cells.concat(['na', 'na'])},
  ]}};
  cases.push({rules: ['wf-states-todo', 'wf-states-required', 'wf-states-ragged'], input: figure([ragged]),
    findings: () => stateMatrixFindings(ragged)});

  // Synthetic geometry exercises the individual rule functions used by the band definitions.
  const slideBox = box({title: '小さい文字'});
  const small = {...slideBox, x: 20, y: 20, w: 200, h: 60, wrappedRuns: [{text: '小さい文字', lines: ['小さい文字'], size: 12}]} as LaidOutBand;
  cases.push({rules: ['slide-min-text'], input: {...figure([slideBox], {canvas: 'slide'}), laidOut: [small]}, findings: input => canvasFindings(input.canvas!, 12, undefined)});
  cases.push({rules: ['doc-small-text'], input: {...figure([slideBox], {textScale: 1.25}), laidOut: [small]}, findings: () => docSmallTextFindings(1.25, ['box の 12px'])});
  cases.push({rules: ['font-floor-lowered'], input: {...figure([slideBox], {canvas: {minText: 10}}), laidOut: [small]}, findings: input => canvasFindings(input.canvas!, 12, undefined)});
  const a = connect('a', 'b'), b = connect('c', 'd');
  const resolved = (band: ConnectBand, from: Point, to: Point): LaidOutConnect => ({
    ...band, from, to, fromId: band.from, toId: band.to, fromLabel: band.from, toLabel: band.to,
    pathSegments: [], points: [from, to],
  });
  const connects = [resolved(a, {x: 0, y: 50}, {x: 100, y: 50}), resolved(b, {x: 50, y: 0}, {x: 50, y: 100})];
  cases.push({rules: ['edge-crossings'], input: {...figure([a, b]), connects}, findings: connectorFindings});
  const frame = (x: number, y: number, align: 'left' | 'center' = 'left') =>
    ({...box({title: '箱', align}), x, y, w: 100, h: 60, wrappedRuns: []}) as LaidOutBand;
  cases.push({rules: ['layout-gutter-uneven', 'layout-edge-misalign', 'layout-align-mixed'], input: {
    ...figure([]), laidOut: [frame(20, 20), frame(128, 20, 'center'), frame(232, 20), frame(24, 96)],
  }, findings: input => frameLayoutFindings(input as LaidOutDiagram)});
  const cause = causeTree([N('a'), N('b')], [{from: 'a', to: 'b'}]);
  const shaped = {
    ...cause, lineScaleDropped: true, densityRestored: true,
    edges: [{from: 'a', to: 'b', points: Array.from({length: 7}, (_, i) => ({x: Math.floor(i / 2) * 10, y: Math.ceil(i / 2) * 10}))}],
  } as unknown as LaidOutBand;
  cases.push({rules: ['edge-bends', 'cause-line-scale-dropped', 'density-compact-restored'],
    input: {...figure([cause]), laidOut: [shaped]},
    findings: input => [...edgeBendFindings(input), ...densityRestorationFindings(input)]});
  cases.push({rules: ['wrap-fell-back'], input: {...figure([box({title: '本文'})]), wrapFellBack: true}, findings: wrapFallbackFindings});
  const picture = image(new URL('../../examples/assets/kitchen.png', import.meta.url), {alt: '写真'});
  const largePicture = {...picture, bytes: 400 * 1024};
  cases.push({rules: ['image-large'], input: figure([largePicture]), findings: () => imageSizeFindings(largePicture)});
  const redacted = {...picture, redact: [{rect: [0, 0, 0.5, 0.5] as const}]};
  cases.push({rules: ['image-redact-embedded'], input: figure([redacted]), findings: () => imageSizeFindings(redacted)});
  const placed = {...picture, x: 0, y: 0, w: 100, h: 60, marks: [], plates: [], zooms: [], redact: [], clicks: [], anchors: [], scale: 0.4, textPx: 14,
    notes: [{x: 0, y: 0, w: 40, h: 20, lines: ['説明'], size: 14, tone: 'solid', ink: 'accent', line: [0, 0, 1, 1], mark: 0, clash: 'mark 2'}]} as unknown as LaidOutImage;
  cases.push({rules: ['image-text-small', 'image-note-covers'], input: figure([picture]), findings: () => imageLayoutFindings(placed)});
  const covering = {...placed, textPx: undefined, notes: [], badgesCover: ['1'], clamped: ['mark 1 rect']} as unknown as LaidOutImage;
  cases.push({rules: ['image-note-covers-content', 'image-mark-clamped'], input: figure([picture]), findings: () => imageLayoutFindings(covering)});

  return cases;
}
