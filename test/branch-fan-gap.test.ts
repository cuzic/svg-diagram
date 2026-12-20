// branch() from one box down to a row of boxes (1 -> 3): the space between the two takes the room the fan's middle leg, labels and
// arrowheads need (fanRoom()), as ADR 0069 D1 does for labelled straight connects. And a failed verification always says why.
import test from 'node:test';
import assert from 'node:assert/strict';
import {diagram, box, row, areas, branch, connect, checkDiagram, closeMeasurer} from '../lib/dsl.ts';
import {assertBuildOutput, reasonLines, UNNAMED_PROBLEM} from '../lib/build-verdict.ts';
import {verifyWithServices} from '../lib/verify-core.ts';
import {FILLED_ARROW_LENGTH} from '../lib/tokens.ts';
import type {LaidOutConnect} from '../lib/types/containers.ts';
import type {LaidOutDiagram} from '../lib/types/index.ts';

test.after(() => closeMeasurer());

const body = '1行目\n2行目\n3行目';
const kids = () => [box({id: 'a', title: '通常', body}), box({id: 'b', title: '例外', body}), box({id: 'c', title: '境界', body})];
const labels = ['通常', '例外', '境界'];
const fan = (labelled: boolean, opts = {}) => branch('p:bottom', ['a', 'b', 'c'].map((to, i) => ({to: `${to}:top`, ...(labelled ? {label: must(labels[i])} : {})})), opts);
function must<T>(x: T | undefined): T { assert.ok(x !== undefined); return x; }
/** The last leg of each fan line: where its arrowhead sits. */
const lastLegs = (cs: LaidOutConnect[]): number[] => cs.map(c => { const p = c.points, a = must(p[p.length - 2]), b = must(p[p.length - 1]); return Math.hypot(b.x - a.x, b.y - a.y); });

for (const [what, labelled, opts] of [['plain lines', false, {}], ['labels', true, {}], ['chips', true, {chip: true}]] as const) {
  test(`1 -> 3 below in a stack, ${what}: the gap grows, the checks pass, every arrowhead has a leg of its own`, async () => {
    const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(box({id: 'p', title: '要件'}), row(kids()), fan(labelled, opts));
    const {laidOut, verdict} = await checkDiagram(d);
    assert.deepEqual(verdict.problems, []);
    for (const leg of lastLegs(laidOut.connects)) assert.ok(leg >= FILLED_ARROW_LENGTH, `last leg ${leg}px`);
  });
  test(`1 -> 3 in the next row of areas, ${what}: rowGap grows`, async () => {
    const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(
      areas('. p .\na b c', {p: box({title: '要件'}), a: kids()[0]!, b: kids()[1]!, c: kids()[2]!}), fan(labelled, opts));
    const {laidOut, verdict} = await checkDiagram(d);
    assert.deepEqual(verdict.problems, []);
    for (const leg of lastLegs(laidOut.connects)) assert.ok(leg >= FILLED_ARROW_LENGTH, `last leg ${leg}px`);
  });
}

test('a gap that already leaves the room keeps it (the figure does not move), and straight connects keep theirs', async () => {
  const height = async (gap: number, link: unknown) => (await checkDiagram(diagram({theme: 'blue', title: '要件', showTitle: false, legend: false, gap}).add(box({id: 'p', title: '要件'}), row(kids()), ...[link].flat() as never[]))).laidOut.canvasHeight;
  assert.equal(await height(48, fan(false)), await height(48, []));
  assert.equal(await height(64, fan(true)), await height(64, []));
  const straight = ['a', 'b', 'c'].map(to => connect('p:bottom', `${to}:top`));
  assert.equal(await height(16, straight), await height(16, []));
});

test('without the widening the fan was cramped: at the diagram gap of 16 the arrowheads ran past the corner', async () => {
  const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(box({id: 'p', title: '要件'}), row(kids()), fan(false));
  const {laidOut} = await checkDiagram(d);
  const [p, a] = [must(laidOut.connects[0]).points[0], must(laidOut.connects[0]).points.at(-1)];
  assert.ok(must(a).y - must(p).y > 16 + 2, 'the space between the bands is wider than the declared gap');
});

test('a failed verification always prints a reason line: no empty list, no blank line', async () => {
  const at = (problems: unknown[]) => { try { assertBuildOutput({verdict: {ok: false, problems: problems as string[], warnings: [], findings: []}, laidOut: {} as never, xml: []}, 'x.svg'); } catch (e) { return (e as Error).message; } assert.fail('did not throw'); };
  for (const problems of [[], [''], ['  '], [undefined]]) {
    const lines = at(problems).split('\n').slice(1);
    assert.ok(lines.length > 0 && lines.every(l => l.trim()), JSON.stringify(problems));
    assert.ok(at(problems).includes(UNNAMED_PROBLEM));
  }
  assert.deepEqual(reasonLines(['a', '', 'b']), ['a', 'b']);
  // at the source too: a check that fails with no message still gives one, so build, check and show all print it
  const services = {collectRects: () => [], checkFigures: () => ({issues: [{message: ''}], warnings: []}), contrastProblems: () => [], lintDiagram: () => [], acceptHint: () => undefined, mergeFindingSides: (l: never[]) => l, hasMutedBox: () => false};
  const v = verifyWithServices(services as never, {bands: [], laidOut: [], connects: [], width: 100, canvasHeight: 100} as unknown as LaidOutDiagram);
  assert.equal(v.ok, false);
  assert.deepEqual(v.problems, [UNNAMED_PROBLEM]);
  assert.equal(v.issues?.[0]?.message, UNNAMED_PROBLEM);
});
