// ADR 0088 U2 (D1): group({icon, stroke}) — a vendor icon left of the group title and a #rrggbb frame colour.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {box, checkDiagram, closeMeasurer, connect, diagram, group, renderDiagram, row} from '../lib/dsl.ts';
import {box as selectedBox} from '../lib/bands/box.ts';
import {group as selectedGroup} from '../lib/bands/group.ts';
import {strokeEnvDefOf} from '../lib/band-def.ts';
import {groupBand} from '../lib/dsl/group.ts';
import {collectGroupStrokes, toneEnvWithGroups, toneEnvWithStrokes} from '../lib/group-strokes.ts';
import {NO_TONES, toneEnv} from '../lib/tokens.ts';
import type {LaidOutBox, LaidOutCaption} from '../lib/types/text-bands.ts';
import type {LaidOutGroup} from '../lib/types/containers.ts';

test.after(() => closeMeasurer());

const laidOutOf = async (d: Parameters<typeof checkDiagram>[0]) => (await checkDiagram(d)).laidOut;
const groupsOf = (laidOut: Awaited<ReturnType<typeof laidOutOf>>) => laidOut.laidOut.filter((b): b is LaidOutGroup => b.type === 'group');
const captionsOf = (laidOut: Awaited<ReturnType<typeof laidOutOf>>) => laidOut.laidOut.filter((b): b is LaidOutCaption => b.type === 'caption');

test('group({icon}) needs a title, and neither icon nor stroke goes with frame: false', () => {
  assert.throws(() => group([box({title: 'x'})], {icon: 'monitor'}), /group\({icon}\) needs a title/);
  assert.throws(() => group([box({title: 'x'})], {title: '', icon: 'monitor'}), /group\({icon}\) needs a title/);
  assert.throws(() => group([box({title: 'x'})], {frame: false, icon: 'monitor'}), /frame: false.*takes no title, tone, dashed, icon or stroke/);
  assert.throws(() => group([box({title: 'x'})], {frame: false, stroke: '#7aa116'}), /frame: false.*takes no title, tone, dashed, icon or stroke/);
  assert.throws(() => group([box({title: 'x'})], {title: 'Cloud', icon: 'nope-not-installed'}), /group\({icon}\): icon "nope-not-installed" is not installed/);
});

test('group({stroke}) takes #rrggbb or {light, dark} only, never a tone name', () => {
  for (const stroke of ['red', '#fff', '#gggggg', 'accent', 42, {light: '#7aa116'}, {light: '#7aa116', dark: '#gggggg'}, {light: '#7aa116', dark: '#9bc53d', extra: 1}] as never[]) {
    assert.throws(() => group([box({title: 'x'})], {title: 'Cloud', stroke}), /group\({stroke}\) must be '#rrggbb' or \{light, dark\}/, JSON.stringify(stroke));
  }
  assert.throws(() => group([box({title: 'x'})], {title: 'Cloud', stroke: {light: '#1d5fa8', dark: '#7ab2ee'}}), /#1d5fa8 is a built-in colour/);
  const g = group([box({title: 'x'})], {title: 'Cloud', stroke: '#7AA116'});
  assert.equal(g.stroke, '#7aa116');
  assert.equal(g.strokeDark, undefined);
  const p = group([box({title: 'x'})], {title: 'Cloud', stroke: {light: '#7AA116', dark: '#9BC53D'}});
  assert.equal(p.stroke, '#7aa116');
  assert.equal(p.strokeDark, '#9bc53d');
});

test('an icon + stroke group draws the icon left of the title and the frame in the stroke colour', async () => {
  const d = diagram({theme: 'blue'}).add(group([box({title: 'Cache', body: 'ephemeral'})], {title: 'Outside', icon: 'monitor', stroke: '#7aa116'}));
  const {svg, verdict} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
  assert.deepEqual(verdict.problems, []);
  assert.match(svg, /data-icon="monitor"/);
  assert.match(svg, /data-tone-colors="[^"]*#7aa116/);
  const laidOut = (await checkDiagram(d)).laidOut;
  const [frame] = groupsOf(laidOut);
  const [title] = captionsOf(laidOut);
  assert.equal(frame!.stroke, '#7aa116');
  // the frame rect is drawn in the stroke colour (fill and width stay the tone's)
  assert.match(svg, /<rect [^>]*fill="#f6f8fa" stroke="#7aa116" stroke-width="2\.5"/);
  // the icon is a title-sized square left of the first line, 6px from the text
  assert.ok(title!.titleIcon, 'the placed title carries its icon');
  assert.equal(title!.titleIcon!.size, laidOut.roles.title);
  assert.equal(title!.titleIcon!.x + title!.titleIcon!.size + 6, title!.x);
  const firstBaseline = title!.y + title!.wrappedRuns[0]!.lineYs[0]!;
  assert.equal(title!.titleIcon!.y + title!.titleIcon!.size / 2, title!.y + title!.wrappedRuns[0]!.size * 0.7);
  assert.ok(firstBaseline > title!.titleIcon!.y && firstBaseline < title!.titleIcon!.y + title!.titleIcon!.size + 8);
  // the wrap width lost the icon + gap, and the ink box covers the icon too
  assert.equal(title!.x, frame!.x + 16 + laidOut.roles.title + 6);
  assert.equal(title!.w, frame!.w - 32 - laidOut.roles.title - 6);
  assert.equal(title!.inkBox!.x, title!.titleIcon!.x);
  assert.equal(title!.inkBox!.y, title!.y);
  assert.equal(title!.inkBox!.h, title!.h);
  assert.ok(title!.inkBox!.x + title!.inkBox!.w > title!.x, 'the ink covers the icon and the text');
});

test('toneEnvWithGroups: strokes join the env, nested groups included; without any it is the tones env itself', () => {
  const bands = [
    selectedGroup([selectedBox({title: 'a'})], {title: 'First', stroke: {light: '#7aa116', dark: '#9bc53d'}}),
    selectedGroup([selectedGroup([selectedBox({title: 'b'})], {title: 'Inner', stroke: '#8c4fff'})], {title: 'Outer'}),
  ];
  assert.deepEqual(collectGroupStrokes(bands).map(s => [s.light, s.dark]), [['#7aa116', '#9bc53d'], ['#8c4fff', undefined]]);
  assert.deepEqual(collectGroupStrokes([selectedGroup([selectedBox({title: 'a'})], {title: 'Plain'})]), []);
  const env = toneEnvWithGroups(undefined, bands);
  assert.deepEqual([...env.colors], ['#7aa116', '#9bc53d', '#8c4fff']);
  assert.deepEqual({...env.pairs}, {'#7aa116': '#9bc53d'});
  assert.equal(env.styles, NO_TONES.styles, 'no tone style changes: a stroke is only a colour and a pair');
  const ov = {accent: {fill: '#112233'}};
  assert.equal(toneEnvWithGroups(ov, []), toneEnv(ov));
  assert.equal(toneEnvWithGroups(undefined, []), NO_TONES);
  assert.throws(() => toneEnvWithGroups(undefined, [
    selectedGroup([selectedBox({title: 'a'})], {title: 'First', stroke: {light: '#7aa116', dark: '#111111'}}),
    selectedGroup([selectedBox({title: 'b'})], {title: 'Second', stroke: {light: '#7aa116', dark: '#222222'}}),
  ]), /two dark colours/);
});

test('groupBand: the internal core builds like group() but resolves no glyph', () => {
  const b = groupBand([box({title: 'x'})], {title: 'Cloud', tone: 'accent', stroke: '#7aa116'});
  assert.equal(b.type, 'group');
  assert.equal(b.title, 'Cloud');
  assert.equal(b.stroke, '#7aa116');
  assert.equal(b.iconGlyph, undefined);
  assert.equal(group([box({title: 'x'})], {title: 'Cloud', tone: 'accent', stroke: '#7aa116'}).title, b.title);
  assert.throws(() => groupBand([box({title: 'x'})], {title: 'Cloud', icon: 'monitor'}), /groupBand\(\): icon "monitor" needs group\(\)/);
  assert.throws(() => groupBand([box({title: 'x'})], {frame: false, stroke: '#7aa116'}), /frame: false.*takes no title, tone, dashed, icon or stroke/);
  assert.throws(() => groupBand([box({title: 'x'})], {title: 'Cloud', stroke: 'accent'}), /must be '#rrggbb' or \{light, dark\}/);
});

test('strokeEnvDefOf finds the group definition; toneEnvWithStrokes merges a collected list', () => {
  const bands = [selectedGroup([selectedBox({title: 'a'})], {title: 'First', stroke: {light: '#7aa116', dark: '#9bc53d'}})];
  assert.equal(strokeEnvDefOf(bands)?.type, 'group');
  assert.equal(strokeEnvDefOf([selectedBox({title: 'a'})]), undefined);
  const strokes = collectGroupStrokes(bands);
  const env = toneEnvWithStrokes(toneEnv(undefined), strokes);
  assert.deepEqual({...env.pairs}, {'#7aa116': '#9bc53d'});
  assert.deepEqual([...env.colors], ['#7aa116', '#9bc53d']);
  assert.equal(toneEnvWithStrokes(NO_TONES, []), NO_TONES);
});

test('lint-svg: a group stroke is not off-token in the diagram that declares it', async () => {
  const d = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: '#7aa116'}));
  const {svg} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'group-stroke-lint-'));
  const run = (name: string, text: string) => { const f = path.join(dir, name); fs.writeFileSync(f, text); return execFileSync(process.execPath, [new URL('../lint-svg.ts', import.meta.url).pathname, f], {encoding: 'utf8'}); };
  assert.doesNotMatch(run('ok.svg', svg), /off-token-color/);
  assert.match(run('stripped.svg', svg.replace(/ data-tone-colors="[^"]*"/, '')), /off-token-color[\s\S]*#7aa116/);
});

test('dark appearance draws the dark side of a {light, dark} stroke', async () => {
  const d = diagram({theme: 'blue', appearance: 'dark'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: {light: '#7aa116', dark: '#9bc53d'}}));
  const {svg, verdict} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
  assert.deepEqual(verdict.problems, []);
  assert.match(svg, /stroke="#9bc53d"/);
  assert.doesNotMatch(svg, /stroke="#7aa116"/);
  assert.match(svg, /data-tone-colors="[^"]*#7aa116[^"]*#9bc53d/);
});

test('one light colour has one dark colour: group-group and group-tones conflicts throw on check and render', async () => {
  const clash = diagram({theme: 'blue'}).add(
    group([box({title: 'a'})], {title: 'First', stroke: {light: '#7aa116', dark: '#111111'}}),
    group([box({title: 'b'})], {title: 'Second', stroke: {light: '#7aa116', dark: '#222222'}}),
  );
  await assert.rejects(checkDiagram(clash), /#7aa116 is given two dark colours.*one light colour has one dark colour/);
  await assert.rejects(renderDiagram(clash, {name: 'd.svg', budget: 'cacheOnly'}), /two dark colours/);
  const tones = diagram({theme: 'blue', tones: {accent: {stroke: '#7aa116', dark: {stroke: '#333333'}}}}).add(
    group([box({title: 'a'})], {title: 'First', stroke: {light: '#7aa116', dark: '#444444'}}),
  );
  await assert.rejects(checkDiagram(tones), /two dark colours/);
  // the same pair twice, or a shared light colour without a new dark side, is fine
  const ok = diagram({theme: 'blue', tones: {accent: {stroke: '#7aa116'}}}).add(
    group([box({title: 'a'})], {title: 'First', stroke: {light: '#8c4fff', dark: '#a87fff'}}),
    group([box({title: 'b'})], {title: 'Second', stroke: {light: '#8c4fff', dark: '#a87fff'}}),
    group([box({title: 'c'})], {title: 'Third', stroke: '#7aa116'}),
  );
  assert.deepEqual((await checkDiagram(ok)).verdict.problems, []);
});

test('a11y-nontext-contrast covers group strokes, in the dark paint too, and skips dimmed groups', async () => {
  const findings = async (d: Parameters<typeof checkDiagram>[0]) => (await checkDiagram(d)).verdict.findings.filter(f => f.rule === 'a11y-nontext-contrast');
  const pale = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: '#f0f0f0'}));
  const hit = await findings(pale);
  assert.equal(hit.length, 1);
  assert.match(hit[0]!.message, /#f0f0f0/);
  const strong = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: '#3d7ab5'}));
  assert.deepEqual(await findings(strong), []);
  // without dark, the light colour stays on the dark page: a mid grey that passes on white warns there
  const dark = diagram({theme: 'blue', appearance: 'dark'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: '#555555'}));
  assert.ok((await findings(dark)).length > 0, 'mid grey kept on the dark background');
  const darkOk = diagram({theme: 'blue', appearance: 'dark'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: {light: '#555555', dark: '#9bc53d'}}));
  assert.deepEqual(await findings(darkOk), []);
  // a dimmed group is drawn muted, so its stroke is not judged
  const dim = diagram({theme: 'blue', spotlight: 'elsewhere'}).add(
    box({id: 'elsewhere', title: 'lit'}),
    group([box({title: 'Cache'})], {id: 'frame', title: 'Outside', stroke: '#f0f0f0'}),
  );
  assert.deepEqual(await findings(dim), []);
  // the frame is judged against its own fill too, like a box: 3.45:1 on white but 2.80:1 on the accent fill warns
  const onAccent = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', tone: 'accent', stroke: '#8a8a8a'}));
  const accentHit = await findings(onAccent);
  assert.equal(accentHit.length, 1);
  assert.match(accentHit[0]!.message, /2\.8:1/);
  const onPlain = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', tone: 'plain', stroke: '#8a8a8a'}));
  assert.deepEqual(await findings(onPlain), [], '3.45:1 clears 3:1 (and would fail a > 3.5 check)');
});

test('a wrapped title narrows by the icon and indents every line; center/right align the icon-text block', async () => {
  const title = 'A title long enough to wrap onto two lines in a narrow frame';
  const narrow = (opts: {titleAlign?: 'left' | 'center' | 'right'; icon?: 'monitor'}) =>
    diagram({theme: 'blue'}).add(row([
      group([box({title: 'Cache'})], {title, titleAlign: opts.titleAlign, ...(opts.icon ? {icon: opts.icon} : {})}),
      box({title: 'Sidecar', body: 'filler text to hold the column'}),
    ], {cols: [4, 8]}));
  const plain = await laidOutOf(narrow({}));
  const [plainTitle] = captionsOf(plain);
  const [plainFrame] = groupsOf(plain);
  const icon = await laidOutOf(narrow({icon: 'monitor'}));
  const [iconTitle] = captionsOf(icon);
  const [iconFrame] = groupsOf(icon);
  assert.ok(iconTitle!.wrappedRuns[0]!.lines.length >= plainTitle!.wrappedRuns[0]!.lines.length, 'narrower wrap never fits more');
  assert.equal(iconTitle!.x, iconFrame!.x + 16 + icon!.roles.title + 6);
  assert.equal(iconTitle!.w, iconFrame!.w - 32 - icon!.roles.title - 6);
  assert.equal(plainTitle!.x, plainFrame!.x + 16, 'no icon: the title keeps the full width');
  for (const align of ['left', 'center', 'right'] as const) {
    // a one-line title: phase 1 without the icon reads the ink width, phase 2 checks the icon-text block against it
    const mk = (icon: boolean) => diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', titleAlign: align, ...(icon ? {icon: 'monitor' as const} : {})}));
    const ref = await laidOutOf(mk(false));
    const [rt] = captionsOf(ref);
    assert.equal(rt!.wrappedRuns[0]!.lines.length, 1);
    const inkW = rt!.inkBox!.w;
    const laidOut = await laidOutOf(mk(true));
    const [t] = captionsOf(laidOut);
    const [f] = groupsOf(laidOut);
    const pad = f!.x + 16, full = f!.w - 32, room = laidOut.roles.title + 6;
    assert.equal(t!.w, full - room, `${align}: the wrap width stays narrowed (wrap slack kept)`);
    assert.equal(t!.wrappedRuns[0]!.lines.length, 1);
    const blockW = room + inkW, blockX = t!.titleIcon!.x;
    const want = align === 'center' ? pad + (full - blockW) / 2 : align === 'right' ? pad + full - blockW : pad;
    assert.ok(Math.abs(blockX - want) < 0.01, `${align}: the icon-text block sits as one (got ${blockX}, want ${want})`);
    assert.equal(t!.inkBox!.x, blockX);
  }
});

test('a connect that crosses the title icon is an overlap with the title', async () => {
  // right-aligned one-line title: the text sits at the same x with and without the icon, so the aimed line
  // crosses the icon when it is there and only empty caption room when it is not
  const body = (icon: boolean) => [
    box({id: 'a', title: 'Source'}),
    group([box({id: 'b', title: 'Target'})], {title: 'Outside', titleAlign: 'right', ...(icon ? {icon: 'monitor' as const} : {})}),
  ];
  // phase 1: read the icon geometry, then aim an elbow's middle leg across the icon only (beside the text)
  const first = await laidOutOf(diagram({theme: 'blue'}).add(...body(true)));
  const [title] = captionsOf(first);
  const icon = title!.titleIcon!;
  const boxById = (id: string) => first.laidOut.find((b): b is LaidOutBox => b.type === 'box' && b.id === id)!;
  const a = boxById('a'), b = boxById('b');
  const cx = icon.x + icon.size / 2, cy = icon.y + icon.size / 2;
  const t1 = (cx - 5 - a.x) / a.w, t2 = (cx + 5 - b.x) / b.w, bend = (cy - (a.y + a.h)) / (b.y - (a.y + a.h));
  assert.ok(t1 > 0 && t1 < 1 && t2 > 0 && t2 < 1 && bend > 0 && bend < 1, 'the aimed leg fits its anchors');
  const d = diagram({theme: 'blue'}).add(...body(true));
  d.add(connect(`a:bottom@${t1}`, `b:top@${t2}`, {route: 'elbow', bend}));
  const {verdict} = await checkDiagram(d);
  assert.ok(verdict.problems.some(p => /group title "Outside"/.test(p)), `expected a title overlap, got: ${verdict.problems.join(' / ')}`);
  const same = diagram({theme: 'blue'}).add(...body(false));
  same.add(connect(`a:bottom@${t1}`, `b:top@${t2}`, {route: 'elbow', bend}));
  assert.deepEqual((await checkDiagram(same)).verdict.problems, []);
});

test('a dimmed group keeps its muted frame, and its icon fades like a box icon', async () => {
  const d = diagram({theme: 'blue', spotlight: 'lit'}).add(
    box({id: 'lit', title: 'Lit'}),
    group([box({title: 'Cache'})], {id: 'frame', title: 'Outside', icon: 'monitor', stroke: '#7aa116'}),
  );
  const {svg, verdict} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
  assert.deepEqual(verdict.problems, []);
  assert.doesNotMatch(svg, /stroke="#7aa116"/);
  assert.match(svg, /<rect [^>]*fill="#ffffff" stroke="#6f6659"[^>]*stroke-dasharray="2,5"/, 'dimmed frame: white fill, muted dotted outline');
  assert.match(svg, /<g transform="[^"]+" fill="#6f6659" aria-hidden="true" data-icon="monitor">/, 'dimmed currentColor icon is muted');
});

test('a currentColor icon takes the title ink; a fixed-colour icon keeps its colours', async () => {
  const {icon} = await import('../lib/icon-registry.ts');
  icon.use({version: 1, icons: {
    badge: {vb: [0, 0, 24], body: '<circle cx="12" cy="12" r="9" fill="#8c4fff"/>', fixed: true, from: 'pack:demo/badge.svg', license: 'vendor:demo'},
    monitor: {vb: [0, 0, 24], body: '<rect x="2" y="4" width="20" height="14" fill="none" stroke="currentColor" stroke-width="2"/>', from: 'lucide:monitor', license: 'ISC'},
  }});
  try {
    const d = diagram({theme: 'blue'}).add(
      group([box({title: 'a'})], {title: 'Outside', icon: 'badge', titleTone: 'accent'}),
      group([box({title: 'b'})], {title: 'Cloud', icon: 'monitor', titleTone: 'accent'}),
    );
    const {svg, verdict} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
    assert.deepEqual(verdict.problems, []);
    assert.match(svg, /data-icon-fixed="true"[^>]*data-icon="badge"/);
    assert.match(svg, /fill="#8c4fff"/);
    assert.match(svg, /<g transform="[^"]+" fill="#1d5fa8" aria-hidden="true" data-icon="monitor"><rect [^>]*stroke="#1d5fa8"[^>]*\/><\/g>/, 'currentColor icon in the accent title ink');
  } finally { icon.use(undefined); }
});

test('PPTX: the group frame is outlined in the stroke colour; the title stays text (no icon shape)', async () => {
  const {groupFrameXml} = await import('../lib/pptx/shapes.ts');
  const {NO_TONES} = await import('../lib/tokens.ts');
  const xml = groupFrameXml(2, 'frame', {x: 0, y: 0, w: 100, h: 40}, 'muted', undefined, 'blue', NO_TONES, '#7aa116');
  assert.match(xml, /<a:ln w="23813"><a:solidFill><a:srgbClr val="7AA116"\/><\/a:solidFill><\/a:ln>/);
  const plain = groupFrameXml(2, 'frame', {x: 0, y: 0, w: 100, h: 40}, 'muted', undefined, 'blue', NO_TONES);
  assert.doesNotMatch(plain, /7AA116/);
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const d = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', icon: 'monitor', stroke: '#7aa116'}));
  const laidOut = (await checkDiagram(d)).laidOut;
  const slide = planSlide(laidOut, fontsOf());
  assert.match(slide.xml, /<a:srgbClr val="7AA116"\/>/);
  assert.match(slide.xml, /<a:t>Outside<\/a:t>/);
  assert.deepEqual(slide.pictures, []);
});

test('HTML: the group frame is outlined in the stroke colour', async () => {
  const {emitHtml} = await import('../lib/emit-html.ts');
  const {fontBoxOf} = await import('../lib/font-box.ts');
  const d = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: '#7aa116'}));
  const laidOut = (await checkDiagram(d)).laidOut;
  assert.match(emitHtml(laidOut, {fontBox: fontBoxOf(laidOut.measure)}), /#7aa116/);
});

test('HTML: an icon title falls back to the SVG overlay, so the icon is drawn', async () => {
  const {emitHtml} = await import('../lib/emit-html.ts');
  const {fontBoxOf} = await import('../lib/font-box.ts');
  const htmlOf = async (icon: boolean) => {
    const d = diagram({theme: 'blue'}).add(group([box({title: 'Cache'})], {title: 'Outside', ...(icon ? {icon: 'monitor' as const} : {})}));
    const laidOut = (await checkDiagram(d)).laidOut;
    return emitHtml(laidOut, {fontBox: fontBoxOf(laidOut.measure)});
  };
  assert.match(await htmlOf(true), /data-icon="monitor"/);
  assert.doesNotMatch(await htmlOf(false), /data-icon="monitor"/);
  assert.match(await htmlOf(true), /<div class="sd-t"[^>]*>Outside<\/div>/, 'the title itself stays native HTML text');
});

test('dark PPTX and dark HTML draw the dark side of a {light, dark} stroke', async () => {
  const {planSlide, fontsOf} = await import('../lib/pptx/slide.ts');
  const {emitHtml} = await import('../lib/emit-html.ts');
  const {fontBoxOf} = await import('../lib/font-box.ts');
  const d = diagram({theme: 'blue', appearance: 'dark'}).add(group([box({title: 'Cache'})], {title: 'Outside', stroke: {light: '#7aa116', dark: '#9bc53d'}}));
  const laidOut = (await checkDiagram(d)).laidOut;
  const slide = planSlide(laidOut, fontsOf());
  assert.match(slide.xml, /<a:srgbClr val="9BC53D"\/>/);
  assert.doesNotMatch(slide.xml, /7AA116/);
  const html = emitHtml(laidOut, {fontBox: fontBoxOf(laidOut.measure)});
  assert.match(html, /#9bc53d/);
  assert.doesNotMatch(html, /#7aa116/);
});

test('selective HTML: a {light, dark} group stroke recolours on a dark figure', async () => {
  const {renderBandsHtml} = await import('../lib/html-selective.ts');
  const {groupHtml} = await import('../lib/html-group.ts');
  const {captionHtml} = await import('../lib/html-caption.ts');
  const {boxHtml} = await import('../lib/html-box-band.ts');
  const {fontBoxOf} = await import('../lib/font-box.ts');
  const measure = ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size});
  const input = [selectedGroup([selectedBox({title: 'Cache'})], {title: 'Outside', stroke: {light: '#7aa116', dark: '#9bc53d'}})];
  const dark = await renderBandsHtml(input, {measure, fontBox: fontBoxOf(), appearance: 'dark', adapters: {group: groupHtml, caption: captionHtml, box: boxHtml}});
  assert.match(dark.html, /#9bc53d/);
  assert.doesNotMatch(dark.html, /#7aa116/);
  assert.deepEqual(dark.fallbacks, []);
  const light = await renderBandsHtml(input, {measure, fontBox: fontBoxOf(), adapters: {group: groupHtml, caption: captionHtml, box: boxHtml}});
  assert.match(light.html, /#7aa116/);
  assert.doesNotMatch(light.html, /#9bc53d/);
});
