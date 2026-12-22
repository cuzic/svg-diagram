// branch() from a box down to a row of boxes (1 -> 3) with labels: the space between the two grows, as ADR 0069 D1 does for labelled
// straight connects, but only when the checks would fail there (fanRoom()). And a failed verification always says why.
import test from 'node:test';
import assert from 'node:assert/strict';
import {diagram, box, row, group, areas, branch, connect, checkDiagram, closeMeasurer} from '../lib/dsl.ts';
import {assertBuildOutput, reasonIssues, UNNAMED_PROBLEM} from '../lib/build-verdict.ts';
import {FAN_ROOM_MAX, fanRoom} from '../lib/connect-rules.ts';

test.after(() => closeMeasurer());

const body = '1行目\n2行目\n3行目';
const kids = () => [box({id: 'a', title: '通常', body}), box({id: 'b', title: '例外', body}), box({id: 'c', title: '境界', body})];
const fan = (labelled: boolean, chip = false, bend = 0.5) => labelled
  ? branch('p:bottom', [{to: 'a:top', label: '通常', chip}, {to: 'b:top', label: '例外', chip}, {to: 'c:top', label: '境界', chip}], {bend})
  : branch('p:bottom', [{to: 'a:top'}, {to: 'b:top'}, {to: 'c:top'}], {bend});
const fig = (gap: number | undefined, source: unknown, ...link: unknown[]) =>
  diagram({theme: 'blue', title: '要件', showTitle: false, legend: false, ...(gap === undefined ? {} : {gap})}).add(source as never, row(kids()), ...link as never[]);
const p = () => box({id: 'p', title: '要件'});
/** The height the figure has with no lines at all: what main draws when nothing widens (a connect takes no height). */
const bare = async (gap: number | undefined, source: unknown) => (await checkDiagram(fig(gap, source))).laidOut.canvasHeight;

test('fanRoom: the label clears the source (the straight middle line at labelAt, the bent lines at bend), and nothing without a label', () => {
  const widthOf = (s: string, size: number) => s.length * size, r = {connectLabel: 13} as never;
  const at = (o: object, middle = true, legs = true) => fanRoom({bend: 0.5, chip: false, labelAt: 0.5, label: 'abcd', ...o}, r, widthOf, middle, legs);
  assert.deepEqual(at({label: undefined}), {need: 0, fails: 0}); // arrowheads alone never widen
  assert.deepEqual(at({}), {need: (17 + 2 + 6) / 0.5, fails: (17 + 2) / 0.5}); // a plain label (17px high) just above its point
  assert.deepEqual(at({chip: true}), {need: (12 + 6) / 0.5, fails: 12 / 0.5}); // a chip (24px) centred on the line
  assert.equal(at({bend: 0.25}).fails, 19 / 0.25); // the bent lines' label on a middle leg a quarter of the way down
  assert.equal(at({bend: 0.25}, true, false).fails, 19 / 0.5); // the source's labels can slide off it: only the straight middle line
  assert.equal(at({bend: 0.25}, false, false).fails, 0);
  assert.equal(at({bend: 'end', bendOffset: 14}, false).fails, 19 + 14);
  assert.equal(at({bend: 'start'}, false).fails, 0); // a leg the gap does not move
  assert.equal(at({bend: 0.25, written: {labelAt: true}}, false).fails, 0); // a share of a path whose length depends on x
  assert.equal(at({chip: true, bend: 0.8}, false).fails, 12 / 0.8); // a chip slides along the leg off the target: only the source counts
  for (const o of [{labelAt: 0}, {labelAt: 1, chip: true}, {labelAt: 0, chip: true}, {labelAt: 0.05}]) // no room, or more than FAN_ROOM_MAX: left to the checks
    assert.deepEqual(at(o), {need: 0, fails: 0}, JSON.stringify(o));
  assert.ok(at({labelAt: 0.2}).need <= FAN_ROOM_MAX);
});

test('labelAt 0 or 1 (or near 0): the height stays finite and the checks name the overlap, in a stack and in areas', async () => {
  const at = (chip: boolean, labelAt: number) => branch('p:bottom', ['a', 'b', 'c'].map(to => ({to: `${to}:top`, label: '通常', chip, labelAt})));
  for (const labelAt of [0, 1, 0.05]) for (const chip of [false, true]) {
    const what = `labelAt ${labelAt}${chip ? ', chip' : ''}`;
    const stack = await checkDiagram(fig(undefined, p(), at(chip, labelAt)));
    const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(
      areas('. p .\na b c', {p: box({title: '要件'}), a: kids()[0]!, b: kids()[1]!, c: kids()[2]!}), at(chip, labelAt));
    const inAreas = await checkDiagram(d);
    for (const r of [stack, inAreas]) {
      assert.ok(Number.isFinite(r.laidOut.canvasHeight) && r.laidOut.canvasHeight < 300, `${what}: ${r.laidOut.canvasHeight}`);
      assert.ok(r.verdict.problems.length && r.verdict.problems.every(m => !m.includes('NaN') && !m.includes('Infinity')), `${what}: ${r.verdict.problems.join('\n')}`);
    }
  }
});

for (const [what, chip] of [['labels', false], ['chips', true]] as const) {
  test(`1 -> 3 below with ${what}: the gap grows and the checks pass, in a stack and in the next row of areas`, async () => {
    const stack = await checkDiagram(fig(undefined, p(), fan(true, chip)));
    assert.deepEqual(stack.verdict.problems, []);
    assert.ok(stack.laidOut.canvasHeight > await bare(undefined, p()));
    const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(
      areas('. p .\na b c', {p: box({title: '要件'}), a: kids()[0]!, b: kids()[1]!, c: kids()[2]!}), fan(true, chip));
    assert.deepEqual((await checkDiagram(d)).verdict.problems, []);
  });
}

test('a figure the checks already pass keeps its height (as main draws it)', async () => {
  const same = async (what: string, gap: number | undefined, source: unknown, link: unknown) =>
    assert.equal((await checkDiagram(fig(gap, source, link))).laidOut.canvasHeight, await bare(gap, source), what);
  await same('no labels, the default gap of 16', undefined, p(), fan(false));
  await same('no labels, bend 0.8 and a gap of 56', 56, p(), fan(false, false, 0.8));
  await same('labels, bend 0.8 and a gap of 56', 56, p(), fan(true, false, 0.8));
  await same('labels at the edge: a gap of 38 already passes', 38, p(), fan(true));
  await same('labels at the edge: a gap of 40', 40, p(), fan(true));
  const few = (n: number, chip: boolean, bend: number) => branch('p:bottom', ['a', 'b'].slice(0, n).map(to => ({to: `${to}:top`, label: '通常', chip})), {bend});
  const sameRow = async (what: string, gap: number, n: number, link: unknown) => {
    const draw = (l?: unknown) => diagram({theme: 'blue', title: '要件', showTitle: false, legend: false, gap}).add(p(), row(kids().slice(0, n)), ...(l ? [l as never] : []));
    const r = await checkDiagram(draw(link));
    assert.deepEqual(r.verdict.problems, [], what);
    assert.equal(r.laidOut.canvasHeight, (await checkDiagram(draw())).laidOut.canvasHeight, what);
  };
  await sameRow('1 -> 1, labels, bend 0.3 and a gap of 40 (a straight line: no bent leg)', 40, 1, few(1, false, 0.3));
  await sameRow('1 -> 2, chips, bend 0.8 and a gap of 32 (the chips slide off the targets)', 32, 2, few(2, true, 0.8));
  await same('a fan from a box in a group (the frame adds room the stack gap does not show)', undefined, group([box({id: 'p', title: '要件'})]), fan(false));
  await same('straight connects with sides', undefined, p(), ['a', 'b', 'c'].map(to => connect('p:bottom', `${to}:top`)));
});

test('the gap that grows was cramped: the same figure, from a frameless group (not widened, the same geometry), fails the checks', async () => {
  const cramped = await checkDiagram(fig(undefined, group([box({id: 'p', title: '要件'})], {frame: false}), fan(true)));
  assert.equal(cramped.laidOut.canvasHeight, await bare(undefined, p()), 'the frameless group draws as the bare box');
  assert.ok(cramped.verdict.problems.some(m => m.includes('overlaps its own end "要件"')), cramped.verdict.problems.join('\n'));
  assert.deepEqual((await checkDiagram(fig(undefined, p(), fan(true)))).verdict.problems, []);
});

test('a failed verification always prints a reason line: no empty list, no blank line', async () => {
  const at = (problems: unknown[]) => { try { assertBuildOutput({verdict: {ok: false, problems: problems as string[], warnings: [], findings: []}, laidOut: {} as never, xml: []}, 'x.svg'); } catch (e) { return (e as Error).message; } assert.fail('did not throw'); };
  for (const problems of [[], [''], ['  '], [undefined]]) {
    const lines = at(problems).split('\n').slice(1);
    assert.ok(lines.length > 0 && lines.every(l => l.trim()), JSON.stringify(problems));
    assert.ok(at(problems).includes(UNNAMED_PROBLEM));
  }
  // check prints the same list (with each issue's place)
  assert.deepEqual(reasonIssues({issues: [{message: 'a'}, {message: ''}], problems: ['a', '']}).map(i => i.message), ['a', UNNAMED_PROBLEM]);
  assert.deepEqual(reasonIssues({problems: []}), [{message: UNNAMED_PROBLEM}]);
});

test('connect() with sides, 1 -> 3 below at the default gap: the slanted lines to the outer boxes do not count as crossing the middle box', async () => {
  // the reported shape: before the line itself was checked (#624), the slanted line's bounding box "overlapped" the middle box by ~150x3px
  for (const flex of [[1, 1, 1], [1, 2, 1], [2, 1, 2]] as const) {
    const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(
      box({id: 'req', title: '要件', body: '要件の説明'}),
      row([box({id: 'n', title: '通常', body, flex: flex[0]}), box({id: 'b', title: '例外', body, flex: flex[1]}), box({id: 'c', title: '境界', body, flex: flex[2]})]),
      connect('req:bottom', 'n:top'), connect('req:bottom', 'b:top'), connect('req:bottom', 'c:top'));
    assert.deepEqual((await checkDiagram(d)).verdict.problems, [], flex.join(':'));
  }
});
