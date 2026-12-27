// Text as outlines, and a spec drawn with nothing but a text engine handed in: what a Cloudflare Worker has.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {build as bundle} from 'esbuild';
import {closeMeasurer} from '../lib/dsl.ts';
import {partCatalog} from '../lib/spec.ts';
import {loadSpecPartsFor} from '../lib/spec-cli-parts.ts';
import {TextEngineError, guardedEngine, lightSideOf, renderSpecEdge, type OutlineFont} from '../lib/spec-edge.ts';
import {checkSpecRendering} from '../lib/spec-render-checks.ts';
import type {LocatedMessage} from '../lib/spec-result.ts';
import {JA_FONTS, PINNED_MONO, realEngine} from './helpers/text-engine.ts';
import {renderSpec, svgToPng} from '../lib/spec-render.ts';
import {rasterizeWithResvg} from '../lib/raster.ts';
import {outlineText} from '../lib/svg-outline.ts';
import {lintGeometry} from '../lib/svg-lint.ts';
import {xmlProblems} from '../lib/xml-check.ts';

test.after(() => closeMeasurer());
const ROOT = path.resolve(import.meta.dirname, '..');
const spec = (...parts: unknown[]) => ({version: 1, title: '例', parts});

const fake: OutlineFont = {
  shape: text => ({upem: 1000, glyphs: [...text].map(c => ({id: c.codePointAt(0) as number, xAdvance: 1000, xOffset: 0, yOffset: 0}))}),
  path: id => id === 32 ? '' : `M${id} 0Z`,
  covers: cp => cp < 0x2000 || (cp >= 0x3000 && cp < 0xe000),
};
const fakeBox = (text: string, _f: unknown, size: number) => ({w: [...text].length * size, ascent: size, descent: 0});
const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><style>text { font-family: 'Noto Sans JP', sans-serif; }\n.emoji { font-family: 'Noto Color Emoji'; }</style>${inner}</svg>`;

test('every <text> becomes outlines at the place it was drawn, and a repeated glyph is defined once', () => {
  const {svg, missing, unsupported} = outlineText(wrap('<text x="50" y="20" text-anchor="middle" font-size="10" font-weight="700" fill="#123456">AA</text>'), fake, fakeBox);
  assert.doesNotMatch(svg, /<text\b/);
  assert.equal(svg.match(/<path id=/g)?.length, 1);
  assert.match(svg, /<path id="sd-glyph-sb65" d="M65 0Z"\/>/);
  assert.match(svg, /translate\(40 20\) scale\(0\.01 -0\.01\)/);
  assert.match(svg, /translate\(50 20\)/);
  assert.match(svg, /<g fill="#123456" role="img" aria-label="AA">/);
  assert.deepEqual([missing, unsupported], [[], []]);
  assert.deepEqual(xmlProblems(svg), []);
});

test('the font rules go with the text, and other styles stay', () => {
  assert.doesNotMatch(outlineText(wrap('<text x="1" y="1">A</text>'), fake, fakeBox).svg, /<style>|font-family/);
  const kept = outlineText('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><style>text { font-family: x; } rect { fill: red; }</style><text>A</text></svg>', fake, fakeBox).svg;
  assert.match(kept, /rect \{ fill: red; \}/);
  assert.doesNotMatch(kept, /font-family/);
});

test('tspans keep their own weight and colour, and a transform stays on the group', () => {
  const {svg} = outlineText(wrap('<text x="0" y="10" font-size="10" fill="#111" transform="rotate(90)">A<tspan font-weight="700" fill="#222">B</tspan></text>'), fake, fakeBox);
  assert.match(svg, /<g fill="#111" transform="rotate\(90\)" role="img" aria-label="AB">/);
  assert.match(svg, /#sd-glyph-sr65"[^>]*translate\(0 10\)/);
  assert.match(svg, /<g fill="#222"><use href="#sd-glyph-sb66"[^>]*translate\(10 10\)[^>]*\/><\/g>/);
});

test('escaped text is read as text, and escaped again in the label', () => {
  const {svg} = outlineText(wrap('<text x="0" y="10" font-size="10">a&lt;&amp;"</text>'), fake, fakeBox);
  assert.match(svg, /aria-label="a&lt;&amp;&quot;"/);
  assert.match(svg, /sd-glyph-sr60/); // "<" was shaped as the one character it is
  assert.deepEqual(xmlProblems(svg), []);
});

test('a space takes room but draws nothing', () => {
  const {svg} = outlineText(wrap('<text x="0" y="10" font-size="10" xml:space="preserve">A B</text>'), fake, fakeBox);
  assert.doesNotMatch(svg, /sd-glyph-sr32/);
  assert.match(svg, /#sd-glyph-sr66"[^>]*translate\(20 10\)/);
});

test('a character the font lacks is reported; joiners and selectors are not', () => {
  // the fake font lists none of U+2060, U+200E, U+200D, U+FE0F or U+E0100
  const {missing} = outlineText(wrap('<text x="0" y="10" font-size="10">A😀\u200d\ufe0f\u2060\u200e\u{e0100}</text>'), fake, fakeBox);
  assert.deepEqual(missing.map(m => m.char), ['😀']);
});

test('the font rules are removed from <style> only: text that looks like one survives', () => {
  const rule = 'text { font-family: x }';
  const {svg} = outlineText(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><title>${rule}</title><style>${rule}</style><text font-size="10">${rule}</text></svg>`, fake, fakeBox);
  assert.match(svg, /<title>text \{ font-family: x \}<\/title>/);
  assert.match(svg, /aria-label="text \{ font-family: x \}"/);
  assert.doesNotMatch(svg, /<style>/);
});

test('opacity set by a rule is kept', () => {
  const {svg} = outlineText('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><style>.dim { opacity: 0.5 }</style><text class="dim" font-size="10">A</text></svg>', fake, fakeBox);
  assert.match(svg, /<g fill="black" opacity="0\.5"/);
});

test('what outlines would not reproduce is reported, whichever way it was written', () => {
  assert.deepEqual(outlineText(wrap('<text x="0" y="10" style="letter-spacing: 2px">A</text>'), fake, fakeBox).unsupported, ['letter-spacing']);
  assert.deepEqual(outlineText('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><style>.x { font-style: italic }</style><text class="x">A</text></svg>', fake, fakeBox).unsupported, ['font-style']);
  assert.deepEqual(outlineText(wrap('<text x="0" y="10" visibility="hidden">A</text>'), fake, fakeBox).unsupported, ['visibility']);
});

test('what outlines would not reproduce is reported, not silently lost', () => {
  assert.deepEqual(outlineText(wrap('<text x="0" y="10" writing-mode="tb">A</text>'), fake, fakeBox).unsupported, ['writing-mode']);
  // a stroke is not lost: it moves to the glyphs (WordArt outlines on slides); a stroke drawn first is a pass of its own, under every fill
  const first = outlineText(wrap('<text x="0" y="10" stroke="#fff" stroke-width="2" paint-order="stroke">AB</text>'), fake, fakeBox);
  assert.deepEqual(first.unsupported, []);
  assert.match(first.svg, /<g stroke="#fff" stroke-width="[\d.]+" fill="none"><use[^>]*\/><use[^>]*\/><\/g><use/);
  const normal = outlineText(wrap('<text x="0" y="10" stroke="#fff" stroke-width="2">A</text>'), fake, fakeBox);
  assert.match(normal.svg, /<g stroke="#fff" stroke-width="[\d.]+"><use/);
  assert.doesNotMatch(normal.svg, /paint-order/);
  // a stroke inherited from a group does not reach the fills as a hairline in font units
  const inherited = outlineText(wrap('<g stroke="#fff" stroke-width="8" paint-order="stroke"><text x="0" y="10" font-size="20">AB</text></g>'), fake, fakeBox);
  assert.match(inherited.svg, /<g fill="black" stroke="none" role="img"/);
  // a dash would be read in font units: still an error
  assert.deepEqual(outlineText(wrap('<text x="0" y="10" stroke="#fff" stroke-dasharray="6,4">A</text>'), fake, fakeBox).unsupported, ['stroke-dasharray']);
  assert.deepEqual(outlineText(wrap('<g stroke="#fff" stroke-dasharray="6,4"><text x="0" y="10">A</text></g>'), fake, fakeBox).unsupported, ['stroke-dasharray']);
  assert.deepEqual(outlineText(wrap('<g stroke-dasharray="6,4"><text x="0" y="10">A</text></g>'), fake, fakeBox).unsupported, [], 'a dash with no stroke draws nothing');
});

// a real engine: HarfBuzz over the fonts the layout measures with
test('every example of the catalog draws with no text element left, and at the size the Node path gives', async () => {
  const engine = realEngine();
  for (const {type, example} of partCatalog()) {
    const r = await renderSpecEdge(spec(example), engine);
    assert.deepEqual([r.issues, r.problems], [[], []], type);
    assert.ok(r.svg);
    assert.doesNotMatch(r.svg, /<text\b/, type);
    assert.match(r.svg, /<use href="#sd-glyph-/, type);
    assert.deepEqual(xmlProblems(r.svg), [], type);
    const tags = new Set([...r.svg.matchAll(/<([a-zA-Z][\w:-]*)/g)].map(m => m[1]));
    assert.deepEqual([...tags].filter(t => !WIDGET_ELEMENTS.has(t as string)), [], `${type}: the plugin widget drops these elements`);
    const node = await renderSpec(spec(example), {config: {measure: 'font', fonts: JA_FONTS}});
    assert.deepEqual([r.width, r.height], [node.width, node.height], type);
  }
});

test('every catalog example with auto appearance checks both sides and yields its light SVG byte for byte', async () => {
  const engine = realEngine();
  for (const {type, example} of partCatalog()) {
    const light = await renderSpecEdge({...spec(example), appearance: 'light'}, engine);
    const dark = await renderSpecEdge({...spec(example), appearance: 'dark'}, engine);
    const auto = await renderSpecEdge({...spec(example), appearance: 'auto'}, engine);
    assert.ok(light.ok && light.svg, `${type}: ${JSON.stringify([light.issues, light.problems])}`);
    assert.ok(auto.svg, type);
    assert.match(auto.svg, /<svg\b[^>]* data-appearance="auto"/, type);
    assert.equal(auto.svg.match(/@media \(prefers-color-scheme: dark\)/g)?.length, 1, type);
    assert.equal(lightSideOf(auto.svg), light.svg, type);
    assert.equal(auto.ok, light.ok && dark.ok, type);
  }
});

for (const [entry, render] of [
  ['Edge', (input: unknown) => renderSpecEdge(input, realEngine())],
  ['Node', (input: unknown) => renderSpec(input, {config: {measure: 'font', fonts: JA_FONTS}})],
] as const) {
  // the combo example was dark-only unreadable until #540; no catalog example is now, so the dark-only path is checked on a crafted SVG below
  test(`${entry} checks the combo example's auto rendering on both sides`, async () => {
    const input = {...spec(partCatalog().find(p => p.type === 'combo')?.example), title: '@media (prefers-color-scheme: dark) { example }'};
    const light = await render({...input, appearance: 'light'});
    const dark = await render({...input, appearance: 'dark'});
    const auto = await render({...input, appearance: 'auto'});
    assert.equal(light.ok && dark.ok, true);
    assert.equal(auto.ok, true);
    assert.deepEqual(auto.problems, []);
  });
}

test('an auto render-check problem only on the dark side is reported once, marked', () => {
  // light: #101010 on the white page; dark: the block turns it into #2a2a2a, on the built-in dark page
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" data-appearance="auto" data-assumed-bg="#ffffff">
    <style>
      @media (prefers-color-scheme: dark) {
        svg[data-appearance="auto"] [fill="#101010" i] { fill: #2a2a2a }
      }
    </style>
    <text x="10" y="30" font-size="10" fill="#101010">Dark</text>
  </svg>`;
  const problems: LocatedMessage[] = [];
  checkSpecRendering(spec(), svg, source => lintGeometry(source, fakeBox), problems, []);
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.match(problems[0]!.message, /^low contrast: "Dark" .* \(暗い配色\)$/);
});

test('an auto render-check problem shared by light and dark appears once', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" data-appearance="auto" data-assumed-bg="#ffffff">
    <style>
      @media (prefers-color-scheme: dark) {
        svg[data-appearance="auto"] [fill="#101010" i] { fill: #eeeeee }
      }
    </style>
    <text x="30" y="70" font-size="10" fill="#101010">Outside</text>
  </svg>`;
  const problems: LocatedMessage[] = [];
  checkSpecRendering(spec(), svg, source => lintGeometry(source, fakeBox), problems, []);
  assert.deepEqual(problems, [{path: null, rule: 'render-check', severity: 'problem', message: 'content runs past the canvas by 0px horizontally and 20px vertically'}]);
});

test('lightSideOf keeps prefixed ids and removes the auto marker and empty style', async () => {
  const engine = realEngine(), opts = {idPrefix: 'fig1'};
  const input = {...spec(partCatalog().find(p => p.type === 'flowchart')?.example), title: '@media (prefers-color-scheme: dark) { example }'};
  const light = await renderSpecEdge({...input, appearance: 'light'}, engine, opts);
  const auto = await renderSpecEdge({...input, appearance: 'auto'}, engine, opts);
  assert.ok(light.ok && light.svg);
  assert.ok(auto.ok && auto.svg);
  const svg = lightSideOf(auto.svg);
  assert.match(svg, /<use href="#fig1-sd-glyph-/);
  assert.doesNotMatch(svg, /<style\b/);
  assert.doesNotMatch(svg, /<svg\b[^>]* data-appearance="auto"/);
  assert.equal(svg, light.svg);
});

test('lightSideOf leaves non-auto SVGs and unrelated CSS and attributes alone', () => {
  const rest = '\n  <style>\n    rect { stroke: red }';
  const media = '\n    @media (prefers-color-scheme: dark) {\n      rect { fill: black }\n    }';
  const end = '\n  </style>\n  <g data-appearance="auto"><rect/></g>\n</svg>';
  const dark = `<svg data-appearance="dark">${rest}${media}${end}`;
  assert.equal(lightSideOf(dark), dark);
  assert.equal(lightSideOf(`<svg data-appearance="auto">${rest}${media}${end}`), `<svg>${rest}${end}`);
});

/** The elements the plugin's widget keeps (svg-diagram-mcp-plugin widget/widget.html ALLOWED): a figure needing more is not shown there. */
const WIDGET_ELEMENTS: ReadonlySet<string> = new Set(['svg', 'g', 'defs', 'path', 'use', 'rect', 'line', 'polyline', 'polygon', 'circle', 'ellipse', 'marker', 'title', 'desc']);

const richSpecs = () => [
  ...partCatalog().map(p => spec(p.example)),
  // monospaced text in Latin alone (ADR 0139 D6): the engine draws it in the same Liberation Mono as the Node path
  spec({type: 'terminal', shell: 'bash', lines: [{cmd: 'acme deploy --env staging --tag v2.1.0'}, {out: 'deployed: v2.1.0 -> staging (12 files)'}, {cmd: 'acme status'}]}),
  {version: 1, title: '全部', theme: 'teal', showTitle: true, sourceLine: '出典: 例', parts: [{type: 'swimlane', lanes: [{id: 'a', label: '申請者'}, {id: 'b', label: '上長', tone: 'muted'}], steps: [{id: 's', lane: 'a', title: '申請する', body: '内容を記入', col: 1, tag: '当日'}, {id: 't', lane: 'b', title: '確認する', tone: 'accent', col: 2}], flows: [{from: 's', to: 't', label: '依頼'}], phases: [{label: '段階', from: 1, to: 2}], boundaries: [{after: 'a', label: '線'}]}]},
  {version: 1, title: '暗', appearance: 'dark', parts: [{type: 'flowchart', nodes: [{id: 'a', kind: 'terminator', label: 'Start ABC 123'}, {id: 'q', kind: 'decision', label: '長い質問の文章は折り返されますか？'}, {id: 'b', label: '処理', sub: '補足', tone: 'danger'}], edges: [{from: 'a', to: 'q'}, {from: 'q', to: 'b', label: 'Yes', line: 'dashed', tone: 'accent'}]}]},
  spec({type: 'sequence', actors: [{id: 'u', label: '利用者'}, {id: 'a', label: 'API'}], steps: [{divider: '認証'}, {from: 'u', to: 'a', label: '全角　スペース'}, {self: 'a', label: '検証'}, {note: '注記', over: ['a']}]}),
];

const LAYOUTS = ['radial', 'right', 'left', 'down', 'up', 'org', 'list', 'brace', 'fishbone', 'timeline'];
const root = {label: '検討項目', tone: 'accent', children: [{label: '目的', sub: '補足', children: [{label: '時間を半分に'}, {label: '欠品の防止'}]}, {label: '機能', children: [{label: '読み取り'}, {label: '通知'}]}, {label: '課題', children: [{label: '連携'}]}]};

test('every layout of a mind map outlines cleanly, or says it cannot be drawn', async () => {
  const engine = realEngine();
  let drawn = 0;
  for (const layout of LAYOUTS) {
    const r = await renderSpecEdge(spec({type: 'mindmap', root, layout}), engine);
    if (r.svg === null) { assert.ok(r.issues.length > 0, layout); continue; }
    drawn++;
    assert.doesNotMatch(r.svg, /<text\b/, layout);
    assert.deepEqual(r.problems.filter(p => p.rule === 'outline'), [], layout);
    assert.deepEqual(xmlProblems(r.svg), [], layout);
  }
  assert.ok(drawn >= 8, `only ${drawn} layouts were drawn`);
});

test('the TOC trees, the cloud and the value chain outline with no feature lost', async () => {
  const engine = realEngine();
  const nodes = [{id: 'u', label: '納期に遅れる', role: 'ude'}, {id: 'w', label: '仕掛りが多い', sub: '補足'}, {id: 'r', label: '稼働率で評価される', role: 'root'}, {id: 'p', label: '受注量は変えられない', role: 'precondition'}];
  const links = [{from: ['r', 'p'], to: 'w'}, {from: 'w', to: 'u'}, {from: 'u', to: 'r', back: true}];
  for (const part of [
    {type: 'causeTree', tree: 'crt', coreDriver: true, nodes, links},
    {type: 'cloud', a: '成功', b: '品質', c: '速度', d: '検証する', d2: '早く出す', conflictLabel: '対立', assumptions: [{on: 'bd', text: '前提', injection: '打ち手'}]},
    {type: 'valueChain', support: [{label: '管理', sub: '補足'}], primary: [{label: '製造', tone: 'accent'}, {label: '販売'}], margin: '利益', titles: ['支援', '主']},
  ]) {
    const r = await renderSpecEdge(spec(part), engine);
    assert.deepEqual(r.issues, [], part.type);
    assert.deepEqual(r.problems.filter(p => p.rule === 'outline'), [], part.type);
    assert.doesNotMatch(r.svg ?? '<text', /<text\b/, part.type);
  }
});

test('the outlines land where the text was, in its colour: the pictures match in every channel', async () => {
  const engine = realEngine();
  // the catalog's terminal is compared by its layout alone: it draws a Japanese comment in monospaced type, and the Node side's resvg draws
  // such a line in bold Noto Sans JP (the Node layout measures it regular), so the pixels differ there (ADR 0139 D6)
  const catalogTerminal = spec(partCatalog().find(p => p.type === 'terminal')?.example);
  // the Latin terminal's pixels are compared in the pinned Liberation Mono (CI); another machine's monospace (DejaVu Sans Mono) is drawn
  // by resvg a little off its outlines
  const latinTerminal = richSpecs().find(x => (x.parts as {type?: string}[])[0]?.type === 'terminal' && JSON.stringify(x) !== JSON.stringify(catalogTerminal));
  const skipped = PINNED_MONO ? [catalogTerminal] : [catalogTerminal, latinTerminal];
  let compared = 0;
  for (const s of richSpecs()) {
    const edge = await renderSpecEdge(s, engine), node = await renderSpec(s, {config: {measure: 'font', fonts: JA_FONTS}});
    assert.deepEqual(edge.issues, [], JSON.stringify(s).slice(0, 80));
    assert.deepEqual([edge.width, edge.height], [node.width, node.height], JSON.stringify(s).slice(0, 80));
    if (skipped.some(x => JSON.stringify(x) === JSON.stringify(s))) continue;
    compared++;
    const a = await rasterizeWithResvg(edge.svg as string), b = await rasterizeWithResvg(node.svg as string, {fonts: JA_FONTS});
    assert.deepEqual([a.width, a.height], [b.width, b.height]);
    let diff = 0;
    for (let i = 0; i < a.rgba.length; i += 4) if ([0, 1, 2].some(c => Math.abs((a.rgba[i + c] as number) - (b.rgba[i + c] as number)) > 64)) diff++;
    assert.ok(diff / (a.width * a.height) < 0.0005, `${s.title}: ${diff} of ${a.width * a.height} pixels differ`);
  }
  assert.equal(compared, richSpecs().length - skipped.length, 'every spec but the catalog\'s terminal, the Latin terminal included where the font is pinned');
});

test('a full-width space keeps its width', async () => {
  const s = spec({type: 'flowchart', nodes: [{id: 'a', label: '開始　終了'}, {id: 'b', label: '次'}], edges: [{from: 'a', to: 'b'}]});
  const r = await renderSpecEdge(s, realEngine());
  assert.match(r.svg ?? '', /aria-label="開始　終了"/);
  const xs = [...(r.svg ?? '').matchAll(/translate\(([\d.]+) /g)].map(m => Number(m[1]));
  assert.ok(xs[2] !== undefined && xs[1] !== undefined && xs[2] - xs[1] > 27, `from the second glyph to the third: ${String(xs[2])} - ${String(xs[1])}`);
});

test('outlined figures are ordinary SVG for svgToPng too', async () => {
  const r = await renderSpecEdge(spec(partCatalog()[0]?.example), realEngine());
  assert.equal((await svgToPng(r.svg as string)).width, r.width);
});

test('an emoji is drawn as text in the viewer\'s emoji font, the rest as outlines, and the layout leaves it EMOJI_EM of its size', async () => {
  const {EMOJI_EM} = await import('../lib/emoji-edge.ts');
  const r = await renderSpecEdge(spec({type: 'flowchart', nodes: [{id: 'a', label: '開始😀'}, {id: 'b', label: '確認👍🏽✅'}], edges: [{from: 'a', to: 'b'}]}), realEngine());
  assert.equal(r.ok, true, JSON.stringify([r.issues, r.problems]));
  const live = [...(r.svg ?? '').matchAll(/<text x="([\d.]+)" y="[\d.]+" font-size="([\d.]+)" font-family="Apple Color Emoji[^"]*">([^<]*)<\/text>/g)];
  assert.deepEqual(live.map(m => m[3]), ['😀', '👍🏽', '✅']); // a skin tone stays with its hand
  // the ✅ follows the 👍🏽 by one emoji's width
  assert.ok(Math.abs(Number(live[2]?.[1]) - Number(live[1]?.[1]) - Number(live[1]?.[2]) * EMOJI_EM) < 0.02);
  assert.doesNotMatch((r.svg ?? '').replace(/<text[^>]*font-family="Apple Color Emoji[^"]*">[^<]*<\/text>/g, ''), /<text/); // nothing else is text
});

test('a character that cannot be drawn is reported at every field that holds it, once, wherever it is', async () => {
  const r = await renderSpecEdge({version: 1, title: '例', sourceLine: '出典한', parts: [{type: 'flowchart', nodes: [{id: 'a', label: 'A한', sub: '補足한'}, {id: 'b', label: 'B한'}], edges: [{from: 'a', to: 'b'}]}]}, realEngine());
  assert.deepEqual(r.issues.map(i => i.path).sort(), ['parts[0].nodes[0].label', 'parts[0].nodes[0].sub', 'parts[0].nodes[1].label', 'sourceLine']);
});

test('a character the font lacks (not an emoji) is reported, once, saying what to write instead', async () => {
  const r = await renderSpecEdge(spec({type: 'flowchart', nodes: [{id: 'a', label: '\uE000'.repeat(25) + '\uE001'}, {id: 'b', label: '안녕'}], edges: [{from: 'a', to: 'b'}]}), realEngine());
  assert.deepEqual(r.issues.map(i => /U\+([0-9A-F]+)/.exec(i.message)?.[1]), ['E000', 'E001', 'C548', 'B155']);
  assert.match(r.issues[0]?.message ?? '', /Japanese or Latin/);
});

test('a failing engine throws its own error, at measuring and at outlining; it is not a spec issue', async () => {
  const engine = realEngine();
  const boom = () => { throw new Error('font file missing'); };
  await assert.rejects(renderSpecEdge(spec(partCatalog()[0]?.example), {...engine, measure: boom}), TextEngineError);
  await assert.rejects(renderSpecEdge(spec(partCatalog()[0]?.example), {...engine, textBox: boom}), TextEngineError);
  await assert.rejects(renderSpecEdge(spec(partCatalog()[0]?.example), {...engine, font: {...engine.font, path: boom}}), TextEngineError);
});

test('problems and findings are bounded at the limits of the schema', async () => {
  const n = 12, lanes = Array.from({length: n}, (_, i) => ({id: `l${i}`, label: '担当者'}));
  const steps = Array.from({length: 48}, (_, i) => ({id: `s${i}`, lane: `l${i % n}`, title: '手順', col: (i % 8) + 1, row: Math.floor(i / 8) % 2 + 1}));
  const flows = Array.from({length: 47}, (_, i) => ({from: `s${i}`, to: `s${i + 1}`, label: '長いラベルの文字列です'}));
  const r = await renderSpecEdge(spec({type: 'swimlane', lanes, steps, flows}), realEngine());
  assert.ok(r.problems.length + r.issues.length > 0, 'this figure must have something wrong for the test to mean anything');
  assert.ok(r.problems.length <= 21, `${r.problems.length} problems`);
  assert.ok(r.findings.length <= 21, `${r.findings.length} findings`);
});

test('a chevron whose current is the last step (counted from 1) is drawn, not refused', async () => {
  const r = await renderSpecEdge(spec({type: 'chevron', steps: [{label: '計画'}, {label: '実装'}, {label: '検証'}, {label: '公開'}], current: 4}), realEngine());
  assert.deepEqual(r.issues, []);
  assert.ok(r.svg);
});

test('a swimlane too narrow says so in the fields of a spec', async () => {
  const steps = Array.from({length: 8}, (_, i) => ({id: `s${i}`, lane: 'a', title: '手順', col: i + 1}));
  const r = await renderSpecEdge(spec({type: 'swimlane', lanes: [{id: 'a', label: '人'}], steps, colGap: 96}), realEngine());
  assert.match(r.issues[0]?.message ?? '', /Lower colGap or use fewer columns/);
  assert.doesNotMatch(r.issues[0]?.message ?? '', /widen the diagram|labelW/);
});

test('bad specs and figures that cannot be drawn come back in the result', async () => {
  const engine = realEngine();
  assert.equal((await renderSpecEdge({version: 1}, engine)).issues[0]?.path, 'title');
  const tall = await renderSpecEdge(spec(partCatalog()[0]?.example), engine, {maxHeight: 10});
  assert.equal(tall.svg, null);
  assert.match(tall.issues[0]?.message ?? '', /limit is 10px/);
});

test('the edge entry reaches no node: module, directly or through what it imports', async () => {
  const out = await bundle({entryPoints: [path.join(ROOT, 'lib/spec-edge.ts')], bundle: true, write: false, metafile: true, format: 'esm', platform: 'browser', logLevel: 'silent'});
  const imports = Object.values(out.metafile.outputs).flatMap(o => o.imports.map(i => i.path));
  assert.deepEqual(imports.filter(i => i.startsWith('node:')), []);
});

test('lang: en leaves no Japanese in what a figure writes by itself', async () => {
  const engine = realEngine();
  const CJK = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/;
  const parts = [
    {type: 'swimlane', lanes: [{id: 'a', label: 'Sales'}, {id: 'b', label: 'Ops'}], steps: [{id: 's', lane: 'a', title: 'Order', col: 1}, {id: 't', lane: 'b', title: 'Ship', col: 2}], flows: [{from: 's', to: 't'}]},
    {type: 'raci', legend: true, tasks: ['Plan'], roles: ['PM', 'Dev'], assignments: [['A/R', 'C']]},
    {type: 'cloud', a: 'Win', b: 'Quality', c: 'Speed', d: 'Test long', d2: 'Ship early'},
    {type: 'quadrant', x: {title: 'Share'}, y: {title: 'Growth'}, items: [{label: 'One', at: [0.2, 0.3], size: 5}, {label: 'Two', at: [0.7, 0.6], size: 9}]},
    {type: 'causeTree', tree: 'crt', coreDriver: true, nodes: [{id: 'u', label: 'Late', role: 'ude'}, {id: 'v', label: 'Costly', role: 'ude'}, {id: 'r', label: 'KPI', role: 'root'}], links: [{from: 'r', to: 'u'}, {from: 'r', to: 'v'}]},
    {type: 'journeyMap', stages: ['A', 'B'], lanes: [{id: 'emotion', label: 'Feeling', cells: [1, -1]}]},
    {type: 'gantt', today: '2026-01-07', rows: [{label: 'Work', start: '2026-01-05', days: 5}]},
    {type: 'whyWhyTree', problem: 'Late', whys: [{why: 'No plan', trueCause: true, measure: 'Plan'}]},
    {type: 'valueChain', primary: [{label: 'Make'}]},
    {type: 'sequence', actors: [{id: 'u', label: 'User'}], steps: [{self: 'u', label: 'Think'}]},
  ];
  for (const part of parts) {
    const r = await renderSpecEdge({version: 1, title: 'Example', lang: 'en', legend: 'auto', parts: [part]}, engine);
    assert.deepEqual(r.issues, [], part.type);
    const words = [...(r.svg ?? '').matchAll(/aria-label="([^"]*)"|<title[^>]*>([^<]*)<|<desc[^>]*>([^<]*)</g)].map(m => m[1] ?? m[2] ?? m[3] ?? '');
    assert.deepEqual(words.filter(w => CJK.test(w)), [], part.type);
  }
});

test('guardedEngine turns a failure of any part of the engine, thrown or rejected, into a TextEngineError', async () => {
  const boom = () => { throw new Error('boom'); };
  const g = guardedEngine({measure: async () => { throw new Error('later'); }, textBox: boom, font: {shape: boom, path: boom, covers: boom}});
  await assert.rejects(Promise.resolve(g.measure({text: 'a', size: 10, weight: 400, font: 'sans'})), TextEngineError);
  assert.throws(() => g.textBox('a', 'sans', 10, 400), TextEngineError);
  assert.throws(() => g.font.covers(65, 'sans', 400), /the text engine failed: boom/);
});

test('a canvas figure is drawn at the canvas width, with text grown to minText, and no doc-width note', async () => {
  const engine = realEngine();
  const part = {type: 'steps', items: [{title: '書く'}, {title: '描く'}, {title: '読む'}]};
  const doc = await renderSpecEdge(spec(part), engine);
  const wide = await renderSpecEdge({...spec(part), canvas: {width: 1920, height: 1080, minText: 24, fit: 'content'}}, engine);
  assert.equal(wide.ok, true, JSON.stringify(wide.problems));
  assert.equal(wide.width, 1920);
  assert.ok(wide.height > doc.height, `text grows with minText: ${doc.height} -> ${wide.height}`);
  assert.ok(wide.height <= 1080);
  assert.deepEqual(wide.findings.filter(f => /doc-width|本文の表示幅/.test(f.message)), []);
});

test('the selected edge path matches outlining and rejects parts outside its registry', async () => {
  const {renderSpecEdge: renderSelected} = await import('../lib/spec-selective-edge.ts');
  const {tablePart} = await import('../lib/spec-parts/selective/table.ts');
  const input = {...spec(tablePart.example), legend: false, desc: 'プランの比較'};
  const engine = realEngine();
  const options = {parts: [tablePart]};
  const actual = await renderSelected(input, engine, options);
  const legacy = await renderSpecEdge(input, engine);
  assert.ok(actual.svg);
  assert.equal(actual.svg, legacy.svg);
  assert.deepEqual([actual.width, actual.height, actual.problems, actual.findings], [legacy.width, legacy.height, legacy.problems, legacy.findings]);
  assert.deepEqual(xmlProblems(actual.svg), []);
  assert.match(actual.svg, /<use href="#sd-glyph-/);
  await assert.rejects(renderSelected(null, engine, {parts: []}), /supply at least one part/);
  const failedEngine = {...engine, measure: () => { throw new Error('engine disconnected'); }};
  await assert.rejects(renderSelected(input, failedEngine, options), TextEngineError);
  const invalid = await renderSelected(spec({type: 'pyramid', layers: ['A']}), engine, options);
  assert.equal(invalid.svg, null);
  assert.ok(invalid.issues.length);
  const tooTall = await renderSelected(input, engine, {...options, maxHeight: 1});
  assert.match(tooTall.issues[0]?.message ?? '', /limit is 1px/);
});

test('the selected edge renderer preserves tall document diagnostics', async () => {
  const {renderSpecEdge: renderSelected} = await import('../lib/spec-selective-edge.ts');
  const {tablePart} = await import('../lib/spec-parts/selective/table.ts');
  const rows = Array.from({length: 22}, (_, index) => [`Plan ${index}`, 'Check', 'Ready', 'Done']);
  const input = {...spec({...tablePart.example, rows}), width: 480};
  const engine = realEngine();
  const legacy = await renderSpecEdge(input, engine);
  assert.ok(legacy.findings.some(finding => finding.rule === 'aspect-tall'), JSON.stringify(legacy.issues));
  const selected = await renderSelected(input, engine, {parts: [tablePart]});
  assert.deepEqual(selected, legacy);
});

test('the selected edge renderer matches the legacy catalog results in finding order', async () => {
  const {renderSpecEdge: renderSelected} = await import('../lib/spec-selective-edge.ts');
  const {captionDefinition} = await import('../lib/bands/caption.ts');
  const {autoLegend} = await import('../lib/bands/legend.ts');
  const engine = realEngine();
  const variants = [
    {name: 'default', settings: {}},
    {name: 'automatic legend and captions', settings: {legend: 'auto', showTitle: true, sourceLine: '出典: 例'}},
    {name: 'English dark canvas', settings: {lang: 'en', appearance: 'dark', canvas: {width: 1280, height: 720}}},
  ];
  for (const {type, example} of partCatalog()) {
    const base = spec(example);
    const parts = await loadSpecPartsFor(base);
    assert.ok(parts, type);
    for (const {name, settings} of variants) {
      const input = {...base, ...settings};
      const label = `${type} (${name})`;
      const legacy = await renderSpecEdge(input, engine);
      const selected = await renderSelected(input, engine, {parts, captions: captionDefinition, autoLegend});
      assert.deepEqual(selected, legacy, label);
      assert.ok(legacy.svg, `${label} should draw an SVG`);
    }
  }
});

test('idPrefix and inline reach spec/edge; the outlined glyph ids are per figure; a bad prefix is an issue', async () => {
  const {tablePart} = await import('../lib/spec-parts/selective/table.ts');
  const input = {...spec(tablePart.example), legend: false};
  const engine = realEngine();
  const ids = (svg: string) => [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1] as string);
  const r = await renderSpecEdge(input, engine, {idPrefix: 'e1-', inline: true});
  assert.ok(r.svg);
  assert.ok(ids(r.svg).some(i => i.startsWith('e1-sd-glyph-')));
  assert.ok(ids(r.svg).every(i => i.startsWith('e1-')));
  assert.match(r.svg, /<use href="#e1-sd-glyph-/);
  assert.doesNotMatch(/<svg\b[^>]*>/.exec(r.svg)?.[0] ?? '', /\s(?:width|height)=/);
  const bad = await renderSpecEdge(input, engine, {idPrefix: 'a.b'});
  assert.equal(bad.ok, false);
  assert.match(bad.issues[0]?.message ?? '', /idPrefix/);
});

test('spec/edge: label text that reads url(#id) stays as written, also as the outlined aria-label; a non-string idPrefix is an issue', async () => {
  const {tablePart} = await import('../lib/spec-parts/selective/table.ts');
  const engine = realEngine();
  const input = {...spec(tablePart.example), title: 'see url(#svg-title) here', showTitle: true, legend: false};
  const r = await renderSpecEdge(input, engine, {idPrefix: 'f1'});
  assert.ok(r.svg);
  assert.match(r.svg, /aria-label="see url\(#svg-title\) here"/);
  assert.doesNotMatch(r.svg, /aria-label="[^"]*f1-/);
  assert.match(r.svg, /id="f1-svg-title"/);
  const bad = await renderSpecEdge(input, engine, {idPrefix: 5 as unknown as string});
  assert.equal(bad.ok, false);
  assert.match(bad.issues[0]?.message ?? '', /idPrefix/);
});
