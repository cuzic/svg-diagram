// ADR 0097: a deck's sections, each slide's section, and the breadcrumb and progress bar they give. The checks (validateDeck), each slide's
// trail (lib/deck-sections.ts), the layout (top margin, right-aligned, outer names left out when long), the .pptx (algn="r", not wrapped)
// and the slide SVG (outlined, ending at the right margin). A deck without sections is drawn as before.
import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {CRUMB, crumbText, deckTexts, MARGIN_X, planDeckLayout, SLIDE_W, type TextBlock, type TextWidth} from '../lib/deck-layout.ts';
import {deckSchema, validateDeck} from '../lib/deck-spec.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {deckSectionFields, sectionIssues, slideSectionFields, slideTrails, withTrails, type DeckSection} from '../lib/deck-sections.ts';
import {outlineFontFromFiles, textBox} from '../lib/font-metrics.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {planDeckSlide} from '../lib/pptx/deck.ts';
import {fontsOf} from '../lib/pptx/slide.ts';
import {slideSvg} from '../lib/present/slide-svg.ts';
import {checkSlideSvg} from '../lib/present/svg-allow.ts';
import type {FontFamily} from '../lib/types/core.ts';
import {JA_FONTS, realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {closeMeasurer} from '../lib/dsl.ts';

test.after(() => closeMeasurer());

const SECTIONS: DeckSection[] = [
  {id: 'p3', title: '第 3 部 要件を渡す', short: '第 3 部'},
  {id: 'p4', title: '第 4 部 テストで縛る', short: '第 4 部', sections: [
    {id: 'k6', title: 'コマ 6 受け入れテスト', short: 'コマ 6', sections: [
      {id: 'q4', title: '問 4 どこまで書けば足りるか', short: '問 4'},
    ]},
  ]},
];
const fixed: TextWidth = (t, size) => [...t].length * size;
const text = (blocks: readonly unknown[], name: string) => blocks.find((b): b is TextBlock => (b as TextBlock).kind === 'text' && (b as TextBlock).name === name);

test('validateDeck: sections nest three levels; ids are unique; a slide names one that is there; levels are not repeated', () => {
  const at = (deck: unknown) => validateDeck(deck).map(i => `${i.path}: ${i.message}`);
  assert.deepEqual(at({sections: SECTIONS, breadcrumb: {levels: [1, 3], progress: true}, slides: [{title: 'a', section: 'q4'}, {title: 'b', breadcrumb: false}]}), []);
  assert.deepEqual(at({sections: [{id: 'a', title: 'A'}, {id: 'b', title: 'B', sections: [{id: 'a', title: 'A2'}]}], slides: [{title: 't'}]}),
    ['sections[1].sections[0].id: "a" is sections[0]\'s id too: give each section its own']);
  assert.deepEqual(at({sections: SECTIONS, slides: [{title: 't', section: 'k7'}]}), ['slides[0].section: "k7" is not a section of the deck (p3, p4, k6, q4)']);
  assert.deepEqual(at({slides: [{title: 't', section: 'p4'}]}), ['slides[0].section: names a section, but the deck has no "sections": list the parts there']);
  assert.deepEqual(at({sections: SECTIONS, breadcrumb: {levels: [2, 2]}, slides: [{title: 't'}]}), ['breadcrumb.levels: names a level twice: write each once']);
  assert.deepEqual(validateDeck({sections: SECTIONS, breadcrumb: {levels: [4]}, slides: [{title: 't'}]}).map(i => i.path), ['breadcrumb.levels[0]']);
  // a fourth level is not in the schema
  const deep = [{id: 'a', title: 'A', sections: [{id: 'b', title: 'B', sections: [{id: 'c', title: 'C', sections: [{id: 'd', title: 'D'}]}]}]}];
  assert.deepEqual(validateDeck({sections: deep, slides: [{title: 't'}]}).map(i => i.path), ['sections[0].sections[0].sections[0].sections']);
  assert.deepEqual(validateDeck({sections: [{id: 'a'}], slides: [{title: 't'}]}).map(i => i.path), ['sections[0].title']);
  const deck = deckSchema.properties ?? {}, slide = deck['slides']?.items?.properties ?? {};
  for (const d of [deck['sections'], deck['breadcrumb'], slide['section'], slide['breadcrumb']]) assert.ok(d?.description);
});

test('sectionIssues: what the schema cannot say, on its own; deckSectionFields and slideSectionFields are the deck\'s and the slide\'s new fields', () => {
  assert.deepEqual(sectionIssues(null), []);
  assert.deepEqual(sectionIssues({slides: [{title: 't'}]}), [], 'a deck without sections has nothing to say');
  assert.deepEqual(sectionIssues({sections: [{id: 'a', title: 'A'}, {id: 'a', title: 'B'}], slides: [{section: 'b'}]}).map(i => i.path), ['sections[1].id', 'slides[0].section']);
  assert.deepEqual(Object.keys(deckSectionFields()), ['sections', 'breadcrumb']);
  assert.deepEqual(Object.keys(slideSectionFields()), ['section', 'breadcrumb', 'map']);
});

test('slideTrails: a section carries on to the slides after it; covers and breadcrumb false show none; levels choose the names; progress counts the outermost section', () => {
  const slides = [
    {title: 'before any section'},
    {layout: 'cover', title: '第 3 部', section: 'p3'},
    {title: 'a', section: 'p3'},
    {title: 'b'},
    {title: 'c', section: 'q4'},
    {title: 'd', breadcrumb: false},
    {title: 'e', section: 'k6'},
  ];
  assert.deepEqual(slideTrails({sections: SECTIONS, slides}), [
    undefined, undefined, {crumb: ['第 3 部']}, {crumb: ['第 3 部']}, {crumb: ['第 4 部', 'コマ 6', '問 4']}, undefined, {crumb: ['第 4 部', 'コマ 6']},
  ]);
  assert.deepEqual(slideTrails({sections: SECTIONS, breadcrumb: {levels: [1, 3], progress: true}, slides}).map(t => t && [t.crumb.join('/'), t.progress?.at, t.progress?.of]), [
    undefined, undefined, ['第 3 部', 1, 2], ['第 3 部', 2, 2], ['第 4 部/問 4', 1, 3], undefined, ['第 4 部', 3, 3],
  ]);
  // a section without a short name shows its title; levels that leave nothing and no progress show nothing
  assert.deepEqual(slideTrails({sections: [{id: 'x', title: '序'}], slides: [{title: 't', section: 'x'}]}), [{crumb: ['序']}]);
  assert.deepEqual(slideTrails({sections: SECTIONS, breadcrumb: {levels: [3]}, slides: [{title: 't', section: 'p3'}]}), [undefined]);
  assert.deepEqual(slideTrails({sections: SECTIONS, breadcrumb: {show: false, progress: true}, slides: [{title: 't', section: 'p3'}]}), [undefined]);
  const plain = {slides: [{title: 't'}]};
  assert.equal(withTrails(plain), plain, 'a deck without sections is the same object');
});

test('planDeckLayout: the breadcrumb is in the top margin, right-aligned, after the heading; the rest of the slide does not move', () => {
  const s = {title: '見出し', lead: 'リード', source: '出典'};
  const before = planDeckLayout(s, {w: 600, h: 300}, fixed);
  const after = planDeckLayout({...s, trail: {crumb: ['第 4 部', 'コマ 6']}}, {w: 600, h: 300}, fixed);
  assert.deepEqual({...after, top: after.top.slice(0, before.top.length)}, before);
  const crumb = text(after.top, 'breadcrumb');
  assert.ok(crumb);
  assert.deepEqual([crumb.x, crumb.y, crumb.width, crumb.size, crumb.align, crumb.wrap], [MARGIN_X, CRUMB.y, SLIDE_W - 2 * MARGIN_X, 13, 'right', 'none']);
  assert.equal(crumb.lines[0]?.[0]?.text, '第 4 部 › コマ 6');
  assert.ok(crumb.y + crumb.pitch <= 32, 'it ends above the heading');
  // a cover has none, even with a trail
  assert.equal(text(planDeckLayout({layout: 'cover', title: '表紙', trail: {crumb: ['x']}}, undefined, fixed).top, 'breadcrumb'), undefined);
  // progress: the track and the part done along the top edge
  const p = planDeckLayout({title: 't', trail: {crumb: [], progress: {at: 1, of: 4}}}, undefined, fixed);
  assert.deepEqual(p.top.filter(b => b.kind === 'rect').map(b => b.kind === 'rect' && [b.name, b.x, b.y, b.w, b.h]), [['progress track', 0, 0, 1280, 4], ['progress', 0, 0, 320, 4]]);
  assert.equal(text(p.top, 'breadcrumb'), undefined);
});

test('crumbText: a breadcrumb wider than the slide leaves out its outer names, an "…" in their place', () => {
  const long = ['あ'.repeat(40), 'い'.repeat(40), 'う'.repeat(10)];
  assert.equal(crumbText(['a', 'b'], fixed), 'a › b');
  assert.equal(crumbText(long, fixed), `… › ${'い'.repeat(40)} › ${'う'.repeat(10)}`);
  assert.equal(crumbText(['あ'.repeat(100), 'い'.repeat(100)], fixed), `… › ${'い'.repeat(100)}`, 'the last name is kept even when it does not fit');
  // every variant it may measure is listed for the batch
  const asked = new Set<string>(), w: TextWidth = (t, size, bold) => { asked.add(`${size}|${bold}|${t}`); return fixed(t, size, bold); };
  const s = {title: 't', trail: {crumb: long}};
  planDeckLayout(s, undefined, w);
  const listed = deckTexts(s);
  for (const a of asked) { const [size, bold, t] = a.split('|'); assert.ok(listed.some(x => String(x.size) === size && String(x.bold) === bold && x.text === t), `${a} is measured but not listed`); }
});

test('the .pptx: the breadcrumb is a right-aligned text box that is not wrapped again; a slide without one is the same bytes as before', async () => {
  const w: TextWidth = (t, size, bold) => [...t].length * size * (bold ? 1.05 : 1);
  // the same slides and hash as test/deck-cover.test.ts: a deck without sections keeps its bytes
  const xml = [planDeckSlide({title: '見出しの文', lead: 'リードの文。'.repeat(8), callouts: [{label: '足す一文：', text: '強調の文'}], source: '出典: 例', notes: 'n'}, fontsOf(), w).xml,
    planDeckSlide({title: 'T', columns: [{caption: '左', text: '・一\n・二'}, {text: '右の文'}]}, fontsOf(), w).xml].join('\n');
  assert.equal(createHash('sha256').update(xml).digest('hex'), '4e134f94f70392157ccac6645f69654db90878b80362f298528201ac7896797d');
  const p = planDeckSlide({title: '見出し', trail: {crumb: ['第 4 部', 'コマ 6'], progress: {at: 2, of: 5}}}, fontsOf(), fixed);
  assert.match(p.xml, /<p:cNvPr id="\d+" name="breadcrumb"\/>[\s\S]*?<a:bodyPr wrap="none" [^>]*>[\s\S]*?<a:pPr algn="r">[\s\S]*?<a:t>第 4 部 › コマ 6<\/a:t>/);
  assert.match(p.xml, /name="progress"[\s\S]*?<a:ext cx="4876800" cy="38100"\/>/, '2/5 of 13.333 in');
  const r = await renderDeckPptxEdge({sections: SECTIONS, slides: [{layout: 'cover', title: '表紙'}, {title: '一枚目', section: 'k6'}]}, realEngine(), {rasterize: () => new Uint8Array()});
  assert.deepEqual([r.issues, r.warnings], [[], []]);
  const zip = Buffer.from(r.pptx as Uint8Array);
  assert.doesNotMatch(unzipEntry(zip, 'ppt/slides/slide1.xml').toString(), /breadcrumb/);
  assert.match(unzipEntry(zip, 'ppt/slides/slide2.xml').toString(), /<a:t>第 4 部 › コマ 6<\/a:t>/);
});

test('the slide SVG: the breadcrumb is outlined and ends at the right margin', () => {
  const box = (t: string, family: FontFamily, size: number, weight: number) => textBox(t, family, size, weight, JA_FONTS);
  const width: TextWidth = (t, size, bold) => box(t, 'sans', size, bold ? 700 : 400).w;
  const crumb = '第 4 部 › コマ 6 › 問 4';
  const layout = planDeckLayout({title: '見出し', trail: {crumb: ['第 4 部', 'コマ 6', '問 4']}}, undefined, width);
  const out = slideSvg(layout, undefined, outlineFontFromFiles(JA_FONTS), box);
  assert.deepEqual([out.missing, out.unsupported, out.liveEmoji], [[], [], []]);
  assert.deepEqual(checkSlideSvg(out.svg), {ok: true});
  assert.doesNotMatch(out.svg, /<text\b/, 'no live text');
  const g = new RegExp(`aria-label="${crumb}"><use href="[^"]+" transform="translate\\(([\\d.]+) `).exec(out.svg);
  assert.ok(g, 'the breadcrumb is a group of glyphs');
  const right = SLIDE_W - MARGIN_X;
  assert.ok(Math.abs(Number(g[1]) - (right - box(crumb, 'sans', 13, 400).w)) < 0.02, `${g[1]} vs ${right - box(crumb, 'sans', 13, 400).w}`);
});

test('loadDeck: each slide gets its trail from the deck file\'s sections', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-sections-'));
  try {
    const file = path.join(dir, 'deck.json');
    fs.writeFileSync(file, JSON.stringify({sections: SECTIONS, slides: [{title: 'a', section: 'q4'}, {title: 'b'}]}));
    const got = loadDeck(file);
    assert.ok(got.ok);
    assert.deepEqual(got.loaded.deck.slides.map(s => s.trail?.crumb.join(' › ')), ['第 4 部 › コマ 6 › 問 4', '第 4 部 › コマ 6 › 問 4']);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});
