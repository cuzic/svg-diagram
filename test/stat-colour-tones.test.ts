// ADR 0109 D4: stat() fills its box with a colour tone c1..c6 (the fill's own text colour for the value and the label); a tone outside
// stat's type changes nothing, as before, and is said by the info stat-tone-unused.
import test from 'node:test';
import assert from 'node:assert/strict';
import {diagram, row, stat} from '../lib/dsl.ts';
import {renderDiagram} from '../lib/dsl/render.ts';
import {COLOUR_TONES, toneStyle, colorOf, NO_TONES} from '../lib/tokens.ts';

const svgOf = (...bands: unknown[]) => renderDiagram(diagram({theme: 'blue', title: '仮'}).add(...(bands as never[])), {name: 'stat.svg', budget: 'cacheOnly'});
const toneOfLine = (l: unknown) => typeof l === 'object' && l !== null ? (l as {tone?: string}).tone : undefined;

test('stat({tone: c1..c6}) is a box of that tone; the value and the label take no tone of their own', () => {
  for (const tone of COLOUR_TONES) {
    const b = stat('42%', '仮の指標', {tone});
    assert.equal(b.tone, tone);
    assert.equal(toneOfLine(b.lines?.[0]), undefined, `${tone}: the value`);
    assert.equal(toneOfLine(b.lines?.[1]), undefined, `${tone}: the label is not muted on the fill`);
    assert.equal(b.statTone, tone);
  }
});

test('a stat in c5 draws its value in the fill\'s own text colour (white), with no contrast finding', async () => {
  const r = await svgOf(row([stat('42%', '仮の指標', {tone: 'c5'}), stat('7件', '仮の件数', {tone: 'c2'})]));
  const white = colorOf(toneStyle(NO_TONES, 'c5').text, 'blue');
  const fill = colorOf(toneStyle(NO_TONES, 'c5').fill, 'blue');
  assert.ok(r.svg.includes(`fill="${fill}"`), 'the box is filled');
  assert.match(r.svg, new RegExp(`<text[^>]*fill="${white}"[^>]*>(?:<tspan[^>]*>)?42%`), 'the value is white');
  assert.deepEqual(r.verdict.findings.filter(f => /contrast|stat-tone-unused/.test(f.rule)).map(f => f.rule), []);
});

test('stat-tone-unused: a tone stat does not act on (a box tone, a typo) is said as info; the drawing is as before', async () => {
  for (const tone of ['new', 'changed', 'acent']) {
    const r = await svgOf(stat('42%', '仮の指標', {tone: tone as never}));
    const f = r.verdict.findings.filter(x => x.rule === 'stat-tone-unused');
    assert.equal(f.length, 1, tone);
    assert.equal(f[0]?.severity, 'info');
    assert.match(f[0]?.message ?? '', /c1〜c6/);
  }
  for (const tone of ['accent', 'muted', 'solid', 'c3', 'ok', 'warn', 'off']) {
    const r = await svgOf(stat('42%', '仮の指標', {tone: tone as never}));
    assert.deepEqual(r.verdict.findings.filter(x => x.rule === 'stat-tone-unused'), [], tone);
  }
});
