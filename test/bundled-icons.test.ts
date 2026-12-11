// ADR 0096 D2: the icons svg-diagram ships, a spec part's `icon`, and the icons as PowerPoint shapes. A spec draws the same bundled icon in
// any project; the TypeScript DSL takes the bundled one only where the project has not installed that name.
import test from 'node:test';
import assert from 'node:assert/strict';
import {BUNDLED_ICON_NAMES, BUNDLED_ICONS, bundledGlyph, bundledIcon, isBundledIcon} from '../lib/icons-bundled.ts';
import {box, diagram, icon} from '../lib/dsl.ts';
import {renderSpec} from '../lib/spec-render.ts';
import {validateSpec} from '../lib/spec.ts';
import {iconField, withIconGlyphs} from '../lib/spec-icon.ts';
import {iconElementXml, iconPaths, iconPictureWarnings, iconShapesXml} from '../lib/pptx/icon-shape.ts';
import {svgPathSteps} from '../lib/pptx/svg-path.ts';
import {boxIconDrawable} from '../lib/pptx/box-band.ts';
import {boxIconAt} from '../lib/box-step-geometry.ts';
import {NO_TONES, PALETTE} from '../lib/tokens.ts';
import type {LaidOutBox} from '../lib/types/text-bands.ts';
import {parseXml} from '../lib/svg-dom.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {configureMeasure} from '../lib/measure.ts';
import {renderDiagram} from '../lib/dsl/render.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const spec = (part: object) => ({version: 1, title: 'icons', parts: [part]});
/** A project icon of the same name as a bundled one, in the filled-path form. */
const PROJECT_PERSON = {version: 1 as const, icons: {person: {vb: [0, 0, 24] as [number, number, number], d: 'M4 4h16v16H4Z', from: 'file:person.svg', license: 'local'}}};
const PARTS: Record<string, object> = {
  steps: {type: 'steps', numbered: true, items: [{title: '申請', icon: 'file'}, {title: '審査', icon: 'person'}, {title: '承認', icon: 'gate'}]},
  flowchart: {type: 'flowchart', dir: 'right', nodes: [{id: 'a', label: '受け付ける', icon: 'mail'}, {id: 'b', label: '下書き', icon: 'robot'}], edges: [{from: 'a', to: 'b'}]},
  swimlane: {type: 'swimlane', lanes: [{id: 'h', label: '人'}, {id: 'm', label: '機械'}], steps: [{id: 's1', lane: 'h', title: '依頼する', icon: 'note'}, {id: 's2', lane: 'm', title: 'まとめる', icon: 'robot', col: 2}], flows: [{from: 's1', to: 's2'}]},
  swimlaneAuto: {type: 'swimlane', cols: 'auto', lanes: [{id: 'c', label: '顧客'}, {id: 's', label: '店舗'}], steps: [{id: 'st', lane: 'c', kind: 'start', title: '注文'}, {id: 'chk', lane: 's', title: '確認', icon: 'monitor'}, {id: 'e', lane: 'c', kind: 'end', title: '受け取り'}], flows: [{from: 'st', to: 'chk'}, {from: 'chk', to: 'e'}]},
  sequence: {type: 'sequence', actors: [{id: 'u', label: '利用者', icon: 'person'}, {id: 's', label: '画面', icon: 'browser'}], steps: [{from: 'u', to: 's', label: '開く'}]},
  board: {type: 'board', areas: ['a b'], nodes: [{id: 'a', title: '予定', icon: 'calendar'}, {id: 'b', title: '締め切り', icon: 'clock'}], links: [{from: 'a', to: 'b'}]},
};

test('the fourteen bundled icons: one stroked path each, on a 24 grid, that the PowerPoint path reader takes', () => {
  assert.deepEqual(BUNDLED_ICON_NAMES, ['person', 'robot', 'monitor', 'browser', 'mail', 'calendar', 'folder', 'file', 'clock', 'note', 'pin', 'key', 'gate', 'dial']);
  for (const n of BUNDLED_ICON_NAMES) {
    const g = BUNDLED_ICONS[n];
    assert.deepEqual(g.vb, [0, 0, 24]);
    assert.match(g.body ?? '', /^<path d="[^"]+" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"\/>$/, n);
    const d = /d="([^"]+)"/.exec(g.body ?? '')?.[1] ?? '';
    const pts = svgPathSteps(d).steps.flatMap(s => s.pts);
    assert.ok(pts.length > 1 && pts.every(p => p.x >= 0 && p.x <= 24 && p.y >= 0 && p.y <= 24), `${n} stays on its grid`);
    assert.equal(iconPaths(g, 0, 0, 24)?.length, 1, n);
  }
  assert.equal(isBundledIcon('person'), true);
  assert.equal(isBundledIcon('toString'), false);
  assert.equal(bundledGlyph('nothing'), undefined);
  assert.deepEqual({from: bundledIcon('key').from, license: bundledIcon('key').license}, {from: 'bundled:key', license: 'bundled'});
  assert.deepEqual(iconField('here').enum, BUNDLED_ICON_NAMES);
  assert.deepEqual(withIconGlyphs([{title: 'a', icon: 'key'}, {title: 'b'}, 'c']), [{title: 'a', icon: 'key', iconGlyph: BUNDLED_ICONS.key}, {title: 'b'}, 'c']);
});

test('a spec\'s icon: a bundled name only, and only where the DSL draws one (not on a decision, an event or a gateway)', () => {
  for (const [name, part] of Object.entries(PARTS)) assert.deepEqual(validateSpec(spec(part)), [], name);
  const at = (part: object) => validateSpec(spec(part)).map(x => x.path);
  assert.deepEqual(at({type: 'steps', items: [{title: 'a', icon: 'shield'}, {title: 'b'}]}), ['parts[0].items[0].icon']);
  assert.deepEqual(at({type: 'flowchart', nodes: [{id: 'q', kind: 'decision', label: 'はい？', icon: 'key'}], edges: []}), ['parts[0].nodes[0].icon']);
  assert.deepEqual(at({type: 'swimlane', cols: 'auto', lanes: [{id: 'a', label: 'A'}], steps: [{id: 's', lane: 'a', kind: 'start', title: '始め', icon: 'key'}, {id: 't', lane: 'a', title: '作業'}], flows: [{from: 's', to: 't'}]}), ['parts[0].steps[0].icon']);
  assert.deepEqual(at({type: 'board', areas: ['a'], nodes: [{id: 'a', kind: 'caption', text: '説明', icon: 'key'}]}), ['parts[0].nodes[0].icon']);
});

test('a spec draws the bundled icon in any project: the same bytes with a project icon of that name installed or not', async () => {
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  for (const [name, part] of Object.entries(PARTS)) {
    const plain = await renderSpec(spec(part));
    icon.use(PROJECT_PERSON);
    try {
      const inProject = await renderSpec(spec(part));
      assert.equal(inProject.svg, plain.svg, name);
    } finally { icon.use(undefined); }
    assert.match(plain.svg ?? '', /data-icon="/, name);
  }
});

test('the TypeScript DSL: a project icon wins over the bundled one of its name; a name the project lacks is the bundled one', async () => {
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const draw = async () => (await renderDiagram(diagram({theme: 'blue', title: 't'}).add(box({title: '担当', icon: 'person'})), {name: 'x.svg', budget: 'cacheOnly'})).svg;
  icon.use({version: 1, icons: {}});
  try {
    assert.match(await draw(), /stroke-linecap="round"[^>]*\/><\/g>/, 'the bundled person, a stroked path');
    assert.deepEqual(icon.has('person'), {path: false, bundled: true, emoji: true});
    icon.use(PROJECT_PERSON);
    assert.match(await draw(), /<path d="M4 4h16v16H4Z"/, 'the project\'s person');
    assert.deepEqual(icon.has('person'), {path: true, bundled: true, emoji: true});
  } finally { icon.use(undefined); }
});

test('PowerPoint: each part with icons stays native shapes, each icon a freeform inside its node', async () => {
  for (const [name, part] of Object.entries(PARTS)) {
    const r = await renderDeckPptxEdge({slides: [{title: name, figure: spec(part)}]}, realEngine(), {rasterize: () => PNG});
    assert.deepEqual(r.issues, [], name);
    assert.ok(r.pptx, name);
    const xml = unzipEntry(Buffer.from(r.pptx), 'ppt/slides/slide1.xml').toString();
    const want = JSON.stringify(part).match(/"icon":/g)?.length ?? 0;
    assert.equal((xml.match(/<p:pic>/g) ?? []).length, 0, `${name}: no picture`);
    assert.equal((xml.match(/name="icon [a-z]+"/g) ?? []).length, want, `${name}: one freeform per icon`);
    assert.match(xml, /<a:custGeom>.*?<a:path w="\d+" h="\d+" fill="none">.*?<a:ln w="\d+" cap="rnd">/s, name);
  }
});

test('icon shapes: the place and size iconSvg gives; a filled project icon is filled; anything else is no shape, said once', () => {
  const g = BUNDLED_ICONS.folder, paths = iconPaths(g, 100, 50, 48);
  const pts = paths?.flatMap(p => p.steps.flatMap(s => s.pts)) ?? [];
  assert.ok(pts.every(p => p.x >= 100 && p.x <= 148 && p.y >= 50 && p.y <= 98));
  assert.equal(paths?.[0]?.strokePx, 4, 'the line is 2 on the 24 grid, 4 at 48px');
  assert.deepEqual(iconPaths({vb: [0, 0, 24], d: 'M2 2h20v20H2zM8 8v8h8V8z', rule: 'evenodd'}, 0, 0, 24)?.map(p => [p.fill, p.strokePx, p.evenodd]), [[true, undefined, true]]);
  assert.equal(iconPaths({vb: [0, 0, 24], body: '<circle cx="12" cy="12" r="9"/>'}, 0, 0, 24), null);
  assert.equal(iconPaths({vb: [0, 0, 24], body: '<path d="M2 2h4" fill="#ff0000"/>'}, 0, 0, 24), null);
  assert.equal(iconPaths({vb: [0, 0, 24], body: '<path d="M2 2h4"/>', fixed: true}, 0, 0, 24), null);
  // a box's icon: left of the title at 32px, or centred above it, in its tone's text colour (muted when dimmed)
  const b = {x: 100, y: 40, w: 200, h: 80, icon: 'key'} as unknown as LaidOutBox;
  const left = boxIconAt(b, 'blue', NO_TONES), top = boxIconAt({...b, iconAt: 'top'}, 'blue', NO_TONES);
  assert.equal(left.size, 32);
  assert.ok(left.x > 100 && left.x < 140 && left.y > 40);
  assert.equal(top.x + top.size / 2, 200);
  assert.equal(boxIconAt({...b, dim: true}, 'blue', NO_TONES).color, PALETTE.muted);
  let n = 10;
  assert.equal((iconShapesXml(() => n++, 'key', BUNDLED_ICONS.key, 0, 0, 24, '#1F2328')?.match(/<p:sp>/g) ?? []).length, 1);
  // as iconSvg writes them into a figure's SVG (svgShapesXml reads these)
  const el = (s: string) => parseXml(`<svg xmlns="http://www.w3.org/2000/svg">${s}</svg>`).children.find(c => typeof c !== 'string') as ReturnType<typeof parseXml>;
  const placed = iconElementXml(el('<g transform="translate(10 20) scale(2)" fill="#123456" aria-hidden="true" data-icon="key"><path d="M2 2h4" fill="none" stroke="#123456" stroke-width="2"/></g>'), () => n++);
  assert.deepEqual(placed?.rect, {x: 14, y: 24, w: 8, h: 0});
  assert.match(placed?.xml ?? '', /<a:ln w="\d+" cap="flat"><a:solidFill><a:srgbClr val="123456"\/>/);
  assert.equal(iconElementXml(el('<g transform="translate(0 0) scale(1)" fill="#123456" data-icon="x"><circle r="2"/></g>'), () => n++), null);
  assert.equal(iconElementXml(el('<g transform="rotate(5)" fill="#123456" data-icon="x"><path d="M0 0h1" stroke="#123456"/></g>'), () => n++), null);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><g transform="translate(0 0) scale(1)" fill="#123456" data-icon="logo"><circle r="2"/></g><g transform="translate(0 0) scale(1)" fill="#123456" data-icon="logo"><circle r="2"/></g><path d="M0 0h2" transform="translate(0 0) scale(1)" fill="#123456" data-icon="ok"/></svg>';
  assert.deepEqual(iconPictureWarnings(svg).map(w => w.split(' cannot')[0]), ['icon "logo"']);
});

test('icon shapes from a project\'s icon: packed arc flags, a cut-short path, hit areas, line ends; a box keeps its icon by being a picture', async () => {
  // svgo packs an arc's flags into the next number ("0118" is flags 0 and 1, then 18)
  const packed = svgPathSteps('M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z').steps.flatMap(s => s.pts);
  assert.ok(packed.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 2.9 && p.x <= 21.1 && p.y >= 2.9 && p.y <= 21.1));
  assert.throws(() => svgPathSteps('M0 0L5'), /a number is missing/);
  assert.equal(iconPaths({vb: [0, 0, 24], d: 'M0 0L5'}, 0, 0, 24), null, 'not NaN shapes: a picture');
  // a path that draws nothing (fill none, no line) is no shape, here and in the figure's SVG alike
  const hit = {vb: [0, 0, 24] as [number, number, number], body: '<path fill="none" d="M0 0h24v24H0z"/><path d="M4 4h16v16H4z"/>'};
  assert.equal(iconPaths(hit, 0, 0, 24)?.length, 1);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><g transform="translate(0 0) scale(1)" fill="#123456" data-icon="hit"><path fill="none" d="M0 0h24v24H0z"/><path d="M4 4h16v16H4z"/></g></svg>';
  assert.deepEqual(iconPictureWarnings(svg), []);
  // the line's ends and corners are the path's own (SVG's defaults butt and miter when it says none)
  let n = 1;
  const butt = iconShapesXml(() => n++, 'x', {vb: [0, 0, 24], body: '<path d="M2 2h20" fill="none" stroke="currentColor"/>'}, 0, 0, 24, '#000000') ?? '';
  assert.match(butt, /cap="flat">.*<a:miter lim="800000"\/><\/a:ln>/);
  assert.match(iconShapesXml(() => n++, 'key', BUNDLED_ICONS.key, 0, 0, 24, '#000000') ?? '', /cap="rnd">.*<a:round\/><\/a:ln>/);
  // a box whose icon cannot be shapes: the band is a picture, not a box without its icon
  icon.use({version: 1, icons: {ring: {vb: [0, 0, 24], body: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor"/>', from: 'file:ring.svg', license: 'local'}}});
  try {
    configureMeasure({measure: 'font', fonts: JA_FONTS});
    const {emitPptx} = await import('../lib/pptx/emit.ts');
    const slide = async (title: string, name: string) => {
      const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(box({title, icon: name})), {name: 'x.svg', budget: 'cacheOnly'});
      return unzipEntry(Buffer.from(emitPptx(r.laidOut, {rasterFonts: []})), 'ppt/slides/slide1.xml').toString();
    };
    const ring = await slide('輪', 'ring'), key = await slide('鍵', 'key');
    assert.equal((ring.match(/<p:pic>/g) ?? []).length, 1, 'the box with a circle icon is a picture');
    assert.equal((key.match(/<p:pic>/g) ?? []).length, 0);
    assert.match(key, /name="icon key"/);
    // what decides it, before any shape id is taken
    const ctx = {ld: {day: 'blue'}, tones: NO_TONES} as unknown as Parameters<typeof boxIconDrawable>[1];
    const at = {x: 0, y: 0, w: 200, h: 80, title: 'a'};
    assert.equal(boxIconDrawable({...at, icon: 'ring', iconGlyph: {vb: [0, 0, 24], body: '<circle r="2"/>'}} as never, ctx), false);
    assert.equal(boxIconDrawable({...at, icon: 'key', iconGlyph: BUNDLED_ICONS.key} as never, ctx), true);
    assert.equal(boxIconDrawable(at as never, ctx), true);
  } finally { icon.use(undefined); }
});
