import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {legend as selectedLegend} from '../lib/bands/legend.ts';
import {box, canvas, checkDiagram, closeMeasurer, diagram, legend} from '../lib/dsl.ts';
import {SourceRef, withSource} from '../lib/source-ref.ts';
import {stepsPart} from '../lib/spec-parts/selective/steps.ts';
import {renderSpec, specFindings} from '../lib/spec-selective.ts';
import {specToDiagram} from '../lib/spec.ts';
import {markDefaultLegendLabels, stockPhraseFindings} from '../lib/stock-phrase-rules.ts';
import {locatedTexts} from '../lib/term-rules.ts';
import type {DiagramData} from '../lib/types/core.ts';
import type {Finding} from '../lib/types/verdicts.ts';

test.after(() => closeMeasurer());

const stockFindings = (findings: Finding[]) => findings.filter(f => f.rule === 'text-stock-phrase');
const phrases = (findings: Finding[]) => stockFindings(findings).map(f => f.message.match(/^決まり文句「([^」]+)」/)?.[1]);
const check = async (d: DiagramData) => stockFindings((await checkDiagram(d)).verdict.findings);

test('stock phrases match only at the specified boundaries', async () => {
  const examples = [
    ['画期的な仕組み', ['画期的な']],
    ['まず最初に確認する', ['まず最初に']],
    ['利用することができる', ['することができる']],
    ['We unlock value', ['unlock value']],
    ['Utilize the API', ['utilize']],
    ['in order to ship', ['in order to']],
    ['We are empowering people', ['empower']],
    ['UNLOCKING VALUE', ['unlock value']],
    ['いくつかの案', ['幾つか']],
    ['in today’s rapidly evolving landscape', ["in today's rapidly evolving landscape"]],
    ['a one stop shop', ['one-stop shop']],
    ['we utilised it', ['utilize']],
    ['ring fenced and liaising', ['ring-fence', 'liaise']],
    ['激動の時代劇', []],
    ['激動の時代𠮷', []],
    ['empowerment', []],
    ['unlocked', []],
    ['streamlined', []],
    ['liaison', []],
    ['re-empower', []],
    ['empower2', []],
    ['éempower', []],
    ['한국어 empower', []],
    ['_empower_', ['empower']],
  ] as const;
  for (const [title, expected] of examples) {
    assert.deepEqual(phrases(await check(diagram({theme: 'blue'}).add(box({title})))), expected, title);
  }
});

test('the full and selective spec checks use the document language or infer it for each text', async () => {
  const parts = [{type: 'steps', items: [
    {title: '画期的な仕組み'}, {title: 'Unlock value'}, {title: '日本語で empower'},
  ]}];
  for (const [lang, expected] of [
    ['en', ['empower', 'unlock value']],
    ['ja', ['画期的な']],
    [undefined, ['unlock value', '画期的な']],
  ] as const) {
    const input = {version: 1, title: '手順', ...(lang === undefined ? {} : {lang}), parts};
    assert.deepEqual(phrases(await check(specToDiagram(input))).sort(), expected, `full: ${lang}`);
    const result = await renderSpec(input, {
      parts: [stepsPart], measure: ({text, size}) => ({w: [...text].length * size * 0.75, h: size}), ...specFindings(),
    });
    assert.deepEqual(phrases(result.verdict.findings).sort(), expected, `selective: ${lang}`);
  }
  assert.match(specFindings().diagramAcceptHint?.('text-stock-phrase') ?? '', /diagram\(\{accept: \{'text-stock-phrase'/);
});

test('stock phrase findings group their sources and keep an acceptance reason', async () => {
  const loc = new SourceRef(undefined, 'parts[0]');
  const related = new SourceRef(undefined, 'parts[1]');
  const d = diagram({theme: 'blue', accept: {'text-stock-phrase': '既存の名称'}}).add(
    withSource(box({title: '画期的な仕組み', body: '画期的な方法'}), loc),
    withSource(box({title: '画期的なサービス'}), related),
  );
  assert.deepEqual(await check(d), [{
    rule: 'text-stock-phrase', severity: 'info', loc, related: [related],
    message: '決まり文句「画期的な」: 何が初めてか、従来と何が違うかを書く(利用者が指定した文言なら変えない)（許容: 既存の名称）',
  }]);
});

test('the generated Lean Canvas heading is skipped and the same authored text is checked', async () => {
  const title = '圧倒的な優位性';
  assert.deepEqual(await check(diagram({theme: 'blue'}).add(canvas('lean', {}))), []);
  assert.deepEqual(phrases(await check(diagram({theme: 'blue'}).add(canvas('lean', {}, {titles: {unfair: title}})))), ['圧倒的な']);
  assert.deepEqual(phrases(await check(diagram({theme: 'blue'}).add(canvas('lean', {unfair: title})))), ['圧倒的な']);
});

test('only authored legend wording is checked', async () => {
  const label = 'Unlock value';
  const d = diagram({theme: 'blue', legend: 'auto', legendLabels: {'tone:accent': label}}).add(
    box({title: 'Plan', tone: 'accent'}), legend([{tone: 'danger', label: 'Utilize'}]),
  );
  assert.deepEqual(phrases(await check(d)).sort(), ['unlock value', 'utilize']);

  const input = {version: 1, title: 'Steps', legend: 'auto', parts: [{type: 'steps', items: [{title: 'Review'}, {title: 'Publish'}]}]};
  const result = await renderSpec(input, {
    parts: [stepsPart], measure: ({text, size}) => ({w: [...text].length * size * 0.75, h: size}), ...specFindings(),
    autoLegend: () => selectedLegend([{tone: 'accent', label}]),
  });
  assert.match(result.svg, /Unlock value/);
  assert.deepEqual(phrases(result.verdict.findings), []);
});

test('markDefaultLegendLabels leaves the legend items intact and affects only stockPhraseFindings', () => {
  const items = [{tone: 'accent' as const, label: 'Unlock value'}, {tone: 'danger' as const, label: 'Utilize'}];
  const band = legend(items);
  markDefaultLegendLabels(band.items, key => key === 'tone:danger');
  assert.deepEqual(band.items, items);
  assert.deepEqual(locatedTexts([band]).map(({text}) => text), ['Unlock value', 'Utilize']);
  assert.deepEqual(phrases(stockPhraseFindings([band])), ['utilize']);
});

test('DSL and full spec preserve the diagram language', () => {
  const parts = [{type: 'steps', items: [{title: '申請'}, {title: '承認'}]}];
  for (const lang of ['ja', 'en', undefined] as const) {
    const d: DiagramData = diagram({theme: 'blue', lang});
    assert.equal(d.lang, lang);
    const language = lang === undefined ? {} : {lang};
    assert.equal(specToDiagram({version: 1, title: '利用状況', ...language, parts}).lang, lang);
  }
});

test('diagram rejects an unknown language at runtime', () => {
  assert.throws(() => diagram({theme: 'blue', lang: 'fr' as never}), /lang.*'ja'.*'en'/);
});

test('the published package includes the third-party license notice', () => {
  const {files} = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.ok(files.includes('THIRD_PARTY_NOTICES.md'));
});
