// ADR 0095 C5, C6 and D1: the checks of a deck as a whole, `accept` on a figure and on a deck, and the outline of the titles.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {closeMeasurer} from '../lib/dsl.ts';
import {deckAcceptFor, deckFindings, deckOutline, figureAccept} from '../lib/deck-rules.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {prepareDeck} from '../lib/deck-prepare.ts';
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
