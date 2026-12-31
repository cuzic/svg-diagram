// ADR 0151 U1: em.mark() lays a highlighter ground under words in a box's text, in SVG / HTML / PPTX, with its checks.
// Widths are checked with a fixed widthOf (one character = the text size) or as relations between the layout's own numbers, so no
// test here depends on the machine's fonts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {box, banner, caption, checkDiagram, closeMeasurer, diagram, em, group, renderDiagram, row, stat, swimlane, table} from '../lib/dsl.ts';
import {rewrite} from '../lib/dsl/rewrite.ts';
import {assertNoMarkOnBand, assertNoMarkOnFill, richOf} from '../lib/rich.ts';
import {layoutBoxContent} from '../lib/layout-text.ts';
import {ALLOWED_COLORS, DARK_COLORS, MARK, NO_TONES, ROLES} from '../lib/tokens.ts';
import {paragraphsOf} from '../lib/pptx/text.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {geometryChecks} from '../lib/geometry-checks.ts';
import {boxTextPlacement} from '../lib/emit-box-text.ts';
import {runLineOrigin} from '../lib/emit-common.ts';
import type {BoxBand, LaidOutBox, LaidOutDiagram, WidthOf, WrappedRun} from '../lib/dsl.ts';

test.after(() => closeMeasurer());

const render = (d: ReturnType<typeof diagram>, html = false) => renderDiagram(d, {name: 'm.svg', budget: 'cacheOnly', ...(html ? {html: true} : {})});
const boxesOf = (l: LaidOutDiagram): LaidOutBox[] => l.laidOut.flatMap(b => b.type === 'box' ? [b] : b.type === 'row' || b.type === 'grid' ? b.children : []);
const fixed: WidthOf = (atom, size) => [...atom].length * size;
const lay = (band: BoxBand, width: number) => layoutBoxContent(band, width, fixed, ROLES, 'phrase').wrappedRuns;
const SIZE = ROLES.body;
/** The marked grounds of an SVG: the rounded path rrPath draws ({tl: 3, ...}), read back as its rectangle. */
const grounds = (svg: string, fill: string = MARK.light) => [...svg.matchAll(new RegExp(`<path d="M(-?\\d+),(-?\\d+) H(-?\\d+) A3,3 0 0 1 (-?\\d+),(-?\\d+) V(-?\\d+)[^"]*" fill="${fill}"/>`, 'g'))]
  .map(m => ({x: Number(m[1]) - 3, y: Number(m[2]), right: Number(m[4]), bottom: Number(m[6]) + 3, at: m.index}));

// ---- richOf (D1) ----

test('richOf: a marked part is a span of its own; em.mark(em.b()) and em.b(em.mark()) are the same; colours and a second mark throw', () => {
  assert.deepEqual(richOf(['a ', em.mark('b'), ' c'], {field: 'f', bold: false}), {text: 'a b c', spans: [{text: 'a '}, {text: 'b', mark: true}, {text: ' c'}]});
  const both = {text: 'x', spans: [{text: 'x', bold: true, mark: true}]};
  assert.deepEqual(richOf([em.mark(em.b('x'))], {field: 'f', bold: false}), both);
  assert.deepEqual(richOf([em.b(em.mark('x'))], {field: 'f', bold: false}), both);
  assert.throws(() => richOf([em.mark(em.accent('x'))], {field: 'f', bold: false}), /^Error: f: em\.accent\(\) inside em\.mark\(\)/);
  assert.throws(() => richOf([em.accent(em.mark('x'))], {field: 'f', bold: false}), /^Error: f: em\.mark\(\) inside em\.accent\(\)/);
  assert.throws(() => richOf([em.mark(em.mark('x'))], {field: 'f', bold: false}), /^Error: f: em\.mark\(\) inside em\.mark\(\)/);
  // a mark alone is enough for spans (else the ground would be lost), and neighbours with the mark merge
  assert.deepEqual(richOf(['a ', em.mark('b')], {field: 'f', bold: false}).spans, [{text: 'a '}, {text: 'b', mark: true}]);
  assert.deepEqual(richOf([em.mark('a'), em.mark('b')], {field: 'f', bold: false}).spans, [{text: 'ab', mark: true}]);
  // a bold run takes a mark (it counts as bold, D4)
  assert.deepEqual(richOf(['a ', em.mark('b')], {field: 'f', bold: true}).spans, [{text: 'a '}, {text: 'b', mark: true}]);
});

test('a ground is refused where it would be lost in a fill: c1 / solid boxes, stat, rewrite to c1, a banded group title (own or from frameStyles)', async () => {
  const lost = (head: string, tone: string) => new RegExp(`^Error: ${head.replace(/[()[\]]/g, '\\$&')}: em\\.mark\\(\\) in .* would be lost in the fill of tone '${tone}'`);
  assert.throws(() => box({tone: 'c1', body: ['a ', em.mark('b')]}), lost('box()', 'c1'));
  assert.throws(() => box({tone: 'solid', title: ['a ', em.mark('b')]}), lost('box()', 'solid'));
  assert.throws(() => box({tone: 'c5', lines: [{text: ['a ', em.mark('b')]}]}), lost('box()', 'c5'));
  assert.throws(() => banner({headline: ['a ', em.mark('b')], tone: 'solid'}), lost('banner()', 'solid'));
  assert.throws(() => swimlane([{id: 'l', label: 'L'}], [{lane: 'l', title: ['a ', em.mark('b')], tone: 'c2'}]), lost('swimlane() step', 'c2'));
  assert.throws(() => stat('42', ['a ', em.mark('b')], {tone: 'c1'}), lost('stat()', 'c1'));
  assert.throws(() => rewrite([box({body: ['a ', em.mark('b')]})], () => ({tone: 'c1'})), lost('rewrite(box)', 'c1'));
  // a table cell takes no ground yet (U2), and says so
  assert.throws(() => table([{label: 'a'}], [[{text: ['a ', em.mark('b')] as never}]]), /em\.mark\(\) is not supported in table cells yet/);
  assert.throws(() => group([box({title: 'x'})], {title: ['a ', em.mark('b')], header: 'band'}), /^Error: group\(\) title: em\.mark\(\) on a title band/);
  const styled = diagram({theme: 'blue', frameStyles: {s: {header: 'band'}}}).add(group([box({title: 'x'})], {title: ['a ', em.mark('b')], frameStyle: 's'}));
  await assert.rejects(checkDiagram(styled), /em\.mark\(\) on a title band/);
  assert.doesNotThrow(() => assertNoMarkOnBand('text', [{text: 'b', mark: true}], 'g'));
  assert.doesNotThrow(() => assertNoMarkOnBand('band', [{text: 'b', bold: true}], 'g'));
  assert.doesNotThrow(() => assertNoMarkOnFill({tone: 'accent', lines: [{spans: [{text: 'b', mark: true}]}]}, 'g'));
  assert.throws(() => assertNoMarkOnFill({tone: 'c3', lines: ['a', {spans: [{text: 'b', mark: true}]}]}, 'g'), /^Error: g: em\.mark\(\) in lines\[1\]/);
  // where the ground shows, it is taken
  box({body: ['a ', em.mark('b')]}); box({tone: 'accent', body: [em.mark('b')]}); stat('42', ['a ', em.mark('b')]);
  caption(['a ', em.mark('b')]); group([box({title: 'x'})], {title: ['a ', em.mark('b')]});
});

test('stat() refuses only the ground on a solid fill: a coloured label draws and is warned about, as before (owner\'s decision, PR #777 M1)', async () => {
  const d = diagram({theme: 'blue'}).add(stat('42', ['件数 ', em.danger('急増')], {tone: 'solid-danger'}));
  const {svg, verdict} = await render(d);
  assert.match(svg, /急増/);
  assert.equal(verdict.findings.filter(f => f.rule === 'a11y-text-contrast').length, 1, JSON.stringify(verdict.findings));
  assert.throws(() => stat('42', ['件数 ', em.mark('急増')], {tone: 'solid'}), /^Error: stat\(\): em\.mark\(\) in lines\[1\]/);
});

test('#fde68a is a built-in colour now: a tone of the user in it turns #4a4114 when dark, and giving it a dark colour throws', async () => {
  assert.throws(() => diagram({theme: 'blue', appearance: 'dark', tones: {accent: {fill: '#fde68a', dark: {fill: '#333300'}}}} as never), /#fde68a is a built-in colour/);
  const {svg} = await render(diagram({theme: 'blue', appearance: 'dark', tones: {accent: {fill: '#fde68a'}}} as never).add(box({title: 'a', tone: 'accent'})));
  assert.match(svg, /fill="#4a4114"/);
  assert.doesNotMatch(svg, /fill="#fde68a"/);
});

// ---- layout (D3) ----

test('layout: a marked run carries each piece\'s x and width and each line\'s width; a plain run gets nothing new', () => {
  const [run] = lay(box({body: ['ab ', em.mark('cd'), ' ef']}), 1000) as [WrappedRun];
  const spans = run.lineSpans![0]!;
  assert.deepEqual(spans.map(sp => [sp.text, sp.x, sp.w]), [['ab ', 0, 3 * SIZE], ['cd', 3 * SIZE, 2 * SIZE], [' ef', 5 * SIZE, 3 * SIZE]]);
  assert.deepEqual(run.lineWs, [8 * SIZE]);
  const [plain] = lay(box({body: ['ab ', em.b('cd'), ' ef']}), 1000) as [WrappedRun];
  assert.equal('lineWs' in plain, false);
  assert.deepEqual(plain.lineSpans, [[{text: 'ab '}, {text: 'cd', bold: true}, {text: ' ef'}]]);
});

test('layout: a ground that starts inside a word does not break the word; a marked phrase over two lines is marked on both', () => {
  const [run] = lay(box({body: ['xx ab', em.mark('cd'), 'ef']}), 6 * SIZE) as [WrappedRun];
  assert.deepEqual(run.lines, ['xx', 'abcdef']);
  assert.deepEqual(run.lineSpans![1]!.map(sp => [sp.text, !!sp.mark, sp.x]), [['ab', false, 0], ['cd', true, 2 * SIZE], ['ef', false, 4 * SIZE]]);
  const [two] = lay(box({body: [em.mark('aa bb cc dd')]}), 5 * SIZE) as [WrappedRun];
  assert.deepEqual(two.lines, ['aa bb', 'cc dd']);
  assert.ok(two.lineSpans!.every(l => l.length === 1 && l[0]!.mark), JSON.stringify(two.lineSpans));
  assert.deepEqual(two.lineWs, [5 * SIZE, 5 * SIZE]);
});

// ---- SVG (D3) ----

test('SVG: the ground is a path before the text, 2px past the glyphs, from a text size above the baseline to 4px below it', async () => {
  const {svg, laidOut} = await render(diagram({theme: 'blue'}).add(box({body: ['ab ', em.mark('強調したい語句'), ' ef']})));
  const [g] = grounds(svg);
  assert.ok(g, svg);
  const text = /<text x="([\d.]+)" y="([\d.]+)"[^>]*>(<tspan x="[\d.]+">ab <\/tspan><tspan x="([\d.]+)">強調したい語句<\/tspan><tspan x="[\d.]+"> ef<\/tspan>)<\/text>/.exec(svg);
  assert.ok(text, svg);
  assert.ok(g.at! < text.index, 'the ground comes before the text');
  const run = boxesOf(laidOut)[0]!.wrappedRuns[0]!, sp = run.lineSpans![0]![1]!;
  const x = Number(text[4]), y = Number(text[2]);
  assert.ok(Math.abs(g.x - (x - 2)) <= 1, `x ${g.x} vs ${x}`);
  assert.ok(Math.abs(g.right - g.x - (sp.w! + 4)) <= 1, `w ${g.right - g.x} vs ${sp.w}`);
  assert.ok(Math.abs(g.y - (y - run.size)) <= 0.5 && Math.abs(g.bottom - g.y - (run.size + 4)) <= 0.5, JSON.stringify({g, y}));
  // the text on the ground is the body colour (the run's is the same here: nothing written), and the text element has no anchor
  assert.doesNotMatch(text[0], /text-anchor/);
});

test('SVG: centred and right-aligned marked lines start where the line would, with no text-anchor', async () => {
  for (const align of ['center', 'right'] as const) {
    const {svg, laidOut} = await render(diagram({theme: 'blue'}).add(box({align, width: 400, body: ['ab ', em.mark('強調'), ' ef']})));
    const b = boxesOf(laidOut)[0]!, run = b.wrappedRuns[0]!, {lx} = runLineOrigin(run, boxTextPlacement(b));
    const x0 = align === 'center' ? lx - run.lineWs![0]! / 2 : lx - run.lineWs![0]!;
    const t = /<text x="([\d.]+)"([^>]*)><tspan x="([\d.]+)">ab /.exec(svg);
    assert.ok(t, svg);
    assert.ok(Math.abs(Number(t[1]) - x0) < 0.01 && Math.abs(Number(t[3]) - x0) < 0.01, `${align}: ${t[0]} vs ${x0}`);
    assert.doesNotMatch(t[2]!, /text-anchor/, align);
  }
});

test('SVG: a phrase marked over two lines draws both grounds before the first line\'s text; a dimmed box draws none', async () => {
  const {svg} = await render(diagram({theme: 'blue'}).add(row([box({body: ['前置き ', em.mark('あいうえおかきくけこさしすせそたちつてとあいうえおかきくけこ')]}), box({title: 'x'}), box({title: 'y'}), box({title: 'z'})])));
  const gs = grounds(svg), first = svg.indexOf('<text', svg.indexOf('前置き') - 200);
  assert.ok(gs.length >= 2, svg);
  assert.ok(gs.every(g => g.at! < svg.indexOf('前置き')) && first > 0, svg);
  const dim = await render(diagram({theme: 'blue', spotlight: 'b'}).add(box({body: ['a ', em.mark('印')]}), box({id: 'b', title: 'b'})));
  assert.deepEqual(grounds(dim.svg), []);
  assert.doesNotMatch(dim.svg, new RegExp(MARK.light));
});

test('SVG and HTML: the words on the ground are the body colour, also inside a muted note; HTML draws no ground in a dimmed box', async () => {
  const {svg, html} = await render(diagram({theme: 'blue'}).add(box({title: 't', note: ['n ', em.mark('印')]})), true);
  assert.match(svg, /<text [^>]*fill="#6f6659"><tspan x="[\d.]+">n <\/tspan><tspan x="[\d.]+" fill="#22201b">印<\/tspan><\/text>/);
  assert.match(html!, /<span style="color:#22201b;background:#fde68a;[^"]*">印<\/span>/);
  const dim = await render(diagram({theme: 'blue', spotlight: 'b'}).add(box({body: ['a ', em.mark('印')]}), box({id: 'b', title: 'b'})), true);
  assert.doesNotMatch(dim.html!, /#fde68a/);
});

test('SVG: a figure with no mark draws the same bytes as before (no x on its tspans)', async () => {
  const {svg} = await render(diagram({theme: 'blue'}).add(box({body: ['ab ', em.b('cd'), ' ef'], align: 'center'})));
  assert.match(svg, /<text x="[\d.]+" y="[\d.]+" text-anchor="middle" font-size="\d+" font-weight="400" fill="#22201b">ab <tspan font-weight="700">cd<\/tspan> ef<\/text>/);
});

// ---- HTML (D3) ----

test('HTML: a marked span has the ground as background and a 2px box-shadow; dark recolours it', async () => {
  const {html} = await render(diagram({theme: 'blue'}).add(box({body: ['a ', em.mark('印')]})), true);
  assert.match(html!, /<span style="background:#fde68a;box-shadow:0 0 0 2px #fde68a;border-radius:3px">印<\/span>/);
  const dark = await render(diagram({theme: 'blue', appearance: 'dark'}).add(box({body: ['a ', em.mark('印')]})), true);
  assert.match(dark.html!, /background:#4a4114;box-shadow:0 0 0 2px #4a4114/);
  assert.doesNotMatch(dark.html!, /#fde68a/);
});

// ---- PPTX (D3) ----

const fonts = {sans: 'S', mono: 'M'};
test('PPTX: a marked run has a highlight and no underline; a space put back at a line end after a mark is a run without it', () => {
  const run = {text: 'aa bb cc', size: 14, weight: 400, mono: false, lines: ['aa bb', 'cc'], lineYs: [14, 33.6],
    lineSpans: [[{text: 'aa ', x: 0, w: 42}, {text: 'bb', mark: true as const, x: 42, w: 28}], [{text: 'cc', x: 0, w: 28}]], lineWs: [70, 28]} as WrappedRun;
  const xml = paragraphsOf([run], undefined, 'blue', NO_TONES, 'l', fonts);
  assert.match(xml, /<a:rPr lang="ja-JP" sz="1050" b="0" kern="0" dirty="0"><a:solidFill><a:srgbClr val="22201B"\/><\/a:solidFill><a:highlight><a:srgbClr val="FDE68A"\/><\/a:highlight><a:latin typeface="S"\/><a:ea typeface="S"\/><\/a:rPr><a:t>bb<\/a:t>/);
  assert.doesNotMatch(xml, /uFill|u="sng"/);
  assert.match(xml, /<a:t>bb<\/a:t><\/a:r><a:r><a:rPr[^>]*><a:solidFill><a:srgbClr val="22201B"\/><\/a:solidFill><a:latin[^>]*\/><a:ea[^>]*\/><\/a:rPr><a:t> <\/a:t>/);
});

test('PPTX: a box with a mark writes the highlight in the slide (and the body colour on it inside a muted note)', async () => {
  const {laidOut} = await render(diagram({theme: 'blue'}).add(box({title: 't', note: ['n ', em.mark('印')]})));
  const slide = unzipEntry(emitPptx(laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  assert.match(slide, /<a:srgbClr val="22201B"\/><\/a:solidFill><a:highlight><a:srgbClr val="FDE68A"\/><\/a:highlight><a:latin[^>]*\/><a:ea[^>]*\/><\/a:rPr><a:t>印<\/a:t>/);
  // a dimmed box draws no ground (D2), in PPTX too
  const dim = await render(diagram({theme: 'blue', spotlight: 'b'}).add(box({body: ['a ', em.mark('印')]}), box({id: 'b', title: 'b'})));
  const dimSlide = unzipEntry(emitPptx(dim.laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
  assert.match(dimSlide, /<a:t>印<\/a:t>/);
  assert.doesNotMatch(dimSlide, /FDE68A|a:highlight/);
});

// ---- colours (D2) ----

test('the ground\'s colours: light allowed, dark in the dark set; dark / auto / a brand palette recolour it and lint-svg passes', async () => {
  assert.deepEqual(MARK, {light: '#fde68a', dark: '#4a4114'});
  assert.ok(ALLOWED_COLORS.has(MARK.light) && DARK_COLORS.has(MARK.dark));
  const fig = (o: Parameters<typeof diagram>[0]) => diagram({title: 't', ...o}).add(box({body: ['a ', em.mark('印')]}));
  assert.equal(grounds((await render(fig({theme: 'blue', appearance: 'dark'}))).svg, MARK.dark).length, 1);
  const auto = (await render(fig({theme: 'blue', appearance: 'auto'}))).svg;
  assert.match(auto, new RegExp(`\\[fill="${MARK.light}" i\\] \\{ fill: ${MARK.dark} \\}`));
  const dir = mkdtempSync(path.join(tmpdir(), 'mark-lint-'));
  try {
    for (const appearance of ['light', 'dark'] as const) {
      const {svg} = await render(fig({palette: {main: '#f97316', base: '#faf6ee'}, appearance}));
      const drawn = appearance === 'light' ? MARK.light : MARK.dark;
      assert.equal(grounds(svg, drawn).length, 1, appearance);
      assert.ok((/data-tone-colors="([^"]*)"/.exec(svg)?.[1]?.split(' ') ?? []).includes(drawn), appearance);
      const file = path.join(dir, `${appearance}.svg`);
      writeFileSync(file, svg);
      const r = spawnSync(process.execPath, ['lint-svg.ts', file], {encoding: 'utf8'});
      assert.doesNotMatch(r.stdout + r.stderr, /off-token-color/, appearance);
    }
  } finally { rmSync(dir, {recursive: true}); }
});

// ---- the lint of the drawing (D4) ----

const lintSvg = (svg: string): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mark-lint-'));
  try {
    const file = path.join(dir, 'm.svg');
    writeFileSync(file, svg);
    const r = spawnSync(process.execPath, ['lint-svg.ts', file], {encoding: 'utf8'});
    return r.stdout + r.stderr;
  } finally { rmSync(dir, {recursive: true}); }
};

test('the lint judges each piece on its own ground: a mark next to em.danger(em.b()) passes dark and auto, also with danger on both sides', async () => {
  for (const body of [['あ', em.mark('いいいいいいいいいいいい'), em.danger(em.b('危険'))], [em.danger(em.b('危険危険')), em.mark('いいいいいいいい'), em.danger(em.b('危険危険'))]]) {
    for (const appearance of ['dark', 'auto'] as const) {
      const {svg} = await render(diagram({theme: 'blue', title: 't', appearance}).add(box({width: 600, body})));
      if (appearance === 'dark') assert.deepEqual(geometryChecks(svg)!.contrast, [], JSON.stringify(body));
      assert.doesNotMatch(lintSvg(svg), /Low-contrast/, appearance);
    }
  }
});

test('the lint judges a piece on the ground by the ground, even when the text\'s centre is off it', () => {
  const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="100"><rect width="500" height="100" fill="#1b1a17"/>${inner}</svg>`;
  const ground = '<path d="M8,20 H72 V44 H8 Z" fill="#4a4114"/>';
  const r = geometryChecks(wrap(`${ground}<text x="10" y="40" font-size="20" fill="#ece6da"><tspan x="10" fill="#808080">mark</tspan><tspan x="200">and words far away</tspan></text>`))!;
  assert.deepEqual(r.contrast.map(c => [c.txt, c.bg]), [['mark', 'rgb(74,65,20)']]);
  // two pieces of one colour, on two grounds, are judged apart: only the one on the ground is reported
  const apart = geometryChecks(wrap(`${ground}<text x="10" y="40" font-size="20" fill="#808080"><tspan x="100">left</tspan><tspan x="10">mark</tspan></text>`))!;
  assert.deepEqual(apart.contrast.map(c => [c.txt, c.bg]), [['mark', 'rgb(74,65,20)']]);
  // a one-colour text is one piece: as before
  const one = geometryChecks(wrap('<rect x="0" y="0" width="500" height="50" fill="#ffffff"/><text x="10" y="40" font-size="20" fill="#f0f0f0">pale</text>'))!;
  assert.deepEqual(one.contrast.map(c => c.txt), ['pale']);
});

// ---- the rules (D4) ----

const findings = async (d: ReturnType<typeof diagram>, rule: string) => (await checkDiagram(d)).verdict.findings.filter(f => f.rule === rule);

test('a11y-text-contrast: the body colour on the ground, painted dark too', async () => {
  const fig = (body: Parameters<typeof box>[0]['body']) => diagram({theme: 'blue', appearance: {dark: {text: '#9a9a9a'}}}).add(box({body}));
  const f = await findings(fig(['a ', em.mark('強調した語')]), 'a11y-text-contrast');
  assert.equal(f.length, 1, JSON.stringify(f));
  assert.match(f[0]!.message, /「強調した語」 の文字 #9a9a9a と背景 #4a4114/);
  assert.deepEqual(await findings(fig(['a ', '強調した語']), 'a11y-text-contrast'), []);
  // a caption's ground is checked too
  const cap = await findings(diagram({theme: 'blue', appearance: {dark: {text: '#9a9a9a'}}}).add(caption(['a ', em.mark('強調した語')])), 'a11y-text-contrast');
  assert.equal(cap.length, 1, JSON.stringify(cap));
  assert.match(cap[0]!.message, /「強調した語」 の文字 #9a9a9a と背景 #4a4114/);
});

test('a11y-color-only-emphasis: a ground alone counts in a doc, not with em.b(), not in a bold run, not on a slide; one warning for both kinds', async () => {
  const warn = async (opts: Parameters<typeof box>[0], d: Parameters<typeof diagram>[0] = {theme: 'blue'}) => findings(diagram(d).add(box(opts)), 'a11y-color-only-emphasis');
  const only = await warn({body: ['a ', em.mark('b')]});
  assert.equal(only.length, 1);
  assert.match(only[0]!.message, /^地だけで強調した語: 「b」。em\.b\(\) も併用する$/);
  assert.deepEqual(await warn({body: ['a ', em.mark(em.b('b'))]}), []);
  assert.deepEqual(await warn({title: ['a ', em.mark('b')]}), []);
  assert.deepEqual(await warn({title: ['a ', em.danger('b')]}), []); // the bug this fixes: a bold title's colour had no way out
  assert.deepEqual(await warn({body: ['a ', em.mark('b')]}, {day: 1}), []);
  const mixed = await warn({body: ['a ', em.mark('印'), ' ', em.danger('赤')]});
  assert.equal(mixed.length, 1);
  assert.match(mixed[0]!.message, /^色や地だけで強調した語: 「印」「赤」。em\.b\(\) も併用する$/);
});
