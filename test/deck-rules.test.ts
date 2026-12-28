// ADR 0095 C5, C6 and D1: the checks of a deck as a whole, `accept` on a figure and on a deck, and the outline of the titles.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {closeMeasurer} from '../lib/dsl.ts';
import {deckAcceptFor, deckFindings, deckOutline, figureAccept, isConclusionTitle, sentenceCount, specTexts, titleCount} from '../lib/deck-rules.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {prepareDeck} from '../lib/deck-prepare.ts';
import {slidePaths} from '../lib/deck-sections.ts';
import {validateSpec} from '../lib/spec.ts';
import {acceptField} from '../lib/spec-kit.ts';
import {validateAgainst} from '../lib/spec-validation.ts';
import {renderSpecEdge} from '../lib/spec-edge.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {loadConfig} from '../lib/config.ts';
import type {DeckSpec} from '../lib/deck-spec-core.ts';
import {realEngine} from './helpers/text-engine.ts';

test.after(() => closeMeasurer());
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** A figure whose box holds a stock phrase (text-stock-phrase, info). */
const figure = (accept?: Record<string, string>) => ({version: 1, title: '流れ', ...(accept ? {accept} : {}), parts: [{type: 'flowchart', nodes: [{id: 'a', label: '画期的な受付'}, {id: 'b', label: '発送'}], edges: [{from: 'a', to: 'b'}]}]});
const rules = (deck: DeckSpec, accept?: Record<string, string>) => deckFindings(deck, accept).map(f => `${f.rule} ${f.path}`);

test('deck-title-polite: a title ending in です or ます, not a cover nor a plain title', () => {
  assert.deepEqual(rules({slides: [
    {layout: 'cover', title: '新しい受付の進め方です'},
    {title: '不良率は 2 拠点で目標を上回ります'},
    {title: '原因は検査の手順です。'},
    {title: '不良率は 2 拠点で目標を上回った'},
    {title: 'ます目の数を減らす'},
  ]} as DeckSpec), ['deck-title-polite slides[1].title', 'deck-title-polite slides[2].title']);
});

test('deck-title-label: a short label and a colon at the start; not a time, a ratio or a long phrase', () => {
  assert.deepEqual(rules({slides: [
    {title: '課題：受付に 3 日かかる'},
    {title: 'Issue: intake takes three days'},
    {title: '10:30 からの会議で決める'},
    {title: '3:1 の比で配る'},
    {title: '受付から発送までにかかる日数を半分にする：その手順'},
    {title: '受付に 3 日かかる'},
  ]}), ['deck-title-label slides[0].title', 'deck-title-label slides[1].title']);
});

test('deck-callout-repeats-title: a callout that is the title again (spaces and punctuation aside), or holds it', () => {
  assert.deepEqual(rules({slides: [{title: '受付に 3 日かかる', callouts: [
    {text: '受付に3日かかる。'},
    {label: '要点：', text: 'つまり、受付に 3 日かかる'},
    {text: '手順を 1 つ減らせば 1 日で済む'},
  ]}]}), ['deck-callout-repeats-title slides[0].callouts[0].text', 'deck-callout-repeats-title slides[0].callouts[1].text']);
});

test('a finding names the field the writer wrote: a question slide\'s question, an agenda item, a "here" slide\'s section; a URL is no label', () => {
  const written = {itemKinds: [{id: 'k', title: '協議事項', prefix: 'K'}], items: [{id: 'a', kind: 'k', title: '課題：配送の遅れ'}],
    sections: [{id: 's', title: '進め方です', short: '進め方'}], slides: [
      {layout: 'question', question: '課題：何が遅いか', answer: '受付が遅い'},
      {item: 'a'},
      {item: 'a', title: '配送が遅れた', callouts: [{text: '配送が遅れた'}]},
      {layout: 'here', section: 's'},
      {title: 'https://example.com の使い方'},
    ]} as unknown as DeckSpec;
  assert.deepEqual(deckFindings(prepareDeck(written), {}, written).map(f => `${f.rule} ${f.path}`), [
    'deck-title-label slides[0].question', 'deck-title-label slides[1].item', 'deck-callout-repeats-title slides[2].callouts[0].text', 'deck-title-polite slides[3].section']);
});

test('accept keeps a deck finding as info with the reason (C1), only for its own rule', () => {
  const [f] = deckFindings({slides: [{title: '課題：受付に 3 日かかる'}]}, {'deck-title-label': '目次と揃える'});
  assert.equal(f?.severity, 'info');
  assert.equal(f?.accepted, '目次と揃える');
  assert.match(f?.message ?? '', /（許容: 目次と揃える）$/);
  assert.equal(deckFindings({slides: [{title: '課題：受付に 3 日かかる'}]}, {'deck-title-polite': 'x'})[0]?.accepted, undefined);
});

test('D1: the outline is the titles in order without the cover, an untitled slide as ""', () => {
  assert.deepEqual(deckOutline({slides: [{layout: 'cover', title: '表紙'}, {title: '一枚目'}, {figure: {}}, {title: '三枚目'}]} as DeckSpec), ['一枚目', '', '三枚目']);
});

test('deckAcceptFor hands the deck\'s figure rules to every spec figure (slide, column, cell), the figure\'s own accept winning', () => {
  const deck = {accept: {'deck-title-label': 'a', 'text-stock-phrase': 'デッキ', 'layout-unused-space': 'デッキ'}, slides: [
    {title: 'x', figure: figure({'text-stock-phrase': '図'})},
    {title: 'y', columns: [{figure: figure()}, {text: '文字'}]},
    {title: 'z', areas: ['a b'], cells: [{area: 'a', figure: figure()}, {area: 'b', text: '文字'}]},
    {title: 'w', figure: 'flow.ts'},
  ]};
  const out = deckAcceptFor(deck) as typeof deck & {slides: {figure?: {accept?: unknown}; columns?: {figure?: {accept?: unknown}}[]; cells?: {figure?: {accept?: unknown}}[]}[]};
  assert.deepEqual(out.slides[0]?.figure?.accept, {'text-stock-phrase': '図', 'layout-unused-space': 'デッキ'});
  assert.deepEqual(out.slides[1]?.columns?.[0]?.figure?.accept, {'text-stock-phrase': 'デッキ', 'layout-unused-space': 'デッキ'});
  assert.equal(out.slides[1]?.columns?.[1]?.figure, undefined);
  assert.deepEqual(out.slides[2]?.cells?.[0]?.figure?.accept, {'text-stock-phrase': 'デッキ', 'layout-unused-space': 'デッキ'});
  assert.equal(out.slides[3]?.figure, 'flow.ts', 'a .ts figure has no spec: the CLI hands it the ids in the project\'s accept');
  assert.deepEqual(figureAccept(deck.accept), {'text-stock-phrase': 'デッキ', 'layout-unused-space': 'デッキ'});
  assert.equal(deckAcceptFor({slides: [{title: 'x'}]}).slides.length, 1);
  // the Worker hands it after prepareDeck, so a map drawn from the sections (ADR 0098) gets it too
  const mapped = deckAcceptFor(prepareDeck({accept: {'layout-unused-space': '目次'}, sections: [{id: 's', title: '進め方', short: '進め方'}, {id: 't', title: '結果', short: '結果'}], slides: [{title: 'x', section: 's'}, {title: '目次', map: {}}]} as unknown as DeckSpec));
  assert.deepEqual((mapped.slides[1]?.figure as {accept?: unknown} | undefined)?.accept, {'layout-unused-space': '目次'});
});

test('the schemas take accept on a figure and a deck: reasons are text, at most 30 ids on a deck and 60 on a figure (the deck\'s and its own)', () => {
  assert.deepEqual(validateSpec(figure({'text-stock-phrase': '固有の名前'})), []);
  assert.match(JSON.stringify(validateSpec(figure({'text-stock-phrase': ''}))), /accept\.text-stock-phrase.*must not be empty/);
  assert.match(JSON.stringify(validateSpec({...figure(), accept: {a: 1}})), /accept\.a.*must be a string/);
  assert.match(JSON.stringify(validateSpec(figure(Object.fromEntries(Array.from({length: 61}, (_, i) => [`r${i}`, 'x']))))), /has 61 fields; the limit is 60/);
  const ids = (from: number) => Object.fromEntries(Array.from({length: 30}, (_, i) => [`r${from + i}`, 'x']));
  assert.deepEqual(validateDeck(deckAcceptFor({accept: ids(0), slides: [{title: 'x', figure: figure(ids(100))}]})), [], 'thirty of the deck\'s and thirty of its own');
  assert.match(JSON.stringify(validateDeck({accept: {...ids(0), extra: 'x'}, slides: [{title: 'x'}]})), /accept.*has 31 fields; the limit is 30/);
  assert.deepEqual(validateDeck({accept: {'deck-title-label': '目次と揃える'}, slides: [{title: '課題：x', figure: figure({'text-stock-phrase': 'x'})}]}), []);
});

test('acceptField: any id up to 64 characters, a reason of 1 to 200 characters', () => {
  const schema = acceptField('x', 30);
  assert.deepEqual(validateAgainst(schema, {'layout-unused-space': '余白は注記の置き場'}), []);
  assert.match(JSON.stringify(validateAgainst(schema, {['a'.repeat(65)]: 'x'})), /is 65 characters; the limit is 64/);
  assert.match(JSON.stringify(validateAgainst(schema, {r: 'あ'.repeat(201)})), /the limit is 200/);
});

test('a figure\'s accept lowers its finding with the reason, and an id that names no rule is information, not an error', async () => {
  const plain = await renderSpecEdge(figure(), realEngine());
  assert.equal(plain.findings.find(f => f.rule === 'text-stock-phrase')?.accepted, undefined);
  const kept = await renderSpecEdge(figure({'text-stock-phrase': '商品の名前', 'no-such-rule': 'x', 'deck-title-label': 'x'}), realEngine());
  assert.ok(kept.ok, JSON.stringify(kept.problems));
  assert.equal(kept.findings.find(f => f.rule === 'text-stock-phrase')?.accepted, '商品の名前');
  const unknown = kept.findings.filter(f => f.rule === 'accept-unknown-rule');
  assert.deepEqual(unknown.map(f => f.severity), ['info'], 'a deck rule is not unknown');
  assert.match(unknown[0]?.message ?? '', /"no-such-rule"/);
});

test('the Worker deck gives its findings and outline, the deck\'s accept reaching them', async () => {
  const deck = {accept: {'deck-title-polite': '社内の決まり'}, slides: [
    {layout: 'cover', title: '表紙'},
    {title: '課題：受付に 3 日かかります', figure: figure(), callouts: [{text: '課題: 受付に3日かかります。'}]},
  ]};
  const r = await renderDeckPptxEdge(deck, realEngine(), {rasterize: () => PNG});
  assert.ok(r.pptx, JSON.stringify(r.issues));
  assert.deepEqual(r.outline, ['課題：受付に 3 日かかります']);
  assert.deepEqual(r.findings.map(f => [f.rule, f.severity, f.accepted]), [
    ['deck-title-polite', 'info', '社内の決まり'], ['deck-title-label', 'info', undefined], ['deck-callout-repeats-title', 'info', undefined]]);
  const bad = await renderDeckPptxEdge({slides: []}, realEngine(), {rasterize: () => PNG});
  assert.deepEqual([bad.findings, bad.outline], [[], []]);
});

test('a project may accept a deck rule in .svg-diagram.json; an unknown id is still refused there', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-accept-'));
  try {
    fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({accept: {'deck-title-label': '目次と揃える'}}));
    assert.equal(loadConfig(dir).accept?.['deck-title-label' as never], '目次と揃える');
    fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({accept: {'deck-title-labels': 'x'}}));
    assert.throws(() => loadConfig(dir), /unknown rule "deck-title-labels"/);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

// ADR 0095 D2, D3, D7: the checks that read what the figures show (specDigest)
const chart = (title = 'x') => ({version: 1, title, parts: [{type: 'bars', items: [{label: 'A', value: 3}, {label: 'B', value: 5}]}]});
const stepsOf = (n: number) => ({version: 1, title: 's', parts: [{type: 'steps', items: Array.from({length: n}, (_, i) => ({title: `手順${i + 1}`}))}]});

test('D7: a conclusion title, per the ADR\'s table (an English title is taken as one)', () => {
  for (const t of ['2020〜2025 年の地域別売上の推移', '主要 5 製品の月次出荷数の比較', '顧客区分別の解約率(2025 年度)', '当社が占めるシェアの推移(%)', '部門ごとの違い']) assert.equal(isConclusionTitle(t), false, t);
  for (const t of ['売上は 3 年で 2 倍に', '解約の 6 割が初月に起きる', '関東だけが目標を下回った', '人件費が上昇', '解約率は業界平均より高い(2025 年度)', 'Sales by region']) assert.equal(isConclusionTitle(t), true, t);
});

test('D7: a chart slide needs a conclusion title, a lead, callouts or a text column; a table is not a chart', () => {
  assert.deepEqual(rules({slides: [
    {title: '地域別売上の推移', figure: chart()},
    {title: '地域別売上の推移', figure: chart(), lead: '関東だけが伸びた。'},
    {title: '地域別売上の推移', figure: chart(), callouts: [{text: '関東に人を寄せる'}]},
    {title: '地域別売上の推移', columns: [{figure: chart()}, {text: '関東だけが伸びた'}]},
    {title: '関東だけが伸びた', figure: chart()},
    {figure: chart()},
    {title: '地域別の比較', figure: {version: 1, title: 't', parts: [{type: 'compare', columns: ['A'], rows: [{label: 'x', cells: ['○']}]}]}},
  ]}).filter(r => r.startsWith('deck-chart')), ['deck-chart-no-message slides[0].title', 'deck-chart-no-message slides[5]']);
});

test('D3: a count put before what is counted (the clean-room table), and a count the figure does not have', () => {
  for (const t of ['3 つのポイント', '成功のための 5 つの要因', 'DX 推進における３つの課題', '三つの視点', '今期の 4 つの施策：', '新人に伝えたい 7 つのコツ', '品質を支える 4 本の柱', '三つの論点｜議論の整理', 'Three key takeaways', '5 reasons to migrate now', 'Four lessons from the outage', 'The 3 pillars of our strategy', 'Top 10 tips for onboarding', 'Seven critical factors: Q3 review']) assert.notEqual(titleCount(t), undefined, t);
  for (const t of ['5 拠点のうち 2 拠点が目標未達', '売上が前年の 3 倍に', '第 2 段階の施策', '2 つ目の施策', '5 段階評価で 4 以上', '2026 年 3 月の課題', '売上 3 億円の理由', '満足度 72% の要因', '1 つの視点', '3 つの課題を解消し納期を 2 週間短縮', '10 個の課題のうち 9 個を解決', 'Revenue grew 3x in Q2', '2 of 5 regions missed target', 'Phase 2 lessons applied to rollout', 'Sales fell 12% for three reasons we can fix', 'Q3 2026 priorities', 'A rating of 4 out of 5']) assert.equal(titleCount(t), undefined, t);
  assert.equal(titleCount('三つの視点'), 3);
  assert.equal(titleCount('Top 10 tips for onboarding'), 10);
  assert.deepEqual(rules({slides: [{title: '導入の 3 つの施策', figure: stepsOf(4)}, {title: '導入の 4 つの施策', figure: stepsOf(4)}]}),
    ['deck-title-count slides[0].title', 'deck-title-count-mismatch slides[0].title', 'deck-title-count slides[1].title']);
});

test('D2: six body slides or more, six in ten of one form; a cover, a figureless slide and a .ts figure are not counted', () => {
  const same = (n: number) => Array.from({length: n}, (_, i) => ({title: `売上は ${i + 2} 倍に`, figure: chart()}));
  const other = {title: '手順を 4 つに分ける', figure: stepsOf(4)};
  const said = (slides: unknown[]) => rules({slides} as DeckSpec).filter(r => r.startsWith('deck-same-form'));
  assert.deepEqual(said([{layout: 'cover', title: '表紙'}, ...same(4), other, {title: '文字だけ'}, {title: 'x', figure: 'a.ts'}]), [], 'five body slides');
  assert.deepEqual(said([...same(3), other, other, other]), [], 'three in six');
  assert.deepEqual(said([...same(3), other, other, {title: 'y', columns: [{figure: chart()}, {text: '文'}]}]), [], 'a column slide is a form of its own');
  assert.deepEqual(said([...same(4), other, other]), ['deck-same-form slides'], 'four in six is six in ten or more');
  assert.equal(deckFindings({slides: [...same(5), other]} as DeckSpec, {'deck-same-form': '地域ごとに同じ形で比べる'}).find(f => f.rule === 'deck-same-form')?.accepted, '地域ごとに同じ形で比べる');
});

// ADR 0095 D9, D30: the texts of the slides and their figures
test('D9: two sentences in one box of a deck figure; quotes, brackets, a lone mark and the slide\'s own lead are not counted', () => {
  assert.deepEqual(['受付を早める。', '受付を早める。発送も早める。', '「早める。」と言った', '受付(仮。)を早める', 'ok?', 'Faster intake. Faster shipping.', '受付を早める。ね', '受付を早める。早い'].map(sentenceCount), [1, 2, 1, 1, 1, 1, 1, 2], 'only 。！？ cut (ADR 0095 D9), a last piece of one character is no sentence');
  const fig = {version: 1, title: 'f', parts: [{type: 'flowchart', nodes: [{id: 'a', label: '受付を早める。発送も早める。'}, {id: 'b', label: '発送'}], edges: [{from: 'a', to: 'b'}]}]};
  assert.deepEqual(rules({slides: [{title: '受付を早める', lead: '一文目。二文目。', columns: [{figure: fig}, {text: 'x'}]}]} as DeckSpec).filter(r => r.startsWith('text-two')),
    ['text-two-sentences slides[0].columns[0].figure.parts[0].nodes[0].label']);
});

test('D30: a spelling that differs across slides, words compared whole; within one slide it is the figure\'s term-variant', () => {
  const said = (slides: unknown[]) => deckFindings({slides} as DeckSpec).filter(f => f.rule === 'deck-term-variant').map(f => f.message);
  assert.match(said([{title: 'ユーザーが増えた'}, {title: 'ユーザの声', callouts: [{text: '声を聞く'}]}])[0] ?? '', /「ユーザ」（2 枚目）、「ユーザー」（1 枚目）/);
  assert.deepEqual(said([{title: 'ユーザーが増えた'}, {title: 'ユーザーの声'}]), []);
  assert.deepEqual(said([{title: 'ユーザーとユーザ'}, {title: '声'}]), [], 'only one slide holds them');
  assert.equal(said([{title: 'ユーザーとユーザ'}, {title: 'ユーザの声'}]).length, 1, 'a slide holding both does not hide the deck\'s');
  assert.equal(said([{title: '表', columns: [{text: 'ユーザーの声'}, {text: 'x'}]}, {title: 'z', answer: 'ユーザの声'}]).length, 1, 'a column\'s text and an answer count');
  assert.equal(said([{title: 'x', figure: {version: 1, title: 'f', parts: [{type: 'pyramid', layers: ['サーバー', 'b']}]}}, {title: 'サーバの数'}]).length, 1, 'a figure\'s text counts');
  // #693: a command, a package ID and a domain in a table are spelt as the tool wants
  const table = {version: 1, title: 'AcmeCloud の入れ方', parts: [{type: 'table', columns: [{label: 'すること'}, {label: 'コマンド'}],
    rows: [['AcmeCloud の CLI を入れる', 'winget install AcmeCorp.acmecloud'], ['ログインする', 'acmecloud login --host acmecloud.example.com']]}]};
  assert.deepEqual(said([{title: '入れ方を確かめる', figure: table}, {title: 'AcmeCloud の印が出る'}]), []);
  assert.equal(said([{title: 'Github で開く'}, {title: 'GitHub に置く'}]).length, 1, 'a prose variant still counts');});

test('review round 1 of the D2/D3/D7 PR: a "here" map is not the title\'s count; D7 reads ず, 〜合い, nested brackets and a word that starts with は / が', () => {
  const deck = {sections: ['3つの課題', '打ち手', 'まとめ', '付録'].map((title, k) => ({id: `s${k}`, title, short: title})), slides: [{layout: 'here', section: 's0'}, {title: 'x', section: 's1'}]};
  const got = deckFindings(prepareDeck(deck as unknown as DeckSpec), {}, deck as unknown as DeckSpec).map(f => `${f.rule} ${f.path}`);
  assert.ok(!got.some(r => r.startsWith('deck-title-count-mismatch')), got.join('\n'));
  assert.deepEqual(['在庫が減らず', '結果の意味合い', '売上は伸びた（ただし関東（東京）のみ）', 'がん患者数の年次 2025', 'はじめての購入者数 2025'].map(isConclusionTitle), [true, false, true, false, false]);
});

test('D9 reads every string of a part but ids and enum values: a table\'s rows, a fmea\'s fields', () => {
  const fig = {version: 1, title: 'f', parts: [{type: 'table', columns: [{label: 'a'}], rows: [['止める。次へ。']], tone: 'muted'}]};
  assert.deepEqual(rules({slides: [{title: '表', figure: fig}]} as DeckSpec).filter(r => r.startsWith('text-two')), ['text-two-sentences slides[0].figure.parts[0].rows[0][0]']);
  assert.deepEqual(specTexts({parts: [{type: 'flowchart', nodes: [{id: 'a', label: 'L', tone: 'accent'}], edges: [{from: 'a', to: 'a'}]}]}).map(t => t.text), ['L']);
});

test('specTexts (ADR 0138): a table\'s {code} pieces and monospace cells / columns are code, not text; a note row is text', () => {
  const part = {type: 'table', columns: [{label: '手順'}, {label: 'コマンド', mono: true}], rows: [
    ['入る', 'acmecloud login'], {cells: [{text: 'acmecloud sync', mono: true}, '同期']}, [{text: [{code: 'acmecloud up'}, ' で上げる']}, {text: '見る', mono: false}],
    {note: ['ここから ', {code: 'acmecloud'}, ' を使う']}]};
  assert.deepEqual(specTexts({parts: [part]}).map(t => t.at.replace(/^parts\[0\]\./, '') + '=' + t.text), [
    'columns[0].label=手順', 'columns[1].label=コマンド', 'rows[0][0]=入る', 'rows[2][0].text[1]= で上げる', 'rows[2][1].text=見る',
    'rows[3].note[0]=ここから ', 'rows[3].note[2]= を使う']);
});

test('deckReview (pptx/deck/edge): the findings and outline the drawn deck reports, without drawing it', async () => {
  const {deckReview} = await import('../lib/pptx-deck-edge.ts');
  const selective = await import('../lib/pptx-deck-selective-edge.ts');
  const deck = {slides: [{layout: 'cover', title: '表紙'}, {title: '課題：受付が遅いです'}, {title: '打ち手', callouts: [{text: '打ち手'}]}]};
  const got = deckReview(deck);
  assert.deepEqual(got.outline, ['課題：受付が遅いです', '打ち手']);
  assert.deepEqual(got.findings.map(f => f.rule).sort(), ['deck-callout-repeats-title', 'deck-title-label', 'deck-title-polite']);
  assert.deepEqual(selective.deckReview(deck), got);
});

test('deckAcceptFor keeps a valid figure valid: the deck\'s ids are added only while they fit the figure\'s limit, the figure\'s own first', async () => {
  const {validateSpec} = await import('../lib/spec.ts');
  const ids = (p: string, n: number) => Object.fromEntries(Array.from({length: n}, (_, i) => [`${p}${i}`, 'r']));
  const figure = {version: 1, title: 'f', accept: ids('own-', 60), parts: [{type: 'steps', items: [{title: 'a'}, {title: 'b'}]}]};
  const got = deckAcceptFor({accept: ids('deck-x', 30), slides: [{title: 't', figure}]} as unknown as DeckSpec);
  const accept = (got.slides[0]!.figure as {accept: Record<string, string>}).accept;
  assert.equal(Object.keys(accept).length, 60);
  assert.ok(Object.keys(accept).every(k => k.startsWith('own-')));
  assert.equal(Object.keys((deckAcceptFor({accept: ids('deck-x', 30), slides: [{title: 't', figure: {...figure, accept: ids('own-', 40)}}]} as unknown as DeckSpec).slides[0]!.figure as {accept: object}).accept).length, 60);
  assert.ok(!validateSpec({...figure, accept}).some(i => i.path === 'accept'), 'still within the limit');
});

// ADR 0095 D33: tables alone, in a row or as a large share of the figure slides; an appendix section is not counted
test('D33: three slides of tables alone in a row, or four in ten figure slides; an appendix, a cover and a text slide', () => {
  const table = {version: 1, title: 't', parts: [{type: 'table', columns: [{label: '項目'}, {label: '値'}], rows: [['a', '1']]}]};
  const tab = (n: number) => Array.from({length: n}, (_, i) => ({title: `表 ${i}`, figure: table}));
  const fig = (n: number) => Array.from({length: n}, (_, i) => ({title: `手順 ${i}`, figure: stepsOf(3)}));
  const found = (deck: Record<string, unknown>, accept?: Record<string, string>) => deckFindings(prepareDeck(deck as unknown as DeckSpec), accept, deck as unknown as DeckSpec).filter(f => f.rule === 'deck-table-heavy');
  const said = (deck: Record<string, unknown>) => found(deck).map(f => `${f.path} ${f.message.split('。')[0]}`);
  assert.deepEqual(validateDeck({slides: tab(1)}), [], 'the table is a valid figure');
  assert.deepEqual(said({slides: [...tab(2), ...fig(1), ...tab(2)]}), [], 'two in a row, two in five figure slides');
  assert.deepEqual(said({slides: [...fig(1), ...tab(3), ...fig(1)]}), ['slides[1] 表だけのスライドが 3 枚続く（2〜4 枚目）'], 'too few figure slides for the share');
  assert.deepEqual(said({slides: [...tab(2), {title: '文字だけ'}, ...tab(1), ...fig(4)]}), ['slides 図のスライド 7 枚のうち 3 枚（43%）が表だけ'], 'a text slide breaks the run');
  assert.deepEqual(said({slides: [...tab(2), {title: '列', columns: [{figure: table}, {text: '要点'}]}, ...fig(5)]}), ['slides[0] 表だけのスライドが 3 枚続く（1〜3 枚目）'], 'a table beside text is tables alone');
  // a section carries on to the slides after it (ADR 0097 D2): the appendix's first slide, or its cover, names it once
  const appendix = {sections: [{id: 'main', title: '本編'}, {id: 'app', title: '付録', appendix: true, sections: [{id: 'a1', title: '付録 A'}]}]};
  assert.deepEqual(slidePaths({...appendix, slides: [{section: 'main'}, {}, {section: 'a1'}, {}]}).map(p => p?.map(x => x.id).join('/')), ['main', 'main', 'app/a1', 'app/a1']);
  assert.deepEqual(said({...appendix, slides: [...tab(1), ...fig(6), {layout: 'cover', title: '付録', section: 'app'}, ...tab(5)]}), [], 'the appendix after its cover');
  assert.deepEqual(said({...appendix, slides: [...tab(2), {...tab(1)[0], section: 'a1'}, ...tab(4), {...tab(1)[0], section: 'main'}, ...fig(4)]}), ['slides 図のスライド 7 枚のうち 3 枚（43%）が表だけ'], 'an appendix is not counted, and breaks a run');
  // the deck's own tables: a "here" slide's map of a one-part deck is not the writer's table
  const parts = {sections: [{id: 'p1', title: '第 1 部', sections: [{id: 'c1', title: '1 章'}, {id: 'c2', title: '2 章'}]}]};
  assert.deepEqual(said({...parts, slides: [{layout: 'here', section: 'c1'}, ...tab(2), ...fig(4)]}), [], 'a "here" slide of a one-part deck (a table alone)');
  const items = {itemKinds: [{id: 'q', title: '宿題', prefix: 'Q'}], items: [{id: 'a', kind: 'q', title: '仮の宿題'}]};
  assert.deepEqual(said({...items, slides: [{title: '宿題の一覧', map: {items: 'q'}}, ...tab(2), ...fig(4)]}), [], 'an agenda\'s table (map items)');
  assert.deepEqual(said({slides: [...tab(3), ...fig(3)]}), ['slides[0] 表だけのスライドが 3 枚続く（1〜3 枚目）', 'slides 図のスライド 6 枚のうち 3 枚（50%）が表だけ'], 'both: two findings');
  assert.deepEqual(said({tableHeavy: {run: 4, share: 0.5}, slides: [...tab(3), ...fig(4)]}), [], 'values from the deck');
  assert.deepEqual(said({tableHeavy: {run: 2}, slides: [...tab(2), ...fig(4)]}), ['slides[0] 表だけのスライドが 2 枚続く（1〜2 枚目）'], 'run alone: share stays 0.4 (2 in 6 is less)');
  assert.deepEqual(said({tableHeavy: {share: 0.3}, slides: [...tab(2), ...fig(4)]}), ['slides 図のスライド 6 枚のうち 2 枚（33%）が表だけ'], 'share alone: run stays 3');
  assert.equal(said({tableHeavy: {share: 0.07}, slides: [...fig(86), ...Array.from({length: 7}, () => [...tab(1), ...fig(1)]).flat()]}).length, 1, '7 in 100 is 0.07 though 0.07 * 100 is 7.000000000000001');
  const [f] = found({slides: tab(3)}, {'deck-table-heavy': '比べる表の章'});
  assert.equal(f?.accepted, '比べる表の章');
  assert.match(found({slides: tab(3)})[0]?.message ?? '', /"appendix": true を付ければ/u);
  assert.deepEqual(validateDeck({tableHeavy: {run: 1, share: 0}, slides: [{title: 'x'}]}).map(i => i.path), ['tableHeavy.run', 'tableHeavy.share']);
});
