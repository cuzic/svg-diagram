// node --test test/   — term spelling variants, glossary terms and table sums.
import test from 'node:test';
import assert from 'node:assert/strict';
import {locatedTexts, termVariants, termFindings, termWords, textsOf} from '../lib/term-rules.ts';
import {parseNum, tableNumberFindings} from '../lib/table-number-rules.ts';
import {box, em, table} from '../lib/dsl.ts';
import {SourceRef, withSource} from '../lib/source-ref.ts';

test('parseNum: units, commas, signs; not a number', () => {
  assert.deepEqual(parseNum('1,200円'), {value: 1200, decimals: 0, unit: '円'});
  assert.deepEqual(parseNum('12.5%'), {value: 12.5, decimals: 1, unit: '%'});
  assert.equal(parseNum('ー'), null);
  assert.equal(parseNum('約 100'), null);
});

test('termVariants: a trailing long vowel mark or a letter-case class differs; Title vs lower does not', () => {
  assert.deepEqual(termVariants(['ユーザ管理', 'ユーザーを登録']), [['ユーザ', 'ユーザー']]);
  assert.deepEqual(termVariants(['API gateway', 'Api key']), [['API', 'Api']]);
  assert.deepEqual(termVariants(['Server', 'the server']), []);
  assert.deepEqual(termVariants(['サーバー', 'サーバー']), []);
});

test('termVariants (#693): a word inside a domain, URL, package ID, path or command line is not a term; prose variants still are', () => {
  for (const code of ['winget install AcmeCorp.acmecloud', 'https://acmecloud.example.com/docs', 'acmecloud@example.com', '~/acmecloud/bin', 'C:\\acmecloud\\bin', 'acmecloud login --host x', 'pkg:acmecloud']) {
    assert.deepEqual(termVariants(['AcmeCloud の CLI を入れる', code]), [], code);
  }
  assert.deepEqual(termVariants(['Github で開く', 'GitHub に置く']), [['GitHub', 'Github']]);
  assert.deepEqual(termVariants(['AWS/Azure を比べる', 'aws の料金']), [['AWS', 'aws']], 'a prose A/B is two words');
  assert.deepEqual(termVariants(['設定は~/acmecloud/bin に置く', 'AcmeCloud']), []);
  for (const code of ['github.com/acmecorp/acmecloud', 'npm install @acmecorp/acmecloud', 'ghcr.io/acmecorp/acmecloud', 'src/acmecloud/index.ts', '/opt/acmecloud']) assert.deepEqual(termVariants(['AcmeCloud', code]), [], code);
  assert.deepEqual(termVariants(['オンプレ/Azure を比べる', 'azure の料金', 'AZURE']), [['AZURE', 'Azure']], 'a / after Japanese is not a path');
  assert.deepEqual(termWords('サーバーの acmecloud.example.com と Acme を見る'), ['サーバー', 'Acme']);
  // a sentence's full stop or a label's colon does not hide the word
  assert.deepEqual(termVariants(['AcmeCloud.', 'ACMECLOUD: 入れる']), [['ACMECLOUD', 'AcmeCloud']]);
});

test('termFindings (#693): a monospaced table column or cell is code, not read for terms', () => {
  const t = (cols: {label: string; mono?: boolean}[], rows: (string | {text: string; mono?: boolean})[][]) => termFindings([box({title: 'AcmeCloud を入れる'}), table(cols, rows)], undefined).filter(x => x.rule === 'term-variant').length;
  assert.equal(t([{label: 'コマンド', mono: true}], [['acmecloud sync']]), 0);
  assert.equal(t([{label: 'コマンド'}], [[{text: 'acmecloud sync', mono: true}]]), 0);
  assert.equal(t([{label: '説明'}], [['acmecloud を同期する']]), 1, 'a prose cell still counts');
  assert.equal(t([{label: 'コマンド', mono: true}], [[{text: 'acmecloud を同期する', mono: false}]]), 1, 'a cell\'s mono: false wins over its column, as drawn');
  const rows = (cells: string[]) => termFindings([box({title: 'AcmeCloud を入れる'}), table([{label: 'コマンド', mono: true}], [{cells}])], undefined).filter(x => x.rule === 'term-variant').length;
  assert.equal(rows(['acmecloud sync']), 0, 'a {cells} row');
  const mixed = (cells: string[]) => termFindings([box({title: 'AcmeCloud を入れる'}), table([{label: 'コマンド', mono: true}, {label: '説明'}], [{cells}])], undefined).filter(x => x.rule === 'term-variant').length;
  assert.equal(mixed(['acmecloud sync', '同期する']), 0, 'a {cells} row: the mono column is not read');
  assert.equal(mixed(['sync', 'acmecloud を同期する']), 1, 'a {cells} row: the prose column is read');
});

test('termFindings (ADR 0138): inline code is not read for terms; a note row is read, but for its code', () => {
  const t = (rows: Parameters<typeof table>[1]) => termFindings([box({title: 'AcmeCloud を入れる'}), table([{label: '手順'}], rows)], undefined).filter(x => x.rule === 'term-variant').length;
  assert.equal(t([[{text: [em.code('acmecloud login'), ' で入る']}]]), 0, 'a code piece in a cell');
  assert.equal(t([[{text: [em.code('login'), ' で acmecloud に入る']}]]), 1, 'the prose around the code still counts');
  assert.equal(t([['手順'], {note: 'ここから acmecloud を使う'}]), 1, 'a note row is prose');
  assert.equal(t([['手順'], {note: ['ここから ', em.code('acmecloud login'), ' を打つ']}]), 0, 'a note row\'s code piece');
});

test('textsOf reads labels and table cells, not ids', () => {
  const t = textsOf([box({id: 'secret-id', title: 'A', body: 'b'}), table([{label: '項目'}], [['x'], [{text: 'y'}]])]);
  assert.deepEqual(t.sort(), ['A', 'b', 'x', 'y', '項目'].sort());
});

test('locatedTexts carries the nearest source of each visible text field', () => {
  const loc = new SourceRef();
  const band = withSource(box({title: 'TBD', id: 'XXX'}), loc);
  assert.deepEqual(locatedTexts([band]), [{text: 'TBD', loc}]);
});

test('termFindings: glossary terms to avoid, and variants the glossary already settles are not reported twice', () => {
  const bands = [box({title: '利用者の登録'}), box({title: 'ユーザの削除'}), box({title: 'ユーザーの変更'})];
  const f = termFindings(bands, {'ユーザー': ['利用者', 'ユーザ']});
  assert.equal(f.filter(x => x.rule === 'term-avoid').length, 1);
  assert.ok(f.find(x => x.rule === 'term-avoid')!.message.includes('利用者'));
  assert.ok(!f.some(x => x.rule === 'term-variant'));
  assert.equal(termFindings(bands, undefined).filter(x => x.rule === 'term-variant').length, 1);
});

test('tableNumberFindings: a total row / column that does not add up; rounding of percentages is allowed', () => {
  const cols = [{label: '部門'}, {label: '4月'}, {label: '5月'}, {label: '合計'}];
  const ok = table(cols, [['営業', '10', '20', '30'], ['開発', '5', '5', '10'], ['合計', '15', '25', '40']]);
  assert.deepEqual(tableNumberFindings(ok), []);
  const bad = table(cols, [['営業', '10', '20', '31'], ['開発', '5', '5', '10'], ['合計', '15', '26', '40']]);
  const f = tableNumberFindings(bad);
  assert.equal(f.length, 3, '31 in a row, 26 in the total row, and the 合計 column of the total row (31 + 10 is not 40)');
  assert.ok(f.every(x => x.rule === 'table-sum-mismatch'));
  const share = table([{label: '区分'}, {label: '構成比'}], [['A', '33.3%'], ['B', '33.3%'], ['C', '33.4%']]);
  assert.deepEqual(tableNumberFindings(share), []);
  const round = table([{label: '区分'}, {label: '構成比'}], [['A', '33%'], ['B', '33%'], ['C', '33%']]);
  assert.deepEqual(tableNumberFindings(round), [], '99% is within rounding of three whole-number shares');
  const off = table([{label: '区分'}, {label: '構成比'}], [['A', '50%'], ['B', '30%']]);
  assert.equal(tableNumberFindings(off)[0]!.rule, 'table-share-not-100');
  const withSub = table(cols.slice(0, 2), [['A', '10'], ['B', '5'], ['小計', '15'], ['C', '7'], ['合計', '22']]);
  assert.deepEqual(tableNumberFindings(withSub), []);
});
