// ADR 0137 U2: the terminal spec part, the deck's texts and forms (D8), and the 'fill' width search that keeps a command whole (D7).
import test from 'node:test';
import assert from 'node:assert/strict';
import {closeMeasurer, diagram, renderDiagram, slot, terminal} from '../lib/dsl.ts';
import {specToDiagram, validateSpec} from '../lib/spec.ts';
import {deckFindings, specTexts} from '../lib/deck-rules.ts';
import {chooseColumns, fillFlags, ruleIds} from '../lib/deck-layout.ts';
import {drawColumnFigure, renderDeckFigure} from '../lib/deck-render-figure.ts';
import {planFindings} from '../lib/spec-edge-core.ts';
import {configureMeasure} from '../lib/measure.ts';
import {terminalIssues} from '../lib/dsl/terminal.ts';
import {defineTerminalPart} from '../lib/spec-parts/terminal.ts';
import type {DeckSpec} from '../lib/deck-spec-core.ts';
import type {Diagram} from '../lib/types/index.ts';
import type {Config} from '../lib/types/project.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const cfg: Config = {measure: 'font', fonts: JA_FONTS};
configureMeasure(cfg);
test.after(() => closeMeasurer());

const LINES = [
  {comment: '版を確かめる'},
  {cmd: 'acme --version', n: true, note: '入っているか'},
  {out: 'acme 2.1.0', ok: true},
  {cmd: ['acme config set user.name "', {slot: 'Taro Yamada', hint: '自分の名前'}, '"'], n: true, note: '名前を設定'},
];
const part = (more: Record<string, unknown> = {}) => ({type: 'terminal', shell: 'powershell', title: 'acme を入れる', lines: LINES, ...more});
const spec = (...parts: unknown[]) => ({version: 1, title: '手順', parts});
const svgOf = async (d: unknown) => (await renderDiagram(d as Diagram, {name: 'x.svg', budget: 'cacheOnly'})).svg;

test('a terminal spec draws the same SVG as terminal(), {"slot"} as slot()', async () => {
  assert.deepEqual(validateSpec(spec(part())), []);
  const dsl = diagram({theme: 'blue', title: '手順'}).add(terminal({shell: 'powershell', title: 'acme を入れる', lines: [
    LINES[0] as {comment: string}, LINES[1] as {cmd: string}, LINES[2] as {out: string},
    {cmd: ['acme config set user.name "', slot('Taro Yamada', '自分の名前'), '"'], n: true, note: '名前を設定'},
  ]}));
  assert.equal(await svgOf(specToDiagram(spec(part()))), await svgOf(dsl));
});

test('a terminal spec is checked at its place, with the same words as the DSL', () => {
  const at = (p: Record<string, unknown>) => validateSpec(spec(p)).map(i => `${i.path}: ${i.message}`);
  assert.ok(at(part({lines: [{cmd: 'acme login "taro'}]})).some(m => m.startsWith('parts[0].lines[0].cmd: ') && /引用符/.test(m)), String(at(part({lines: [{cmd: 'acme login "taro'}]}))));
  assert.ok(at(part({lines: [{cmd: 'a', out: 'b'}]})).some(m => m.startsWith('parts[0].lines[0]: cmd と out')));
  assert.ok(at(part({lines: [{out: 'x', ok: false}]})).some(m => m.startsWith('parts[0].lines[0].ok: ')));
  assert.ok(at(part({lines: [{cmd: 'a', n: 3}, {cmd: 'b', n: 2}]})).some(m => m.startsWith('parts[0].lines[1].n: ')));
  assert.ok(at(part({shell: 'zsh'})).some(m => m.startsWith('parts[0].shell: ')));
  assert.ok(at(part({lines: [{cmd: ['acme --user ', {slot: ''}]}]})).some(m => m.startsWith('parts[0].lines[0].cmd[1].slot: ')));
  assert.deepEqual(at(part({lines: [{cmd: [{slot: 'a'}, ' ', {slot: 'b'}]}]})), [], 'a piece of one space is fine');
});

test('specTexts reads a terminal\'s comment, note and title, not its commands, output, prompts or shell (at any depth)', () => {
  const fig = spec(part({prompt: 'PS C:\\work>', lines: [...LINES, {cmd: 'acme logout', prompt: '$'}]}));
  const at = specTexts(fig).map(t => t.at);
  assert.deepEqual(at.sort(), ['parts[0].lines[0].comment', 'parts[0].lines[1].note', 'parts[0].lines[3].note', 'parts[0].title']);
  // the same keys in another part are read as before
  assert.ok(specTexts(spec({type: 'table', columns: [{label: 'out'}], rows: [['cmd']]})).length > 0);
});

const slideOf = (title: string, figure: unknown) => ({title, figure});
const termFig = spec(part());
const tableFig = spec({type: 'table', columns: [{label: '手順'}, {label: '説明'}], rows: [['入れる', '版を確かめる']]});

test('deck-term-variant: shell "powershell" against a slide\'s PowerShell is no variant', () => {
  const deck = {slides: [slideOf('PowerShell で入れる', termFig), slideOf('powershell の設定', tableFig)]} as DeckSpec;
  const variants = deckFindings({slides: [{title: 'PowerShell を開く'}, slideOf('acme を入れる', termFig)]} as DeckSpec).filter(f => f.rule === 'deck-term-variant');
  assert.deepEqual(variants, []);
  assert.ok(deckFindings(deck).some(f => f.rule === 'deck-term-variant'), 'two slides\' own words still vary');
});

test('deck-same-form: a slide of terminals alone is not counted; a terminal beside a text, a list or a table is', () => {
  const same = (slides: unknown[]) => deckFindings({slides} as DeckSpec).filter(f => f.rule === 'deck-same-form').map(f => f.message.match(/（([^。]+)。/)?.[1]);
  const terms = (n: number) => Array.from({length: n}, (_, i) => slideOf(`手順 ${i + 1}`, termFig));
  const tables = (n: number) => Array.from({length: n}, (_, i) => slideOf(`表 ${i + 1}`, tableFig));
  assert.deepEqual(same(terms(6)), [], 'six terminal slides');
  assert.deepEqual(same([...terms(3), ...Array.from({length: 3}, (_, i) => ({title: `二つ ${i}`, columns: [{figure: termFig}, {figure: termFig}]}))]), [], 'terminal | terminal is a terminal slide');
  assert.deepEqual(same([...tables(6), ...terms(5)]), ['table'], 'six tables of six counted');
  assert.deepEqual(same([...tables(5), ...terms(5)]), [], 'five tables: under six');
  assert.deepEqual(same(Array.from({length: 6}, (_, i) => ({title: `横 ${i}`, columns: [{figure: termFig}, {text: '確かめること'}]}))), ['terminal | text']);
  assert.deepEqual(same(Array.from({length: 6}, (_, i) => ({title: `一覧 ${i}`, columns: [{figure: termFig}, {list: ['確かめる']}]}))), ['terminal | text']);
  assert.deepEqual(same(Array.from({length: 6}, (_, i) => slideOf(`二つ ${i}`, spec(part(), part())))), ['terminal+terminal'], 'two terminals in one figure are counted');
});

// ~85 characters: one line at 940 (95 fit with no note column), broken at the narrower widths a 'fill' search tries
const LONG = 'acme deploy --env staging --tag v2.1.0 --message "first deploy" --wait --timeout 600';
const wide = (cmds: string[]) => spec({type: 'terminal', shell: 'bash', lines: cmds.map(cmd => ({cmd}))});
// wide and low room: at 940 a short terminal is held back by its width, so the search tries narrower layouts to draw it larger
const box = {w: 1168, h: 600}, cap = 1.5;

test('fillFlags: the rule ids of warnings and problems, then the findings\' flags (info), unchanged by ruleIds', async () => {
  const r = await renderDeckFigure(0, {...wide([LONG]), width: 563}, undefined, cfg);
  assert.ok(r.ok);
  assert.deepEqual(fillFlags(r.result.verdict).filter(f => f.startsWith('terminal-')), ['terminal-wrapped@0:0']);
  assert.ok(planFindings(r.result.verdict).includes('terminal-wrapped@0:0'));
  assert.deepEqual(ruleIds(['[a-b] x', 'terminal-wrapped@0:0']), ['a-b', 'terminal-wrapped@0:0']);
  const at940 = await renderDeckFigure(0, wide([LONG]), undefined, cfg);
  assert.ok(at940.ok);
  assert.deepEqual(fillFlags(at940.result.verdict).filter(f => f.startsWith('terminal-')), []);
});

test('fill: a width that breaks a command 940 keeps whole is not chosen (slide figure, column figure)', async () => {
  const short = await renderDeckFigure(0, wide(['acme init', 'acme status']), undefined, cfg, {fill: {box, cap}});
  assert.ok(short.ok);
  assert.ok(short.result.laidOut.width < 940, `a short terminal is drawn narrower to be larger (${short.result.laidOut.width})`);
  const long = await renderDeckFigure(0, wide(['acme init', LONG]), undefined, cfg, {fill: {box, cap}});
  assert.ok(long.ok);
  assert.deepEqual(long.result.verdict.findings.filter(f => f.rule === 'terminal-wrapped'), [], `not broken at ${long.result.laidOut.width}`);
  // broken at 940 (①) and narrower (② too): the narrower width is a new flag
  const both = await renderDeckFigure(0, wide([LONG + ' --verbose --retry 3', LONG]), undefined, cfg, {fill: {box, cap}});
  assert.ok(both.ok);
  assert.deepEqual(both.result.verdict.findings.filter(f => f.rule === 'terminal-wrapped').map(f => f.data?.flag), ['terminal-wrapped@0:0']);
  // a column: its share and width chosen with the same flags
  const s = {title: '入れる', columns: [{figure: wide(['acme init', LONG])}, {text: '短い説明'}]};
  const textWidth = (t: string, size: number) => [...t].length * size;
  const chosen = await chooseColumns(s, textWidth, cap, (j, w) => drawColumnFigure(0, j, s.columns[j]?.figure, undefined, cfg, w, () => 14));
  assert.ok(chosen.ok);
  const f = chosen.figures[0];
  assert.ok(f);
  assert.deepEqual(f.value.verdict.findings.filter(x => x.rule === 'terminal-wrapped'), [], `column figure not broken at ${f.value.laidOut.width}`);
});

test('the flag counts terminals in laidOut: the second terminal of a figure is @1 at every width', async () => {
  const g = (width: number) => ({version: 1, title: '手順', width, parts: [{type: 'terminal', shell: 'bash', lines: [{cmd: 'acme init'}]}, {type: 'terminal', shell: 'bash', lines: [{cmd: 'acme init'}, {cmd: LONG}]}]});
  for (const w of [480, 563]) {
    const r = await renderDeckFigure(0, g(w), undefined, cfg);
    assert.ok(r.ok);
    assert.deepEqual(r.result.verdict.findings.filter(f => f.rule === 'terminal-wrapped').map(f => f.data?.flag), ['terminal-wrapped@1:1'], String(w));
  }
});

test('examples/terminal-deck.json is a valid deck with no finding of its own', async () => {
  const {readFile} = await import('node:fs/promises');
  const {validateDeck} = await import('../lib/deck-spec.ts');
  const deck = JSON.parse(await readFile(new URL('../examples/terminal-deck.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateDeck(deck), []);
  assert.deepEqual(deckFindings(deck).map(f => f.rule), []);
});

test('defineTerminalPart checks with terminalIssues and builds the input as it is', () => {
  const p = defineTerminalPart(input => input);
  const issues: {path: string; message: string}[] = [];
  p.check({type: 'terminal', shell: 'bash', lines: [{cmd: 'a', out: 'b'}]}, 'parts[2]', issues);
  assert.deepEqual(issues, terminalIssues({shell: 'bash', lines: [{cmd: 'a', out: 'b'}]}).map(i => ({path: `parts[2].${i.path}`, message: i.message})));
  assert.deepEqual(p.build({type: 'terminal', shell: 'bash', lines: [{cmd: 'a'}]}, 'parts[0]'), {shell: 'bash', lines: [{cmd: 'a'}]});
});

test('the Worker\'s PowerPoint deck: the same fill search does not pick a width that breaks a command (slide figure, column figure)', async () => {
  const {renderDeckPptxEdge} = await import('../lib/pptx-deck-edge.ts');
  const {realEngine} = await import('./helpers/text-engine.ts');
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const scales = async (fig: unknown) => {
    const r = await renderDeckPptxEdge({slides: [{title: '入れる', figure: fig}, {title: '列', columns: [{figure: fig}, {text: '短い説明'}]}]}, realEngine(), {rasterize: () => PNG});
    assert.deepEqual(r.issues, []);
    return [r.slides[0]?.scale, r.slides[1]?.columns[0]?.scale] as number[];
  };
  const short = await scales(wide(['acme init', 'acme status']));
  // the Worker measures commands in the same monospaced font as the Node path (ADR 0139), so it is tested with the commands of the test above (LONG)
  for (const fig of [wide(['acme init', LONG]), wide([LONG + ' --verbose --retry 3', LONG])]) {
    const got = await scales(fig);
    // a short terminal is laid out narrower and drawn larger; one whose command would break there is not
    got.forEach((k, j) => assert.ok(k < (short[j] as number) - 0.05, `${JSON.stringify(got)} vs ${JSON.stringify(short)}`));
  }
});
