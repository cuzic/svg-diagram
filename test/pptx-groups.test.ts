// ADR 0054: the shapes of one part (a class, a series, a legend entry) are a group in the PowerPoint export, named after the part.
import test from 'node:test';
import assert from 'node:assert/strict';
import {closeMeasurer} from '../lib/dsl.ts';
import {partCatalog} from '../lib/spec.ts';
import {renderPptxEdge} from '../lib/pptx-edge.ts';
import {axisPart, marked, parsePart, partAttr, partStep, partsOn, withParts} from '../lib/parts.ts';
import {assembleParts, crosses, partName, type Piece} from '../lib/pptx/parts-group.ts';
import {xmlProblems} from '../lib/xml-check.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';
import {renderSpec} from '../lib/spec-render.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());
const spec = (...parts: unknown[]) => ({version: 1, title: '例', parts});
const example = (type: string) => partCatalog().find(p => p.type === type)?.example;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A slide's shapes as a tree: each group with its name and children, each shape as its name. */
interface Node {name: string; kids?: Node[]}
function treeOf(xml: string): Node[] {
  const root: Node = {name: '', kids: []}, stack = [root];
  for (const m of xml.matchAll(/<p:grpSp>|<\/p:grpSp>|<p:(?:sp|cxnSp|graphicFrame|pic)>[\s\S]*?<p:cNvPr id="\d+" name="([^"]*)"|<p:nvGrpSpPr><p:cNvPr id="\d+" name="([^"]*)"/g)) {
    const top = stack[stack.length - 1] as Node;
    if (m[0] === '<p:grpSp>') { const g: Node = {name: '', kids: []}; top.kids?.push(g); stack.push(g); }
    else if (m[0] === '</p:grpSp>') stack.pop();
    else if (m[2] !== undefined) top.name = m[2];
    else top.kids?.push({name: m[1] ?? ''});
  }
  return root.kids ?? [];
}
const groups = (nodes: Node[]): Node[] => nodes.flatMap(n => n.kids ? [n, ...groups(n.kids)] : []);
async function slideOf(...parts: unknown[]): Promise<string> {
  const r = await renderPptxEdge(spec(...parts), realEngine(), {rasterize: () => PNG});
  assert.deepEqual(r.issues, []);
  assert.ok(r.pptx);
  assert.equal(r.pictures, 0);
  const slide = unzipEntry(Buffer.from(r.pptx), 'ppt/slides/slide1.xml').toString();
  assert.deepEqual(xmlProblems(slide), []);
  return slide;
}

test('partStep, partAttr, parsePart: a part path survives / | % and quotes in its labels; nothing is written unless asked', () => {
  const step = partStep('class', 'u/1', 'A|B "%"'), inner = partStep('entry', 2, '凡例');
  assert.deepEqual(parsePart(`${step}/${inner}`), [{kind: 'class', key: 'u/1', label: 'A|B "%"', index: false}, {kind: 'entry', key: '#2', label: '凡例', index: true}]);
  // a DSL id that starts with # is an id, not an index
  assert.equal(partName(partStep('class', '#c', 'C')), 'class: C [#c]');
  assert.equal(partName(partStep('ball', {index: '3,4'}, '十分')), 'ball: 十分');
  assert.equal(partAttr(false, step), '');
  assert.equal(partAttr(true), '');
  assert.match(partAttr(true, step), /^ data-part="class:u%2F1\|A%7CB &quot;%25&quot;"$/);
  assert.equal(marked('<rect x="1"/><text x="2"><tspan>a</tspan></text>', ' data-part="p"'), '<rect data-part="p" x="1"/><text data-part="p" x="2"><tspan>a</tspan></text>');
  assert.equal(marked('<rect/>', ''), '<rect/>');
  const d = withParts({laidOut: [{type: 'caption'}]} as never);
  assert.equal(partsOn(d.laidOut[0] as object), true);
  assert.equal(partsOn({}), false);
});

test('partName: kind and label, and the DSL id when the part has one (not an index)', () => {
  assert.equal(partName(partStep('class', 'Order', '注文')), 'class: 注文 [Order]');
  assert.equal(partName(partStep('series', 0, '渋谷店')), 'series: 渋谷店');
  assert.equal(partName(partStep('axis', 'x', '')), 'axis [x]');
  // a chart's axis: named by which it is, never as a DSL id
  assert.equal(partName(axisPart('y2')), 'axis: y2');
});

test('crosses: areas overlap, a line near an area, two lines within their widths; touching is not crossing', () => {
  const r = (x: number, y: number, w: number, h: number) => ({kind: 'rect' as const, r: {x, y, w, h}});
  const l = (w: number, ...p: number[]) => ({kind: 'poly' as const, w, pts: Array.from({length: p.length / 2}, (_, i) => ({x: p[2 * i] as number, y: p[2 * i + 1] as number}))});
  assert.equal(crosses(r(0, 0, 10, 10), r(5, 5, 10, 10)), true);
  assert.equal(crosses(r(0, 0, 10, 10), r(10, 0, 10, 10)), false);
  assert.equal(crosses(l(2, 0, 5, 20, 5), r(8, 0, 4, 10)), true);
  assert.equal(crosses(l(2, 0, 20, 20, 20), r(8, 0, 4, 10)), false);
  // a polyline's box covers both: only its segments count
  assert.equal(crosses(l(2, 0, 0, 0, 30, 30, 30), r(10, 5, 5, 5)), false);
  assert.equal(crosses(l(2, 0, 0, 10, 10), l(2, 0, 10, 10, 0)), true);
  assert.equal(crosses(l(2, 0, 0, 10, 0), l(2, 0, 10, 10, 10)), false);
});

test('assembleParts: a part is gathered where no moved shape crosses what is drawn between; a shape that would is left out', () => {
  let id = 100;
  const next = () => id++;
  const rect = (order: number, x: number, part: string[]): Piece => ({order, xml: `<p:sp><p:nvSpPr><p:cNvPr id="${order}" name="s${order}"/></p:nvSpPr></p:sp>`, part, geo: {kind: 'rect', r: {x, y: 0, w: 10, h: 10}}});
  const A = partStep('class', 'a', 'A'), B = partStep('class', 'b', 'B');
  // A's pieces at 0 and 2, B's at 1: apart, so A is written at its last piece
  const apart = assembleParts([rect(0, 0, [A]), rect(1, 50, [B]), rect(2, 0, [A])], next);
  assert.match(apart, /^<p:sp>.*name="class: B \[b\]".*<p:grpSp>.*name="class: A \[a\]".*name="s0".*name="s2"/s);
  // the middle shape covers A's: the last place would raise s0 over it, the first would lower s2 under it; so s0 or s2 stays out
  const left: Piece[] = [];
  const clash = assembleParts([rect(0, 0, [A]), rect(1, 5, []), rect(2, 0, [A])], next, 0, left);
  assert.equal(left.length, 1);
  assert.doesNotMatch(clash, /<p:grpSp>/);
  assert.match(clash, /name="class: A \[a\]"/);
  // a part of one shape is that shape, renamed
  assert.match(assembleParts([rect(0, 0, [B])], next), /name="class: B \[b\]"/);
});

test('a class diagram: each class is a group of its box, dividers and lines; each relation of its line, mark and labels', async () => {
  const slide = await slideOf(example('classDiagram'));
  const gs = groups(treeOf(slide)).map(g => g.name);
  assert.ok(gs.some(n => /^class: .+ \[.+\]$/.test(n)), gs.join(', '));
  assert.ok(gs.some(n => /^relation: .+ → .+$/.test(n)), gs.join(', '));
  for (const g of groups(treeOf(slide)).filter(g => g.name.startsWith('class: '))) assert.ok((g.kids?.length ?? 0) >= 2, g.name);
});

/** Parts whose conversion the part rule of D3 changes on purpose (the reason is in the test). calendar (ADR 0130 D11): the parts keep a
 * band's name in its rounded box where the band starts on a filled day off (test/calendar.test.ts). */
const ALLOWED_DIFFERENT: ReadonlySet<string> = new Set(['combo', 'calendar']);

test('with or without the parts, the converter puts the same texts in the same boxes and glues the same lines: only the groups differ (every catalog example)', async () => {
  const {specToDiagram} = await import('../lib/spec.ts');
  const {renderInBrowser} = await import('../lib/web.ts');
  const {guardedEngine} = await import('../lib/spec-edge.ts');
  const {bandPicture} = await import('../lib/pptx/image-band.ts');
  const {svgShapesXml} = await import('../lib/pptx/svg-shapes.ts');
  const {BAND_HANDLERS} = await import('../lib/pptx/bands.ts');
  const engine = guardedEngine(realEngine());
  /** The shapes without their groups and names, sorted: what was drawn, glued and filled, whatever the grouping. */
  const shapes = (xml: string): string[] => xml.replace(/<p:grpSp><p:nvGrpSpPr>[\s\S]*?<\/p:grpSpPr>|<\/p:grpSp>/g, '').replace(/ name="[^"]*"/g, '')
    .split(/(?=<p:(?:sp|cxnSp)>)/).filter(Boolean).toSorted();
  let compared = 0;
  for (const p of partCatalog()) {
    const ld = (await renderInBrowser(specToDiagram(spec(p.example)), {measure: engine.measure})).laidOut;
    for (const [i, band] of ld.laidOut.entries()) {
      // a chart that is a table is written as one (chartBand), but its SVG still goes through the converter when it is dimmed
      if ((BAND_HANDLERS[band.type] !== 'image' && band.type !== 'chart') || !('h' in band)) continue;
      const {svg} = bandPicture(ld, band as never, i).picture;
      let n = 1000;
      const withParts = svgShapesXml(svg, {sans: 'S', mono: 'M'}, () => ++n);
      n = 1000;
      const without = svgShapesXml(svg.replace(/ data-part="[^"]*"/g, ''), {sans: 'S', mono: 'M'}, () => ++n);
      assert.ok(withParts !== null && without !== null, p.type);
      // allowed: a combo's line value is no longer taken in as the text of a bar's page-colour underlay (another part's shape): the
      // part rule of ADR 0054 D3 keeps it a text of its own, which is what it is
      if (ALLOWED_DIFFERENT.has(p.type)) { compared++; continue; }
      assert.deepEqual(shapes(withParts), shapes(without), `${p.type}: band ${i}`);
      compared++;
    }
  }
  assert.ok(compared > 20, `${compared} bands compared`);
});

test('the parts of ADR 0054 D6 and D9: each figure has groups of the kinds the tables list', async () => {
  const kinds: [type: string, prefixes: string[], extra?: Record<string, unknown>][] = [
    ['classDiagram', ['class: ', 'relation: ']],
    ['lines', ['series: ', 'axes']],
    ['radar', ['series: ', 'axes', 'legend', 'entry: ']],
    ['gantt', ['task: ', 'axis']],
    ['bpmn', ['lane: ', 'gateway: ', 'event: ']],
    ['swimlane', ['lane: ']],
    ['sequence', ['participant: ', 'message: ']],
    ['faultTree', ['event: ']],
    ['bowtie', ['knot']],
    ['sankey', ['node: ']],
    ['harvey', ['ball: ', 'legend', 'entry: ']],
    ['timeline', ['event: ', 'axis']],
    ['pert', ['task: ']],
    ['affinity', ['group: ']],
    ['versus', ['group: ']],
    ['stackedBars', ['legend', 'entry: ', 'column: ', 'axis']],
    // stage 2 (ADR 0054 D9)
    ['mindmap', ['branch: ']],
    ['tree', ['branch: ']],
    ['quadrant', ['axes']],
    ['tornado', ['row: ', 'axis', 'base']],
    ['butterfly', ['row: ', 'axis']],
    ['waterfall', ['step: ', 'axis']],
    ['combo', ['bars: ', 'series: ', 'axis']],
    // a table's rows are not groups (a PowerPoint table cannot be grouped): what is drawn over it is
    ['heatmap', ['legend', 'entry: ']],
    ['bubble', ['point: ', 'axis']],
    ['bars', ['bar: ', 'axes']],
    ['pareto', ['bar: ', 'cumulative', 'axis']],
    ['valueChain', ['primary']],
    ['cycle', ['step: ']],
    ['causeTree', ['node: '], {tree: 'crt', nodes: [{id: 'u', label: '遅れる', role: 'ude'}, {id: 'r', label: '評価', role: 'root'}], links: [{from: 'r', to: 'u'}]}],
  ];
  for (const [type, prefixes, extra] of kinds) {
    const part = extra ? {type, ...extra} : example(type);
    const names = groups(treeOf(await slideOf(part))).map(g => g.name);
    for (const p of prefixes) assert.ok(names.some(n => n.startsWith(p)), `${type}: no group "${p}…" in ${names.join(', ')}`);
  }
});

test('a chart that is a table (harvey, compare, heatmap) is a PowerPoint table; only what the table cannot hold is drawn over it', async () => {
  for (const type of ['harvey', 'compare', 'heatmap']) {
    const slide = await slideOf(example(type));
    assert.equal([...slide.matchAll(/<a:tbl>/g)].length, 1, type);
    const table = slide.match(/<a:tbl>[\s\S]*<\/a:tbl>/)?.[0] ?? '';
    const outside = slide.replace(table, '');
    // the row and column names are cells, not text boxes
    const rows = (example(type) as {rows: (string | {label: string})[]}).rows.map(r => typeof r === 'string' ? r : r.label);
    for (const r of rows) {
      assert.ok(table.includes(`<a:t>${r}</a:t>`), `${type}: ${r} in the table`);
      assert.ok(!outside.includes(`<a:t>${r}</a:t>`), `${type}: ${r} only in the table`);
    }
  }
  // a mark of compare() is the text of its cell
  assert.match((await slideOf(example('compare'))).match(/<a:tbl>[\s\S]*<\/a:tbl>/)?.[0] ?? '', /<a:t>[○△×◎]<\/a:t>/);
});

test('the frame of a Gantt chart is a PowerPoint table; the bars and arrows are shapes over it', async () => {
  const gantt = example('gantt') as {rows: ({label: string} | {section: string})[]};
  const slide = await slideOf(gantt);
  assert.equal([...slide.matchAll(/<a:tbl>/g)].length, 1);
  const table = slide.match(/<a:tbl>[\s\S]*<\/a:tbl>/)?.[0] ?? '', outside = slide.replace(table, '');
  for (const n of gantt.rows.map(r => 'section' in r ? r.section : r.label)) {
    assert.ok(table.includes(`<a:t>${n}</a:t>`), `${n} in the table`);
    assert.ok(!outside.includes(`<a:t>${n}</a:t>`), `${n} only in the table`);
  }
  assert.match(outside, /name="gantt bars"/);
  assert.ok(!/<p:grpSp>(?:(?!<\/p:grpSp>)[\s\S])*<a:tbl>/.test(slide));
});

test('swimlane and bpmn stay as they were: groups, lane names, no table (owner decision 2026-12-01)', async () => {
  const bpmn = await slideOf(example('bpmn'));
  assert.ok(!bpmn.includes('<a:tbl>'));
  assert.match(bpmn, /name="lane: /);
  const lanes = [{id: 'c', label: '顧客'}, {id: 's', label: '営業'}];
  const swim = await slideOf({type: 'swimlane', lanes, steps: [{id: 'o', lane: 'c', col: 1, title: '注文する'}, {id: 'r', lane: 's', col: 2, title: '受注する'}], flows: [{from: 'o', to: 'r'}]});
  assert.ok(!swim.includes('<a:tbl>'));
  assert.match(swim, /name="lanes"/);
});

test('compare: a note with no rating, the recommended column and its badge, 20 rows are all in the native table (ADR 0054 D9.4)', async () => {
  const rows = Array.from({length: 20}, (_, i) => `項目${i + 1}`);
  const cells = rows.map((_r, i) => [{mark: i % 2 ? '-' : '○', note: i % 3 ? '理由その' + i : '短い説明'}, {mark: '-', note: '評価なしの説明'}, {mark: '◎', note: '十分'}]);
  const slide = await slideOf({type: 'compare', corner: '比較軸', rows, cols: ['案A', '案B', '案C'], cells, highlight: ['案B']});
  const table = slide.match(/<a:tbl>[\s\S]*<\/a:tbl>/)?.[0] ?? '', outside = slide.replace(table, '');
  assert.equal([...slide.matchAll(/<a:tbl>/g)].length, 1);
  // 1 header row, the badge row, 20 rows
  assert.equal([...table.matchAll(/<a:tr /g)].length, 22);
  assert.ok(table.includes('<a:t>評価なしの説明</a:t>') && !outside.includes('評価なしの説明'));
  // the badge is on the slide, once, over the table, and not a cell
  assert.equal([...slide.matchAll(/<a:t>推奨<\/a:t>/g)].length, 1);
  assert.ok(outside.includes('<a:t>推奨</a:t>') && !table.includes('推奨'));
  // the head texts sit in the head row (middle), not pushed down by the badge's line: that row is as high as the text needs
  const [head, badge] = [...table.matchAll(/<a:tr h="(\d+)"/g)].map(m => Number(m[1]));
  assert.ok((head ?? 0) > 0 && (badge ?? 0) > 0);
});

test('namedAs and drawParts: a name is kind, text and DSL id; drawParts groups a native shape with its texts by part', async () => {
  const {namedAs} = await import('../lib/pptx/prims.ts');
  const {drawParts} = await import('../lib/pptx/fill.ts');
  assert.equal(namedAs('box', '注文', 'o1'), 'box: 注文 [o1]');
  assert.equal(namedAs('arrow', '', 'a → b'), 'arrow [a → b]');
  assert.equal(namedAs('legend', ''), 'legend');
  let n = 0;
  const ev = partStep('event', 0, '開始');
  const dot = '<p:sp><p:nvSpPr><p:cNvPr id="1" name="dot"/></p:nvSpPr></p:sp>';
  const xml = drawParts([{d: dot, geo: {kind: 'rect', r: {x: 0, y: 20, w: 8, h: 8}}, part: ev}],
    [{t: {text: '開始', x: 0, y: 14, anchor: 'start', size: 12, bold: false, color: '#000000'}, part: ev}], {sans: 'S', mono: 'M'}, () => ++n);
  assert.match(xml, /^<p:grpSp><p:nvGrpSpPr><p:cNvPr id="\d+" name="event: 開始"\/>[\s\S]*name="dot"[\s\S]*<a:t>開始<\/a:t>[\s\S]*<\/p:grpSp>$/);
});

test('assembleParts: when a shape left out of a part would be passed by a moving shape of its own part that it crosses, the part is not grouped', () => {
  let id = 100;
  const A = partStep('class', 'a', 'A');
  const r = (order: number, x: number, y: number, w: number, h: number, part: string[]): Piece => ({order, xml: `<p:sp><p:nvSpPr><p:cNvPr id="${order}" name="s${order}"/></p:nvSpPr></p:sp>`, part, geo: {kind: 'rect', r: {x, y, w, h}}});
  // the text (2) sticks out of the box (0) under Y (3); C (4) is on Y: every place clashes once, and moving the box past the text would cover it
  const left: Piece[] = [];
  const xml = assembleParts([r(0, 0, 0, 100, 100, [A]), r(1, 500, 0, 10, 10, []), r(2, 90, 10, 30, 10, [A]), r(3, 110, 0, 20, 30, []), r(4, 112, 5, 5, 5, [A])], () => id++, 0, left);
  assert.doesNotMatch(xml, /<p:grpSp>/);
  assert.deepEqual([...xml.matchAll(/id="(\d+)"/g)].map(m => Number(m[1])), [0, 1, 2, 3, 4]);
  assert.equal(left.length, 3);
});

test('an ordinary SVG carries no data-part: the parts are written only for the PowerPoint export (ADR 0054 D8)', async () => {
  for (const {type, example} of partCatalog()) {
    const r = await renderSpec({version: 1, title: '例', parts: [example]}, {config: {measure: 'font', fonts: JA_FONTS}});
    assert.ok(r.svg, type);
    assert.doesNotMatch(r.svg, /data-part/, type);
  }
});

test('assembleParts: two parts that move past each other do not swap two shapes that cross', () => {
  let id = 100;
  const A = partStep('x', 'a', 'A'), B = partStep('y', 'b', 'B');
  const r = (order: number, x: number, part: string[]): Piece => ({order, xml: `<p:sp><p:nvSpPr><p:cNvPr id="${order}" name="s${order}"/></p:nvSpPr></p:sp>`, part, geo: {kind: 'rect', r: {x, y: x % 100, w: 10, h: 10}}});
  // 0 (A) is under 3 (B) where they cross; 1 (B) is under 2 (A) where they cross. Each part alone finds a place (A at 2, B at 1), but
  // together they would draw 3 before 0
  const left: Piece[] = [];
  const xml = assembleParts([r(0, 0, [A]), r(1, 100, [B]), r(2, 105, [A]), r(3, 5, [B])], () => id++, 0, left);
  const ids = [...xml.matchAll(/cNvPr id="(\d+)"/g)].map(m => Number(m[1]));
  assert.ok(ids.indexOf(0) < ids.indexOf(3), xml);
  assert.ok(ids.indexOf(1) < ids.indexOf(2), xml);
  assert.equal(left.length, 1);
});

test('linesText joins wrapped lines, with a space only between two Latin words or numbers', async () => {
  const {linesText} = await import('../lib/pptx/prims.ts');
  assert.equal(linesText(['Customer', 'account']), 'Customer account');
  assert.equal(linesText(['原因の特定に時間がかか', 'った']), '原因の特定に時間がかかった');
  assert.equal(linesText(['DNS', 'example.com']), 'DNS example.com');
  assert.equal(linesText(['注文', 'ID']), '注文ID');
});

test('assembleParts: a part that cannot be one group keeps the groups inside it (ADR 0054 D9.1)', () => {
  let id = 100;
  const cell = partStep('cell', 0, 'A'), item = partStep('item', 0, 'x');
  const r = (order: number, x: number, part: string[]): Piece => ({order, xml: `<p:sp><p:nvSpPr><p:cNvPr id="${order}" name="s${order}"/></p:nvSpPr></p:sp>`, part, geo: {kind: 'rect', r: {x, y: 0, w: 10, h: 10}}});
  // the cell's frame (0) is covered by a line drawn after it (1) that its item's shapes (2, 3) do not touch: the cell is left out, the item is still a group
  const left: Piece[] = [];
  const xml = assembleParts([r(0, 0, [cell]), r(1, 5, []), r(2, 50, [cell, item]), r(3, 60, [cell, item]), r(4, 3, [cell])], () => id++, 0, left);
  assert.match(xml, /name="item: x"/);
  assert.ok(left.length > 0);
});

test('a tree branch nests in its parent branch, and a fishbone\'s bones are branches though no line joins them to the head (ADR 0054 D9.3)', async () => {
  const tree = {type: 'tree', root: {label: '根', children: [{label: 'A', children: [{label: 'A1', children: [{label: 'A1a'}]}, {label: 'A2'}]}, {label: 'B'}]}};
  const nodes = groups(treeOf(await slideOf(tree)));
  const a = nodes.find(g => g.name === 'branch: A');
  assert.ok(a?.kids?.some(k => k.name === 'branch: A1'), JSON.stringify(nodes.map(g => g.name)));
  assert.ok(!nodes.some(g => g.name === 'branch: B' || g.name === 'branch: 根'), 'a leaf and the root are no branches of their own');
});

test('assembleParts: pieces left out of two outer parts do not merge under one inner key (ADR 0054 D9.1)', () => {
  let id = 100;
  const A = partStep('cell', 'a', 'A'), B = partStep('cell', 'b', 'B'), row = partStep('row', 0, 'r');
  const r = (order: number, x: number, part: string[]): Piece => ({order, xml: `<p:sp><p:nvSpPr><p:cNvPr id="${order}" name="s${order}"/></p:nvSpPr></p:sp>`, part, geo: {kind: 'rect', r: {x, y: 0, w: 10, h: 10}}});
  // each cell's row piece is crossed by a shape drawn after it, so both cells give their pieces up; the two rows stay apart
  const xml = assembleParts([r(0, 0, [A, row]), r(1, 5, []), r(2, 0, [A]), r(3, 100, [B, row]), r(4, 105, []), r(5, 100, [B])], () => id++);
  assert.doesNotMatch(xml, /<p:grpSp>(?:(?!<\/p:grpSp>)[\s\S])*name="s0"(?:(?!<\/p:grpSp>)[\s\S])*name="s3"/);
});

test('inItem: a part is an item\'s by the kind of a step, not because a caption reads "item:"', async () => {
  const {inItem} = await import('../lib/pptx/quadrant.ts');
  assert.equal(inItem(partStep('cell', 0, 'line item: A')), false);
  assert.equal(inItem(`${partStep('cell', 0, 'A')}/${partStep('item', 'x', 'X')}`), true);
  assert.equal(inItem(undefined), false);
});

test('a canvas figure becomes a slide of the canvas size, its boxes still native shapes', async () => {
  const flow = {type: 'flowchart', nodes: [{id: 'a', label: '書く'}, {id: 'b', label: '読む'}], edges: [{from: 'a', to: 'b'}]};
  const r = await renderPptxEdge({...spec(flow), canvas: {width: 1920, height: 1080, minText: 20, fit: 'content'}}, realEngine(), {rasterize: () => PNG});
  assert.deepEqual(r.issues, []);
  assert.ok(r.pptx);
  assert.equal(r.pictures, 0);
  const size = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(unzipEntry(Buffer.from(r.pptx), 'ppt/presentation.xml').toString());
  assert.equal(size?.[1], '18288000', '1920px at 9525 EMU a px');
  assert.ok(Number(size?.[2]) > 0 && Number(size?.[2]) < 1080 * 9525, `fit content: as tall as the figure, under 1080px (cy ${size?.[2]})`);
  assert.equal(Number(size?.[2]) % 9525, 0, 'a whole number of px');
  const fixed = await renderPptxEdge({...spec(flow), canvas: {width: 1920, height: 1080, minText: 20}}, realEngine(), {rasterize: () => PNG});
  assert.match(unzipEntry(Buffer.from(fixed.pptx as Uint8Array), 'ppt/presentation.xml').toString(), /<p:sldSz cx="18288000" cy="10287000"/, 'without fit: the whole 1920x1080');
});

test('a gantt with plan and actual rows (ADR 0090 D6): shapes, not a picture; the actual bars and the legend are parts', async () => {
  const gantt = (actual: boolean) => ({type: 'gantt', today: '2026-10-28', ...(actual ? {actual: true} : {}), rows: [
    {section: '設計'},
    {id: 'req', label: '要件定義', start: '2026-10-05', end: '2026-10-16', ...(actual ? {actual: {start: '2026-10-05', end: '2026-10-20'}} : {})},
    {id: 'ui', label: '画面設計', start: '2026-10-19', end: '2026-10-30', after: 'req', ...(actual ? {actual: {start: '2026-10-21'}} : {})},
    {label: '結合テスト', start: '2026-11-02', days: 10, after: 'ui', ...(actual ? {} : {})},
    {label: 'リリース', start: '2026-11-16', milestone: true, ...(actual ? {actual: {start: '2026-10-02'}} : {})},
  ]});
  const twoXml = await slideOf(gantt(true)), oneXml = await slideOf(gantt(false));
  // the native table of ADR 0080 has equal rows and no legend: a plan-and-actual gantt is drawn as shapes, a one-lane gantt keeps its table
  assert.doesNotMatch(twoXml, /<a:tbl>/);
  assert.match(oneXml, /<a:tbl>/);
  const two = groups(treeOf(twoXml)), one = groups(treeOf(oneXml));
  const names = two.map(g => g.name);
  for (const p of ['task: ', 'axis', 'legend', 'entry: ']) assert.ok(names.some(n => n.startsWith(p)), `no group "${p}…" in ${names.join(', ')}`);
  assert.ok(names.some(n => n.startsWith('entry: ') && n.includes('予定')) && names.some(n => n.startsWith('entry: ') && n.includes('実績')));
  assert.ok(!one.some(g => g.name.startsWith('legend')), 'a one-lane gantt has no legend');
  // the task group holds the name and the plan bar; with an actual also the actual bar, and for one in progress its faded tip too (the bar crosses
  // today's line and stays in the group): 画面設計 is the name + plan + bar + tip
  const kids = (gs: Node[], label: string): number => (gs.find(g => g.name.startsWith('task: ') && g.name.includes(label))?.kids ?? []).length;
  assert.equal(kids(two, '画面設計'), 4, 'in progress: name, plan, actual bar and its faded tip');
  assert.equal(kids(two, '要件定義'), 3, 'done: name, plan and actual bar');
});
