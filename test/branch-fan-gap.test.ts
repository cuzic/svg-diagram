// branch() from one box down to a row of boxes (1 -> 3): the space between the two takes the room the fan's middle leg, labels and
// arrowheads need (fanRoom()), as ADR 0069 D1 does for labelled straight connects. And a failed verification always says why.
import test from 'node:test';
import assert from 'node:assert/strict';
import {diagram, box, row, areas, branch, connect, checkDiagram, closeMeasurer} from '../lib/dsl.ts';
import {assertBuildOutput, reasonIssues, UNNAMED_PROBLEM} from '../lib/build-verdict.ts';
import {FILLED_ARROW_LENGTH} from '../lib/tokens.ts';
import {fanRoom} from '../lib/connect-rules.ts';
import type {LaidOutConnect} from '../lib/types/containers.ts';

test.after(() => closeMeasurer());

const body = '1行目\n2行目\n3行目';
const kids = () => [box({id: 'a', title: '通常', body}), box({id: 'b', title: '例外', body}), box({id: 'c', title: '境界', body})];
const fan = (labelled: boolean, chip = false) => labelled
  ? branch('p:bottom', [{to: 'a:top', label: '通常', chip}, {to: 'b:top', label: '例外', chip}, {to: 'c:top', label: '境界', chip}])
  : branch('p:bottom', [{to: 'a:top'}, {to: 'b:top'}, {to: 'c:top'}]);
function must<T>(x: T | undefined): T { assert.ok(x !== undefined); return x; }
/** The last leg of each fan line: where its arrowhead sits. */
const lastLegs = (cs: LaidOutConnect[]): number[] => cs.map(c => { const p = c.points, a = must(p[p.length - 2]), b = must(p[p.length - 1]); return Math.hypot(b.x - a.x, b.y - a.y); });

test('fanRoom: each arrowhead gets a leg, the label clears the source, unknown places ask for nothing', () => {
  const widthOf = (s: string, size: number) => s.length * size, r = {connectLabel: 13} as never, at = (o: object) => fanRoom({bend: 0.5, arrow: 'end', chip: false, ...o}, r, widthOf);
  assert.equal(at({}), (FILLED_ARROW_LENGTH + 4) / 0.5);
  assert.equal(at({arrow: 'none'}), 0);
  assert.equal(fanRoom({bend: 0.25, arrow: 'both', chip: false}, r, widthOf, 6, 12), 12 / 0.25);
  assert.equal(at({label: 'abcd'}), (17 + 2 + 6) / 0.5); // a plain label (17px high) above the middle leg, 6px clear of the source
  assert.equal(at({label: 'abcd', chip: true}), 24 / 0.6); // a chip (24px) on the straight middle line leaves the arrow visible (labelRoom)
  for (const o of [{bend: 'auto'}, {bend: 'start'}, {written: {labelAt: true}}]) assert.equal(at({label: 'abcd', ...o}), 0);
});

for (const [what, labelled, chip] of [['plain lines', false, false], ['labels', true, false], ['chips', true, true]] as const) {
  test(`1 -> 3 below in a stack, ${what}: the gap grows, the checks pass, every arrowhead has a leg of its own`, async () => {
    const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(box({id: 'p', title: '要件'}), row(kids()), fan(labelled, chip));
    const {laidOut, verdict} = await checkDiagram(d);
    assert.deepEqual(verdict.problems, []);
    for (const leg of lastLegs(laidOut.connects)) assert.ok(leg >= FILLED_ARROW_LENGTH, `last leg ${leg}px`);
  });
  test(`1 -> 3 in the next row of areas, ${what}: rowGap grows`, async () => {
    const d = diagram({theme: 'blue', title: '要件', showTitle: false, legend: false}).add(
      areas('. p .\na b c', {p: box({title: '要件'}), a: kids()[0]!, b: kids()[1]!, c: kids()[2]!}), fan(labelled, chip));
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
