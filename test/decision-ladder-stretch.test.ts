// decisionLadder({justify: 'stretch'}) (ADR 0121 D2 / U3): the two columns fill the band; the figure is never taller than 'center'.
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, decisionLadder, diagram} from '../lib/dsl.ts';
import type {LaidOutStates} from '../lib/types/diagrams.ts';

test.after(() => closeMeasurer());

const STEPS = [
  {q: '貸出票は書いてある？', yes: '窓口で受け付ける'},
  {q: '返却期限は守れる？', yes: '貸出の手続きに進む'},
  {q: '次回の入荷を待てる？', yes: '入荷の連絡を登録する', sub: '7 日間有効'},
];
const END = '後日の来館をお願いする';
type R = {x: number; y: number; w: number; h: number};
const laid = async (band: ReturnType<typeof decisionLadder>, opts: Record<string, unknown> = {}) => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', ...opts}).add(band));
  return {t: laidOut.laidOut.find((b): b is LaidOutStates => b.type === 'states')!, verdict};
};
const rect = (t: LaidOutStates, id: string): R => t.anchors.find(a => a.id === id)!;
const ids = (n: number) => [...Array.from({length: n}, (_, i) => [`q${i + 1}`, `a${i + 1}`]).flat(), 'otherwise'];
const lines = (t: LaidOutStates, id: string): number => { const r = rect(t, id); return new Set(t.texts.filter(x => x.bold && x.x > r.x && x.x < r.x + r.w && x.y > r.y && x.y < r.y + r.h).map(x => x.y)).size; };

test("'stretch': the questions start at the band's left edge and the answers end at its right edge; 'center' (default) is unchanged", async () => {
  for (const opts of [{width: 940}, {canvas: {width: 1130, minText: 26, fit: 'content'}}, {width: 640}]) {
    const c = await laid(decisionLadder(STEPS, END), opts), s = await laid(decisionLadder(STEPS, END, {justify: 'stretch'}), opts);
    assert.deepEqual(s.verdict.problems, [], JSON.stringify(opts));
    const {t} = s;
    for (const id of ['q1', 'q2', 'q3', 'otherwise']) assert.ok(Math.abs(rect(t, id).x - t.x) < 0.01, `${id} at the left edge`);
    for (const id of ['a1', 'a2', 'a3']) { const r = rect(t, id); assert.ok(Math.abs(r.x + r.w - (t.x + t.w)) < 0.01, `${id} at the right edge`); }
    // the gap between the columns (the yes arrow) is as in 'center'
    const gap = (u: LaidOutStates) => rect(u, 'a1').x - rect(u, 'q1').x - rect(u, 'q1').w;
    assert.equal(gap(t), gap(c.t));
    assert.ok(t.h <= c.t.h, `${t.h} <= ${c.t.h}`);
    // the no chip's backing reaches into the next box's top border no further than in 'center' (bug A6, not fixed here)
    const into = (u: LaidOutStates) => u.labels.filter(l => l.text === 'いいえ').map((l, i) => l.y + l.h - rect(u, i < 2 ? `q${i + 2}` : 'otherwise').y);
    into(t).forEach((d, i) => assert.ok(d <= into(c.t)[i]!, `no chip ${i + 1}: ${d} vs ${into(c.t)[i]}`));
    assert.deepEqual(c.t, (await laid(decisionLadder(STEPS, END, {justify: 'center'}), opts)).t, "'center' written is the default");
  }
});

test("'stretch' with diamonds: the diamonds keep their size, the answers end at the band's right edge", async () => {
  const c = await laid(decisionLadder(STEPS, END, {question: 'diamond'}), {width: 940}), s = await laid(decisionLadder(STEPS, END, {question: 'diamond', justify: 'stretch'}), {width: 940});
  assert.deepEqual(s.verdict.problems, []);
  const {t} = s;
  for (const id of ['q1', 'q2', 'q3']) assert.equal(rect(t, id).w, rect(c.t, id).w, `${id} keeps its size`);
  assert.ok(Math.abs(Math.min(...['q1', 'q2', 'q3', 'otherwise'].map(id => rect(t, id).x)) - t.x) < 2, 'the widest at the left edge (the column is its widest diamond rounded up to 4px)');
  for (const id of ['a1', 'a2', 'a3']) { const r = rect(t, id); assert.ok(Math.abs(r.x + r.w - (t.x + t.w)) < 0.01, `${id} at the right edge`); }
  assert.ok(t.h <= c.t.h);
});

test("'stretch' is never taller than 'center', also when the no and yes chips sit close (narrow questions, wide words) and when the gaps pack", async () => {
  const close = [{q: 'A？', yes: '答え'}, {q: 'B？', yes: '答え'}, {q: 'C？', yes: '答え'}];
  const many = Array.from({length: 7}, (_, i) => ({q: `${i + 1} 番目の確認はできている？`, yes: `${i + 1} 番の窓口へ`, sub: '詳しくは掲示を見る'}));
  const cases: [Parameters<typeof decisionLadder>, Record<string, unknown>][] = [];
  for (const width of [420, 560, 700, 940]) {
    cases.push([[close, '終わり', {no: 'いいえ、違う', yes: 'はい、そう'}], {width}], [[many, END], {width}], [[many, END, {numbered: true}], {width}], [[STEPS, END, {yes: '', no: ''}], {width}]);
  }
  // one long question: the wider column saves a line in one row only, and the shorter figure no longer packs its gaps (found by a search; 'center' packs to 361px at 860)
  const oneLong = [{q: '本'.repeat(29) + '？', yes: '答え'}, ...Array.from({length: 4}, () => ({q: '短い？', yes: '答え'}))];
  cases.push([[oneLong, '終わり'], {width: 860}], [[oneLong, '終わり'], {width: 880}]);
  cases.push([[many, END], {canvas: {width: 1130, minText: 26, fit: 'content'}}], [[close, '終わり', {no: 'いいえ、違う'}], {canvas: {width: 1130, minText: 32, fit: 'content'}}]);
  for (const [[steps, end, o], opts] of cases) {
    const c = await laid(decisionLadder(steps, end, o), opts), s = await laid(decisionLadder(steps, end, {...o, justify: 'stretch'}), opts);
    assert.ok(s.t.h <= c.t.h, `${JSON.stringify(opts)} ${JSON.stringify(o)}: ${s.t.h} <= ${c.t.h}`);
    assert.deepEqual(s.verdict.problems, [], `${JSON.stringify(opts)} ${JSON.stringify(o)}`);
    // the no chip of a row and the next yes chip do not meet
    const chips = s.t.labels;
    for (let i = 0; i < chips.length; i++) for (let j = i + 1; j < chips.length; j++) {
      const a = chips[i]!, b = chips[j]!;
      assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `chips ${a.text} / ${b.text}`);
    }
    for (const id of ids(steps.length)) assert.ok(rect(s.t, id).w >= rect(c.t, id).w - 0.01, `${id} is not narrower`);
  }
});

test("'stretch' on a 1130 canvas at minText 26: an 18 character question takes one line (it takes two in 'center')", async () => {
  const q = '貸出票と身分証は両方とも持参している？';
  assert.equal([...q].length, 19); // 18 characters and the question mark
  const steps = [{q: q.slice(0, 17) + '？', yes: '窓口で受け付ける'}, ...STEPS.slice(1)];
  assert.equal([...steps[0]!.q].length, 18);
  const opts = {canvas: {width: 1130, minText: 26, fit: 'content'}};
  const c = await laid(decisionLadder(steps, END), opts), s = await laid(decisionLadder(steps, END, {justify: 'stretch'}), opts);
  assert.equal(lines(c.t, 'q1'), 2);
  assert.equal(lines(s.t, 'q1'), 1);
  assert.ok(s.t.h < c.t.h);
});

test("'stretch' with maxNodeW keeps the cap for the wrap, a numbered badge moves with its box, and justify is checked", async () => {
  const capped = await laid(decisionLadder(STEPS, END, {justify: 'stretch', maxNodeW: 120}), {width: 940}), plain = await laid(decisionLadder(STEPS, END, {maxNodeW: 120}), {width: 940});
  assert.equal(capped.t.h, plain.t.h);
  assert.equal(lines(capped.t, 'q1'), lines(plain.t, 'q1'));
  const {t} = await laid(decisionLadder(STEPS, END, {justify: 'stretch', numbered: true}), {width: 940});
  t.badges!.forEach((b, i) => { const r = rect(t, `q${i + 1}`); assert.ok(b.cx - b.r > r.x && b.cx - b.r - r.x < 20, `badge ${i + 1} at the left of its box`); });
  assert.throws(() => decisionLadder(STEPS, END, {justify: 'start' as never}), /justify must be 'center' or 'stretch'/);
});

test('ladder-height-bound counts the diagram\'s own margins (2 * padX across, 2 * padY down)', async () => {
  const many = Array.from({length: 8}, (_, i) => ({q: `${i + 1} 番目の確認はできている？`, yes: `${i + 1} 番の窓口へ`, sub: '詳しくは掲示を見る'}));
  // pad {x: 0}: the left and right margins are the 4px floor, the top and bottom stay 20
  for (const [pad, mx, my] of [[20, 40, 40], [60, 120, 120], [{x: 0}, 8, 40], [{x: 60, y: 10}, 120, 20]] as const) {
    const {t, verdict} = await laid(decisionLadder(many, END), {width: 900, pad});
    const f = verdict.findings.find(x => x.rule === 'ladder-height-bound')!;
    assert.ok(f.message.includes(`高さ ${Math.round(t.h + my)}px / 幅 ${Math.round(t.w + mx)}px`), `${JSON.stringify(pad)}: ${f.message}`);
  }
});

test('the row gaps pack by the same margins as ladder-height-bound: the finding is said only for a figure whose gaps are packed to the floor (review M1)', async () => {
  const steps = Array.from({length: 5}, (_, i) => ({q: `${i + 1} 番目の確認はできている？`, yes: `${i + 1} 番の窓口へ`}));
  let said = 0;
  for (const opts of [{canvas: {width: 1130, minText: 26, fit: 'content'}}, {width: 900, pad: 60}, {width: 700, pad: 0}]) {
    const {t, verdict} = await laid(decisionLadder(steps, END, {yes: '', no: ''}), opts);
    const gap = rect(t, 'q2').y - rect(t, 'q1').y - rect(t, 'q1').h;
    if (verdict.findings.some(f => f.rule === 'ladder-height-bound')) { said++; assert.equal(gap, 20, JSON.stringify(opts)); }
  }
  assert.ok(said > 0);
});

test('PPTX draws the stretched boxes where the layout put them', async () => {
  const {prepareBands} = await import('../lib/core.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {statesPptx} = await import('../lib/pptx/states-band.ts');
  const {decisionLadder: ladderBand} = await import('../lib/bands/states.ts');
  const opts = {measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}), title: '受付', width: 940};
  const prepared = await prepareBands([ladderBand(STEPS, END, {justify: 'stretch'})], opts);
  const t = prepared.placed.laidOut.find((b): b is LaidOutStates => b.type === 'states')!;
  const {plan, fallbacks} = planPreparedPptx(prepared, {...opts, bands: {states: statesPptx}, strict: true});
  assert.deepEqual(fallbacks, []);
  const emu = (px: number) => Math.round(px * 9525);
  for (const n of t.nodes) assert.match(plan.xml, new RegExp(`<a:off x="${emu(n.x)}" y="${emu(n.y)}"/><a:ext cx="${emu(n.w)}" cy="${emu(n.h)}"/>`), JSON.stringify(n));
});
