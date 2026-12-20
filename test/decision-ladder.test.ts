// decisionLadder() (ADR 0083 U1): a chain of yes/no questions down the left, each "yes" answer to its right, "no" straight down.
import test from 'node:test';
import './helpers/strict-width.ts'; // a label the layout did not register for measuring throws instead of measuring 0 wide
import assert from 'node:assert/strict';
import {checkDiagram, closeMeasurer, connect, decisionLadder, diagram, flowchart, renderDiagram} from '../lib/dsl.ts';
import {geometryChecks} from '../lib/geometry-checks.ts';
import {isNoFit} from '../lib/fit-width.ts';
import {layoutLadder} from '../lib/ladder.ts';
import {statesWords} from '../lib/states-words.ts';
import {ROLES} from '../lib/tokens.ts';
import type {LaidOutStates} from '../lib/types/diagrams.ts';

test.after(() => closeMeasurer());

const STEPS = [
  {q: '貸出票は書いてある？', yes: '窓口で受け付ける'},
  {q: '返却期限は守れる？', yes: '貸出の手続きに進む'},
  {q: '予約の本はある？', yes: '予約棚から取り出す'},
  {q: '館内で読むだけ？', yes: '閲覧席へ案内する'},
  {q: '次回の入荷を待てる？', yes: '入荷の連絡を登録する', sub: '7 日間有効'},
];
const END = '後日の来館をお願いする';
type R = {x: number; y: number; w: number; h: number};
const overlap = (a: R, b: R): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const laid = async (band: ReturnType<typeof decisionLadder>, opts: {width?: number; density?: 'normal' | 'compact'} = {}) => {
  const {laidOut, verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', ...opts}).add(band));
  return {t: laidOut.laidOut.find((b): b is LaidOutStates => b.type === 'states')!, verdict};
};
const rect = (t: LaidOutStates, id: string): R => t.anchors.find(a => a.id === id)!;
const edge = (t: LaidOutStates, from: string, to: string) => { const i = t.edges.findIndex(e => e.from === from && e.to === to); return {e: t.edges[i]!, chip: t.labels.find(l => l.edge === i)}; };

test('the ids are q1..qN, a1..aN and otherwise, as anchors and as handles', async () => {
  const band = decisionLadder(STEPS, END, {id: 'ld'});
  const {t} = await laid(band);
  assert.deepEqual(t.anchors.map(a => a.id), ['q1', 'a1', 'q2', 'a2', 'q3', 'a3', 'q4', 'a4', 'q5', 'a5', 'otherwise']);
  assert.equal(band.anchors['q1']!.id, 'q1');
  assert.equal(band.anchors['otherwise']!.id, 'otherwise');
  assert.equal(band.type, 'states');
  assert.equal(band.arrange, 'ladder');
});

test('a 5 step ladder passes the check with no problems and no readability warning, and takes a 16:9 slide well', async () => {
  const {t, verdict} = await laid(decisionLadder(STEPS, END), {width: 640});
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual(verdict.findings.filter(f => f.severity === 'warn'), []);
  assert.ok(t.w / t.h > 1.3, `wide enough: ${t.w}x${t.h}`); // measured at 940x436 for the unwrapped text; a ladder is not a tall staircase
  const rects = t.anchors;
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) assert.ok(!overlap(rects[i]!, rects[j]!), `${rects[i]!.id} / ${rects[j]!.id}`);
});

test('every arrow is a straight horizontal or vertical line of two points; yes goes right, no goes down', async () => {
  const {t} = await laid(decisionLadder(STEPS, END));
  assert.equal(t.edges.length, 10);
  for (const e of t.edges) {
    assert.equal(e.points.length, 2, `${e.from} -> ${e.to}`);
    const [p, q] = e.points as [{x: number; y: number}, {x: number; y: number}];
    assert.ok(p.x === q.x || p.y === q.y, `${e.from} -> ${e.to} is straight`);
  }
  for (let i = 1; i <= 5; i++) {
    const yes = edge(t, `q${i}`, `a${i}`).e, q = rect(t, `q${i}`), a = rect(t, `a${i}`);
    assert.equal(yes.points[0]!.x, q.x + q.w); assert.equal(yes.points[1]!.x, a.x); assert.equal(yes.points[0]!.y, q.y + q.h / 2); assert.equal(yes.points[0]!.y, yes.points[1]!.y);
    const to = i < 5 ? `q${i + 1}` : 'otherwise', no = edge(t, `q${i}`, to).e, next = rect(t, to);
    assert.equal(no.points[0]!.y, q.y + q.h); assert.equal(no.points[1]!.y, next.y); assert.equal(no.points[0]!.x, no.points[1]!.x);
  }
});

test('the yes label sits above its arrow and touches no box; the no label sits right of its arrow and does not touch the next question', async () => {
  const {t} = await laid(decisionLadder(STEPS, END));
  for (let i = 1; i <= 5; i++) {
    const y = edge(t, `q${i}`, `a${i}`), c = y.chip!;
    assert.equal(c.text, 'はい');
    assert.ok(c.y + c.h <= y.e.points[0]!.y, 'above the arrow');
    for (const a of t.anchors) assert.ok(!overlap(c, a), `yes chip ${i} on ${a.id}`);
    const to = i < 5 ? `q${i + 1}` : 'otherwise', n = edge(t, `q${i}`, to), nc = n.chip!;
    assert.equal(nc.text, 'いいえ');
    assert.ok(nc.x >= n.e.points[0]!.x, 'right of the arrow');
    for (const a of t.anchors) assert.ok(!overlap(nc, a), `no chip ${i} on ${a.id}`);
  }
});

test('the question boxes are all one width, the answer boxes are all one width, and the final box is as wide as a question', async () => {
  const {t} = await laid(decisionLadder([{q: 'はい？', yes: '短い答え'}, ...STEPS], END));
  const w = (ids: string[]) => new Set(ids.map(id => rect(t, id).w));
  assert.equal(w(['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'otherwise']).size, 1);
  assert.equal(w(['a1', 'a2', 'a3', 'a4', 'a5', 'a6']).size, 1);
  assert.equal(rect(t, 'q1').x, rect(t, 'otherwise').x);
  assert.ok(rect(t, 'q1').x + rect(t, 'q1').w < rect(t, 'a1').x);
});

const boldLines = (t: LaidOutStates, id: string): string[] => { const r = rect(t, id); return t.texts.filter(x => x.bold && x.x > r.x && x.x < r.x + r.w && x.y > r.y && x.y < r.y + r.h).sort((p, q) => p.y - q.y).map(x => x.text); };

test('among wraps with the same number of lines, the one that leaves no stray last line is taken (ADR 0083 D2)', async () => {
  for (const n of [25, 26, 27, 28, 29, 30]) {
    const {t} = await laid(decisionLadder([{q: '本'.repeat(n - 1) + '？', yes: '答え'}], END));
    const lines = boldLines(t, 'q1');
    assert.equal(lines.length, 2, `${n} characters take two lines`);
    assert.ok([...lines.at(-1)!].length >= 4, `${n} characters: last line "${lines.at(-1)}"`);
  }
});

test('fewest lines come before the last-line rule: a question that fits one line is not wrapped for the sake of another question', async () => {
  // q1 (25 characters) has a 3-character last line at the widest wrap that takes two lines; q2 (23) fits on one line at that width.
  const {t} = await laid(decisionLadder([{q: '本'.repeat(24) + '？', yes: '答え'}, {q: '書'.repeat(22) + '？', yes: '答え'}], END));
  assert.equal(boldLines(t, 'q2').length, 1, 'q2 stays on one line');
  assert.equal(boldLines(t, 'q1').length, 2);
  const narrowH = (await laid(decisionLadder([{q: '本'.repeat(24) + '？', yes: '答え'}, {q: '書'.repeat(22) + '？', yes: '答え'}], END, {maxNodeW: 220}))).t.h;
  assert.ok(t.h < narrowH, `${t.h} < ${narrowH}`);
});

test('the wrapped ladder has the fewest lines for its width (a column is not narrower than it has to be)', async () => {
  const wide = await laid(decisionLadder(STEPS, END)), narrow = await laid(decisionLadder(STEPS, END, {maxNodeW: 120}));
  assert.ok(narrow.t.h > wide.t.h);
});

test('yes / no words: figure-wide, per step, and an empty string drops the label', async () => {
  const words = await laid(decisionLadder(STEPS.map((s, i) => i === 1 ? {...s, yesLabel: 'ある', noLabel: 'ない'} : s), END, {yes: 'Yes', no: 'No'}));
  assert.deepEqual(words.t.labels.map(l => l.text), ['Yes', 'No', 'ある', 'ない', 'Yes', 'No', 'Yes', 'No', 'Yes', 'No']);
  assert.deepEqual(words.verdict.problems, []);
  const bare = await laid(decisionLadder(STEPS, END, {yes: '', no: ''}));
  assert.equal(bare.t.labels.length, 0);
  assert.deepEqual(bare.verdict.problems, []);
  assert.ok(bare.verdict.findings.some(f => f.rule === 'flowchart-decision-edges') === false); // rounded boxes are not decisions: the info is for diamonds only
});

test('a wide yes word makes room: the column gap grows and the chip touches nothing', async () => {
  const a = await laid(decisionLadder(STEPS, END)), b = await laid(decisionLadder(STEPS, END, {yes: '条件を満たしている'}));
  assert.ok(rect(b.t, 'a1').x - (rect(b.t, 'q1').x + rect(b.t, 'q1').w) > rect(a.t, 'a1').x - (rect(a.t, 'q1').x + rect(a.t, 'q1').w));
  assert.deepEqual(b.verdict.problems, []);
});

test("question: 'diamond' draws diamonds, with arrows leaving their vertices, and still passes", async () => {
  const {t, verdict} = await laid(decisionLadder(STEPS, END, {question: 'diamond'}));
  assert.deepEqual(verdict.problems, []);
  assert.deepEqual(t.nodes.filter(n => n.shape === 'diamond').length, 5);
  const q = rect(t, 'q2'), yes = edge(t, 'q2', 'a2').e;
  assert.equal(yes.points[0]!.x, q.x + q.w); assert.equal(yes.points[0]!.y, q.y + q.h / 2);
  assert.ok(t.h > (await laid(decisionLadder(STEPS, END))).t.h);
});

test("density: 'compact' closes the gaps between rows and columns only, and stays free of problems", async () => {
  const normal = await laid(decisionLadder(STEPS, END)), compact = await laid(decisionLadder(STEPS, END), {density: 'compact'});
  assert.ok(compact.t.h < normal.t.h, `${compact.t.h} < ${normal.t.h}`);
  assert.deepEqual(compact.verdict.problems, []);
  assert.ok(!compact.t.densityRestored);
});

test('a figure too narrow for two columns stops with the way out, in the ladder words', async () => {
  await assert.rejects(() => checkDiagram(diagram({theme: 'blue', title: 't', width: 240}).add(decisionLadder(STEPS, END))), (e: Error) => {
    assert.match(e.message, /decisionLadder\(\)/);
    assert.match(e.message, /shorten/);
    assert.match(e.message, /width/);
    assert.doesNotMatch(e.message, /stateDiagram|flowchart/);
    return true;
  });
});

test('the words of messages: decisionLadder() for a ladder band, flowchart() and stateDiagram() as before', () => {
  assert.equal(statesWords('flowchart', 'ladder').who, 'decisionLadder()');
  assert.equal(statesWords('flowchart').who, 'flowchart()');
  assert.equal(statesWords(undefined).who, 'stateDiagram()');
});

test('the input is checked, each message says what to write', () => {
  const need = (f: () => unknown, re: RegExp) => assert.throws(f, (e: Error) => { assert.match(e.message, /^decisionLadder\(/); assert.match(e.message, re); return true; });
  need(() => decisionLadder([], END), /at least one step/);
  need(() => decisionLadder(STEPS, undefined as never), /otherwise/);
  need(() => decisionLadder(STEPS, '' as never), /otherwise/);
  need(() => decisionLadder(STEPS, {label: ''}), /otherwise/);
  need(() => decisionLadder([{q: '', yes: 'x'}], END), /step 1.*q/);
  need(() => decisionLadder([{q: 'x?', yes: ''}], END), /step 1.*yes/);
  need(() => decisionLadder([{q: 'x?', yes: 'y', yesLabl: 'ある'} as never], END), /step 1.*yesLabl/);
  need(() => decisionLadder(STEPS, END, {question: 'hexagon' as never}), /question.*'box'.*'diamond'/);
  need(() => decisionLadder(STEPS, END, {dir: 'right'} as never), /dir/);
  need(() => decisionLadder(STEPS, END, {maxNodeW: 10}), /maxNodeW/);
  need(() => decisionLadder(STEPS, END, {yes: 3 as never}), /yes/);
  need(() => decisionLadder([{q: 'x?', yes: 'y', tone: 'loud' as never}], END), /tone/);
});

test('connect() can reach the ladder boxes by id', async () => {
  const {verdict} = await checkDiagram(diagram({theme: 'blue', title: 't', width: 900}).add(decisionLadder(STEPS, END), connect('a1:right', 'a2:right', {route: 'elbow'} as never)));
  assert.ok(verdict);
});

test('the answer box takes its sub line and tone; the final box may be {label, sub, tone}', async () => {
  const {t} = await laid(decisionLadder([{q: '本は借りたい？', yes: '手続きに進む', sub: '身分証が要る', tone: 'accent'}], {label: '案内して終える', sub: '窓口の外', tone: 'muted'}));
  assert.equal(t.nodes[1]!.tone, 'accent');
  assert.equal(t.nodes[2]!.tone, 'muted');
  assert.ok(t.texts.some(x => x.text === '身分証が要る') && t.texts.some(x => x.text === '窓口の外'));
});

test('PPTX: the questions and answers are editable text in native shapes, not a picture', async () => {
  const {prepareBands} = await import('../lib/core.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {statesPptx} = await import('../lib/pptx/states-band.ts');
  const {decisionLadder: ladderBand} = await import('../lib/bands/states.ts');
  const opts = {measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}), title: '受付'};
  const prepared = await prepareBands([ladderBand(STEPS, END)], opts);
  const selected = planPreparedPptx(prepared, {...opts, bands: {states: statesPptx}, strict: true});
  assert.equal(selected.native, 1);
  assert.deepEqual(selected.fallbacks, []);
  assert.doesNotMatch(selected.plan.xml, /<p:pic>/);
  for (const text of ['貸出票は書いてある？', '窓口で受け付ける', END, '7 日間有効', 'はい', 'いいえ']) assert.match(selected.plan.xml, new RegExp(`<a:t>${text}</a:t>`));
});

test('layoutLadder(): the placement itself, at a given width (a laid-out band, or NoFit when two columns cannot fit)', () => {
  const widthOf = (a: string, size: number) => [...a].length * size; // every character a full-width em
  const env = {wrap: 'phrase' as const, keepWords: false};
  const band = decisionLadder(STEPS, END);
  const wide = layoutLadder(band, 0, 0, 900, widthOf, ROLES, env);
  assert.ok(!isNoFit(wide));
  assert.equal(wide.edges.length, 10);
  assert.equal(wide.arrange, 'ladder');
  assert.ok(wide.x === 0 && wide.w === 900);
  const narrow = layoutLadder(band, 0, 0, 150, widthOf, ROLES, env);
  assert.ok(isNoFit(narrow));
  assert.match(narrow.failure(), /^decisionLadder\(\): the figure does not fit 150px\./);
});

const SHORT = [{q: 'A?', yes: 'x'}, {q: 'B?', yes: 'y'}, {q: 'C?', yes: 'z'}];

test('a "no" or "yes" word of any length leaves the figure free of problems, under short questions too (the chips never meet)', async () => {
  const words: [string, string][] = [['可', '該当しない'], ['Yes', 'Not yet'], ['はい', 'いいえ（不可）'], ['はい（該当する）', 'いいえ（該当しない）'], ['', '該当しない'], ['条件を満たしている', ''], ['Yes, and', 'No, and not for a while']];
  for (const [yes, no] of words) for (const density of ['normal', 'compact'] as const) for (const steps of [SHORT, STEPS]) for (const question of ['box', 'diamond'] as const) {
    const {t, verdict} = await laid(decisionLadder(steps, 'Z', {yes, no, question}), {width: 640, density});
    assert.deepEqual(verdict.problems, [], `${yes}/${no} ${density} ${question}`);
    for (let i = 0; i < t.labels.length; i++) for (let j = i + 1; j < t.labels.length; j++) assert.ok(!overlap(t.labels[i]!, t.labels[j]!), `${t.labels[i]!.text} / ${t.labels[j]!.text}`);
  }
});

test('the default words under short questions do not touch either (the chip of the next row stays below the chip of the arrow above it)', async () => {
  const {t} = await laid(decisionLadder(SHORT, 'Z'));
  const no = t.labels.filter(l => l.text === 'いいえ'), yes = t.labels.filter(l => l.text === 'はい');
  for (const n of no) for (const y of yes) assert.ok(n.y + n.h <= y.y || y.y + y.h <= n.y || n.x + n.w <= y.x || y.x + y.w <= n.x);
  for (const l of t.labels) assert.ok(l.y >= t.y && l.y + l.h <= t.y + t.h, `${l.text} is inside the band`);
});

test('the band contains every chip, the first row\'s yes chip included', async () => {
  for (const question of ['box', 'diamond'] as const) {
    const {t} = await laid(decisionLadder(STEPS, END, {question}));
    for (const l of t.labels) assert.ok(l.y >= t.y - 0.5 && l.y + l.h <= t.y + t.h + 0.5 && l.x >= t.x && l.x + l.w <= t.x + t.w, `${question}: ${l.text}`);
  }
});

test('the rows: each answer shares its question\'s vertical centre, and the yes arrow runs along it onto the answer\'s left edge', async () => {
  const texts = [STEPS, SHORT, [{q: '返却期限が過ぎた本が自宅にあり、かつ延滞の連絡も受けていないのは確かですか？', yes: 'x'}, {q: 'q?', yes: '延滞の窓口へ案内する'.repeat(3), sub: '2 行目'}, ...STEPS]];
  for (const steps of texts) for (const question of ['box', 'diamond'] as const) {
    const {t} = await laid(decisionLadder(steps, END, {question}));
    for (let i = 1; i <= steps.length; i++) {
      const q = rect(t, `q${i}`), a = rect(t, `a${i}`), yes = edge(t, `q${i}`, `a${i}`).e;
      assert.equal(q.y + q.h / 2, a.y + a.h / 2, `row ${i} centre`);
      assert.equal(yes.points[0]!.y, a.y + a.h / 2);
      assert.equal(yes.points[1]!.x, a.x);
      assert.ok(yes.points[1]!.y > a.y && yes.points[1]!.y < a.y + a.h, 'ends on the answer box');
    }
  }
});

test('nothing sticks out of the band, at any width the ladder fits; the answers have room beside the questions', async () => {
  for (const width of [340, 360, 400, 480, 640, 900]) {
    let t: LaidOutStates;
    try { t = (await laid(decisionLadder(STEPS, END), {width})).t; } catch { continue; }
    for (const a of t.anchors) assert.ok(a.x >= t.x - 0.5 && a.x + a.w <= t.x + t.w + 0.5, `width ${width}: ${a.id} ${a.x}+${a.w} in ${t.x}+${t.w}`);
    for (const l of t.labels) assert.ok(l.x >= t.x - 0.5 && l.x + l.w <= t.x + t.w + 0.5, `width ${width}: label ${l.text}`);
    for (let i = 1; i <= 5; i++) assert.ok(rect(t, `q${i}`).x + rect(t, `q${i}`).w < rect(t, `a${i}`).x, `width ${width}: row ${i}`);
  }
});

test('the figure is centred in its band', async () => {
  const {t} = await laid(decisionLadder(STEPS, END), {width: 900});
  const left = Math.min(...t.anchors.map(a => a.x)) - t.x, right = t.x + t.w - Math.max(...t.anchors.map(a => a.x + a.w));
  assert.ok(Math.abs(left - right) <= 0.5, `${left} / ${right}`);
  assert.ok(left > 20, 'there is room to centre in');
});

test('the figure is centred on its columns, not on its chips: the arrow gap is the same on every row', async () => {
  const {t} = await laid(decisionLadder(STEPS, END, {yes: '条件を満たしている'}));
  const gaps = new Set(STEPS.map((_, i) => rect(t, `a${i + 1}`).x - (rect(t, `q${i + 1}`).x + rect(t, `q${i + 1}`).w)));
  assert.equal(gaps.size, 1);
});

test('NoFit is monotone: a ladder that fits at a width fits at every wider one, and the width the error suggests fits', async () => {
  const one = [{q: '利用者カードを持っている？', yes: 'カードで受け付ける'}];
  for (const keepWords of [false, true]) {
    let fits = false;
    for (let width = 200; width <= 700; width += 10) {
      const d = diagram({theme: 'blue', title: 't', width, ...(keepWords ? {keepWords: true} : {})} as never);
      let ok = true;
      try { await checkDiagram(d.add(decisionLadder(one, 'ルーム'))); } catch { ok = false; }
      assert.ok(ok || !fits, `keepWords ${keepWords}: fits below ${width} but not at ${width}`);
      fits = fits || ok;
    }
  }
});

test('the width the NoFit message suggests is wider than the current one, and the figure fits at it', async () => {
  const steps = [{q: '利用者カードを持っている？', yes: 'カードで受け付ける'}];
  for (const keepWords of [false, true]) for (const width of [200, 240, 300, 320]) {
    const mk = (w: number) => diagram({theme: 'blue', title: 't', width: w, ...(keepWords ? {keepWords: true} : {})} as never).add(decisionLadder(steps, 'ルーム'));
    let message = '';
    try { await checkDiagram(mk(width)); } catch (e) { message = (e as Error).message; }
    if (!message) continue;
    const suggested = Number(/width: (\d+)/.exec(message)![1]);
    assert.ok(suggested > width, `${message}`);
    await checkDiagram(mk(suggested));
    const said = Number(/does not fit (\d+)px/.exec(message)![1]), needed = Number(/(\d+)px wide/.exec(message)![1]);
    assert.ok(needed > said, 'the message is consistent: what it needs is more than what it has');
  }
});

test('otherwise: an object is checked as a step is', () => {
  const need = (f: () => unknown, re: RegExp) => assert.throws(f, (e: Error) => { assert.match(e.message, /^decisionLadder\(/); assert.match(e.message, re); return true; });
  need(() => decisionLadder(STEPS, {label: 'Z', foo: 1} as never), /'foo'/);
  need(() => decisionLadder(STEPS, {label: 'Z', sub: 3} as never), /sub/);
});

test('a long "no" word under a short question beside a tall answer stays clear of the answer box', async () => {
  const tall = [{q: 'A?', yes: '答えの文が長くて二行になる', sub: '注の行'}, {q: 'B?', yes: '答えの文が長くて二行になる', sub: '注の行'}, {q: 'C?', yes: 'z'}];
  for (const no of ['該当しない場合', 'No, and not for a while', 'いいえ']) {
    const {t, verdict} = await laid(decisionLadder(tall, 'Z', {no}), {width: 640});
    assert.deepEqual(verdict.problems, [], no);
    for (const l of t.labels) for (const a of t.anchors) assert.ok(!overlap(l, a), `${l.text} on ${a.id}`);
  }
});

test('answers fit beside the questions at every width, measured: no box reaches past the band (the width at which the answers come out wider than they were wrapped)', async () => {
  const one = [{q: '利用者カードを持っている？', yes: 'カードで受け付ける'}];
  for (let width = 260; width <= 420; width += 10) {
    let t: LaidOutStates;
    try { t = (await laid(decisionLadder(one, 'ルーム'), {width})).t; } catch { continue; }
    for (const a of t.anchors) assert.ok(a.x + a.w <= t.x + t.w + 0.5 && a.x >= t.x - 0.5, `width ${width}: ${a.id}`);
  }
});

test('the 4 character last-line rule decides between wraps of equal height (removing it leaves a 3 character last line here)', async () => {
  const mk = (n: number) => Array.from({length: n}, (_, i) => '本書図館資'[i % 5]).join('') + '？';
  const {t} = await laid(decisionLadder([{q: mk(19), yes: '答え'}, {q: mk(23), yes: '答え'}], END)); // (lengths for ADR 0120 D2: ？ no longer hangs past the line)
  assert.equal(boldLines(t, 'q1').length, 1);
  const lines = boldLines(t, 'q2');
  assert.equal(lines.length, 2);
  assert.ok([...lines[1]!].length >= 4, `last line "${lines[1]}"`);
});

test('diamonds are centred on the column: their centre is the x of the no arrow', async () => {
  const {t} = await laid(decisionLadder([{q: '短い？', yes: 'x'}, {q: '返却期限が過ぎた本が自宅にあり、かつ延滞の連絡も受けていないのは確かですか？', yes: 'y'}, {q: 'B?', yes: 'z'}], END, {question: 'diamond'}));
  const cx = edge(t, 'q1', 'q2').e.points[0]!.x;
  for (const id of ['q1', 'q2', 'q3', 'otherwise']) { const r = rect(t, id); assert.equal(r.x + r.w / 2, cx, id); }
  for (let i = 1; i <= 3; i++) assert.equal(edge(t, `q${i}`, i < 3 ? `q${i + 1}` : 'otherwise').e.points[0]!.x, cx);
});

test('at the narrowest width that fits, the columns are the narrowest wraps (there is no NoFit between a width that fits and the next)', async () => {
  const one = [{q: '利用者？', yes: '受付'}];
  let narrowest = 0;
  for (let width = 200; width <= 300 && !narrowest; width += 2) { try { await checkDiagram(diagram({theme: 'blue', title: 't', width}).add(decisionLadder(one, '終', {maxNodeW: 250}))); narrowest = width; } catch { /* does not fit yet */ } }
  assert.ok(narrowest > 0 && narrowest < 300, `fits from ${narrowest}`);
  const {t} = await laid(decisionLadder(one, '終', {maxNodeW: 250}), {width: narrowest}); // 250 is not 80 plus a multiple of the 8px step: the 80px wrap is its own candidate
  assert.ok(rect(t, 'q1').w <= 100 && rect(t, 'a1').w <= 100, `${rect(t, 'q1').w} ${rect(t, 'a1').w}`);
});

test('a narrow figure keeps the wider wrap: the 4px grid never rounds a column past what fits (560px, not 588px, at width 296; 548px before ？ stopped hanging, ADR 0120 D2)', async () => {
  const q = '本人確認の書類を窓口で確認した？';
  const steps = [1, 2, 3, 4].map(i => ({q, yes: i % 2 === 0 ? '延滞の窓口へ案内して手続きをする' : '受付'}));
  const {t} = await laid(decisionLadder(steps, '終', {yes: '可', no: '該当しない'}), {width: 296});
  assert.ok(t.h <= 560, `${t.h}`);
});

test('a row is as tall as its tallest box: an answer far taller than its question pushes the next row down, nothing overlaps', async () => {
  const tallText = '答えの文がとても長くて何行にも折り返される説明である'.repeat(2);
  const {t, verdict} = await laid(decisionLadder([{q: 'A?', yes: tallText, sub: '注の行'}, {q: 'B?', yes: tallText}, {q: 'C?', yes: 'z'}], 'Z'), {width: 480});
  assert.deepEqual(verdict.problems, []);
  assert.ok(rect(t, 'a1').h > 100, `${rect(t, 'a1').h}`);
  for (const [a, next] of [['a1', 'a2'], ['a2', 'a3']] as const) assert.ok(rect(t, a).y + rect(t, a).h <= rect(t, next).y, `${a} ends above ${next}`);
  assert.ok(rect(t, 'q2').y >= rect(t, 'a1').y + rect(t, 'a1').h - 1, 'the next question starts below the tall answer');
});

test('diamonds are as wide as their own text asks, not as wide as the column, and their text is centred in them', async () => {
  const {t} = await laid(decisionLadder([{q: '短い？', yes: 'x'}, {q: '返却期限が過ぎた本が自宅にあり、かつ延滞の連絡も受けていないのは確かですか？', yes: 'y'}], END, {question: 'diamond'}));
  assert.ok(rect(t, 'q1').w < rect(t, 'q2').w, `${rect(t, 'q1').w} < ${rect(t, 'q2').w}`);
  for (const id of ['q1', 'q2']) {
    const r = rect(t, id), runs = t.texts.filter(x => x.bold && x.x === r.x + r.w / 2 && x.y > r.y && x.y < r.y + r.h);
    assert.ok(runs.length >= 1, id);
    const mid = (Math.min(...runs.map(x => x.y - x.size)) + Math.max(...runs.map(x => x.y))) / 2;
    assert.ok(Math.abs(mid - (r.y + r.h / 2)) < r.h / 4, `${id}: text centre ${mid} vs ${r.y + r.h / 2}`);
  }
});

test('the input messages say what is wrong and what to write', () => {
  const need = (f: () => unknown, ...re: RegExp[]) => assert.throws(f, (e: Error) => { for (const r of re) assert.match(e.message, r); return true; });
  assert.doesNotThrow(() => decisionLadder([{q: 'a?', yes: 'b', sub: ''}], {label: 'c', sub: ''}));
  need(() => decisionLadder(['abc' as never], END), /step 1/, /each step is \{q, yes/, /got abc/);
  need(() => decisionLadder(STEPS, END, 'x' as never), /options must be an object/);
  need(() => decisionLadder(STEPS, END, {dir: 'right'} as never), /'dir'/, /two columns/);
  need(() => decisionLadder(STEPS, END, {focus: 'q1'} as never), /'focus'/, /two columns/);
  need(() => decisionLadder(STEPS, END, {yes: 3 as never}), /yes must be text \(''/, /got 3/);
  need(() => decisionLadder(STEPS, END, {question: 'circle' as never}), /got circle/);
  need(() => decisionLadder([{q: 'a?', yes: 'b', yesLabel: 1 as never}], END), /step 1 yesLabel/, /got 1/);
  need(() => decisionLadder([{q: 'a?', yes: 'b', foo: 1} as never], END), /'foo'/, /q, yes, sub, tone, yesLabel, noLabel/);
});

test('the no-fit message keeps the "not tried" line and a height that counts the row gaps', async () => {
  await assert.rejects(() => checkDiagram(diagram({theme: 'blue', title: 't', width: 240}).add(decisionLadder(STEPS, END))), (e: Error) => {
    assert.match(e.message, /not tried: the other direction/);
    const h = Number(/(\d+)px tall/.exec(e.message)![1]);
    assert.ok(h > 5 * 36 + 4 * 32, `${h}`);
    return true;
  });
});

test('the no-fit message and its fix read the same margins (pad 60): the width the fix writes fits', async () => {
  let need = 0, fix = 0;
  await assert.rejects(() => checkDiagram(diagram({theme: 'blue', title: 't', width: 200, pad: 60}).add(decisionLadder(STEPS, END))), (e: Error) => {
    need = Number(/margins 120\): the narrowest attempt needs diagram width (\d+) or more/.exec(e.message)?.[1]);
    fix = Number(/diagram\(\{width: (\d+)\}\)/.exec(e.message)?.[1]);
    assert.ok(need > 0 && fix >= need && fix < need + 20, e.message);
    return true;
  });
  await checkDiagram(diagram({theme: 'blue', title: 't', width: fix, pad: 60}).add(decisionLadder(STEPS, END)));
});

test('the yes/no chips (default words) leave the lint nothing to report, at 14px and at canvas minText 26 and 32', async () => {
  for (const minText of [undefined, 26, 32]) {
    const canvas = minText ? {canvas: {width: 1280, height: 720, minText}} : {};
    for (const d of [
      // a ladder's words have no chip (see the backing test below): here the lint's other checks only
      diagram({theme: 'blue', title: 't', ...canvas}).add(decisionLadder([{q: '使っている？', yes: '上げる'}, {q: '困る？', yes: '直す'}], '見送る')),
      diagram({theme: 'blue', title: 't', ...canvas}).add(flowchart([{id: 's', kind: 'terminator', label: '開始'}, {id: 'd', kind: 'decision', label: '在庫あり？'}, {id: 'a', label: '出荷'}, {id: 'b', label: '発注'}],
        [{from: 's', to: 'd'}, {from: 'd', to: 'a', label: 'はい'}, {from: 'd', to: 'b', label: 'いいえ'}])),
      // Latin words with descenders (g y p): the chip grows at a large size so they stay inside it
      diagram({theme: 'blue', title: 't', ...canvas}).add(flowchart([{id: 'd', kind: 'decision', label: 'Ready?'}, {id: 'a', label: 'Ship'}, {id: 'b', label: 'Order'}],
        [{from: 'd', to: 'a', label: 'Yes'}, {from: 'd', to: 'b', label: 'Typography'}])),
    ]) {
      const r = await renderDiagram(d, {name: 'chips', budget: 'measure'});
      assert.deepEqual(r.verdict.problems, [], `minText ${minText}`);
      assert.deepEqual(geometryChecks(r.svg)!.containerOverflow, [], `minText ${minText}`);
    }
  }
});

// A ladder's yes/no words sit beside their arrows, not on them: a white backing behind them hides nothing, but it covered the edge of the box above
// or below once its rect was snapped to the 4px grid, and it showed as a white square on a coloured slide under `transparent`. The words have none.
test('the yes/no words have no white backing: no fill-only rect covers a box edge (default, canvas minText 26, stretch, transparent)', async () => {
  const two = [{q: '使っている？', yes: '上げる'}, {q: '困る？', yes: '直す'}];
  const cases: [string, ReturnType<typeof diagram>][] = [
    ['default', diagram({theme: 'blue', title: 't'}).add(decisionLadder([{q: '使っている？', yes: '上げる'}], '見送る'))],
    ['minText 26', diagram({theme: 'blue', title: 't', canvas: {width: 1280, height: 720, minText: 26}}).add(decisionLadder(two, '見送る'))],
    ['stretch', diagram({theme: 'blue', title: 't', canvas: {width: 1280, height: 720, minText: 26}}).add(decisionLadder(two, '見送る', {justify: 'stretch'}))],
    ['transparent', diagram({theme: 'blue', title: 't', transparent: true}).add(decisionLadder(two, '見送る'))],
  ];
  for (const [name, d] of cases) {
    const {svg} = await renderDiagram(d, {name: 'x.svg', budget: 'cacheOnly'});
    const rects = [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"([^>]*)\/>/g)].map(m => ({x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]!, stroked: /stroke="#/.test(m[5]!)}));
    const boxes = rects.filter(r => r.stroked), fills = rects.filter(r => !r.stroked && !(r.x === 0 && r.y === 0)); // not the page
    assert.ok(boxes.length >= 3, name);
    assert.deepEqual(fills, [], `${name}: a backing rect behind a word`);
    const {laidOut} = await checkDiagram(d), t = laidOut.laidOut.find((b): b is LaidOutStates => b.type === 'states')!;
    for (const l of t.labels) assert.match(svg, new RegExp(`y="${Math.round(l.ty)}"[^>]*>${l.text}</text>`), `${name}: ${l.text} at the layout's baseline`);
  }
});

test('PPTX: the yes/no words are text boxes with no fill (as the SVG draws them)', async () => {
  const {prepareBands} = await import('../lib/core.ts');
  const {planPreparedPptx} = await import('../lib/pptx/selective.ts');
  const {statesPptx} = await import('../lib/pptx/states-band.ts');
  const {decisionLadder: ladderBand} = await import('../lib/bands/states.ts');
  const opts = {measure: ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size}), title: '受付'};
  for (const o of [{}, {justify: 'stretch' as const}]) {
    const {plan} = planPreparedPptx(await prepareBands([ladderBand(STEPS, END, o)], opts), {...opts, bands: {states: statesPptx}, strict: true});
    const labels = [...plan.xml.matchAll(/<p:sp><p:nvSpPr><p:cNvPr id="\d+" name="label: [^"]*"[\s\S]*?<\/p:sp>/g)].map(m => m[0]);
    assert.equal(labels.length, 10, JSON.stringify(o));
    for (const l of labels) assert.match(l, /<\/a:prstGeom><a:noFill\/>/); // the shape's own fill (the text keeps its colour)
  }
});
