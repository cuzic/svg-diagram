import assert from 'node:assert/strict';
import {test} from 'node:test';
import {GRAPH_MAX_BOX_W, GRAPH_MAX_NODES, TREE_LIST_BELOW, discussionForms, discussionGraph, discussionModel, discussionTrees, graphColumns, spreadColumns} from '../lib/discussion-map.ts';
import {box, diagram, discussionMap, renderInBrowser} from '../lib/web.ts';
import type {DiscussionEdge, DiscussionNode, TreeItem} from '../lib/web.ts';

const nodes: DiscussionNode[] = [
  {id: 'I1', kind: 'issue', label: '新しい問い合わせ窓口をどの方法で試験導入するか'},
  {id: 'P1', kind: 'position', label: '既存のフォームを改修する'},
  {id: 'P2', kind: 'position', label: '小規模な専用窓口を新設する'},
  {id: 'R1', kind: 'argument', label: '受付後の確認と引き継ぎを同じ画面で見られ、当番が代わっても経緯を追いやすい', evidence: [{id: 'u-017', label: '運用担当'}]},
  {id: 'R2', kind: 'argument', label: '入力項目が増えると、スマートフォンでの入力が途中で止まるおそれ'},
  {id: 'R3', kind: 'argument', label: '引き継ぎ画面の便利さは、どちらの案でも実測していない'},
  {id: 'R4', kind: 'argument', label: '試験期間の終了時に設定を独立して戻せる'},
  {id: 'D1', kind: 'decision', label: 'まず既存フォームの改修案で試験する'},
  {id: 'C1', kind: 'condition', label: '試験は二週間に限り、従来の窓口も残す'},
  {id: 'Q1', kind: 'question', label: 'スマートフォンでの入力完了率は変わるか'},
  {id: 'A1', kind: 'action', label: '試験後に入力完了率と引き継ぎ時間を確認する'},
];
const edges: DiscussionEdge[] = [
  {kind: 'responds_to', from: 'P1', to: 'I1'},
  {kind: 'responds_to', from: 'P2', to: 'I1'},
  {kind: 'supports', from: 'R1', to: 'P1'},
  {kind: 'supports', from: 'R1', to: 'P2'},
  {kind: 'objects_to', from: 'R2', to: 'P1'},
  {kind: 'objects_to', from: 'R3', to: 'R1'},
  {kind: 'supports', from: 'R4', to: 'P2'},
  {kind: 'resolves', from: 'D1', to: 'I1'},
  {kind: 'adopts', from: 'D1', to: 'P1'},
  {kind: 'responds_to', from: 'C1', to: 'D1'},
  {kind: 'responds_to', from: 'Q1', to: 'R2'},
  {kind: 'assigns', from: 'D1', to: 'A1'},
  {kind: 'evidence', from: 'R3', to: 'u-024'},
];
const measure = ({text, size}: {text: string; size: number}) =>
  ({w: [...text].reduce((sum, char) => sum + size * (char.charCodeAt(0) < 128 ? 0.55 : 1), 0), h: size});
const render = (width: number, bands = discussionMap(nodes, edges)) =>
  renderInBrowser(diagram({theme: 'blue', width, legend: false, title: '論点・賛否マップ', accept: {'doc-width': 'test'}}).add(bands), {measure});

test('the graph: every box says its kind with a mark, a shared reason is one box, and the adopted proposal leads to the decision', () => {
  const {nodes: boxes, edges: links} = discussionGraph(discussionModel(nodes, edges));
  const sub = Object.fromEntries(boxes.map(b => [b.id, b.sub]));
  assert.deepEqual(sub, {
    I1: '論点 I1', P1: '案 P1 ・ 採用', P2: '案 P2 ・ 見送り',
    R1: '＋ 賛成 R1（P1・P2 共通）\n参照 u-017（運用担当）', R2: '− 懸念 R2', R3: '− 反論 R3（R1 へ）\n参照 u-024', R4: '＋ 賛成 R4 ・ 反論なし',
    D1: '■ 決定 D1', C1: '◇ 条件 C1', Q1: '？ 未解決の問い Q1', A1: '→ 対応 A1',
  });
  const tone = Object.fromEntries(boxes.map(b => [b.id, b.tone]));
  assert.equal(tone['P1'], 'accent');
  assert.equal(tone['P2'], 'muted');
  assert.equal(tone['R2'], 'danger');
  assert.equal(boxes.filter(b => b.id === 'R1').length, 1);
  const edge = (from: string, to: string) => links.find(l => l.from === from && l.to === to);
  // reading order: issue -> proposal -> reason -> rebuttal / question, proposal -> decision -> condition / action
  assert.deepEqual(edge('I1', 'P1'), {from: 'I1', to: 'P1', label: '案'});
  assert.deepEqual(edge('I1', 'P2'), {from: 'I1', to: 'P2', label: '案', tone: 'muted'});
  assert.deepEqual(edge('P1', 'D1'), {from: 'P1', to: 'D1', label: '採用', strong: true});
  assert.deepEqual(edge('P1', 'R1'), {from: 'P1', to: 'R1', label: '賛成', tone: 'accent'});
  assert.deepEqual(edge('P1', 'R2'), {from: 'P1', to: 'R2', label: '懸念', tone: 'danger', line: 'dashed'});
  assert.deepEqual(edge('R1', 'R3'), {from: 'R1', to: 'R3', label: '反論', tone: 'danger', line: 'dashed'});
  assert.deepEqual(edge('R2', 'Q1'), {from: 'R2', to: 'Q1', label: '問い', line: 'dotted'});
  assert.deepEqual(edge('D1', 'C1'), {from: 'D1', to: 'C1', label: '条件'});
  assert.deepEqual(edge('D1', 'A1'), {from: 'D1', to: 'A1', label: '対応'});
  assert.equal(edge('I1', 'D1'), undefined, 'the decision is reached through the proposal it adopts');
  assert.equal(links.length, 11);
});

test('a decision without adopts resolves its issue directly, and no proposal is marked adopted or passed', () => {
  const plain = edges.filter(e => e.kind !== 'adopts');
  const {nodes: boxes, edges: links} = discussionGraph(discussionModel(nodes, plain));
  assert.equal(boxes.find(b => b.id === 'P1')?.sub, '案 P1');
  assert.equal(boxes.find(b => b.id === 'P2')?.tone, undefined);
  assert.deepEqual(links.find(l => l.to === 'D1'), {from: 'I1', to: 'D1', label: '決定'});
});

test('the tree: a shared reason is repeated with everything under it, the decision sits under the adopted proposal, ids stay unique', () => {
  const [root, ...more] = discussionTrees(discussionModel(nodes, edges));
  assert.equal(more.length, 0);
  assert.ok(root);
  const [p1, p2] = root.children ?? [];
  assert.equal(p1?.sub, '案 P1 ・ 採用');
  assert.equal(p2?.sub, '案 P2 ・ 見送り');
  assert.equal(p1?.children?.[0]?.sub, '■ 決定 D1');
  assert.deepEqual(p1?.children?.[0]?.children?.map(c => c.sub), ['◇ 条件 C1', '→ 対応 A1']);
  const r1 = (p: TreeItem | undefined) => p?.children?.find(c => c.label.startsWith('受付後'));
  assert.equal(r1(p1)?.sub, '＋ 賛成 R1（P2 と共通）\n参照 u-017（運用担当）');
  assert.equal(r1(p2)?.sub, '＋ 賛成 R1（P1 と共通）\n参照 u-017（運用担当）');
  for (const p of [p1, p2]) assert.equal(r1(p)?.children?.[0]?.sub, '− 反論 R3（R1 へ）\n参照 u-024');
  assert.notEqual(r1(p1), r1(p2), 'each branch has its own copy');
  const ids: string[] = [];
  const walk = (n: TreeItem): void => { if (n.id) ids.push(n.id); for (const c of n.children ?? []) walk(c); };
  walk(root);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, nodes.length);
});

test('the forms tried: the graph then the tree, the tree alone past the node limit, and only what form names', () => {
  assert.deepEqual(discussionForms(undefined, 11), ['graph', 'tree']);
  assert.deepEqual(discussionForms('auto', GRAPH_MAX_NODES), ['graph', 'tree']);
  assert.deepEqual(discussionForms('auto', GRAPH_MAX_NODES + 1), ['tree']);
  assert.deepEqual(discussionForms('graph', 50), ['graph']);
  assert.deepEqual(discussionForms('tree', 3), ['tree']);
  assert.throws(() => discussionForms('grid' as never, 3), /form must be 'auto', 'graph' or 'tree'/);
});

test('wrong input is refused with the node, the edge and what to do', () => {
  const issue: DiscussionNode = {id: 'I', kind: 'issue', label: '論点'};
  const position: DiscussionNode = {id: 'P', kind: 'position', label: '案'};
  const a: DiscussionNode = {id: 'A', kind: 'argument', label: '理由 A'};
  const b: DiscussionNode = {id: 'B', kind: 'argument', label: '理由 B'};
  const answer: DiscussionEdge = {from: 'P', to: 'I', kind: 'responds_to'};
  assert.throws(() => discussionModel([], []), /at least one node/);
  assert.throws(() => discussionModel([position], []), /at least one issue/);
  assert.throws(() => discussionModel([issue, issue], []), /duplicate id "I"/);
  assert.throws(() => discussionModel([{...issue, kind: 'topic' as never}], []), /node "I" has kind "topic"/);
  assert.throws(() => discussionModel([{...issue, label: ' '}], []), /node "I" needs a label/);
  assert.throws(() => discussionModel([issue, position], [{from: 'P', to: 'X', kind: 'responds_to'}]), /unknown node "X"/);
  assert.throws(() => discussionModel([issue, position], [{from: 'P', to: 'I', kind: 'answers' as never}]), /P -answers-> I has an unknown kind/);
  assert.throws(() => discussionModel([issue, position], [{from: 'I', to: 'P', kind: 'responds_to'}]), /responds_to goes from a position, a question, an argument, a condition or an action, but "I" is an issue/);
  assert.throws(() => discussionModel([issue, position, a], [answer, {from: 'A', to: 'I', kind: 'supports'}]), /supports from an argument goes to a position, an argument, a decision, a condition or an action, but "I" is an issue/);
  assert.throws(() => discussionModel([issue, position, a], [answer, {from: 'A', to: 'A', kind: 'objects_to'}]), /joins a node to itself/);
  assert.throws(() => discussionModel([issue, position, a], [answer, {from: 'A', to: '', kind: 'evidence'}]), /needs the reference id/);
  assert.throws(() => discussionModel([issue, position, a, b], [answer, {from: 'A', to: 'P', kind: 'supports'}, {from: 'B', to: 'A', kind: 'objects_to'}, {from: 'A', to: 'B', kind: 'objects_to'}]),
    /cycle \((A -> B -> A|B -> A -> B)\)/);
  assert.throws(() => discussionModel([issue, position, a], [answer]), /"A" is not connected to any issue/);
  assert.throws(() => discussionMap([issue], [], {width: 3} as never), /unknown option 'width'/);
  assert.throws(() => discussionMap([issue], [], {contentWidth: 0}), /contentWidth must be a positive number/);
  assert.throws(() => discussionMap([issue], [], {form: 'list' as never}), /form must be/);
});

test('discussionMap() returns one band holding a copy of the input', () => {
  const input = nodes.map(n => ({...n}));
  const bands = discussionMap(input, edges, {form: 'graph', contentWidth: 900});
  assert.equal(bands.length, 1);
  assert.equal(bands[0]?.type, 'discussion');
  assert.equal(bands[0]?.form, 'graph');
  input[0]!.label = 'changed';
  assert.equal(bands[0]?.nodes[0]?.label, nodes[0]?.label);
});

test('in the browser: the graph at a wide figure, the tree as a list on a phone, each drawn clean', async () => {
  const wide = await render(940);
  assert.deepEqual(wide.xml, []);
  assert.equal(wide.verdict.ok, true, JSON.stringify(wide.verdict.problems));
  assert.deepEqual(wide.laidOut.laidOut.map(b => b.type), ['states']);
  assert.match(wide.svg, /採用/);
  assert.equal(wide.svg.match(/受付後の確認/g)?.length, 1);

  const narrow = await render(420);
  assert.deepEqual(narrow.xml, []);
  assert.equal(narrow.verdict.ok, true, JSON.stringify(narrow.verdict.problems));
  const tree = narrow.laidOut.laidOut.find(b => b.type === 'tree');
  assert.ok(tree);
  assert.equal(narrow.laidOut.laidOut.some(b => b.type === 'states'), false, 'the graph that did not fit is taken back');
  assert.equal(narrow.svg.match(/受付後の確認/g)?.length, 2, 'the shared reason is in both branches');
  assert.match(narrow.svg, /P2 と共通/);
});

test('form: graph keeps the flowchart error, form: tree draws the tree at any width', async () => {
  await assert.rejects(render(420, discussionMap(nodes, edges, {form: 'graph'})), /does not fit/);
  const tree = await render(1340, discussionMap(nodes, edges, {form: 'tree'}));
  assert.equal(tree.verdict.ok, true, JSON.stringify(tree.verdict.problems));
  assert.deepEqual(tree.laidOut.laidOut.map(b => b.type), ['tree']);
  assert.ok(TREE_LIST_BELOW > 420);
});

test('more nodes than the graph limit are drawn as a tree without trying the graph, one tree per root issue', async () => {
  const many: DiscussionNode[] = [{id: 'I1', kind: 'issue', label: '論点その一'}, {id: 'I2', kind: 'issue', label: '論点その二'}];
  const links: DiscussionEdge[] = [];
  for (let i = 0; i < GRAPH_MAX_NODES; i++) {
    many.push({id: `P${i}`, kind: 'position', label: `案その ${i}`});
    links.push({from: `P${i}`, to: i % 2 ? 'I1' : 'I2', kind: 'responds_to'});
  }
  const result = await render(1340, discussionMap(many, links));
  assert.equal(result.verdict.ok, true, JSON.stringify(result.verdict.problems));
  assert.deepEqual(result.laidOut.laidOut.map(b => b.type), ['tree', 'tree']);
});

test('one link per pair: a repeated relation is drawn once, and supporting and objecting to the same node is refused', () => {
  const withBoth = [...edges, {kind: 'responds_to', from: 'A1', to: 'D1'} as const];
  const {nodes: boxes, edges: links} = discussionGraph(discussionModel(nodes, withBoth));
  assert.equal(links.filter(l => l.to === 'A1').length, 1);
  assert.equal(boxes.find(b => b.id === 'A1')?.sub, '→ 対応 A1');
  const [root] = discussionTrees(discussionModel(nodes, withBoth));
  const decision = root?.children?.[0]?.children?.[0];
  assert.equal(decision?.children?.filter(c => c.label.startsWith('試験後')).length, 1);
  assert.throws(() => discussionModel(nodes, [...edges, {kind: 'objects_to', from: 'R1', to: 'P1'}]), /"R1" both supports and objects_to "P1"/);
});

test('a reason for one proposal and against another says both, in the graph and in each branch of the tree', () => {
  const mixed = edges.map(e => e.from === 'R1' && e.to === 'P2' ? {...e, kind: 'objects_to' as const} : e);
  const model = discussionModel(nodes, mixed);
  const box = discussionGraph(model).nodes.find(b => b.id === 'R1');
  assert.equal(box?.sub, '理由 R1（P1 に賛成・P2 に懸念）\n参照 u-017（運用担当）');
  assert.equal(box?.tone, undefined);
  const [root] = discussionTrees(model);
  const copies = (root?.children ?? []).map(p => p.children?.find(c => c.label.startsWith('受付後')));
  assert.deepEqual(copies.map(c => c?.sub), ['＋ 賛成 R1（P2 には懸念）\n参照 u-017（運用担当）', '− 懸念 R1（P1 には賛成）\n参照 u-017（運用担当）']);
  assert.deepEqual(copies.map(c => c?.tone), [undefined, 'danger']);
});

test('reasons may answer a condition or an action, a proposal may answer a question, and a decision may resolve one', () => {
  const model = discussionModel([
    {id: 'I', kind: 'issue', label: '論点'}, {id: 'Q', kind: 'question', label: '問い'}, {id: 'P', kind: 'position', label: '案'},
    {id: 'D', kind: 'decision', label: '決定'}, {id: 'C', kind: 'condition', label: '条件'}, {id: 'R', kind: 'argument', label: '二週間は短い'},
  ], [
    {from: 'Q', to: 'I', kind: 'responds_to'}, {from: 'P', to: 'Q', kind: 'responds_to'}, {from: 'D', to: 'Q', kind: 'resolves'},
    {from: 'C', to: 'D', kind: 'responds_to'}, {from: 'R', to: 'C', kind: 'objects_to'},
  ]);
  const {nodes: boxes, edges: links} = discussionGraph(model);
  assert.equal(boxes.find(b => b.id === 'R')?.sub, '− 反論 R');
  assert.deepEqual(links.find(l => l.to === 'R'), {from: 'C', to: 'R', label: '反論', tone: 'danger', line: 'dashed'});
});

test('a map whose tree would repeat into too many boxes is still drawn as a graph', async () => {
  const many: DiscussionNode[] = [{id: 'I', kind: 'issue', label: '論点'}, {id: 'P1', kind: 'position', label: '案一'}, {id: 'P2', kind: 'position', label: '案二'}];
  const links: DiscussionEdge[] = [{from: 'P1', to: 'I', kind: 'responds_to'}, {from: 'P2', to: 'I', kind: 'responds_to'}];
  let previous = ['P1', 'P2'];
  for (let layer = 0; layer < 8; layer++) {
    const ids = [`A${layer}`, `B${layer}`];
    for (const id of ids) {
      many.push({id, kind: 'argument', label: `理由 ${id}`});
      for (const target of previous) links.push({from: id, to: target, kind: layer === 0 ? 'supports' : 'objects_to'});
    }
    previous = ids;
  }
  assert.throws(() => discussionTrees(discussionModel(many, links)), /more than 500 boxes/);
  for (const form of ['auto', 'graph'] as const) {
    const result = await render(4000, discussionMap(many, links, {form}));
    assert.deepEqual(result.laidOut.laidOut.map(b => b.type), ['states'], form);
  }
});

test('an error after the tries says what discussionMap() tried, and keeps the graph error that the tree replaced', async () => {
  await assert.rejects(render(420, discussionMap(nodes, edges, {form: 'graph'})), /discussionMap\(\): the graph does not fit this figure \(form: 'graph'\)/);
  const clash = renderInBrowser(diagram({theme: 'blue', width: 940, legend: false, title: 't'}).add(box({id: 'P1', title: '同じ id'}), discussionMap(nodes, edges)), {measure});
  await assert.rejects(clash, /discussionMap\(\): neither form could be drawn\. The graph \(at its narrowest boxes\): duplicate anchor id "P1".* The tree: duplicate anchor id "P1"/);
});

test('supports / objects_to win over responds_to on the same pair, in either order', () => {
  const small: DiscussionNode[] = [
    {id: 'I', kind: 'issue', label: '論点'},
    {id: 'P', kind: 'position', label: '案'},
    {id: 'R1', kind: 'argument', label: '理由'},
    {id: 'R3', kind: 'argument', label: '反論'},
  ];
  const base: DiscussionEdge[] = [{from: 'P', to: 'I', kind: 'responds_to'}, {from: 'R1', to: 'P', kind: 'supports'}];
  for (const pair of [
    [{from: 'R3', to: 'R1', kind: 'responds_to'}, {from: 'R3', to: 'R1', kind: 'objects_to'}],
    [{from: 'R3', to: 'R1', kind: 'objects_to'}, {from: 'R3', to: 'R1', kind: 'responds_to'}],
  ] as DiscussionEdge[][]) {
    const model = discussionModel(small, [...base, ...pair]);
    assert.deepEqual(model.links.filter(l => l.child === 'R3').map(l => l.kind), ['objects_to']);
    const {nodes: boxes} = discussionGraph(model);
    assert.equal(boxes.find(b => b.id === 'R3')?.sub, '− 反論 R3（R1 へ）');
    assert.equal(boxes.find(b => b.id === 'R1')?.sub, '＋ 賛成 R1');
  }
});

test('a proposal answering two issues is passed over only when every one of them adopted another proposal', () => {
  const two: DiscussionNode[] = [
    {id: 'I1', kind: 'issue', label: '論点 1'},
    {id: 'I2', kind: 'issue', label: '論点 2'},
    {id: 'P1', kind: 'position', label: '案 1'},
    {id: 'P2', kind: 'position', label: '案 2'},
    {id: 'P3', kind: 'position', label: '案 3'},
    {id: 'D', kind: 'decision', label: '決定'},
    {id: 'E', kind: 'decision', label: '決定 2'},
  ];
  const answers: DiscussionEdge[] = [
    {from: 'P1', to: 'I1', kind: 'responds_to'}, {from: 'P2', to: 'I1', kind: 'responds_to'}, {from: 'P2', to: 'I2', kind: 'responds_to'},
    {from: 'P3', to: 'I2', kind: 'responds_to'}, {from: 'D', to: 'P1', kind: 'adopts'},
  ];
  const open = discussionModel(two, [...answers, {from: 'E', to: 'I2', kind: 'resolves'}]);
  assert.equal(open.passed.has('P2'), false);
  assert.doesNotMatch(discussionGraph(open).nodes.find(b => b.id === 'P2')?.sub ?? '', /見送り/);
  const closed = discussionModel(two, [...answers, {from: 'E', to: 'P3', kind: 'adopts'}]);
  assert.equal(closed.passed.has('P2'), true);
});

test('an evidence label must be a string when given', () => {
  const bad = [{id: 'I', kind: 'issue', label: '論点', evidence: [{id: 'u-1', label: 5}]}] as unknown as DiscussionNode[];
  assert.throws(() => discussionModel(bad, []), /node "I": evidence "u-1" has a label that is not a string/);
  assert.throws(() => discussionModel([{id: 'I', kind: 'issue', label: '論点'}], [{from: 'I', to: 'u-1', kind: 'evidence', label: 5} as unknown as DiscussionEdge]), /label must be a string/);
});

// ADR 0115: a map before the decision, the proposer's preferred option marked (an invented example)
const library: DiscussionNode[] = [
  {id: 'I1', kind: 'issue', label: '図書室の貸出記録をどの方法で残すか'},
  {id: 'P1', kind: 'position', label: '紙の台帳を続ける'},
  {id: 'P2', kind: 'position', label: '表計算のシートに移す', recommended: true},
  {id: 'P3', kind: 'position', label: '貸出用の小さなアプリを作る'},
  {id: 'R1', kind: 'argument', label: '当番が慣れていて、新しい手順を覚えなくてよい'},
  {id: 'R2', kind: 'argument', label: '返却の遅れを一覧で探せる'},
  {id: 'R3', kind: 'argument', label: '作る人と直す人を決めないと、止まったときに困る'},
  {id: 'R4', kind: 'argument', label: '共有の設定を誤ると、借りた人の名前が見えてしまう'},
  {id: 'Q1', kind: 'question', label: '端末を貸出カウンターに置けるか'},
];
const libraryEdges: DiscussionEdge[] = [
  {kind: 'responds_to', from: 'P1', to: 'I1'},
  {kind: 'responds_to', from: 'P2', to: 'I1'},
  {kind: 'responds_to', from: 'P3', to: 'I1'},
  {kind: 'supports', from: 'R1', to: 'P1'},
  {kind: 'supports', from: 'R2', to: 'P2'},
  {kind: 'supports', from: 'R2', to: 'P3'},
  {kind: 'objects_to', from: 'R3', to: 'P3'},
  {kind: 'objects_to', from: 'R4', to: 'P2'},
  {kind: 'responds_to', from: 'Q1', to: 'P2'},
];

test('a recommended position: an accent outline and 推す案, after what was decided; the decision wins the look', () => {
  const look = (extra: DiscussionNode[], more: DiscussionEdge[]) => {
    const graph = discussionGraph(discussionModel([...library, ...extra], [...libraryEdges, ...more])).nodes.find(n => n.id === 'P2');
    return {sub: graph?.sub, tone: graph?.tone};
  };
  assert.deepEqual(look([], []), {sub: '案 P2 ・ 推す案', tone: 'changed'});
  const decision: DiscussionNode = {id: 'D1', kind: 'decision', label: '表計算のシートで試す'};
  assert.deepEqual(look([decision], [{kind: 'adopts', from: 'D1', to: 'P2'}]), {sub: '案 P2 ・ 採用 ・ 推す案', tone: 'accent'});
  assert.deepEqual(look([decision], [{kind: 'adopts', from: 'D1', to: 'P1'}]), {sub: '案 P2 ・ 見送り ・ 推す案', tone: 'muted'});
  // false is the same as leaving it out; the other positions are untouched
  const plain = discussionGraph(discussionModel(library.map(n => n.id === 'P2' ? {...n, recommended: false} : n), libraryEdges)).nodes;
  assert.deepEqual(plain.filter(n => n.id.startsWith('P')).map(n => [n.sub, n.tone]), [['案 P1', undefined], ['案 P2', undefined], ['案 P3', undefined]]);
  // the tree marks it the same way
  const tree = discussionTrees(discussionModel(library, libraryEdges))[0];
  const p2 = tree?.children?.find(c => c.id === 'P2');
  assert.equal(p2?.sub, '案 P2 ・ 推す案');
  assert.equal(p2?.tone, 'changed');
  // discussionMap() keeps it in its copy
  assert.equal(discussionMap(library, libraryEdges)[0]?.nodes.find(n => n.id === 'P2')?.recommended, true);
});

test('recommended is for a position, and is true or false', () => {
  const withNode = (node: Partial<DiscussionNode>) => library.map(n => n.id === node.id ? {...n, ...node} as DiscussionNode : n);
  assert.throws(() => discussionModel(withNode({id: 'R1', recommended: true}), libraryEdges), /node "R1" is an argument: recommended marks a position/);
  assert.throws(() => discussionModel(withNode({id: 'P1', recommended: 'yes' as unknown as boolean}), libraryEdges), /node "P1": recommended must be true or false/);
  assert.doesNotThrow(() => discussionModel(withNode({id: 'R1', recommended: false}), libraryEdges));
});

test('graphColumns: boxes whose spans overlap are one column, left to right', () => {
  assert.deepEqual(graphColumns([{id: 'b', x: 300, w: 200}, {id: 'a', x: 20, w: 210}, {id: 'c', x: 310, w: 180}, {id: 'd', x: 620, w: 200}]), [['a'], ['b', 'c'], ['d']]);
  assert.deepEqual(graphColumns([]), []);
  // touching is not overlapping
  assert.deepEqual(graphColumns([{id: 'a', x: 0, w: 100}, {id: 'b', x: 100, w: 100}]), [['a'], ['b']]);
});

test('spreadColumns: the spare in proportion to the weights, none past its cap, the rest to the others', () => {
  const cap = (n: number, c = 360) => Array.from({length: n}, () => c);
  assert.deepEqual(spreadColumns([200, 200, 200], [1, 1, 2], 100, cap(3)), [225, 225, 250]);
  // a capped column passes on what it cannot take
  assert.deepEqual(spreadColumns([200, 340, 200], [1, 4, 1], 120, cap(3)), [250, 360, 250]);
  // a column whose text fits in 230px takes no more than that
  assert.deepEqual(spreadColumns([200, 200], [1, 1], 200, [230, 360]), [230, 360]);
  // every column at its cap: the rest is left
  assert.deepEqual(spreadColumns([350, 355], [1, 1], 500, cap(2)), [360, 360]);
  // a column wider than its cap keeps its width; no weight, no share; no spare, nothing changes
  assert.deepEqual(spreadColumns([400, 200], [1, 1], 50, cap(2)), [400, 250]);
  assert.deepEqual(spreadColumns([200, 200], [0, 3], 60, cap(2)), [200, 260]);
  assert.deepEqual(spreadColumns([200.6, 199.2], [1, 1], 0, cap(2)), [200, 199]);
  assert.deepEqual(spreadColumns([200, 200], [1, 1], -40, cap(2)), [200, 200]);
});

test('the graph takes the figure\'s spare width: the columns that wrap grow, one width per column, and the check stays clean', async () => {
  const result = await render(940, discussionMap(library, libraryEdges));
  assert.equal(result.verdict.ok, true, JSON.stringify(result.verdict.problems));
  const states = result.laidOut.laidOut.find(b => b.type === 'states');
  assert.ok(states && states.type === 'states');
  const box = (id: string) => { const a = states.anchors.find(r => r.id === id); assert.ok(a, id); return a; };
  const all = library.map(n => box(n.id));
  const left = Math.min(...all.map(a => a.x)), right = Math.max(...all.map(a => a.x + a.w));
  assert.ok(left >= states.x && right <= states.x + states.w + 0.5);
  // the reasons wrapped at 200px: their column grows past it (one width), and the graph now spans most of the band
  const reasons = new Set(['R1', 'R2', 'R3', 'R4', 'Q1'].map(id => box(id).w));
  assert.equal(reasons.size, 1);
  const rw = [...reasons][0] ?? 0;
  assert.ok(rw > 200 && rw <= GRAPH_MAX_BOX_W, String(rw));
  assert.ok(right - left > states.w - 60, `${right - left} of ${states.w}`);
  assert.match(result.svg, /推す案/);
});

test('a column grows no wider than its text needs on one line, and an id like __proto__ is widened like any other', async () => {
  const short: DiscussionNode[] = [
    {id: '__proto__', kind: 'issue', label: '短い論点'},
    {id: 'P1', kind: 'position', label: '案その一'},
    {id: 'R1', kind: 'argument', label: '当番が慣れていて、新しい手順を覚えなくてよい。停電や回線の不調でも止まらない'},
  ];
  const links: DiscussionEdge[] = [{kind: 'responds_to', from: 'P1', to: '__proto__'}, {kind: 'supports', from: 'R1', to: 'P1'}];
  const result = await render(940, discussionMap(short, links));
  assert.equal(result.verdict.ok, true, JSON.stringify(result.verdict.problems));
  const states = result.laidOut.laidOut.find(b => b.type === 'states');
  assert.ok(states && states.type === 'states');
  const w = (id: string) => states.anchors.find(r => r.id === id)?.w ?? 0;
  assert.ok(w('__proto__') < 140 && w('P1') < 140, `the short boxes stay short: ${w('__proto__')} / ${w('P1')}`);
  assert.ok(w('R1') > 200, `the long reason grows: ${w('R1')}`);
});

test('a graph that already fills the figure stays within it, with at most a few pixels to spare', async () => {
  const result = await render(940);
  const states = result.laidOut.laidOut.find(b => b.type === 'states');
  assert.ok(states && states.type === 'states');
  const xs = states.anchors.map(a => [a.x, a.x + a.w]).flat();
  const leftGap = Math.min(...xs) - states.x, rightGap = states.x + states.w - Math.max(...xs);
  assert.ok(leftGap >= 0 && rightGap >= 0 && leftGap + rightGap < 12, `${leftGap} / ${rightGap}`);
});

test('a wider figure draws a graph of long labels lower (what lets a deck\'s width search pick a wider figure, ADR 0115)', async () => {
  const long = library.map(n => ({...n, label: `${n.label}。理由と経緯を、打合せの前に関係する人へ説明しておく`}));
  const height = async (width: number) => {
    const result = await render(width, discussionMap(long, libraryEdges));
    assert.equal(result.verdict.ok, true, JSON.stringify(result.verdict.problems));
    const states = result.laidOut.laidOut.find(b => b.type === 'states');
    assert.ok(states, `the graph at ${width}`);
    return states.h;
  };
  const at940 = await height(940), at1168 = await height(1168);
  assert.ok(at1168 < at940, `${at1168} < ${at940}`);
});

test('with density compact, a widened graph that would give up the compact gaps is not taken (review of ADR 0115)', async () => {
  // found by a random search: widened, this compact graph had problems and was re-laid at the normal gaps (density-compact-restored)
  const compact: DiscussionNode[] = [
    {id: 'I1', kind: 'issue', label: 'アプリケーション記録コスト当番'},
    {id: 'P1', kind: 'position', label: 'システムコスト記録システムアプリケーション記録'},
    {id: 'P2', kind: 'position', label: '当番を残すを残す当番アプリケーション'},
    {id: 'R1', kind: 'argument', label: '当番の確認を残す共有設定コストを残す返却の遅れシステム共有設定当番'},
    {id: 'R2', kind: 'argument', label: 'コストシステムが見える共有設定システム'},
    {id: 'R3', kind: 'argument', label: 'システムが見える当番が見える記録'},
    {id: 'R4', kind: 'argument', label: 'コストの確認コスト記録共有設定'},
  ];
  const links: DiscussionEdge[] = [
    {kind: 'responds_to', from: 'P1', to: 'I1'}, {kind: 'responds_to', from: 'P2', to: 'I1'},
    {kind: 'supports', from: 'R1', to: 'P2'}, {kind: 'supports', from: 'R2', to: 'P1'}, {kind: 'objects_to', from: 'R3', to: 'R1'},
    {kind: 'supports', from: 'R3', to: 'P2'}, {kind: 'objects_to', from: 'R4', to: 'P2'}, {kind: 'objects_to', from: 'R4', to: 'P1'},
  ];
  const result = await renderInBrowser(diagram({theme: 'blue', width: 940, legend: false, title: 't', density: 'compact', accept: {'doc-width': 'test'}}).add(discussionMap(compact, links)), {measure});
  assert.equal(result.verdict.ok, true, JSON.stringify(result.verdict.problems));
  assert.deepEqual(result.verdict.findings.filter(f => f.rule === 'density-compact-restored'), []);
});
