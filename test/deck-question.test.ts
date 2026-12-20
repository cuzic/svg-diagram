// ADR 0099: a question slide (`layout: "question"`): the question where the heading is, the answer under it (larger, bold, the accent
// colour) in place of the lead, the notes headed by the question. Its checks, its rewriting (withQuestions), its layout and both outputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {deckTexts, planDeckLayout, STYLE, type TextBlock, type TextWidth} from '../lib/deck-layout.ts';
import {NOTES_QUESTION, questionFields, questionIssues, withQuestions} from '../lib/deck-question.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {renderDeckPptxEdge} from '../lib/pptx-deck-edge.ts';
import {slideText} from '../lib/present/slide-svg.ts';
import {realEngine} from './helpers/text-engine.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {closeMeasurer} from '../lib/dsl.ts';

test.after(() => closeMeasurer());
const ROOT = path.resolve(import.meta.dirname, '..');
const fixed: TextWidth = (t, size) => [...t].length * size;
const text = (blocks: readonly unknown[], name: string) => blocks.find((b): b is TextBlock => (b as TextBlock).kind === 'text' && (b as TextBlock).name === name);
const Q = {layout: 'question', question: 'テストはどこまで書けば足りるか', answer: '仕様の例が、全部機械で判定できるまで。'};

test('questionIssues and validateDeck: a question slide needs a question, and has no title or lead; question and answer are its own fields', () => {
  assert.deepEqual(Object.keys(questionFields()), ['question', 'answer']);
  assert.deepEqual(questionIssues(null), []);
  const at = (slides: unknown[]) => validateDeck({slides}).map(i => `${i.path}: ${i.message}`);
  assert.deepEqual(at([Q, {layout: 'question', question: '答えはまだ'}]), []);
  assert.deepEqual(at([{layout: 'question', answer: 'a'}]), ['slides[0].question: a question slide needs a question']);
  assert.deepEqual(at([{...Q, title: 't', lead: 'l'}]).map(m => m.split(':')[0]), ['slides[0].title', 'slides[0].lead']);
  assert.deepEqual(at([{title: 't', question: 'q', answer: 'a'}]).map(m => m.split(':')[0]), ['slides[0].question', 'slides[0].answer']);
  assert.deepEqual(validateDeck({slides: [{...Q, question: 'あ'.repeat(121)}]}).map(i => i.path), ['slides[0].question']);
});

test('withQuestions: the question becomes the title, the notes start with it, the layout goes; other slides are left as they are', () => {
  const plain = {slides: [{title: 't'}]};
  assert.equal(withQuestions(plain), plain);
  const out = withQuestions({slides: [Q, {...Q, notes: '例を見せる。\n次へ。'}, {title: 'ふつう'}]}).slides as Record<string, unknown>[];
  assert.deepEqual(out[0], {title: Q.question, answer: Q.answer, notes: NOTES_QUESTION + Q.question});
  assert.equal(out[1]?.['notes'], `${NOTES_QUESTION}${Q.question}\n例を見せる。\n次へ。`);
  assert.deepEqual(out[2], {title: 'ふつう'});
});

test('planDeckLayout: the answer is under the heading, larger than a lead, bold and in the accent colour; it is measured', () => {
  const l = planDeckLayout({title: Q.question, answer: Q.answer}, {w: 600, h: 300}, fixed);
  const title = text(l.top, 'title'), answer = text(l.top, 'answer');
  assert.ok(title && answer);
  assert.ok(answer.y >= title.y + title.lines.length * title.pitch, 'under the heading');
  assert.deepEqual([answer.size, answer.lines[0]?.[0]?.bold, answer.lines[0]?.[0]?.color], [STYLE.answer.size, true, '1F5FA8']);
  assert.ok(STYLE.answer.size > STYLE.lead.size);
  assert.ok(deckTexts({answer: Q.answer}).some(t => t.text === Q.answer && t.size === STYLE.answer.size && t.bold));
  // a slide without an answer is planned as before
  const s = {title: 't', lead: 'l'};
  assert.deepEqual(planDeckLayout({...s, answer: undefined}, undefined, fixed), planDeckLayout(s, undefined, fixed));
  assert.equal(slideText({title: Q.question, answer: Q.answer}), `${Q.question}\n${Q.answer}`);
});

test('the .pptx has the question as the heading, the answer, and the question in the notes', async () => {
  const r = await renderDeckPptxEdge({slides: [Q]}, realEngine(), {rasterize: () => new Uint8Array()});
  assert.deepEqual([r.issues, r.warnings], [[], []]);
  const zip = Buffer.from(r.pptx as Uint8Array), slide = unzipEntry(zip, 'ppt/slides/slide1.xml').toString();
  assert.match(slide, /name="title"[\s\S]*テストはどこまで書けば足りるか/);
  assert.match(slide, /name="answer"[\s\S]*b="1"[\s\S]*1F5FA8[\s\S]*仕様の例が/);
  const notes = unzipEntry(zip, 'ppt/notesSlides/notesSlide1.xml').toString();
  assert.ok(notes.includes(NOTES_QUESTION + Q.question));
});

test('loadDeck: a question slide with a .ts figure is not given a stand-in title', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-question-'));
  try {
    const file = path.join(dir, 'deck.json');
    fs.writeFileSync(file, JSON.stringify({slides: [{...Q, figure: path.join(ROOT, 'examples/bars.ts')}]}));
    const got = loadDeck(file);
    assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
    assert.equal(got.loaded.deck.slides[0]?.title, Q.question);
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('review fix: a question slide with a map keeps its question as the title and in the notes, the map as its figure', async () => {
  const {withMaps, withTrails} = await import('../lib/deck-sections.ts');
  const {withQuestions} = await import('../lib/deck-question.ts');
  const deck = {sections: [{id: 'p1', title: 'P'}, {id: 'p2', title: 'Q'}], slides: [{layout: 'question' as const, question: 'Q?', answer: 'A', section: 'p1', map: {}, notes: 'n'}]};
  const s = (withTrails(withQuestions(withMaps(deck as never))) as {slides: unknown[]}).slides[0] as {title?: string; notes?: string; figure?: {parts: {type: string}[]}};
  assert.equal(s.title, 'Q?');
  assert.equal(s.notes, '問い: Q?\nn');
  assert.equal(s.figure?.parts[0]?.type, 'chevron');
});
