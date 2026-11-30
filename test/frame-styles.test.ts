// ADR 0088 U9 (D1 continued): named frame styles — group({frameStyle}) + diagram({frameStyles}) + .svg-diagram.json "frameStyles".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {box, checkDiagram, closeMeasurer, diagram, group, renderDiagram} from '../lib/dsl.ts';
import {group as selectedGroup} from '../lib/bands/group.ts';
import {box as selectedBox} from '../lib/bands/box.ts';
import {applyConfig, loadConfig} from '../lib/config.ts';
import {checkFrameStyles, mergeFrameStyles, resolveGroupFrameStyle} from '../lib/frame-styles.ts';
import type {LaidOutGroup} from '../lib/types/containers.ts';
import type {LaidOutCaption} from '../lib/types/text-bands.ts';

test.after(() => closeMeasurer());

const groupsOf = (laidOut: Awaited<ReturnType<typeof checkDiagram>>['laidOut']) =>
  laidOut.laidOut.filter((b): b is LaidOutGroup => b.type === 'group');

test('frameStyle from diagram({frameStyles}): icon + stroke + tone + dashed draw like written ones', async () => {
  const d = diagram({theme: 'blue', frameStyles: {'private-subnet': {icon: 'monitor', stroke: '#00a4a6', tone: 'accent', dashed: false}}}).add(
    group([box({title: 'Cache'})], {title: 'Private subnet', frameStyle: 'private-subnet'}),
  );
  const {svg, verdict} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
  assert.deepEqual(verdict.problems, []);
  assert.match(svg, /data-icon="monitor"/);
  assert.match(svg, /<rect [^>]*stroke="#00a4a6"/);
  assert.match(svg, /data-tone-colors="[^"]*#00a4a6/);
  const laidOut = (await checkDiagram(d)).laidOut;
  const [frame] = groupsOf(laidOut);
  assert.equal(frame!.tone, 'accent');
  assert.equal(frame!.dashed, false);
  assert.ok(frame!.titleIcon, 'the style icon is placed like a written one');
});

test('group-written values win over the style; the style wins over group defaults', async () => {
  const d = diagram({theme: 'blue', frameStyles: {s: {icon: 'monitor', stroke: '#00a4a6', tone: 'accent', dashed: true, titleTone: 'danger'}}}).add(
    group([box({title: 'a'})], {title: 'Written wins', frameStyle: 's', stroke: '#7aa116', tone: 'muted'}),
    group([box({title: 'b'})], {title: 'Style wins', frameStyle: 's'}),
  );
  const laidOut = (await checkDiagram(d)).laidOut;
  const [written, styled] = groupsOf(laidOut);
  assert.equal(written!.stroke, '#7aa116');
  assert.equal(written!.tone, 'muted');
  assert.equal(written!.dashed, true, 'dashed comes from the style when the group leaves it out');
  assert.equal(styled!.stroke, '#00a4a6');
  assert.equal(styled!.tone, 'accent');
  assert.equal(styled!.dashed, true);
  // a plain style with no dashed keeps the plain default (dashed frame)
  const plain = diagram({theme: 'blue', frameStyles: {p: {tone: 'plain'}}}).add(
    group([box({title: 'c'})], {title: 'Plain default', frameStyle: 'p'}),
  );
  const [pf] = groupsOf((await checkDiagram(plain)).laidOut);
  assert.equal(pf!.tone, 'plain');
  assert.equal(pf!.dashed, true);
});

test("frameStyle tone 'accent' turns the title accent (decided after the tone)", async () => {
  const d = diagram({theme: 'blue', frameStyles: {s: {tone: 'accent'}}}).add(
    group([box({title: 'a'})], {title: 'Accent title', frameStyle: 's'}),
  );
  const laidOut = (await checkDiagram(d)).laidOut;
  const title = laidOut.laidOut.find((b): b is LaidOutCaption => b.type === 'caption');
  assert.equal(title!.tone, 'accent');
  assert.match((await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'})).svg, /fill="#1d5fa8"/);
  // a written titleTone still wins over the accent default
  const w = diagram({theme: 'blue', frameStyles: {s: {tone: 'accent'}}}).add(
    group([box({title: 'a'})], {title: 'Plain title', frameStyle: 's', titleTone: 'text'}),
  );
  const wt = (await checkDiagram(w)).laidOut.laidOut.find((b): b is LaidOutCaption => b.type === 'caption');
  assert.equal(wt!.tone, 'text');
});

test('unknown frameStyle name throws, naming diagram({frameStyles}) and .svg-diagram.json', async () => {
  const d = diagram({theme: 'blue'}).add(group([box({title: 'a'})], {title: 'Lost', frameStyle: 'nope'}));
  await assert.rejects(checkDiagram(d), /frameStyle 'nope'.*diagram\(\{frameStyles\}\).*\.svg-diagram\.json.*frameStyles/);
  await assert.rejects(renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'}), /frameStyle 'nope'/);
  const e = diagram({theme: 'blue', frameStyles: {s: {tone: 'accent'}}}).add(group([box({title: 'a'})], {title: 'Lost', frameStyle: 'nope'}));
  await assert.rejects(checkDiagram(e), /frameStyle 'nope'/);
});

test('.svg-diagram.json "frameStyles" merge under the diagram, per name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frame-styles-'));
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({frameStyles: {s: {tone: 'accent', stroke: '#00a4a6'}, t: {tone: 'muted'}}}));
  const cfg = loadConfig(dir);
  assert.deepEqual(cfg.frameStyles, {s: {tone: 'accent', stroke: '#00a4a6'}, t: {tone: 'muted'}});
  const d = applyConfig(diagram({theme: 'blue', frameStyles: {s: {tone: 'plain'}}}), cfg);
  assert.deepEqual(d.frameStyles, {s: {tone: 'plain'}, t: {tone: 'muted'}});
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({frameStyles: {s: {tone: 'nope'}}}));
  assert.throws(() => loadConfig(dir), /\.svg-diagram\.json: "frameStyles"\['s'\]\.tone/);
});

test('a project style draws without diagram({frameStyles})', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frame-styles-draw-'));
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({frameStyles: {s: {stroke: '#00a4a6'}}}));
  const cfg = loadConfig(dir);
  const d = applyConfig(diagram({theme: 'blue'}).add(group([box({title: 'a'})], {title: 'From config', frameStyle: 's'})), cfg);
  const {svg, verdict} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
  assert.deepEqual(verdict.problems, []);
  assert.match(svg, /stroke="#00a4a6"/);
});

test('a frameStyle stroke registers like a written one: lint accepts it, contrast judges it', async () => {
  const d = diagram({theme: 'blue', frameStyles: {s: {stroke: '#7aa116'}}}).add(
    group([box({title: 'a'})], {title: 'Outside', frameStyle: 's'}),
  );
  const {svg} = await renderDiagram(d, {name: 'd.svg', budget: 'cacheOnly'});
  assert.match(svg, /data-tone-colors="[^"]*#7aa116/);
  const pale = diagram({theme: 'blue', frameStyles: {s: {stroke: '#f0f0f0'}}}).add(
    group([box({title: 'a'})], {title: 'Outside', frameStyle: 's'}),
  );
  const hits = (await checkDiagram(pale)).verdict.findings.filter(f => f.rule === 'a11y-nontext-contrast');
  assert.equal(hits.length, 1);
  assert.match(hits[0]!.message, /#f0f0f0/);
  // {light, dark} from a style draws the dark side under appearance dark
  const dark = diagram({theme: 'blue', appearance: 'dark', frameStyles: {s: {stroke: {light: '#7aa116', dark: '#9bc53d'}}}}).add(
    group([box({title: 'a'})], {title: 'Outside', frameStyle: 's'}),
  );
  const darkSvg = (await renderDiagram(dark, {name: 'd.svg', budget: 'cacheOnly'})).svg;
  assert.match(darkSvg, /stroke="#9bc53d"/);
  assert.doesNotMatch(darkSvg, /stroke="#7aa116"/);
});

test('groups without frameStyle are untouched: same bands and same bytes', async () => {
  const plain = group([box({title: 'a'})], {title: 'Outside'});
  assert.equal((plain as {frameStyle?: string}).frameStyle, undefined);
  assert.equal(plain.tone, 'muted');
  const mk = (frameStyles: Record<string, never> | undefined) =>
    diagram({theme: 'blue', ...(frameStyles ? {frameStyles} : {})}).add(group([box({title: 'Cache', body: 'ephemeral'})], {title: 'Outside', tone: 'accent'}));
  const a = (await renderDiagram(mk(undefined), {name: 'd.svg', budget: 'cacheOnly'})).svg;
  const b = (await renderDiagram(mk({s: {tone: 'danger'}} as never), {name: 'd.svg', budget: 'cacheOnly'})).svg;
  assert.equal(b, a, 'unused frameStyles change no byte');
});

test('validation: bad frameStyles shapes throw at diagram()', () => {
  const bad = (frameStyles: unknown, re: RegExp) => assert.throws(() => diagram({theme: 'blue', frameStyles: frameStyles as never}), re);
  bad([], /must be an object/);
  bad({s: 'x'}, /must be an object/);
  bad({s: {bogus: 1}}, /unknown key "bogus"/);
  bad({s: {tone: 'nope'}}, /\.tone must be/);
  bad({s: {tone: 'solid'}}, /\.tone must be/);
  bad({s: {dashed: 'yes'}}, /\.dashed must be true or false/);
  bad({s: {titleTone: 'nope'}}, /\.titleTone must be/);
  bad({s: {stroke: 'accent'}}, /must be '#rrggbb' or \{light, dark\}/);
  bad({s: {stroke: {light: '#1d5fa8', dark: '#7ab2ee'}}}, /built-in colour/);
  bad({s: {icon: ''}}, /\.icon must be/);
  assert.throws(() => group([box({title: 'a'})], {title: 'x', frameStyle: ''}), /frameStyle.*name/);
  assert.throws(() => group([box({title: 'a'})], {frame: false, frameStyle: 's'}), /frame: false.*frameStyle/);
});

test('R4: dsl/group and bands/group resolve a frameStyle to the same drawing', async () => {
  const styles = {s: {icon: 'monitor', stroke: '#00a4a6', tone: 'accent', dashed: false}} as const;
  const a = diagram({theme: 'blue', frameStyles: styles}).add(group([box({title: 'Cache'})], {title: 'Outside', frameStyle: 's'}));
  const b = diagram({theme: 'blue', frameStyles: styles}).add(selectedGroup([selectedBox({title: 'Cache'})], {title: 'Outside', frameStyle: 's'}));
  const [sa, sb] = await Promise.all([
    renderDiagram(a, {name: 'a.svg', budget: 'cacheOnly'}),
    renderDiagram(b, {name: 'b.svg', budget: 'cacheOnly'}),
  ]);
  assert.equal(sb.svg.replace('b.svg', 'a.svg'), sa.svg.replace('b.svg', 'a.svg').replace('a.svg', 'a.svg'));
  assert.equal(sb.svg, sa.svg);
});

test('checkFrameStyles normalises hex and mergeFrameStyles wins per name', () => {
  assert.deepEqual(checkFrameStyles({s: {stroke: '#00A4A6'}}, 'where'), {s: {stroke: '#00a4a6'}});
  assert.deepEqual(checkFrameStyles({s: {stroke: {light: '#00A4A6', dark: '#9BC53D'}}}, 'where'), {s: {stroke: {light: '#00a4a6', dark: '#9bc53d'}}});
  assert.deepEqual(mergeFrameStyles({s: {tone: 'accent'}, t: {tone: 'muted'}}, {s: {tone: 'plain'}}), {s: {tone: 'plain'}, t: {tone: 'muted'}});
  assert.equal(mergeFrameStyles(undefined, undefined), undefined);
  assert.deepEqual(mergeFrameStyles({s: {tone: 'accent'}}, undefined), {s: {tone: 'accent'}});
});

test('resolveGroupFrameStyle leaves groups without a style alone', () => {
  const band = group([box({title: 'a'})], {title: 'Outside'});
  const before = JSON.stringify(band);
  resolveGroupFrameStyle(band, {s: {tone: 'accent'}});
  assert.equal(JSON.stringify(band), before);
  assert.throws(() => resolveGroupFrameStyle(group([box({title: 'a'})], {title: 'Lost', frameStyle: 'nope'}), undefined), /frameStyle 'nope'/);
});

test('browser entry: frameStyles resolve without a config file, unknown names throw the same error', async () => {
  const {renderInBrowser} = await import('../lib/web.ts');
  const {icon} = await import('../lib/icon-registry.ts');
  icon.use({version: 1, icons: {monitor: {vb: [0, 0, 24], body: '<rect x="2" y="4" width="20" height="14" fill="none" stroke="currentColor" stroke-width="2"/>', from: 'lucide:monitor', license: 'ISC'}}});
  try {
    const measure = ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size});
    const d = diagram({theme: 'blue', frameStyles: {s: {stroke: '#00a4a6'}}}).add(
      group([box({title: 'a'})], {title: 'Outside', frameStyle: 's'}),
    );
    const ok = await renderInBrowser(d, {measure});
    assert.deepEqual(ok.verdict.problems, []);
    assert.match(ok.svg, /stroke="#00a4a6"/);
    const lost = diagram({theme: 'blue'}).add(group([box({title: 'a'})], {title: 'Lost', frameStyle: 'nope'}));
    await assert.rejects(renderInBrowser(lost, {measure}), /frameStyle 'nope'.*diagram\(\{frameStyles\}\)/);
  } finally { icon.use(undefined); }
});
