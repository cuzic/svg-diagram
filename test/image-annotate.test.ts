// image() annotations for screen shots: notes with leader lines, badges outside the outline, crop and px units, zooms, redaction,
// clicks, the small-text warning, and diagram({spotlight}) as a list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {checkDiagram, closeMeasurer, diagram, image, renderDiagram} from '../lib/dsl.ts';
import {geometryChecks} from '../lib/geometry-checks.ts';
import {segHits, wrapNote} from '../lib/image.ts';
import {imageLayoutFindings} from '../lib/verify-image.ts';
import type {LaidOutImage} from '../lib/types/image.ts';
import {kitchenPng, makePng} from './helpers/png.ts';

process.env['SVG_DIAGRAM_STRICT_WIDTH'] = '1';
test.after(() => closeMeasurer());

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'image-annotate-'));
const kitchen = path.join(dir, 'kitchen.png');
fs.writeFileSync(kitchen, kitchenPng()); // 240 x 160
type Box = {x: number; y: number; w: number; h: number};
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const laid = async (opts: Parameters<typeof image>[1], d = diagram({theme: 'blue', title: '台所'})) => {
  const r = await checkDiagram(d.add(image(kitchen, opts)));
  return {img: r.laidOut.laidOut.find(b => b.type === 'image') as LaidOutImage, verdict: r.verdict, laidOut: r.laidOut};
};
const MARKS = [
  {id: 'pot', rect: [0.16, 0.42, 0.24, 0.3], tone: 'danger', label: '1', note: '火の元。鍋を置いたまま離れない'},
  {id: 'window', rect: [0.62, 0.12, 0.3, 0.38], label: '2', note: {text: '窓', side: 'below'}},
] as const;

test('a note sits on the picture clear of every mark and plate, and its line runs from its edge to its own outline', async () => {
  const {img, verdict} = await laid({alt: 'x', width: 600, badge: 'auto', marks: [...MARKS]});
  assert.deepEqual(verdict.problems, []);
  assert.equal(img.notes.length, 2);
  for (const n of img.notes) {
    assert.ok(n.x >= img.x && n.y >= img.y && n.x + n.w <= img.x + img.w && n.y + n.h <= img.y + img.h, 'inside the picture');
    for (const m of img.marks) assert.ok(!overlaps(n, m), 'clear of the marks');
    for (const p of img.plates) assert.ok(!overlaps(n, p), 'clear of the plates');
    const own = img.marks[n.mark]!, [x1, y1, x2, y2] = n.line;
    const onEdge = (px: number, py: number, r: Box) => (Math.abs(px - r.x) < 1 || Math.abs(px - r.x - r.w) < 1 || Math.abs(py - r.y) < 1 || Math.abs(py - r.y - r.h) < 1) && px >= r.x - 1 && px <= r.x + r.w + 1 && py >= r.y - 1 && py <= r.y + r.h + 1;
    assert.ok(onEdge(x1, y1, n), 'the line starts on the note\'s edge (it does not cross its words)');
    assert.ok(onEdge(x2, y2, own), 'and ends on its own outline');
    for (const [k, m] of img.marks.entries()) if (k !== n.mark) assert.ok(!segHits(n.line, m), 'the line passes through no other outline');
  }
  const below = img.notes.find(n => n.mark === 1)!, win = img.marks[1]!;
  assert.ok(below.y >= win.y + win.h, 'side: below is honoured');
});

test('the SVG draws each note on an opaque plate (the lint finds nothing to say) with a halo under its line', async () => {
  const r = await renderDiagram(diagram({theme: 'blue', title: '台所'}).add(image(kitchen, {alt: 'x', width: 600, badge: 'auto', marks: [...MARKS]})), {name: 'k.svg', budget: 'cacheOnly'});
  assert.deepEqual(r.verdict.problems, []);
  const g = geometryChecks(r.svg)!;
  assert.deepEqual(g.contrast, []);
  assert.equal(g.overflow, null);
  assert.match(r.svg, /stroke="#ffffff" stroke-width="6"/i);
});

test('badge: outside-left puts the number beside the outline; auto keeps it off the outline and inside the picture', async () => {
  const {img} = await laid({alt: 'x', width: 480, marks: [{rect: [0.4, 0.4, 0.2, 0.2], label: '1', badge: 'outside-left'}, {rect: [0.7, 0.1, 0.2, 0.2], label: '2'}], badge: 'auto'});
  const [one, two] = img.plates, [m1, m2] = img.marks;
  assert.ok(one!.x + one!.w <= m1!.x, 'left of its outline');
  assert.ok(!overlaps(two!, m2!) && !overlaps(two!, m1!), 'auto: off every outline');
  const inside = await laid({alt: 'x', width: 480, marks: [{rect: [0.4, 0.4, 0.2, 0.2], label: '1'}]});
  assert.equal(inside.img.plates[0]!.x, inside.img.marks[0]!.x, 'the default is unchanged: the outline\'s top-left corner');
});

test("notes: 'right' puts them in a column beside a narrower picture, each as near its mark's height as it can", async () => {
  const {img, verdict} = await laid({alt: 'x', notes: 'right', notesWidth: 200, marks: [MARKS[0], {...MARKS[1], note: '窓'}, {rect: [0.7, 0.6, 0.2, 0.2], note: '床'}]});
  assert.deepEqual(verdict.problems, []);
  assert.ok(img.w <= 940 - 200 - 24);
  for (const n of img.notes) { assert.ok(n.x >= img.x + img.w + 24 - 0.5); assert.equal(n.w, 200); }
  const [a, b, c] = [...img.notes].sort((p, q) => p.y - q.y);
  assert.ok(a!.y + a!.h <= b!.y && b!.y + b!.h <= c!.y, 'stacked without overlap');
  assert.ok(img.outer && img.outer.w > img.w);
});

test('crop and units: px — the picture is the crop, marks are counted in the file\'s pixels, and the file is cut to the crop', async () => {
  const {img} = await laid({alt: 'x', width: 480, units: 'px', crop: [60, 40, 120, 80], marks: [{rect: [90, 60, 30, 20]}]});
  assert.equal(img.w, 480); assert.equal(img.h, 320, 'the crop\'s aspect');
  assert.equal(img.scale, 4);
  const m = img.marks[0]!;
  assert.deepEqual([m.x - img.x, m.y - img.y, m.w, m.h], [120, 80, 120, 80]);
  assert.equal(img.file, undefined, 'the cut file is drawn as it is');
  const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(kitchen, {alt: 'x', width: 480, units: 'px', crop: [60, 40, 120, 80]})), {name: 'c.svg', budget: 'cacheOnly'});
  const uri = /href="data:image\/png;base64,([^"]+)"/.exec(r.svg)![1]!, png = Buffer.from(uri, 'base64');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [120, 80], 'only the crop is embedded');
  assert.ok(png.length < fs.statSync(kitchen).size);
  assert.equal(geometryChecks(r.svg)!.overflow, null);
  await assert.rejects(laid({alt: 'x', units: 'px', crop: [0, 0, 300, 80]}), /crop .* is not inside the file \(240x160px\)/);
  await assert.rejects(laid({alt: 'x', units: 'px', crop: [60, 40, 120, 80], marks: [{rect: [0, 0, 10, 10]}]}), /mark 1 rect .* is not inside the picture/);
});

test('scale draws the file at so many px per pixel, and says how much wider the diagram must be when it does not fit', async () => {
  const {img} = await laid({alt: 'x', scale: 2});
  assert.deepEqual([img.w, img.h], [480, 320]);
  await assert.rejects(laid({alt: 'x', scale: 2, notes: 'right', notesWidth: 280, marks: [{rect: [0, 0, 0.2, 0.2], note: 'a'}]}, diagram({theme: 'blue', width: 600, title: 't'})), /make the diagram \d+px wider/);
  assert.throws(() => image(kitchen, {alt: 'x', scale: 2, width: 100}), /scale, or width/);
});

test('clamp: true cuts a mark that reaches past the edge to the picture, with a warning', async () => {
  const {img, verdict} = await laid({alt: 'x', width: 480, units: 'px', clamp: true, marks: [{rect: [-4, -4, 50, 50]}]});
  assert.deepEqual([img.marks[0]!.x - img.x, img.marks[0]!.y - img.y], [0, 0]);
  assert.ok(verdict.findings.some(f => f.rule === 'image-mark-clamped'));
  assert.throws(() => image(kitchen, {alt: 'x', units: 'px', marks: [{rect: [-4, -4, 50, 50]}]}), /clamp: true cuts/);
  await assert.rejects(laid({alt: 'x', width: 480, units: 'px', marks: [{rect: [200, 100, 50, 50]}]}), /not inside the picture/);
});

test('notes and badges keep off the picture\'s own text, read from its pixels', async () => {
  // a white screen with "text" (black and white stripes) on its left half, and a mark in the middle
  const page = path.join(dir, 'page.png');
  fs.writeFileSync(page, makePng(320, 160, (x, y) => (x < 150 && (y % 6 < 2) && x % 4 < 3 ? [0, 0, 0] : [255, 255, 255])));
  const r = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(page, {alt: 'x', width: 320, badge: 'auto', marks: [{rect: [0.45, 0.4, 0.1, 0.2], label: '1', note: '左の字を隠さない'}]})));
  const pic = r.laidOut.laidOut.find(b => b.type === 'image') as LaidOutImage;
  const note = pic.notes[0]!, badge = pic.plates[0]!;
  assert.ok(note.x >= pic.x + 150, 'the note is on the blank right half');
  assert.ok(badge.x >= pic.x + 150, 'so is the number');
  assert.equal(note.covers, undefined);
  // a note sent onto the text is reported
  const forced = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(page, {alt: 'x', width: 320, marks: [{rect: [0.45, 0.4, 0.1, 0.2], note: {text: '字の上', at: [0.05, 0.1]}}]})));
  assert.ok(forced.verdict.findings.some(f => f.rule === 'image-note-covers-content'));
});

test('a note wraps between phrases and keeps a bracketed phrase on one line', () => {
  const w = (a: string) => [...a].length * 14;
  assert.deepEqual(wrapNote('結合した Excel ファイル(押すと右に開く)', 160, w).at(-1), '(押すと右に開く)');
  for (const line of wrapNote('表の一番下の行(下の見出し)を見る', 160, w)) assert.doesNotMatch(line, /見出$|^し/);
});

test('the <desc> leaves out a picture\'s alt that is the figure\'s title', async () => {
  const r = await renderDiagram(diagram({theme: 'blue', title: '台所の絵'}).add(image(kitchen, {alt: '台所の絵', width: 240})), {name: 'k.svg', budget: 'cacheOnly'});
  assert.doesNotMatch(r.svg, /画像: 台所の絵/);
  const other = await renderDiagram(diagram({theme: 'blue', title: '台所'}).add(image(kitchen, {alt: '台所の絵', width: 240})), {name: 'k.svg', budget: 'cacheOnly'});
  assert.match(other.svg, /画像: 台所の絵/);
});

test('a zoom draws the region enlarged in a window tied to it by a line; its id is an anchor', async () => {
  const {img, laidOut} = await laid({alt: 'x', width: 600, zooms: [{id: 'z', rect: [0.1, 0.1, 0.2, 0.15], scale: 2}]});
  const z = img.zooms[0]!;
  assert.equal(Math.round(z.w / z.src.w), 2);
  assert.ok(!overlaps(z, z.src), 'the window does not cover its own region');
  assert.ok(img.anchors.some(a => a.id === 'z'));
  const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(kitchen, {alt: 'x', width: 600, zooms: [{rect: [0.1, 0.1, 0.2, 0.15]}]})), {name: 'z.svg', budget: 'cacheOnly'});
  assert.match(r.svg, /<image id="(svgd-pic-[\d-]+)"[\s\S]*<use href="#\1" transform="translate\([^)]+\) scale\(2\)"/);
  assert.equal((r.svg.match(/data:image\/png/g) ?? []).length, 1, 'the file is embedded once');
  void laidOut;
});

test('redact is baked into the picture: a fill keeps its tone over it, a blur needs no filter, and nothing warns (ADR 0129)', async () => {
  const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(kitchen, {alt: 'x', width: 480, redact: [{rect: [0, 0, 0.3, 0.2]}, {rect: [0.5, 0.5, 0.2, 0.2], style: 'blur'}]})), {name: 'r.svg', budget: 'cacheOnly'});
  assert.ok(!r.verdict.findings.some(f => f.rule === 'image-redact-embedded'));
  assert.doesNotMatch(r.svg, /<feGaussianBlur/);
  assert.match(r.svg, /<rect x="\d+" y="\d+" width="144" height="64" fill="#/);
  assert.ok(!r.svg.includes(kitchenPng().toString('base64').slice(40, 120)), 'the file is rebuilt, not embedded as it was');
});

test('clicks draw a pointer and a ripple at the point', async () => {
  const {img} = await laid({alt: 'x', width: 480, clicks: [{at: [0.5, 0.5]}]});
  assert.deepEqual([img.clicks[0]!.x - img.x, img.clicks[0]!.y - img.y], [240, 160]);
  const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(image(kitchen, {alt: 'x', width: 480, clicks: [{at: [0.5, 0.5]}]})), {name: 'k.svg', budget: 'cacheOnly'});
  assert.match(r.svg, /<polygon points="0,0 0,20/);
});

test('image-text-small: the file\'s text drawn under 10px (textPx), or the picture under minScale', async () => {
  const small = (await laid({alt: 'x', width: 120, textPx: 14})).verdict.findings.filter(f => f.rule === 'image-text-small');
  assert.equal(small.length, 1);
  assert.match(small[0]!.message, /50%.*7\.0px/);
  assert.equal((await laid({alt: 'x', width: 480, textPx: 14})).verdict.findings.filter(f => f.rule === 'image-text-small').length, 0);
  assert.equal((await laid({alt: 'x', width: 180, minScale: 0.8})).verdict.findings.filter(f => f.rule === 'image-text-small').length, 1);
  assert.equal((await laid({alt: 'x', width: 120})).verdict.findings.filter(f => f.rule === 'image-text-small').length, 0, 'off unless asked');
});

test('diagram({spotlight}) takes a list of ids; a note dims with its mark', async () => {
  const {img} = await laid({alt: 'x', width: 600, marks: [...MARKS]}, diagram({theme: 'blue', title: 't', spotlight: ['window']}));
  assert.equal(img.notes.find(n => n.mark === 0)!.dim, true);
  assert.equal(img.notes.find(n => n.mark === 1)!.dim, false);
  assert.throws(() => diagram({theme: 'blue', spotlight: 3 as never}), /a list of ids/);
});

test('the options are checked when image() is called', () => {
  assert.throws(() => image(kitchen, {alt: 'x', marks: [{rect: [0, 0, 0.1, 0.1], note: ''}]}), /note has no text/);
  assert.throws(() => image(kitchen, {alt: 'x', marks: [{rect: [0, 0, 0.1, 0.1], note: {text: 'a', side: 'up' as never}}]}), /side must be one of/);
  assert.throws(() => image(kitchen, {alt: 'x', badge: 'corner' as never}), /badge must be one of/);
  assert.throws(() => image(kitchen, {alt: 'x', notesWidth: 200}), /give notes: 'right' or 'left'/);
  assert.throws(() => image(kitchen, {alt: 'x', zooms: [{rect: [0, 0, 0.1, 0.1], scale: 1}]}), /scale must be more than 1/);
  assert.throws(() => image(kitchen, {alt: 'x', crop: [0.5, 0, 0.6, 1]}), /crop must be/);
  assert.doesNotThrow(() => image(kitchen, {alt: 'x', units: 'px', marks: [{rect: [10, 10, 300, 20]}]}), 'px are judged against the file when it is read');
  assert.throws(() => image(kitchen, {alt: 'x', marks: [{id: 'a', rect: [0, 0, 0.1, 0.1]}], zooms: [{id: 'a', rect: [0, 0, 0.1, 0.1]}]}), /unique/);
});

test('imageLayoutFindings: a note that found no free place is a warning naming what it covers', () => {
  const base = {type: 'image', x: 0, y: 0, w: 100, h: 60, href: '', alt: 'x', bytes: 0, marks: [], plates: [], notes: [], zooms: [], redact: [], clicks: [], anchors: [], scale: 1} as unknown as LaidOutImage;
  assert.deepEqual(imageLayoutFindings(base), []);
  const clash = {...base, notes: [{x: 0, y: 0, w: 40, h: 20, lines: ['説明'], size: 14, tone: 'solid', ink: 'accent', line: [0, 0, 1, 1], mark: 0, clash: 'mark 2'}]} as unknown as LaidOutImage;
  const [f] = imageLayoutFindings(clash);
  assert.equal(f?.rule, 'image-note-covers');
  assert.match(f!.message, /covers mark 2/);
});

test('a note with a side tries the others when that side has no room; with notes: \'right\', a note with a side goes over the picture', async () => {
  // a mark at the picture's top edge: nothing fits above it
  const {img} = await laid({alt: 'x', width: 480, marks: [{rect: [0.4, 0, 0.2, 0.2], note: {text: '上には入らない', side: 'above'}}]});
  const n = img.notes[0]!;
  assert.equal(n.clash, undefined);
  assert.ok(n.y >= img.y, 'inside the picture');
  const col = await laid({alt: 'x', width: 480, notes: 'right', marks: [{rect: [0.1, 0.4, 0.2, 0.2], note: {text: '写真の上', side: 'right'}}, {rect: [0.6, 0.1, 0.2, 0.2], note: '列'}]});
  const over = col.img.notes.find(n => n.mark === 0), inCol = col.img.notes.find(n => n.mark === 1);
  assert.ok(over!.x + over!.w <= col.img.x + col.img.w, 'the note with a side is over the picture');
  assert.ok(inCol!.x >= col.img.x + col.img.w, 'the other is in the column');
});

test('prepareImage leaves alone what resvg cannot read (WebP), and a picture with nothing over it', async () => {
  const {prepareImage} = await import('../lib/image-file.ts');
  const webp = {type: 'image', src: 'x.webp', href: 'data:image/webp;base64,UklGRg==', naturalW: 400, naturalH: 300, bytes: 25000, alt: 'x', crop: [0, 0, 0.5, 0.5], marks: [{rect: [0, 0, 0.1, 0.1]}]} as never as Parameters<typeof prepareImage>[0];
  prepareImage(webp);
  assert.equal(webp.cut, undefined); assert.equal(webp.content, undefined); assert.match(webp.href!, /^data:image\/webp/);
  const plain = {type: 'image', src: 'k.png', href: `data:image/png;base64,${fs.readFileSync(kitchen).toString('base64')}`, naturalW: 240, naturalH: 160, bytes: 1000, alt: 'x'} as never as Parameters<typeof prepareImage>[0];
  prepareImage(plain);
  assert.equal(plain.content, undefined, 'no map without marks, zooms or a crop');
});

test('the default label inside the outline is not reported as covering the picture: it sits on what it marks by design', async () => {
  const page = path.join(dir, 'busy.png');
  fs.writeFileSync(page, makePng(320, 160, (x, y) => ((y % 4 < 2) && x % 3 < 2 ? [0, 0, 0] : [255, 255, 255])));
  const r = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(page, {alt: 'x', width: 320, marks: [{rect: [0.3, 0.3, 0.3, 0.3], label: '1'}]})));
  assert.ok(!r.verdict.findings.some(f => f.rule === 'image-note-covers-content'));
});

test('numbers (ADR 0136 D1): marks without a label are numbered from start; a label of their own or label: false takes no number', async () => {
  const at = (k: number) => [0.05 + k * 0.22, 0.4, 0.15, 0.2] as const;
  const {img} = await laid({alt: 'x', width: 600, numbers: {start: 5}, marks: [{rect: at(0)}, {rect: at(1), label: 'A'}, {rect: at(2), label: false}, {rect: at(3)}]});
  assert.deepEqual(img.plates.map(p => [p.text, p.mark]), [['5', 0], ['A', 1], ['6', 3]]);
  const one = await laid({alt: 'x', width: 600, numbers: true, marks: [{rect: at(0)}, {rect: at(1)}]});
  assert.deepEqual(one.img.plates.map(p => p.text), ['1', '2']);
  const none = await laid({alt: 'x', width: 600, marks: [{rect: at(0)}, {rect: at(1), label: false}, {rect: at(2), label: '2'}]});
  assert.deepEqual(none.img.plates.map(p => p.text), ['2'], 'without numbers, nothing is numbered');
  assert.deepEqual((await laid({alt: 'x', width: 600, numbers: false, marks: [{rect: at(0)}]})).img.plates, [], 'numbers: false is as when left out');
  for (const bad of [{start: -1}, {start: 1.5}, {start: '5'}, {start: 2 ** 60}, 'yes', {}]) assert.throws(() => image(kitchen, {alt: 'x', numbers: bad as never}), /numbers must be true, false or \{start: n\}/);
  assert.throws(() => image(kitchen, {alt: 'x', marks: [{rect: at(0), label: ''}]}), /label must be text or false/);
  assert.throws(() => image(kitchen, {alt: 'x', marks: [{rect: at(0), label: true as never}]}), /label must be text or false/);
});

test('a badge placed by hand on the picture\'s text: the warning names the free place badge: \'auto\' finds (ADR 0136 D2)', async () => {
  // text (stripes) on the left half; the mark's left side is on it, its right side is blank
  const page = path.join(dir, 'half.png');
  fs.writeFileSync(page, makePng(320, 160, (x, y) => (x < 150 && (y % 6 < 2) && x % 4 < 3 ? [0, 0, 0] : [255, 255, 255])));
  const mark = {rect: [0.5, 0.4, 0.1, 0.2] as const, label: '1'};
  const warn = async (badge: 'outside-left' | 'auto') => (await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(page, {alt: 'x', width: 320, marks: [{...mark, badge}]})))).verdict.findings.filter(f => f.rule === 'image-note-covers-content').map(f => f.message);
  const [msg] = await warn('outside-left');
  assert.match(msg!, /outside-top is free: badge: 'auto' on that mark alone puts it there/);
  assert.deepEqual(await warn('auto'), [], 'and auto does put it where it hides nothing');
  // another mark's plate (placed by hand) already sits there, before or after this one: that place is not offered
  const above = {rect: [0.5, 0.05, 0.1, 0.1] as const, label: '2', badge: 'outside-bottom' as const};
  for (const [k, ms] of [[{...mark, badge: 'outside-left' as const}, above], [above, {...mark, badge: 'outside-left' as const}]].entries()) {
    const r = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(page, {alt: 'x', width: 320, marks: ms})));
    const m = r.verdict.findings.find(f => f.rule === 'image-note-covers-content' && f.message.includes('"1"'))!.message;
    assert.doesNotMatch(m, /outside-top is free/);
    // after it: auto (which keeps off only the plates before it) would take that place, so nothing is offered
    if (k === 0) assert.match(m, /choose its place for that mark alone/);
  }
  // nowhere free: the old advice
  const busy = path.join(dir, 'busy2.png');
  fs.writeFileSync(busy, makePng(320, 160, (x, y) => ((y % 4 < 2) && x % 3 < 2 ? [0, 0, 0] : [255, 255, 255])));
  const r = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(image(busy, {alt: 'x', width: 320, marks: [{...mark, badge: 'outside-left'}]})));
  assert.match(r.verdict.findings.find(f => f.rule === 'image-note-covers-content')!.message, /choose its place for that mark alone/);
});

test('a note in the column whose line would cross another outline aims at a clear height of its mark (ADR 0136 D3)', async () => {
  const marks = [{rect: [0.05, 0.4, 0.2, 0.2], note: '左の枠'}, {rect: [0.5, 0.35, 0.2, 0.2]}] as const;
  for (const notes of ['right', 'left'] as const) {
    const ms = notes === 'right' ? marks : [{rect: [0.75, 0.4, 0.2, 0.2], note: '右の枠'}, marks[1]] as const;
    const {img, verdict} = await laid({alt: 'x', width: 600, notes, marks: [...ms]});
    const n = img.notes[0]!, own = img.marks[0]!, [, y1, , y2] = n.line;
    assert.ok(!segHits(n.line, img.marks[1]!, 4), `${notes}: the line passes the other outline`);
    assert.ok(y2 >= own.y && y2 <= own.y + own.h && y1 >= n.y && y1 <= n.y + n.h, 'and still runs from the note to its own mark');
    assert.ok(!verdict.findings.some(f => f.rule === 'image-note-covers'), 'no warning');
  }
  // a thin mark with nothing in the way keeps its level line at its middle
  const thin = await laid({alt: 'x', width: 600, notes: 'right', marks: [{rect: [0.05, 0.4, 0.2, 0.02], note: '細い枠'}]});
  const [, ty1, , ty2] = thin.img.notes[0]!.line, tm = thin.img.marks[0]!;
  assert.equal(ty1, ty2); assert.equal(ty2, tm.y + tm.h / 2);
  // only the ends of the mark's height are clear: the line aims there (6px off the corner)
  // (a 42px mark: the 4px steps from the middle reach 9px from the top; the other outline starts 15px below the top, so only 6px clears it by 8px)
  const probe = await laid({alt: 'x', width: 600, notes: 'right', marks: [{rect: [0.05, 0.3, 0.2, 0.105], note: '端だけ空く'}]});
  const pm = probe.img.marks[0]!, k = pm.h / 0.105; // drawn px per unit of the picture's height
  const edge = await laid({alt: 'x', width: 600, notes: 'right', marks: [{rect: [0.05, 0.3, 0.2, 0.105], note: '端だけ空く'}, {rect: [0.5, 0.3 + 15 / k, 0.2, 0.4]}]});
  const [, , , ey] = edge.img.notes[0]!.line;
  assert.equal(ey, edge.img.marks[0]!.y + 6, 'the edge height is tried');
  assert.ok(!edge.verdict.findings.some(f => f.rule === 'image-note-covers'));
  // the other outline spans the mark's whole height: no clear height, so the line and the warning stay
  const {verdict} = await laid({alt: 'x', width: 600, notes: 'right', marks: [{rect: [0.05, 0.4, 0.2, 0.2], note: '左の枠'}, {rect: [0.5, 0.3, 0.2, 0.4]}]});
  assert.ok(verdict.findings.some(f => f.rule === 'image-note-covers'));
});

test('a zoom of a region inside a mark: its line ends in that mark, which is not "another outline" (ADR 0136 D3)', async () => {
  for (const notes of ['over', 'right'] as const) {
    const {verdict} = await laid({alt: 'x', width: 600, notes, marks: [{rect: [0.1, 0.1, 0.5, 0.5]}], zooms: [{rect: [0.15, 0.15, 0.1, 0.1]}]});
    assert.ok(!verdict.findings.some(f => f.rule === 'image-note-covers'), notes);
    // a zoom a little larger than the mark it shows: that mark is inside the region, not in the line's way
    for (const pad of [0.005, 0.015]) {
      const inner = await laid({alt: 'x', width: 600, notes, marks: [{rect: [0.2, 0.2, 0.1, 0.1]}], zooms: [{rect: [0.2 - pad, 0.2 - pad, 0.1 + 2 * pad, 0.1 + 2 * pad]}]});
      assert.deepEqual(inner.verdict.findings.filter(f => f.rule === 'image-note-covers').map(f => f.message), [], `${notes} ${pad}`);
    }
  }
  // a mark flush with the region's edge is inside it: a zoom with a side keeps that side
  for (const side of ['left', 'right'] as const) {
    const flush = await laid({alt: 'x', width: 600, marks: [{rect: side === 'left' ? [0.4, 0.35, 0.03, 0.12] : [0.49, 0.35, 0.03, 0.12]}], zooms: [{rect: [0.4, 0.35, 0.12, 0.12], side, scale: 1.2}]});
    const z = flush.img.zooms[0]!;
    assert.ok(side === 'left' ? z.x + z.w <= z.src.x : z.x >= z.src.x + z.src.w, `side: ${side} is kept`);
  }
  // a mark that only overlaps the region, and that the line runs through, is still another outline
  const {verdict} = await laid({alt: 'x', width: 600, notes: 'right', marks: [{rect: [0.3, 0.1, 0.4, 0.8]}], zooms: [{rect: [0.1, 0.4, 0.25, 0.1]}]});
  assert.ok(verdict.findings.some(f => f.rule === 'image-note-covers'));
});
