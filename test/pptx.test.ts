import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {register} from 'node:module';
import test from 'node:test';
import {pyramidPptx} from '../lib/pptx/pyramid-band.ts';
import {timelinePptx} from '../lib/pptx/timeline-band.ts';
import {flowPptx} from '../lib/pptx/flow-band.ts';
import {pyramid as selectedPyramid} from '../lib/bands/pyramid.ts';
import {timeline as selectedTimeline} from '../lib/bands/timeline.ts';
import {chevron as selectedChevron} from '../lib/bands/chevron.ts';
import {groupSpan} from '../lib/pptx/group-span.ts';
import {groupPptx} from '../lib/pptx/box-bands.ts';
import {group as selectedGroup} from '../lib/bands/group.ts';
import {tablePptx} from '../lib/pptx/table-band.ts';
import {table as selectedTable} from '../lib/bands/table.ts';
import {renderBandsPptx} from '../lib/pptx/selective.ts';
import {boxPptx, rowPptx} from '../lib/pptx/box-bands.ts';
import {box as selectedBox} from '../lib/bands/box.ts';
import {row as selectedRow} from '../lib/bands/row.ts';
import {raw as selectedRaw} from '../lib/bands/raw.ts';
import {fitConnector, evalConnector, maxDeviation, type Pt} from '../lib/pptx/geom.ts';
import {zipStore} from '../lib/pptx/zip-node.ts';
import {crc32, zipEntries} from '../lib/pptx/zip.ts';
import {crc32 as zlibCrc32} from 'node:zlib';
import {emitPptx, fontFilesOf} from '../lib/pptx/emit.ts';
import {BAND_HANDLERS} from '../lib/pptx/bands.ts';
import {chartTableXml} from '../lib/pptx/table.ts';
import {putAt} from '../lib/charts-base.ts';
import {chartTableOf} from '../lib/pptx/chart-table.ts';
import {chartPptx} from '../lib/pptx/chart-band.ts';
import {ganttPptx} from '../lib/pptx/gantt-band.ts';
import {bandAnchor, overXml} from '../lib/pptx/table-overlay.ts';
import {bandName} from '../lib/pptx/band-fallback.ts';
import {ganttMarks, ganttTable} from '../lib/pptx/frame-tables.ts';
import {ROLES} from '../lib/tokens.ts';
import {groupFrameXml} from '../lib/pptx/shapes.ts';
import {NO_TONES} from '../lib/tokens.ts';
import {loadConfig} from '../lib/config.ts';
import {loadDiagram} from '../lib/load-source.ts';
import {checkDiagram, compare, diagram, harvey} from '../lib/dsl.ts';
import {renderDiagram} from '../lib/dsl/render.ts';
import {closeMeasurer} from '../lib/measure.ts';
import {xmlProblems} from '../lib/xml-check.ts';
import {unzipEntry, unzipNames} from './helpers/pptx/unzip.ts';
import {download, packageSchemaProblems, schemaCheckSkipped, slideSchemaProblems} from './helpers/pptx/xsd.ts';

register(new URL('../lib/resolve-hook.ts', import.meta.url));

test('connector fitter covers fixed 1..5-segment orthogonal cases', () => {
  const lengths = [37, -53, 79, -41, 61];
  for (let n = 1; n <= 5; n++) for (const horizontal of [true, false]) for (let mask = 0; mask < 1 << n; mask++) {
    const points: Pt[] = [{x: 300, y: 300}];
    let h = horizontal;
    for (let i = 0; i < n; i++) {
      const p = points[i]!, d = lengths[i]! * (mask & 1 << i ? -1 : 1);
      points.push(h ? {x: p.x + d, y: p.y} : {x: p.x, y: p.y + d}); h = !h;
    }
    const fit = fitConnector(points);
    assert.equal(fit.ok, true);
    if (fit.ok) assert.ok(maxDeviation(points, evalConnector(fit.x)) < 0.001);
  }
});

test('zip writer is byte deterministic and ignores wall clock', () => {
  const entries = [{name: 'a.txt', data: Buffer.from('same input')}, {name: 'b.xml', data: Buffer.from('<b/>')}];
  const a = zipStore(entries), b = zipStore(entries);
  assert.deepEqual(a, b);
  assert.equal(a.readUInt16LE(10), 0);
  assert.equal(a.readUInt16LE(12), ((2026 - 1980) << 9) | (1 << 5) | 1);
});

test('shape names are attribute-escaped and a zero-size group frame keeps a finite corner radius', () => {
  const xml = groupFrameXml(2, 'a"b&c', {x: 0, y: 0, w: 0, h: 40}, undefined, undefined, 1, NO_TONES);
  assert.ok(xml.includes('name="a&quot;b&amp;c"'));
  assert.ok(!xml.includes('Infinity') && !xml.includes('NaN'));
  assert.deepEqual(xmlProblems(`<r xmlns:p="p" xmlns:a="a">${xml}</r>`), []);
});

test('a font name with a quote cannot break the run attribute', async () => {
  const {runXml} = await import('../lib/pptx/text.ts');
  const xml = runXml('x', 14, false, false, 'FFFFFF', {sans: 'A"B', mono: 'M'});
  assert.ok(xml.includes('typeface="A&quot;B"'));
});

test('the package template already declares png and svg (packageEntries adds no Default)', async () => {
  const {packageEntries} = await import('../lib/pptx/package.ts');
  const types = new TextDecoder().decode(packageEntries({xml: '<x/>', cx: 1, cy: 1, pictures: []}, []).find(e => e.name === '[Content_Types].xml')!.data);
  assert.match(types, /Extension="png"/);
  assert.match(types, /Extension="svg"/);
  assert.throws(() => packageEntries({xml: '<x/>', cx: 1, cy: 1, pictures: [{svg: '', pngSvg: ''}]}, []), /1 pictures but 0 PNGs/);
});

test('lib/pptx/template.ts is the template folder as it is (run scripts/gen-pptx-template.ts after changing a file there)', async () => {
  const {TEMPLATE} = await import('../lib/pptx/template.ts');
  const dir = new URL('../lib/pptx/template/', import.meta.url);
  const files = (fs.readdirSync(dir, {recursive: true, withFileTypes: true}) as fs.Dirent[]).filter(e => e.isFile()).map(e => path.relative(dir.pathname, path.join(e.parentPath, e.name))).sort();
  assert.deepEqual(TEMPLATE.map(t => t.name), files);
  for (const t of TEMPLATE) assert.equal(t.text, fs.readFileSync(new URL(t.name, dir), 'utf8'), t.name);
});

test('the zip writer\'s own crc32 is zlib\'s, and an entry is stored when deflating does not make it smaller', () => {
  for (const s of ['', 'a', '<p:sld/>'.repeat(300)]) assert.equal(crc32(new TextEncoder().encode(s)), zlibCrc32(s));
  const data = new Uint8Array([1, 2, 3]);
  const zip = zipEntries([{name: 'x', data, deflated: new Uint8Array(10)}]);
  assert.equal(new DataView(zip.buffer).getUint16(8, true), 0);
  assert.deepEqual([...zip.subarray(31, 34)], [1, 2, 3]);
});

test('the schema check rejects a slide with a wrong element', {skip: schemaCheckSkipped()}, () => {
  const slide = '<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="x"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:prstGeom prst="notAShape"><a:avLst/></a:prstGeom></p:spPr></p:sp></p:spTree></p:cSld></p:sld>';
  assert.ok(slideSchemaProblems(slide).length > 0);
});

test('the schema download reports an HTTP error as one, after a second try', async () => {
  let calls = 0;
  const failing = (async () => { calls++; return new Response('blocked', {status: 403, statusText: 'Forbidden'}); }) as typeof fetch;
  await assert.rejects(download('https://example.invalid/x.zip', failing), /HTTP 403 Forbidden/);
  assert.equal(calls, 2);
  let n = 0;
  const flaky = (async () => (++n === 1 ? new Response('', {status: 503}) : new Response(new Uint8Array([7, 8])))) as typeof fetch;
  assert.deepEqual([...await download('https://example.invalid/x.zip', flaky)], [7, 8]);
});

test('every band type is either native (a function) or an image', () => {
  assert.equal(typeof BAND_HANDLERS.table, 'function');
  // a chart is native when it is a table (harvey, compare, heatmap), else drawn from its SVG
  assert.equal(typeof BAND_HANDLERS.chart, 'function');
  assert.ok(Object.keys(BAND_HANDLERS).length >= 30);
});

test('chartTableXml: a chart table as a PowerPoint table, each cell with its own fill, sides and anchor', () => {
  const xml = chartTableXml(7, 'heatmap', {x: 10, y: 20, colW: [40, 30, 30], rowH: [20, 24], size: 14, pitch: 18, cells: [
    [{lines: ['角'], align: 'start', valign: 'bottom', padX: 4, padY: 8, ink: 'muted'}, {lines: ['見出し'], align: 'middle', valign: 'middle', ink: 'text', bold: true, span: 2}, null],
    [{lines: ['行', '2行目'], align: 'start', valign: 'middle', ink: 'text', r: {stroke: 'border', sw: 2}},
      {lines: ['50%'], align: 'middle', valign: 'middle', ink: 'bg', fill: {key: 'accent', op: 0.5}, l: {stroke: 'bg', sw: 2}},
      {lines: [], align: 'middle', valign: 'middle', ink: 'muted', t: {stroke: 'border', sw: 2, dash: '3,3'}}],
  ]}, 1, {sans: 'S', mono: 'M'});
  assert.deepEqual(xmlProblems(xml), []);
  assert.match(xml, /^<p:graphicFrame>.*<p:cNvPr id="7" name="heatmap"\/>.*<a:off x="95250" y="190500"\/><a:ext cx="952500" cy="419100"\/>/);
  assert.equal([...xml.matchAll(/<a:gridCol /g)].length, 3);
  assert.match(xml, /<a:tc gridSpan="2">.*?<a:t>見出し<\/a:t>.*?<\/a:tc><a:tc hMerge="1">/);
  // the bottom-anchored corner: its inset less the line's descent below the baseline (0.2 of the pitch)
  assert.match(xml, /<a:t>角<\/a:t>.*?<a:tcPr marL="38100" marR="19050" marT="0" marB="41910" anchor="b">/);
  assert.match(xml, /<a:t>行<\/a:t><\/a:r><a:br\/>.*?<a:t>2行目<\/a:t>/);
  assert.match(xml, /<a:t>50%<\/a:t>.*?<a:srgbClr val="[0-9A-F]{6}"><a:alpha val="50000"\/><\/a:srgbClr><\/a:solidFill><\/a:tcPr>/);
  assert.match(xml, /<a:lnT w="19050"[^>]*>.*?<a:prstDash val="dash"\/>/);
  // a side with no rule and a cell with no fill say so, so no table style shows through
  assert.match(xml, /<a:lnL w="0"><a:noFill\/><\/a:lnL>/);
  assert.match(xml, /<a:noFill\/><\/a:tcPr>/);
  // an empty cell (and a merged one) holds a 1pt line with no insets, so PowerPoint does not grow a short row
  assert.match(xml, /<a:spcPts val="100"\/><\/a:lnSpc><\/a:pPr><a:endParaRPr lang="ja-JP" sz="100"\/><\/a:p><\/a:txBody><a:tcPr marL="0" marR="0" marT="0" marB="0"/);
  assert.match(xml, /<a:tc hMerge="1">.*?sz="100".*?<a:tcPr marL="0" marR="0" marT="0" marB="0"\/><\/a:tc>/);
  // a side two cells share: the rule only one of them asks for goes on both (the row name's right rule is the rating cell's left)
  const cells = [...xml.matchAll(/<a:tc[ >].*?<\/a:tc>/g)].map(m => m[0]);
  assert.match(cells[3] ?? '', /<a:lnR w="19050"/, 'the row name keeps its own right rule');
  assert.match(cells[4] ?? '', /<a:lnL w="19050"/, 'the rating cell keeps its own left rule (own wins over the neighbour\'s)');
  assert.match(cells[4] ?? '', /<a:lnR w="0"/, 'nothing to share on the right');
  assert.match(cells[1] ?? '', /<a:lnB w="0"/);
  const shared = chartTableXml(8, 't', {x: 0, y: 0, colW: [20, 20], rowH: [20, 20], size: 14, pitch: 18, cells: [
    [{lines: ['a'], align: 'middle', valign: 'middle', ink: 'text'}, {lines: ['b'], align: 'middle', valign: 'middle', ink: 'text', l: {stroke: 'border', sw: 1}}],
    [{lines: ['c'], align: 'middle', valign: 'middle', ink: 'text', t: {stroke: 'border', sw: 2, dash: '3,3'}}, {lines: ['d'], align: 'middle', valign: 'middle', ink: 'text'}],
  ]}, 1, {sans: 'S', mono: 'M'});
  const sc = [...shared.matchAll(/<a:tc[ >].*?<\/a:tc>/g)].map(m => m[0]);
  assert.match(sc[0] ?? '', /<a:lnR w="9525"/, 'a gets b\'s left rule as its right');
  assert.match(sc[0] ?? '', /<a:lnB w="19050"[^>]*>.*?<a:prstDash val="dash"\/>/, 'a gets c\'s dashed top as its bottom');
});

test('ganttTable: a column per stretch between ticks, a row per task or section; ganttMarks: the chart without its frame', () => {
  const text = (t: string, x: number, y: number, anchor: 'start' | 'middle', bold = false) => ({text: t, x, y, size: 14, bold, muted: false, anchor});
  const b = {type: 'gantt' as const, x: 0, y: 0, w: 400, h: 108, plot: {x1: 80, x2: 380, y1: 36, y2: 100}, ticks: [{x: 80}, {x: 230}],
    sections: [{x: 0, y: 36, w: 400, h: 32}], bars: [{x: 90, y: 75, w: 100, h: 18, label: 'T', tone: 'accent' as const}], actuals: [], deps: [],
    texts: [text('11/3', 80, 16, 'middle'), text('S', 8, 56, 'start', true), text('T', 8, 88, 'start')], anchors: [], labelBoxes: []};
  const t = ganttTable(b, ROLES);
  // edges 0 | 80 | 230 | 380 | 400: the tick at the plot's left is its edge, the one at 230 a rule
  assert.deepEqual(t.colW, [80, 150, 150, 20]);
  assert.deepEqual(t.rowH, [36, 32, 32, 8]);
  const [head, sec, task] = t.cells;
  assert.deepEqual(head?.map(c => !!c?.b), [false, true, true, false]);
  assert.deepEqual([sec?.[0]?.lines, sec?.[0]?.bold, sec?.[3]?.fill], [['S'], true, {key: 'code'}]);
  assert.deepEqual([task?.[0]?.lines, task?.[0]?.fill, task?.[2]?.l?.stroke, task?.[1]?.r?.stroke, task?.[3]?.l], [['T'], undefined, 'border', 'border', undefined]);
  const m = ganttMarks(b);
  assert.deepEqual([m.frame, m.sections, m.ticks, m.texts.map(x => x.text)], [false, [], [], ['11/3']]);
});


const has = (command: string): boolean => { try { execFileSync('sh', ['-c', `command -v ${command}`], {stdio: 'ignore'}); return true; } catch { return false; } };
for (const judge of ['judge-geom.ts', 'judge-glue.ts']) test(`LibreOffice outside judge: ${judge}`, {skip: !(has('soffice') && has('pdftocairo')), timeout: 180_000}, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-diagram-pptx-'));
  execFileSync(process.execPath, [path.resolve('test/helpers/pptx', judge), dir], {stdio: 'pipe', timeout: 150_000});
});

test('example PPTX files have sound slide relationships', async t => {
  for (const source of ['examples/arrow-weight.ts', 'examples/table-row-header.ts', 'examples/bars-bare.ts']) await t.test(source, async () => {
    const abs = path.resolve(source), config = loadConfig(path.dirname(abs));
    const regular = '/home/cuzic/.local/share/fonts/BIZ-UDGothicR.ttc', bold = '/home/cuzic/.local/share/fonts/BIZ-UDGothicB.ttc';
    const measured = fs.existsSync(regular) && fs.existsSync(bold) ? {...config, measure: 'font' as const, fonts: {sans: {regular: `${regular}#1`, bold: `${bold}#1`}, mono: {regular: `${regular}#0`, bold: `${bold}#0`}}} : config;
    const diagram = await loadDiagram(abs, measured);
    const rendered = await renderDiagram(diagram, {name: path.basename(source, '.ts') + '.svg', budget: 'cacheOnly'});
    const opts = {rasterFonts: fontFilesOf(measured.fonts)};
    const a = emitPptx(rendered.laidOut, opts), b = emitPptx(rendered.laidOut, opts);
    assert.deepEqual(a, b);
    const xml = unzipEntry(a, 'ppt/slides/slide1.xml').toString();
    assert.deepEqual(xmlProblems(xml), []);
    const ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m => m[1]!);
    assert.equal(new Set(ids).size, ids.length);
    for (const m of xml.matchAll(/<a:(?:stCxn|endCxn) id="(\d+)"/g)) assert.ok(ids.includes(m[1]!));
    // every part the schemas cover, not only the slide: presentation.xml had its notes master list after the slide list (pml.xsd's order is the other way)
    if (!schemaCheckSkipped()) assert.deepEqual(packageSchemaProblems(unzipNames(Buffer.from(a)).map(name => ({name, text: unzipEntry(a, name).toString()}))), []);
    try {
      execFileSync('xmllint', ['--noout', '-'], {input: xml, stdio: ['pipe', 'ignore', 'pipe']});
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  });
});

test.after(async () => { await closeMeasurer(); });

test('a plan-and-actual gantt through the selected entry: shapes with svgShapes; without it a picture, reported (ADR 0090 D6)', async () => {
  const {svgShapesXml} = await import('../lib/pptx/svg-shapes.ts');
  const {gantt: selectedGantt} = await import('../lib/bands/gantt.ts');
  const band = () => selectedGantt([
    {label: '設計', start: '2026-10-05', end: '2026-10-16', actual: {start: '2026-10-05', end: '2026-10-20'}},
    {label: '開発', start: '2026-10-19', end: '2026-10-30', actual: {start: '2026-10-21'}},
  ], {today: '2026-10-28', actual: true});
  const opts = {measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}), bands: {}};
  const shapes = await renderBandsPptx([band()], {...opts, svgShapes: svgShapesXml, strict: true});
  assert.deepEqual(shapes.fallbacks, []);
  const slide = unzipEntry(Buffer.from(shapes.pptx), 'ppt/slides/slide1.xml')!.toString('utf8');
  assert.doesNotMatch(slide, /<p:pic>/);
  assert.match(slide, />実績<\/a:t>/);
  await assert.rejects(renderBandsPptx([band()], {...opts, strict: true}), /picture fallback for gantt/);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64');
  const picture = await renderBandsPptx([band()], {...opts, rasterize: () => png});
  assert.deepEqual(picture.fallbacks, [{type: 'gantt'}]);
});

test('selected PPTX adapters preserve editable shapes and report picture fallbacks', async () => {
  const native = [selectedRow([selectedBox({title: 'Review'}), selectedBox({title: 'Done'})]), selectedBox({title: 'Finish'})];
  const raw = selectedRaw({h: 40, draw: ({x, y}) => `<rect x="${x}" y="${y}" width="24" height="24"/>`});
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    bands: {box: boxPptx, row: rowPptx},
  };
  const result = await renderBandsPptx(native, {...opts, strict: true});
  const slide = unzipEntry(Buffer.from(result.pptx), 'ppt/slides/slide1.xml')!.toString('utf8');
  assert.match(slide, /<p:grpSp>[\s\S]*<p:sp>[\s\S]*>Review<\/a:t>/);
  assert.doesNotMatch(slide, /<p:pic>/);
  assert.deepEqual(result.fallbacks, []);
  const beforeReveal = await renderBandsPptx([
    selectedRow([selectedBox({title: 'Visible'}), selectedBox({title: 'Hidden', reveal: 2})], {arrows: 'between'}),
  ], {...opts, stage: 1});
  const earlySlide = unzipEntry(Buffer.from(beforeReveal.pptx), 'ppt/slides/slide1.xml').toString();
  assert.match(earlySlide, />Visible<\/a:t>/);
  assert.doesNotMatch(earlySlide, /Hidden|row-arrow/);

  await assert.rejects(renderBandsPptx([...native, raw], {...opts, strict: true}), /raw/);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64');
  const withFallback = await renderBandsPptx([...native, raw], {...opts, bands: {...opts.bands, raw: () => undefined}, rasterize(svg, scale) {
    assert.match(svg, /<rect[^>]+width="24"/);
    assert.equal(scale, 2);
    return png;
  }});
  assert.deepEqual(withFallback.fallbacks, [{type: 'raw'}]);
  assert.deepEqual(unzipEntry(Buffer.from(withFallback.pptx), 'ppt/media/image1.png'), png);
  assert.match(unzipEntry(Buffer.from(withFallback.pptx), 'ppt/media/image1.svg')!.toString(), /<rect[^>]+width="24"/);
});

test('selective PPTX can embed a native editable table independently', async () => {
  const {pptx, fallbacks} = await renderBandsPptx([selectedTable([{label: 'Review'}], [['Done']])], {
    measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
    bands: {table: tablePptx}, strict: true,
  });
  const xml = unzipEntry(Buffer.from(pptx), 'ppt/slides/slide1.xml').toString();
  assert.match(xml, /<a:tbl>[\s\S]*>Done<\/a:t>/);
  assert.deepEqual(fallbacks, []);
});

test('selective PPTX groups nested bands only when a span adapter is supplied', async () => {
  const input = [selectedGroup(selectedGroup(selectedBox({title: 'Nested'}))), selectedBox({title: 'Outside'})];
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    bands: {group: groupPptx, box: boxPptx},
  };
  const plain = await renderBandsPptx(input, opts);
  const grouped = await renderBandsPptx(input, {...opts, spans: {group: groupSpan}});
  const slide = (bytes: Uint8Array) => unzipEntry(Buffer.from(bytes), 'ppt/slides/slide1.xml').toString();
  await assert.rejects(renderBandsPptx(input, {...opts, spans: {group: () => ({xml: '', count: -1})}}), /span must cover/);
  assert.doesNotMatch(slide(plain.pptx), /<p:grpSp>/);
  assert.equal([...slide(grouped.pptx).matchAll(/<p:grpSp>/g)].length, 2);
  assert.match(slide(grouped.pptx), />Nested<\/a:t>[\s\S]*<\/p:grpSp><\/p:grpSp>[\s\S]*>Outside<\/a:t>/);
});

test('selective PPTX composes separate flow, pyramid and timeline renderers', async () => {
  const result = await renderBandsPptx([
    selectedChevron([{label: 'Review'}, {label: 'Decide'}]),
    selectedPyramid(['Layers', 'Base']),
    selectedTimeline({unit: 'ms', from: 0, to: 100, events: [{at: 25, label: 'Finish'}]}),
  ], {
    measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
    bands: {chevron: flowPptx, pyramid: pyramidPptx, timeline: timelinePptx}, strict: true,
  });
  const xml = unzipEntry(Buffer.from(result.pptx), 'ppt/slides/slide1.xml').toString();
  assert.match(xml, />Review<\/a:t>[\s\S]*>Layers<\/a:t>[\s\S]*>Finish<\/a:t>/);
  assert.doesNotMatch(xml, /<p:pic>/);
  assert.deepEqual(result.fallbacks, []);
});

test('selected PPTX can convert unhandled SVG into editable shapes in strict mode', async () => {
  const {svgShapesXml} = await import('../lib/pptx/svg-shapes.ts');
  const {connect} = await import('../lib/bands/connect.ts');
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    svgShapes: svgShapesXml, strict: true,
  };
  const result = await renderBandsPptx([
    selectedBox({id: 'shape', title: 'Review'}), selectedBox({id: 'done', title: 'Done'}),
    connect('shape:bottom', 'done:top'),
  ], opts);
  const slide = unzipEntry(Buffer.from(result.pptx), 'ppt/slides/slide1.xml').toString();
  assert.deepEqual(result.fallbacks, []);
  assert.match(slide, /<p:grpSp>[\s\S]*<p:sp>/);
  assert.match(slide, /name="anchor-shape"/);
  assert.match(slide, /<a:stCxn id="\d+"/);
  assert.doesNotMatch(slide, /<p:pic>/);
  const unknown = selectedRaw({h: 40, draw: () => '<foreignObject width="10" height="20"/>'});
  await assert.rejects(renderBandsPptx([unknown], opts), /picture fallback for raw/);
});

test('PPTX fallback drawing shares the legacy SVG shape grouping', async () => {
  const {prepareBands} = await import('../lib/core.ts');
  const {drawBandFallback} = await import('../lib/pptx/band-fallback.ts');
  const {bandPicture} = await import('../lib/pptx/image-band-core.ts');
  const {withParts} = await import('../lib/parts.ts');
  const {svgShapesXml} = await import('../lib/pptx/svg-shapes.ts');
  const {fontsOf, planSlideWith} = await import('../lib/pptx/slide-core.ts');
  const {planSlide} = await import('../lib/pptx/slide.ts');
  const raw = selectedRaw({h: 40, draw: ({x, y}) =>
    `<rect x="${x}" y="${y}" width="24" height="24" fill="#666666"/>`});
  const title = 'Fallback';
  const {placed, emit} = await prepareBands([raw], {
    title, measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
  });
  const fonts = fontsOf();
  const selected = planSlideWith(placed, fonts, (band, ctx, index) => drawBandFallback(band, ctx, index,
    () => bandPicture(placed, band, index, figure => emit(withParts(figure), true)), svgShapesXml), {title});
  const legacy = planSlide(placed, fonts);
  assert.match(selected.xml, /<p:grpSp>[\s\S]*<p:sp>/);
  assert.deepEqual(selected.pictures, []);
  assert.equal(selected.xml, legacy.xml);
});

test('the caption adapter renders editable PPTX text without box adapters', async () => {
  const {caption} = await import('../lib/bands/caption.ts');
  const {captionPptx} = await import('../lib/pptx/caption-band.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const input = [caption('Review & approve', {align: 'left', mono: true})];
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    title: 'Review',
  };
  const {placed} = await prepareBands(input, opts);
  const rendered = await renderBandsPptx(input, {...opts, bands: {caption: captionPptx}, strict: true});
  const xml = unzipEntry(Buffer.from(rendered.pptx), 'ppt/slides/slide1.xml').toString();
  assert.equal(xml, planSlide(placed, fontsOf()).xml);
  assert.deepEqual(rendered.fallbacks, []);
  assert.match(xml, /<a:t>Review &amp; approve<\/a:t>/);
});

test('the banner adapter renders editable PPTX text without box adapters', async () => {
  const {banner} = await import('../lib/bands/banner.ts');
  const {boxPptx} = await import('../lib/pptx/box-band.ts');
  const {planSlideWith} = await import('../lib/pptx/slide-core.ts');
  const {bannerPptx} = await import('../lib/pptx/banner-band.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const input = [banner({headline: 'Review & approve', stamp: 'Draft'})];
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    title: 'Review',
  };
  const {placed} = await prepareBands(input, opts);
  const rendered = await renderBandsPptx(input, {...opts, bands: {banner: bannerPptx}, strict: true});
  const xml = unzipEntry(Buffer.from(rendered.pptx), 'ppt/slides/slide1.xml').toString();
  assert.equal(xml, planSlide(placed, fontsOf()).xml);
  const sharedBox = planSlideWith(placed, fontsOf(), (band, ctx) => {
    assert.equal(band.type, 'banner');
    return boxPptx(band, ctx) ?? assert.fail('a banner without an icon is drawn as shapes');
  }, {title: opts.title});
  assert.equal(xml, sharedBox.xml);
  assert.deepEqual(rendered.fallbacks, []);
  assert.match(xml, /<a:t>Draft<\/a:t>/);
  assert.match(xml, /<a:t>Review &amp; approve<\/a:t>/);
});

test('the standalone grid adapter preserves editable PPTX cells', async () => {
  const {grid} = await import('../lib/bands/grid.ts');
  const {gridPptx} = await import('../lib/pptx/grid-band.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const input = [grid([selectedBox({title: '比較 & 検討', span: 2}), selectedBox({title: '次の案'})], {cols: 2})];
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    title: 'Review',
  };
  const {placed} = await prepareBands(input, opts);
  const rendered = await renderBandsPptx(input, {...opts, bands: {grid: gridPptx}, strict: true});
  const xml = unzipEntry(Buffer.from(rendered.pptx), 'ppt/slides/slide1.xml').toString();
  assert.equal(xml, planSlide(placed, fontsOf()).xml);
  assert.deepEqual(rendered.fallbacks, []);
  assert.match(xml, /<a:t>比較 &amp; 検討<\/a:t>/);
});

test('selective PPTX embeds a data URI image with the legacy slide geometry', async () => {
  const {image} = await import('../lib/bands/image.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const input = [image('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', {
    id: 'picture', alt: 'Review', width: 240,
  })];
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    title: 'Review',
  };
  const prepared = await prepareBands(input, opts);
  const {plan, fallbacks, native} = planPreparedPptx(prepared, opts);
  const legacy = planSlide(prepared.placed, fontsOf());
  assert.equal(plan.xml, legacy.xml);
  assert.deepEqual(plan.pictures, legacy.pictures);
  assert.deepEqual(fallbacks, [{type: 'image', id: 'picture'}]);
  assert.equal(native, 0);
});

test('shared XML escaping preserves text and protects quoted attributes', async () => {
  const {escapeAttr, escapeXml} = await import('../lib/xml-escape.ts');
  assert.equal(escapeXml('比較 <A> & "B"'), '比較 &lt;A&gt; &amp; "B"');
  assert.equal(escapeAttr('比較 <A> & "B"'), '比較 &lt;A&gt; &amp; &quot;B&quot;');
});

test('selective PPTX legends preserve editable samples and the picture fallback', async () => {
  const {legend} = await import('../lib/bands/legend.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {legendPptx} = await import('../lib/pptx/legend-band.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {svgShapesXml} = await import('../lib/pptx/svg-shapes.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    title: '凡例',
  };
  const native = await prepareBands([legend([
    {label: 'レビュー & 承認', edge: 'and'},
    {label: '制約', edge: 'blocks'},
    {label: '強い関係', line: 'dotted', arrow: 'both', weight: 'strong'},
  ])], opts);
  const selected = planPreparedPptx(native, {...opts, bands: {legend: legendPptx}, strict: true});
  assert.equal(selected.plan.xml, planSlide(native.placed, fontsOf()).xml);
  assert.deepEqual(selected.fallbacks, []);
  assert.equal(selected.native, 1);
  assert.match(selected.plan.xml, /name="legend-and-arc"/);
  assert.match(selected.plan.xml, /<a:t>レビュー &amp; 承認<\/a:t>/);

  const gate = await prepareBands([legend([{label: 'AND gate', ftaGate: 'and'}])], opts);
  const fallback = planPreparedPptx(gate, {...opts, bands: {legend: legendPptx}});
  const legacy = planSlide(gate.placed, fontsOf());
  const compatible = planPreparedPptx(gate, {...opts, bands: {legend: legendPptx}, svgShapes: svgShapesXml});
  assert.equal(compatible.plan.xml, legacy.xml);
  assert.deepEqual(compatible.plan.pictures, legacy.pictures);
  assert.deepEqual(fallback.fallbacks, [{type: 'legend'}]);
  assert.equal(fallback.plan.pictures.length, 1);
  assert.match(fallback.plan.xml, /<p:pic>/);
});

test('the individual cause, state and tree adapters preserve legacy slide XML', async () => {
  const {causeTree} = await import('../lib/bands/cause.ts');
  const {flowchart} = await import('../lib/bands/states.ts');
  const {tree} = await import('../lib/bands/tree.ts');
  const {causePptx} = await import('../lib/pptx/cause-band.ts');
  const {statesPptx} = await import('../lib/pptx/states-band.ts');
  const {treePptx} = await import('../lib/pptx/tree-band.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const nodes = [{id: 'a', label: 'レビュー'}, {id: 'b', label: '承認'}];
  const edges = [{from: 'a', to: 'b'}];
  const opts = {
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
    title: '審査',
  };
  const fixtures = [
    {band: causeTree(nodes, edges), adapters: {cause: causePptx}},
    {band: flowchart(nodes, edges), adapters: {states: statesPptx}},
    {band: tree({label: 'レビュー', children: [{label: '承認'}]}), adapters: {tree: treePptx}},
  ];
  for (const {band, adapters} of fixtures) {
    const prepared = await prepareBands([band], opts);
    const selected = planPreparedPptx(prepared, {...opts, bands: adapters, strict: true});
    assert.equal(selected.plan.xml, planSlide(prepared.placed, fontsOf()).xml, band.type);
    assert.equal(selected.native, 1, band.type);
    assert.deepEqual(selected.fallbacks, [], band.type);
  }
});

test('the selective quadrant adapter preserves editable axes and item labels', async () => {
  const {quadrant} = await import('../lib/bands/quadrant.ts');
  const {quadrantPptx} = await import('../lib/pptx/quadrant-band.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const opts = {
    title: '四象限',
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
  };
  const input = quadrant.preset('bcg', {items: [{label: 'レビュー & 承認', cell: [0, 0]}]});
  const prepared = await prepareBands([input], opts);
  const selected = planPreparedPptx(prepared, {...opts, bands: {quadrant: quadrantPptx}, strict: true});
  assert.equal(selected.plan.xml, planSlide(prepared.placed, fontsOf()).xml);
  assert.deepEqual(selected.fallbacks, []);
  assert.match(selected.plan.xml, /name="axes"/);
  assert.match(selected.plan.xml, /<a:t>レビュー &amp; 承認<\/a:t>/);
});

test('the selective swimlane span preserves lane and step grouping in PPTX', async () => {
  const {swimlane} = await import('../lib/bands/swimlane.ts');
  const {swimlaneSpan} = await import('../lib/pptx/swimlane-span.ts');
  const {boxPptx} = await import('../lib/pptx/box-band.ts');
  const {svgShapesXml} = await import('../lib/pptx/svg-shapes.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const opts = {
    title: '作業の流れ',
    measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}),
  };
  const input = swimlane([{id: 'team', label: '担当'}], [{id: 'review', lane: 'team', title: 'レビュー'}], {id: 'process'});
  const prepared = await prepareBands(input, opts);
  const selected = planPreparedPptx(prepared, {...opts, spans: {swimlane: swimlaneSpan}, bands: {box: boxPptx}, svgShapes: svgShapesXml, strict: true});
  assert.equal(selected.plan.xml, planSlide(prepared.placed, fontsOf()).xml);
  assert.deepEqual(selected.fallbacks, []);
  assert.match(selected.plan.xml, /name="swimlane[^"]*"[\s\S]*name="lanes"[\s\S]*<a:t>レビュー<\/a:t>/);
});

test('a ruled harvey (with notes): the highlighted column\'s box is marked to go under the table; its Harvey balls over it', async () => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue'}).add(harvey(['価格', '機能'], ['A 社', 'B 社'], [[[4, '安い'], 2], [2, [4, '多い']]], {highlight: ['A 社']})));
  const chart = laidOut.laidOut.find(b => b.type === 'chart') as {items: {k: string; at?: string; stroke?: string; sw?: number}[]};
  const box = chart.items.find(it => it.k === 'rect' && it.stroke === 'accent' && it.sw === 2);
  assert.equal(box?.at, 'under');
  assert.ok(chart.items.some(it => it.at === 'over'), 'the balls');
  assert.equal(chart.items.filter(it => it.at === 'under').length, 1);
});

test('chartTableOf: a compare table has a head row, the badge row, and a note with no rating across both columns of its cell', async () => {
  const {laidOut} = await checkDiagram(diagram({theme: 'blue'}).add(compare(['価格', '機能'], ['A 社', 'B 社'], [[['◎', '安い'], ['-', '説明だけ']], [['△', '高い'], null]], {highlight: ['A 社']})));
  const chart = laidOut.laidOut.find(b => b.type === 'chart') as {tableSrc?: Parameters<typeof chartTableOf>[0]};
  assert.ok(chart.tableSrc);
  const t = chartTableOf(chart.tableSrc);
  // corner + 2 columns of (rating, note); head, badge, 2 rows
  assert.equal(t.colW.length, 5);
  assert.equal(t.cells.length, 4);
  // the head row is as high as its text needs: the badge line is a row of its own, so the head text is not pushed down
  assert.ok((t.rowH[0] ?? 0) > 0 && (t.rowH[1] ?? 0) > 0);
  assert.deepEqual(t.cells[2]?.map(c => c?.lines.join('') ?? null), ['価格', '◎', '安い', '説明だけ', null]);
  assert.equal(t.cells[2]?.[3]?.span, 2);
  assert.equal(t.cells[2]?.[3]?.r, undefined);
  // the table has no cell for the badge: it is a shape over it
  assert.ok(!JSON.stringify(t).includes('推奨'));
});

test('the table adapters leave a band to the picture fallback when the slide cannot draw a band alone (no overlay)', () => {
  const ctx = {next: () => 1, glue: new Map(), count: new Map()} as never;
  assert.equal(chartPptx({tableSrc: ['heatmap'], items: [], type: 'chart'} as never, ctx, 0), undefined);
  assert.equal(ganttPptx({type: 'gantt'} as never, ctx, 0), undefined);
  assert.equal(overXml({} as never, ctx, 0, 'marks'), undefined);
  assert.equal(bandAnchor({x: 0, y: 0, w: 1, h: 1} as never, ctx), '');
  assert.match(bandAnchor({id: 'a', x: 0, y: 0, w: 1, h: 1} as never, ctx), /name="anchor-a"/);
  assert.equal(bandName(ctx, 'chart'), 'chart'); assert.equal(bandName(ctx, 'chart'), 'chart 2');
});

test('putAt marks only the items its draw adds', () => {
  const items: {k: string; at?: string}[] = [{k: 'rect'}];
  const c = {items} as never as Parameters<typeof putAt>[0];
  putAt(c, 'under', () => { items.push({k: 'rect'}, {k: 'text'}); });
  assert.deepEqual(items.map(i => i.at), [undefined, 'under', 'under']);
});

test('a line broken at a space keeps the space at its end, in a box and a table cell; a word broken in two gets none', async () => {
  const {breakSpaces} = await import('../lib/pptx/text.ts');
  assert.deepEqual(breakSpaces('git revert で戻す', ['git', 'revert で戻す']), ['git ', 'revert で戻す']);
  assert.deepEqual(breakSpaces('abcdefgh', ['abcd', 'efgh']), ['abcd', 'efgh'], 'a word broken in two');
  assert.deepEqual(breakSpaces('a\nb', ['a', 'b']), ['a', 'b'], 'a written line break');
  assert.deepEqual(breakSpaces('長い文です', ['長い…']), ['長い…'], 'lines that are not the text in order');
  assert.deepEqual(breakSpaces('大阪府\u3000名古屋市', ['大阪府', '名古屋市']), ['大阪府\u3000', '名古屋市'], 'the space the text had');
  const {table, box, em} = await import('../lib/dsl.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const d = diagram({theme: 'blue', width: 360}).add(box({title: 'Use git revert to undo the merge commit safely'}), box({body: ['Undo it with ', em.b('git'), ' revert, then push the new commit']}), box({title: 'Centred git revert words wrap here too', align: 'center'}), box({body: ['東京都\u3000', em.b('大阪府'), '\u3000名古屋市\u3000福岡市\u3000札幌市\u3000仙台市\u3000広島市']}),
    table([{label: 'Command'}, {label: 'Note', flex: 3}], [['git revert', 'Creates a new commit that undoes an earlier commit safely']]));
  const {laidOut} = await renderDiagram(d, {name: 'w.svg', budget: 'cacheOnly'});
  const texts = [...planSlide(laidOut, fontsOf()).xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(m => m[1]);
  assert.ok(texts.join('').includes('Undo it with git revert, then push the new commit'), 'a line with spans: the space in its last span');
  assert.ok(!texts.some(t => /[^ -~]+ $/.test(t ?? '') && /市|府/.test(t ?? '')), 'an ideographic space stays one in a line with spans');
  assert.ok(!texts.some(t => t?.endsWith(' ') && /Centred|wrap here/.test(t)), 'a centred line gets no space');
  assert.ok(texts.length > 6 && texts.join('').includes('Use git revert to undo the merge commit safely') && texts.join('').includes('Creates a new commit that undoes an earlier commit safely'), JSON.stringify(texts));
});

test('an image band puts its labels over the picture as editable shapes (ADR 0145)', async () => {
  const {image} = await import('../lib/bands/image.ts');
  const {connect} = await import('../lib/bands/connect.ts');
  const {prepareBands} = await import('../lib/core.ts');
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const {imagePptx} = await import('../lib/pptx/image-labels.ts');
  assert.equal(BAND_HANDLERS.image, imagePptx);
  const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const webp = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
  const opts = {measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}), title: 'Labels'};
  const plan = async (bands: Parameters<typeof prepareBands>[0], handler: unknown = imagePptx) => {
    const handlers = BAND_HANDLERS as Record<string, unknown>, was = handlers['image'];
    handlers['image'] = handler;
    try { return planSlide((await prepareBands(bands, opts)).placed, fontsOf()); } finally { handlers['image'] = was; }
  };

  const labelled = await plan([
    image(gif, {id: 'pic', alt: 'Room', width: 320, labels: [{text: 'Window', at: [0.1, 0.1]}], marks: [{rect: [0.5, 0.5, 0.2, 0.2], note: 'Pot'}]}),
    selectedBox({id: 'next', title: 'Next'}), connect('pic', 'next'),
  ]);
  assert.equal(labelled.pictures.length, 1);
  assert.doesNotMatch(labelled.pictures[0]!.svg, /Window|Pot/);
  for (const t of ['Window', 'Pot']) assert.match(labelled.xml, new RegExp(`<a:t>${t}</a:t>`));
  // the picture first, then the band's invisible anchor, then the labels over them, named after the picture and the band's id
  const at = (re: RegExp) => labelled.xml.search(re);
  assert.ok(at(/<p:pic>/) < at(/name="anchor-pic"/) && at(/name="anchor-pic"/) < at(/name="image-0 labels/));
  assert.match(labelled.xml, /name="image-0 labels[^"]*pic/);
  // the connector glues to the anchor; nothing inside the labels group is glued (a note's leader ends at a mark's corner)
  const anchorId = labelled.xml.match(/<p:cNvPr id="(\d+)" name="anchor-pic"/)![1];
  assert.match(labelled.xml, new RegExp(`<a:stCxn id="${anchorId}"`));
  const group = labelled.xml.slice(at(/name="image-0 labels/), labelled.xml.indexOf('</p:grpSp>', at(/name="image-0 labels/)));
  assert.match(group, /<p:cxnSp>|prstGeom prst="line"|name="line"/);
  assert.doesNotMatch(group, /Cxn id=/);

  // a cover over a picture that cannot be baked (WebP) stays in the picture: no labels group, the cover in the picture's svg
  const covered = await plan([image(webp, {alt: 'Room', width: 320, redact: [{rect: [0.1, 0.1, 0.3, 0.3]}], labels: [{text: 'Window', at: [0.6, 0.6]}]})]);
  assert.doesNotMatch(covered.xml, /labels/);
  assert.match(covered.pictures[0]!.svg, /<rect [^>]*width=[\s\S]*Window/);

  // a band that cannot be split (a zoom draws it again through a <use>, which svgShapesXml does not read) is placed as before, and the shapes after it keep their ids
  const zoomed = [image(gif, {alt: 'Room', width: 320, zooms: [{rect: [0.1, 0.1, 0.2, 0.2]}], labels: [{text: 'Window', at: [0.6, 0.6]}]}), selectedBox({title: 'After'})];
  const [split, whole] = [await plan(zoomed), await plan(zoomed, 'image')];
  assert.equal(split.xml, whole.xml);
  assert.doesNotMatch(split.xml, /labels/);
});

test('splitAtPicture keeps the picture alone and refuses what it cannot layer', async () => {
  const {splitAtPicture} = await import('../lib/pptx/image-labels.ts');
  const head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title>';
  const img = '<image x="0" y="0" width="10" height="10" href="data:,"/>';
  const split = splitAtPicture(`${head}<defs><clipPath id="c"><rect width="5" height="5"/></clipPath></defs>${img}<text x="1" y="2">A</text></svg>`);
  assert.ok(split);
  assert.match(split.picture, /<image[^>]*\/>\n<\/svg>$/);
  assert.doesNotMatch(split.picture, /<text/);
  assert.doesNotMatch(split.over, /<image/);
  assert.match(split.over, /<text x="1" y="2">A<\/text>/);
  assert.equal(splitAtPicture(`${head}<rect width="10" height="10"/>${img}</svg>`), undefined);
  assert.equal(splitAtPicture(`${head}${img}${img}</svg>`), undefined);
  assert.equal(splitAtPicture(`${head}</svg>`), undefined);
});
