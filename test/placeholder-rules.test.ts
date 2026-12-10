import assert from 'node:assert/strict';
import {after, test} from 'node:test';
import {box, caption, checkDiagram, closeMeasurer, diagram, em, gantt, group, stat, swimlane, table} from '../lib/dsl.ts';
import {captureSourceLocations, sourceOf} from '../lib/source-ref.ts';
import {renderSpec} from '../lib/spec-render.ts';
import {renderSpec as renderSelectedSpec, specFindings} from '../lib/spec-selective.ts';
import {tablePart} from '../lib/spec-parts/selective/table.ts';
import {placeholderFindings} from '../lib/placeholder-rules.ts';

const rule = 'text-placeholder';
const message = (text: string) => `仮の文字「${text}」が残っている。中身を書くか、その文字を消す`;

after(closeMeasurer);

test('placeholderFindings reports multiple markers in list order within a text field', () => {
  const findings = placeholderFindings([box({body: 'TODO: 内容は TBD'})]);
  assert.deepEqual(findings.map(f => f.message), [message('TBD'), message('TODO')]);
});

const matches = [
  ['TBD', 'TBD'],
  ['担当: TBD', 'TBD'],
  ['担当: TBD\n期日: 4月', 'TBD'],
  ['担当: TBD \t\n期日: 4月', 'TBD'],
  ['（TBD）', 'TBD'],
  ['TBD（後で）', 'TBD'],
  ['【TBD】', 'TBD'],
  ['［TODO］', 'TODO'],
  ['〔XXX〕', 'XXX'],
  ['〈TBD〉', 'TBD'],
  ['《TBD》', 'TBD'],
  ['{TBD}', 'TBD'],
  ['<TBD>', 'TBD'],
  ['TBD？', 'TBD'],
  ['TBD!', 'TBD'],
  ['TBD→', 'TBD'],
  ['TODO:', 'TODO'],
  ['TODO: 後で', 'TODO'],
  ['TODO', 'TODO'],
  [' todo ', 'todo'],
  [' \tTODO\n', 'TODO'],
  ['担当: TBD. 期日は4月', 'TBD'],
  ['担当: TBD．期日は4月', 'TBD'],
  ['XXX.XX円', 'XXX'],
  ['¥XXX.XX', 'XXX'],
  ['TBD.2026年', 'TBD'],
  ['TBD．2026', 'TBD'],
  ['XXX．Ａ', 'XXX'],
  ['TBD.a', 'TBD'],
  ['TBD.abcde', 'TBD'],
  ['TBD.ab4', 'TBD'],
  ['TBD.md版', 'TBD'],
  ['TBD…', 'TBD'],
  ['TBD・未定', 'TBD'],
  ['TBD/未定', 'TBD'],
  ['TBD／未定', 'TBD'],
  ['XXX', 'XXX'],
  ['売上は xx%', 'xx%'],
  ['XX%。', 'xx%'],
  ['○○', '○○'],
  ['○○様', '○○'],
  ['○○円', '○○'],
  ['○○株式会社', '○○'],
  ['○○○', '○○'],
  ['株式会社○○○○', '○○'],
  ['○○○様', '○○'],
  ['▲○○億円', '○○'],
  ['△○○%', '○○'],
  ['○○×3台', '○○'],
  ['○○◯', '○○'],
  ['◯◯', '◯◯'],
  ['◯◯◯', '◯◯'],
  ['×◯◯', '◯◯'],
  ['○◯◯', '◯◯'],
  ['A◯◯様', '◯◯'],
  ['???', '???'],
  ['？？？', '???'],
  ['Lorem ipsum', 'lorem ipsum'],
  ['LOREM IPSUM', 'lorem ipsum'],
  ['Lorem ipsum dolor sit amet', 'lorem ipsum'],
  ['ALorem ipsum dolor', 'lorem ipsum'],
  ['値は TBD ', 'TBD'],
] as const;

for (const [text, match] of matches) {
  test(`text-placeholder matches ${JSON.stringify(text)}`, async () => {
    const input = diagram({theme: 'blue', title: '図', legend: false}).add(box({body: text}));
    const {verdict} = await checkDiagram(input);
    assert.deepEqual(verdict.findings.filter(f => f.rule === rule), [{rule, severity: 'warn', message: message(match)}]);
  });
}

for (const text of [
  'XXL', 'TODO リスト', 'TODOs', 'ABCXXX', 'éXXX', '２TBD', 'tbd', 'xxx', '売上 xx% 増',
  '要確認', 'プロジェクト名（仮）', 'TBD 。',
  '●●●○○', '◎○○△', '○○●', '◯◯▲△◎', '●△◯◯×○○',
  'TODO.md', 'XXX.com', 'XXX．abcd', 'TODO.md/後で', 'XXX.com 次へ',
]) {
  test(`text-placeholder skips ${JSON.stringify(text)}`, async () => {
    const input = diagram({theme: 'blue', title: '図', legend: false}).add(box({body: text}));
    const {verdict} = await checkDiagram(input);
    assert.deepEqual(verdict.findings.filter(f => f.rule === rule), []);
  });
}

test('text-placeholder reports a mask outside a rating in the same text', () => {
  const findings = placeholderFindings([box({body: '●●●○○、株式会社○○○○'})]);
  assert.deepEqual(findings.map(f => f.message), [message('○○')]);
});

test('text-placeholder skips bare TODO in headings', () => {
  const headings = [
    box({title: ' tOdO '}),
    caption([em.b('TODO')], {role: 'title'}),
    group([box({title: '担当者を決める'})], {title: 'TODO'}),
    table([{label: 'TODO'}], [['担当者を決める']]),
    ...swimlane([{id: 'todo', label: 'TODO'}], [{id: 'assign', lane: 'todo', title: '担当者を決める'}]),
    gantt([{section: 'TODO'}, {label: '担当者を決める', start: '2026-04-01', days: 1}]),
  ];
  for (const heading of headings) {
    assert.deepEqual(placeholderFindings([heading]), []);
  }
});

test('text-placeholder reports a marker in a heading when its text is not just TODO', () => {
  const headings = [
    box({title: 'TODO: 担当者を決める'}),
    gantt([{section: 'TODO: 担当者を決める'}, {label: '割り当て', start: '2026-04-01', days: 1}]),
  ];
  for (const heading of headings) {
    assert.deepEqual(placeholderFindings([heading]).map(f => f.message), [message('TODO')]);
  }
});

test('text-placeholder reports bare TODO in a table cell and a stat value', () => {
  for (const band of [table([{label: '担当'}], [['TODO']]), stat('TODO', '売上')]) {
    assert.deepEqual(placeholderFindings([band]).map(f => f.message), [message('TODO')]);
  }
});

test('text-placeholder recognizes opening and closing brackets after a marker', () => {
  for (const bracket of '()（）[]［］{}｛｝「」『』【】〔〕〈〉《》<>') {
    assert.deepEqual(placeholderFindings([box({title: `TBD${bracket}`})]).map(f => f.message), [message('TBD')], bracket);
  }
});

for (const [marker, variant] of [['xx%', 'XX%'], ['???', '？？？']] as const) {
  test(`text-placeholder groups ${marker} and ${variant} with a stable message`, () => {
    for (const [first, second] of [[marker, variant], [variant, marker]]) {
      const findings = placeholderFindings([box({title: first}), box({title: second})]);
      assert.deepEqual(findings.map(f => f.message), [message(marker)]);
    }
  });
}

test('text-placeholder groups Lorem ipsum and LOREM IPSUM with a stable message', () => {
  for (const [first, second] of [['Lorem ipsum', 'LOREM IPSUM'], ['LOREM IPSUM', 'Lorem ipsum']]) {
    const findings = placeholderFindings([box({title: first}), box({title: second})]);
    assert.deepEqual(findings.map(f => f.message), [message('lorem ipsum')]);
  }
});

test('text-placeholder groups matching DSL text with its distinct locations', async t => {
  captureSourceLocations(true);
  t.after(() => captureSourceLocations(false));
  const first = box({title: 'TBD'});
  const second = box({title: '（TBD）'});
  const todo = box({title: 'TODO:'});
  const input = diagram({theme: 'blue', title: '図', legend: false}).add(first, second, todo, box({id: 'XXX', title: '識別子'}));
  const {verdict} = await checkDiagram(input);
  assert.ok(sourceOf(first) && sourceOf(second) && sourceOf(todo));
  assert.deepEqual(verdict.findings.filter(f => f.rule === rule), [
    {rule, severity: 'warn', message: message('TBD'), loc: sourceOf(first), related: [sourceOf(second)]},
    {rule, severity: 'warn', message: message('TODO'), loc: sourceOf(todo)},
  ]);
  assert.ok(verdict.warnings.some(w => w.startsWith(`[${rule}]`) && w.includes(`check --explain ${rule}`)));
});

test('text-placeholder can be accepted with a reason', async () => {
  const input = diagram({theme: 'blue', title: '図', legend: false, accept: {[rule]: '記号の用例'}})
    .add(box({title: 'TBD'}));
  const {verdict} = await checkDiagram(input);
  const hits = verdict.findings.filter(f => f.rule === rule);
  assert.deepEqual(hits.map(({severity, message}) => ({severity, message})), [
    {severity: 'info', message: `${message('TBD')}（許容: 記号の用例）`},
  ]);
  assert.ok(!verdict.warnings.some(w => w.startsWith(`[${rule}]`)));
});

const spec = {version: 1, title: '図', legend: false, parts: [
  {type: 'table', columns: [{label: 'TODO'}], rows: [['TODO']]},
]};

test('text-placeholder skips bare TODO in a board column heading in renderSpec', async () => {
  const result = await renderSpec({version: 1, title: '図', legend: false, parts: [
    {type: 'board', nodes: [{id: 'todo', kind: 'group', title: 'TODO', children: [{title: '担当者を決める'}]}]},
  ]});
  assert.ok(result.svg);
  assert.deepEqual(result.findings.filter(f => f.rule === rule), []);
});

test('text-placeholder reports a table cell in renderSpec', async () => {
  const result = await renderSpec(spec);
  assert.deepEqual(result.findings.filter(f => f.rule === rule).map(({severity, message}) => ({severity, message})), [
    {severity: 'warn', message: message('TODO')},
  ]);
});

test('text-placeholder is included in selective spec findings and their acceptance hints', async () => {
  const measure = ({text, size}: {text: string; size: number}) => ({w: [...text].length * size * 0.6, h: size});
  const {verdict} = await renderSelectedSpec(spec, {parts: [tablePart], measure, ...specFindings()});
  const hits = verdict.findings.filter(f => f.rule === rule);
  assert.deepEqual(hits.map(f => ({severity: f.severity, message: f.message, path: f.loc?.specPath})), [
    {severity: 'warn', message: message('TODO'), path: 'parts[0]'},
  ]);
  assert.ok(verdict.warnings.some(w => w.startsWith(`[${rule}]`) && w.includes(`check --explain ${rule}`)));
});
