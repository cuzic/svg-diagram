import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {generatePalette, resolvePalette} from '../lib/brand-palette.ts';
import {renderBands} from '../lib/core.ts';
import {box as selectedBox} from '../lib/bands/box.ts';
import {box, caption, closeMeasurer, diagram, group, pyramid, raw, renderDiagram, wordart} from '../lib/dsl.ts';
import {emitSvg} from '../lib/emit.ts';
import {placedFigure} from '../lib/present/slide-svg.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import type {DiagramOpts} from '../lib/types/core.ts';
import {checkPalettePair, isDarkAppearance, LIGHT_COLORS, luminance, wcagRatio} from '../lib/tokens.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';

test.after(() => closeMeasurer());

const palette = {main: '#f97316', base: '#faf6ee'};
const {light, dark} = generatePalette(palette);
const opts = {name: 'brand.svg', budget: 'cacheOnly', html: true} as const;
const sides = ['light', 'dark'] as const;
const boxFigure = (extra: Pick<DiagramOpts, 'appearance' | 'tones' | 'transparent'> & {palette?: typeof palette | {main: string}} = {}) => diagram({palette, title: 'Review', ...extra})
  .add(box({title: 'Review', tone: 'accent'}));
const fill = (hex: string) => new RegExp(`fill="${hex}"`);

test('palette resolution and appearance selection distinguish the existing dark form', () => {
  assert.deepEqual(resolvePalette(palette, undefined, undefined), {light, dark});
  assert.equal(resolvePalette(false, 'auto', 'blue'), undefined);
  const appearances = [undefined, 'light', 'dark', 'auto', {dark: {}}] as const;
  assert.deepEqual(appearances.map(isDarkAppearance), [false, false, true, false, true]);
});

test('palette is a document theme, and false is equivalent to omitting palette', async () => {
  const d = diagram({palette, title: 'Review', layoutCheck: 'strict'}).add(caption('Review'));
  assert.equal(d.day, 'blue');
  assert.equal(d.medium, 'doc');
  assert.match((await renderDiagram(d, opts)).svg, /role="img"[\s\S]*<title [^>]*>Review<\/title>/);
  const legacy = (disabled: boolean) => renderDiagram(diagram({day: 2, ...(disabled ? {palette: false} : {})}).add(caption('Review')), opts);
  const a = await legacy(false), b = await legacy(true);
  assert.deepEqual([a.svg, a.html], [b.svg, b.html]);
});

test('DSL rejects palette combined with a theme, day, custom dark set, or auto', () => {
  for (const [other, message] of [
    [{theme: 'blue'}, /palette.*theme/],
    [{day: 2}, /palette.*day/],
    [{appearance: {dark: {bg: '#001100'}}}, /palette.*appearance.*dark/],
    [{appearance: 'auto'}, /auto はまだ使えない.*light.*dark/],
  ] as const) assert.throws(() => diagram({palette, ...other}), message);
});

test('light palette maps built-in colours and leaves dark tone overrides out of the drawing', async () => {
  const all = raw({h: 20, draw: () => [...LIGHT_COLORS].map(hex => `<path fill="${hex}"/>`).join('')});
  const tones = {accent: {fill: '#decbaa', dark: {fill: '#543210'}}};
  const {svg} = await renderDiagram(boxFigure({tones}).add(all), opts);
  assert.match(svg, new RegExp(`data-palette-light="${Object.values(light).join(' ')}"`));
  assert.doesNotMatch(svg, /data-appearance=|data-palette-dark=/);
  for (const [, hex = ''] of svg.matchAll(/ (?:fill|stroke)="(#[0-9a-f]{6})"/g)) {
    assert.ok(!LIGHT_COLORS.has(hex) || Object.values(light).includes(hex), hex);
  }
  assert.match(svg, fill('#decbaa'));
  assert.doesNotMatch(svg, fill('#543210'));
  const night = await renderDiagram(boxFigure({tones, appearance: 'dark'}).add(all), opts);
  assert.match(night.svg, fill('#543210'));
  assert.match(night.svg, fill(dark.accent));
  assert.match(night.svg, new RegExp(`data-palette-dark="${Object.values(dark).join(' ')}"`));
  assert.doesNotMatch(night.svg, /data-palette-light=/);
});

test('dark maps generated literals and composes through an overlapping built-in hex only once', async () => {
  const palette = {main: '#22201b', base: '#faf6ee'};
  const {light, dark} = generatePalette(palette);
  assert.equal(light.accent, '#22201b');
  const {svg} = await renderDiagram(boxFigure({palette, appearance: 'dark'}).add(raw({
    h: 20, draw: () => `<path id="literal" fill="${light.soft}"/><path id="token" fill="${light.accent}"/>`,
  })), opts);
  assert.ok(svg.includes(`id="literal" fill="${dark.soft}"`));
  assert.ok(svg.includes(`id="token" fill="${dark.text}"`));
  assert.ok(svg.includes(`stroke="${dark.accent}"`));
});

test('a dark override on a generated light token is rejected for tones and group strokes', async () => {
  const stroke = {light: light.accent, dark: '#567876'};
  const message = /palette.*accent.*dark.*外/;
  assert.throws(() => checkPalettePair({light, dark}, stroke.light, 'tones'), message);
  assert.doesNotThrow(() => checkPalettePair({light, dark}, '#765432', 'tones'));
  await assert.rejects(async () => renderDiagram(boxFigure({tones: {accent: {fill: stroke.light, dark: {fill: stroke.dark}}}}), opts), message);
  await assert.rejects(renderDiagram(boxFigure().add(group(box({title: 'Group'}), {stroke})), opts), message);
});

test('one tones object is resolved independently for each palette', async () => {
  const a = await renderDiagram(boxFigure({appearance: 'dark'}), opts);
  const b = await renderDiagram(boxFigure({palette: {main: '#0f766e'}, appearance: 'dark'}), opts);
  const tones = {accent: {fill: light.accent}};
  const first = {...a.laidOut, tones}, second = {...b.laidOut, tones};
  assert.match(emitSvg(first), fill(dark.accent));
  assert.match(emitSvg(second), fill(light.accent));
  assert.match(emitSvg(first), fill(dark.accent));
});

test('group stroke pairs retain the palette and recolour on the dark side', async () => {
  const stroke = {light: '#765432', dark: '#decbaa'};
  for (const appearance of sides) {
    const {svg} = await renderDiagram(boxFigure({appearance}).add(group(box({title: 'Group'}), {stroke})), opts);
    const colors = appearance === 'light' ? light : dark;
    assert.match(svg, fill(colors.soft));
    assert.match(svg, new RegExp(`stroke="${stroke[appearance]}"`));
  }
});

test('lint-svg allows the current palette side and reports a colour from the other side', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'palette-lint-'));
  try {
    for (const appearance of sides) {
      const {svg} = await renderDiagram(boxFigure({appearance}), opts);
      const current = appearance === 'light' ? light : dark;
      const opposite = appearance === 'light' ? dark : light;
      const file = path.join(dir, `${appearance}.svg`);
      const lint = (source: string) => {
        writeFileSync(file, source);
        const result = spawnSync(process.execPath, ['lint-svg.ts', file], {encoding: 'utf8'});
        assert.ifError(result.error);
        return result.stdout + result.stderr;
      };
      assert.doesNotMatch(lint(svg), /off-token-color/);
      const mixed = svg.replace(fill(current.soft), `fill="${opposite.soft}"`);
      assert.notEqual(mixed, svg);
      assert.match(lint(mixed), new RegExp(`off-token-color\\][\\s\\S]*outside the token set: ${opposite.soft}`));
    }
  } finally {
    rmSync(dir, {recursive: true});
  }
});

test('PPTX shapes and backgrounds use the palette, including transparent diagram conventions', async () => {
  for (const appearance of sides) for (const transparent of [false, true]) {
    const {laidOut, svg} = await renderDiagram(boxFigure({appearance, transparent}), opts);
    const xml = unzipEntry(emitPptx(laidOut, {rasterFonts: []}), 'ppt/slides/slide1.xml').toString();
    const colors = appearance === 'light' ? light : dark;
    assert.ok(xml.includes(`<a:srgbClr val="${colors.soft.slice(1).toUpperCase()}"/>`));
    if (appearance === 'light' && transparent) assert.doesNotMatch(xml, /<p:bg>/);
    else assert.match(xml, new RegExp(`<p:bg>.*?<a:srgbClr val="${colors.bg.slice(1).toUpperCase()}"`));
    if (transparent) {
      assert.match(svg, new RegExp(`data-assumed-bg="${colors.bg}"`));
      const placed = placedFigure(svg, {x: 1, y: 2, w: 100, h: 50});
      assert.match(placed, appearance === 'light' ? /^<svg/ : new RegExp(`^<rect[^>]*fill="${colors.bg}"`));
    }
  }
});

test('HTML colours and default id depend on the palette', async () => {
  const a = await renderDiagram(boxFigure(), opts);
  const b = await renderDiagram(boxFigure({palette: {main: '#0f766e', base: palette.base}}), opts);
  const getId = (html: string) => /<div id="(sd-[a-f0-9]+)" class="sd"/.exec(html)?.[1];
  assert.ok(getId(a.html!) && getId(b.html!));
  assert.notEqual(getId(a.html!), getId(b.html!));
  assert.ok(a.html!.includes(`background: ${light.bg}`));
  assert.ok(a.html!.includes(`background:${light.soft}`));
  const night = await renderDiagram(boxFigure({appearance: 'dark'}), opts);
  assert.ok(night.html!.includes(`background: ${dark.bg}`));
  assert.ok(night.html!.includes(`background:${dark.soft}`));
});

test('wordart considers generated light colours when checking legibility', async () => {
  const art = wordart('Review', {tone: 'accent', plate: 'muted'});
  const builtin = await renderDiagram(diagram({theme: 'blue'}).add(art), opts);
  const branded = await renderDiagram(diagram({palette: {main: '#000000', base: palette.base}}).add(art), opts);
  assert.match(builtin.verdict.problems.join('\n'), /wordart "Review".*barely/);
  assert.doesNotMatch(branded.verdict.problems.join('\n'), /wordart "Review"/);
});

test('selective rendering also accepts palette', async () => {
  const {svg} = await renderBands([selectedBox({title: 'Review', tone: 'accent'})], {
    palette, measure: ({text, size}) => ({w: text.length * size * 0.6, h: size}),
  });
  assert.match(svg, fill(light.soft));
});

for (const main of ['#06c755', '#00cc33', '#38bdf8', '#0b2545']) for (const appearance of sides) {
  test(`pyramid labels have at least 3:1 contrast for ${main} in ${appearance}`, async () => {
    const {svg} = await renderDiagram(diagram({palette: {main}, appearance})
      .add(pyramid(['One', 'Two', 'Three', 'Four', 'Five', 'Six'])), opts);
    const bg = generatePalette({main})[appearance].bg;
    const layers = [...svg.matchAll(/<polygon [^>]*fill="(#[0-9a-f]{6})" fill-opacity="([\d.]+)"[^>]*>\s*<text [^>]*fill="(#[0-9a-f]{6})"/g)];
    assert.equal(layers.length, 6, svg);
    for (const [, accent, opacity, text] of layers) {
      const alpha = Number(opacity);
      const composite = '#' + [1, 3, 5].map(i => {
        const a = parseInt(accent!.slice(i, i + 2), 16), b = parseInt(bg.slice(i, i + 2), 16);
        return Math.round(a * alpha + b * (1 - alpha)).toString(16).padStart(2, '0');
      }).join('');
      assert.ok(wcagRatio(composite, text!) >= 3, `opacity ${opacity}: ${text} on ${composite}`);
      const bgLum = luminance(bg) * (1 - alpha) + luminance(accent!) * alpha;
      assert.ok(Math.abs(luminance(text!) - bgLum) >= 70, `opacity ${opacity}: ${text} on ${composite}`);
    }
  });
}
