// terminal() (ADR 0137 U1): the input checks, the columns, the drawn SVG and its colours, the notices and their fill flags, the text checks
// that do not read a terminal, the PowerPoint shapes, and the monospaced text without ligatures. (The wrapping itself:
// test/terminal-wrap.test.ts. The `show` terminal query is test/terminal.test.ts, something else.)
import test from 'node:test';
import './helpers/strict-width.ts';
import assert from 'node:assert/strict';
import {box, checkDiagram, closeMeasurer, diagram, group, renderDiagram, slot, terminal} from '../lib/dsl.ts';
import {emitPptx} from '../lib/pptx/emit.ts';
import {monoFeatures} from '../lib/font-metrics.ts';
import {ALLOWED_COLORS, PALETTE, wcagRatio} from '../lib/tokens.ts';
import type {DiagramOpts} from '../lib/types/core.ts';
import type {LaidOutTerminal, TerminalInput} from '../lib/types/terminal.ts';
import {unzipEntry} from './helpers/pptx/unzip.ts';
import {chunksOf} from '../lib/dsl/terminal.ts';
import {lineNumbers, terminalTexts} from '../lib/terminal-layout.ts';
import {renderTerminal} from '../lib/emit-terminal.ts';
import {ROLES} from '../lib/tokens.ts';

test.after(() => closeMeasurer());

const D1: TerminalInput = {shell: 'powershell', title: 'acme を入れる', lines: [
  {comment: '版を確かめる'},
  {cmd: 'acme --version', n: true, note: '入っているか'},
  {out: 'acme 2.1.0', ok: true},
  {cmd: ['acme config set user.name "', slot('Taro Yamada', '自分の名前'), '"'], n: true, note: '名前を設定'},
  {cmd: 'acme login --host acme.example.com --browser edge', n: true, note: 'ブラウザが開く'},
  {out: 'Logged in as taro', ok: true},
]};
const run = async (input: TerminalInput | TerminalInput[], d: Omit<DiagramOpts, 'fill'> = {}) => {
  const all = Array.isArray(input) ? input : [input];
  const r = await checkDiagram(diagram({theme: 'blue', title: '手順', ...d}).add(...all.map(terminal)));
  return {...r, band: r.laidOut.laidOut.find(b => b.type === 'terminal') as LaidOutTerminal};
};
const svgOf = async (input: TerminalInput, d: Omit<DiagramOpts, 'fill'> = {}) =>
  (await renderDiagram(diagram({theme: 'blue', title: '手順', ...d}).add(terminal(input)), {name: 't.svg', budget: 'cacheOnly'})).svg;
const rules = (v: {findings: {rule: string}[]}) => v.findings.filter(f => f.rule.startsWith('terminal-')).map(f => f.rule);

test('the input is checked with its place: one kind a line, ok on out, numbers that grow, the limits, the characters', () => {
  const bad = (lines: TerminalInput['lines'], re: RegExp, shell: TerminalInput['shell'] = 'bash') => assert.throws(() => terminal({shell, lines}), re);
  bad([{cmd: 'a', out: 'b'}], /terminal\(\): lines\[0\]: cmd と out を 1 行に書いている/);
  bad([{note: 'x'}], /lines\[0\]: 行に cmd・out・comment のどれも無い/);
  bad([{cmd: 'acme', ok: true}], /lines\[0\]\.ok: ok は out の行にだけ書ける/);
  bad([{cmd: 'a', n: 3}, {cmd: 'b', n: 2}], /lines\[1\]\.n: 2 は前の ③ 以下: 番号は上から増やす/);
  bad([{cmd: 'a', n: 20}, {cmd: 'b', n: true}], /lines\[1\]\.n: 番号が 20 を超える\(21\)/);
  bad([{cmd: 'a', n: 21}], /lines\[0\]\.n: n は true か 1〜20 の整数/);
  bad([{cmd: 'a'.repeat(301)}], /lines\[0\]\.cmd: 300 字まで\(301 字ある\)/);
  bad([{cmd: 'echo “a”'}], /lines\[0\]\.cmd: “ は曲がった引用符: " に直す/);
  bad([{cmd: 'echo "a'}], /lines\[0\]\.cmd: 引用符 " が閉じていない\(6 字目\)/);
  bad([{cmd: 'acme', prompt: '🚀>'}], /lines\[0\]\.prompt: 絵文字/);
  bad([{cmd: ['acme --user ', slot('a b')]}], /lines\[0\]\.cmd\[1\]\.slot: 空白に見える文字\(U\+00A0\)/);
  bad([{cmd: 'acme run # later'}], /コマンドの中の注釈は comment の行か note に書く/);
  assert.doesNotThrow(() => terminal({shell: 'cmd', lines: [{cmd: "echo don't # ok"}]}));
  assert.deepEqual(slot('Taro', '名前'), {slot: 'Taro', hint: '名前'});
});

test('columns: the gutter and the note column only when needed; commands start at one x whatever their prompts', async () => {
  const plain = (await run({shell: 'bash', lines: [{cmd: 'acme --version'}, {out: 'acme 2.1.0'}]})).band;
  assert.equal(plain.badges.length + plain.oks.length, 0);
  assert.equal(plain.divider, undefined);
  const cmdX = (b: LaidOutTerminal) => b.drawn.filter(r => r.kind === 'cmd').map(r => r.pieces[0]?.x);
  const mixed = (await run({shell: 'bash', lines: [{cmd: 'acme a', n: true}, {cmd: 'acme b', prompt: '(.venv) $'}, {cmd: 'acme c', prompt: ''}]})).band;
  assert.equal(new Set(cmdX(mixed)).size, 1);
  assert.ok((cmdX(mixed)[0] ?? 0) > (cmdX(plain)[0] ?? 0), 'the gutter moves the columns right');
  assert.equal(mixed.drawn.filter(r => r.kind === 'prompt').length, 2, 'an empty prompt draws nothing');
  const {band} = await run(D1);
  assert.ok(band.divider);
  // a note sits on its line's first row; the copy gap is at the right of the command column
  for (const c of band.copies) assert.equal(c.rect.w, 24);
  const first = band.drawn.find(r => r.kind === 'cmd' && r.line === 1), note = band.drawn.find(r => r.kind === 'note' && r.line === 1);
  assert.equal(first?.y, note?.y);
  // a two-row note makes its line two rows high
  const tall = (await run({shell: 'bash', lines: [{cmd: 'a', note: 'とても長い注を二行にする'}, {cmd: 'b'}]}, {width: 320})).band;
  const ys = tall.drawn.filter(r => r.kind === 'cmd').map(r => r.y);
  assert.ok((ys[1] ?? 0) - (ys[0] ?? 0) > 1.5 * tall.size * 1.4 - 1, 'the second command is below both note rows');
});

test('the copy targets: the command unwrapped, its slots by hint or sample, its number', async () => {
  const {band} = await run(D1);
  assert.deepEqual(band.copies.map(c => [c.text, c.slots, c.n]), [
    ['acme --version', [], 1], ['acme config set user.name "Taro Yamada"', ['自分の名前'], 2], ['acme login --host acme.example.com --browser edge', [], 3]]);
});

test('a long command breaks with the mark last and nothing after it; cmd continuation rows start with a space', async () => {
  const long = 'acme login --host acme.example.com --browser edge --profile training --scopes "read write" --timeout 120';
  for (const [shell, mark] of [['powershell', '`'], ['bash', '\\'], ['cmd', '^']] as const) {
    const {band, verdict} = await run({shell, lines: [{cmd: long, n: true}]}, {width: 480});
    const rows = band.drawn.filter(r => r.kind === 'cmd').map(r => r.pieces.map(p => p.s).join(''));
    assert.ok(rows.length >= 2, shell);
    for (const r of rows.slice(0, -1)) assert.ok(r.endsWith(` ${mark}`) && !r.endsWith(' '), `${shell}: ${r}`);
    if (shell === 'cmd') for (const r of rows.slice(1)) assert.ok(r.startsWith(' ') && !r.startsWith('  '), r);
    // the rows, marks and the leading space dropped, are the command again
    const joined = rows.map(r => r.replace(/ [`\\^]$/, '').trim()).join(' ');
    assert.equal(joined, long);
    assert.ok(verdict.findings.some(f => f.rule === 'terminal-wrapped'));
  }
});

test('the notices (D7) and the flags of the wrapped commands: by terminal and line, the same at every width', async () => {
  const wraps = {shell: 'bash' as const, lines: [{cmd: 'acme --version'}, {cmd: 'acme deploy --env staging --tag v2.1.0 --message first --wait --timeout 120 --retry 3'}]};
  const flags = async (width: number) => (await checkDiagram(diagram({theme: 'blue', title: 't', width}).add(terminal({shell: 'bash', lines: [{cmd: 'acme --version'}]}), group([terminal(wraps)]))))
    .verdict.findings.filter(f => f.rule === 'terminal-wrapped').map(f => f.data?.flag);
  assert.deepEqual(await flags(480), ['terminal-wrapped@1:1']);
  assert.deepEqual(await flags(560), ['terminal-wrapped@1:1']);
  assert.deepEqual(await flags(940), []);
  const r = await run({shell: 'bash', lines: [
    {cmd: 'acme deploy --env staging --tag v2.1.0 --message first --wait --timeout 120 --retry 3 --region east --profile training --verbose'},
    {cmd: ['acme login --user ', slot('Taro Yamada')], note: '本番の前に試しの環境へ入れて動きを確かめる'}, {cmd: 'acme config set name <your-name>'},
    ...Array.from({length: 12}, (_, i) => ({out: `line ${i}`})),
  ]}, {width: 480});
  assert.deepEqual(new Set(rules(r.verdict)), new Set(['terminal-wrapped', 'terminal-long-command', 'terminal-slot-like', 'terminal-slot-space', 'terminal-note-long', 'terminal-too-many-lines']));
  assert.deepEqual(rules((await run(D1)).verdict), []);
  // a slide-medium figure (no theme) keeps them too
  const day = await checkDiagram(diagram({day: 1}).add(terminal({shell: 'bash', lines: [{cmd: 'acme config set name <your-name>'}]})));
  assert.deepEqual(rules(day.verdict), ['terminal-slot-like']);
});

test('glyph-missing warns on slide (day) figures as on theme figures; supported glyphs stay silent (#717)', async () => {
  const glyphWarnings = async (d: ReturnType<typeof diagram>) => (await checkDiagram(d)).verdict.warnings.filter(w => w.startsWith('[glyph-missing]'));
  const term = (out: string) => terminal({shell: 'bash', lines: [{cmd: 'acme deploy --env staging'}, {out}]});
  const card = (mark: string) => box({title: `${mark} 完了`, body: `${mark} acme deploy`, bodyMono: true});
  const day = () => diagram({title: 'デプロイの確認', day: 1});
  const themed = () => diagram({title: 'デプロイの確認', theme: 'blue'});
  for (const make of [day, themed]) {
    assert.equal((await glyphWarnings(make().add(term('✅ deployed to staging')))).length, 1);
    assert.equal((await glyphWarnings(make().add(card('✅')))).length, 1);
  }
  assert.deepEqual(await glyphWarnings(day().add(term('✓ deployed to staging'))), []);
  assert.deepEqual(await glyphWarnings(day().add(card('🚀'))), []);
});

test('glyph-missing reads the drawn comment and note of a terminal too (the title: the figure-wide check); the copy hints are not drawn', async () => {
  const glyphWarnings = async (d: ReturnType<typeof diagram>) => (await checkDiagram(d)).verdict.warnings.filter(w => w.startsWith('[glyph-missing]'));
  const day = () => diagram({title: 'デプロイの確認', day: 1});
  const themed = () => diagram({title: 'デプロイの確認', theme: 'blue'});
  const cases: [TerminalInput, string][] = [
    [{shell: 'bash', lines: [{comment: '✅ staging に出す'}, {cmd: 'acme deploy'}]}, '[glyph-missing] ターミナルの文字に'],
    [{shell: 'bash', lines: [{cmd: 'acme deploy', note: '✅ 出す'}]}, '[glyph-missing] ターミナルの文字に'],
    [{shell: 'bash', lines: [{out: 'ok', note: '❌ 出ない'}]}, '[glyph-missing] ターミナルの文字に'],
    [{shell: 'bash', title: '✅ デプロイ', lines: [{cmd: 'acme deploy'}]}, '[glyph-missing] 絵文字として'],
  ];
  for (const make of [day, themed]) for (const [c, start] of cases) {
    const w = await glyphWarnings(make().add(terminal(c)));
    assert.equal(w.length, 1, JSON.stringify(c));
    assert.ok(w[0]?.startsWith(start) && /[✅❌]/u.test(w[0]), String(w[0]));
  }
  const silent: TerminalInput = {shell: 'bash', lines: [{comment: '✓ staging に出す'}, {cmd: ['acme deploy ', slot('ENV', '✅ 出す先')], note: '🚀 ✗ 出す'}]};
  for (const make of [day, themed]) assert.deepEqual(await glyphWarnings(make().add(terminal(silent))), []);
});

test('the generic text checks do not read a terminal; the spellings of commands are not term variants, comments are', async () => {
  const long = {shell: 'bash' as const, lines: [{out: 'x'.repeat(190)}, {out: 'イベントログのエクスポートを完了しました'.repeat(5)}]};
  const {verdict} = await run(long, {width: 320});
  assert.deepEqual(verdict.findings.filter(f => ['text-mid-word-break', 'text-narrow-wrap', 'density'].includes(f.rule)), []);
  const terms = await run({shell: 'bash', lines: [{cmd: ['acme login ', slot('AcmeCloud')], note: 'acmecloud に入る'}, {out: 'ACMECLOUD ok'}]});
  assert.deepEqual(terms.verdict.findings.filter(f => f.rule === 'term-variant'), []);
  const commented = await checkDiagram(diagram({theme: 'blue', title: 't'}).add(box({title: 'AcmeCloud を使う'}), terminal({shell: 'bash', lines: [{comment: 'acmecloud を入れる'}, {cmd: 'acmecloud init'}]})));
  assert.equal(commented.verdict.findings.filter(f => f.rule === 'term-variant').length, 1);
});

test('SVG: paths for what sits at measured places, rects on the grid, allowed colours, kept spaces, no ligatures', async () => {
  const svg = await svgOf({...D1, lines: [...D1.lines, {out: 'NAME   STATE'}]});
  assert.match(svg, /\.mono \{ font-family: [^}]*font-variant-ligatures: none; \}/);
  assert.match(svg, /<text xml:space="preserve" class="mono"[^>]*>NAME {3}STATE<\/text>/);
  assert.doesNotMatch(svg, /<line\b/);
  assert.match(svg, /<path d="M[\d.]+ [\d.]+h[\d.]+v[\d.]+h-[\d.]+Z" fill="#dce9f7"\/>/, 'the slot ground');
  assert.match(svg, new RegExp(`<path d="M[\\d.]+ [\\d.]+h[\\d.]+" stroke="${PALETTE.blue.accent}" stroke-width="1.5"/>`), 'the slot underline');
  assert.equal((svg.match(/<path d="M[^"]*a[^"]*M[^"]*l[^"]*l[^"]*" fill="none" stroke="#2d772f"/g) ?? []).length, 2, 'one path per OK mark');
  assert.equal((svg.match(/<circle class="terminal"/g) ?? []).length, 3);
  for (const m of svg.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/g)) assert.ok(ALLOWED_COLORS.has(m[1] as string), String(m[1]));
  for (const m of svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)) for (const v of m.slice(1)) assert.equal(Number(v) % 4, 0, m[0]);
  // the slot's text is the body colour: on the soft ground every named theme reaches 4.5:1 (amber's accent would not)
  for (const t of ['amber', 'teal', 'blue'] as const) assert.ok(wcagRatio(PALETTE.text, PALETTE[t].soft) >= 4.5, t);
  assert.ok(wcagRatio(PALETTE[1].accent, PALETTE.code) < 4.5, 'why the slot text is not the accent');
  assert.deepEqual(monoFeatures('mono')?.map(f => f.toString()), ['-liga', '-calt', '-dlig']);
  assert.equal(monoFeatures('sans'), undefined);
});

test('build --html keeps the spaces of a terminal row (white-space: pre) and turns off ligatures', async () => {
  const r = await renderDiagram(diagram({theme: 'blue', title: 't'}).add(terminal({shell: 'bash', lines: [{out: 'NAME   STATE   AGE'}]})), {name: 't.svg', budget: 'cacheOnly', html: true});
  assert.match(r.html ?? '', />NAME {3}STATE {3}AGE</);
  assert.match(r.html ?? '', /\.sd-m \{ font-family: [^}]*font-variant-ligatures: none; \}/);
});

test('PowerPoint: prompts in boxes of their own, a paragraph per row, the mark last, marL, an underlined slot, BIZ UDGothic', async () => {
  const input: TerminalInput = {...D1, lines: [...D1.lines, {cmd: 'acme deploy --env staging --tag v2.1.0 --message "first deploy" --wait --timeout 120 --retry 3', n: true}]};
  const {laidOut} = await checkDiagram(diagram({theme: 'blue', title: 't', width: 560}).add(terminal(input)));
  const xml = unzipEntry(Buffer.from(emitPptx(laidOut, {rasterFonts: [], font: 'Meiryo'})), 'ppt/slides/slide1.xml').toString();
  const boxes = [...xml.matchAll(/<p:sp>.*?<\/p:sp>/g)].map(m => m[0]);
  const cmds = boxes.filter(b => /name="cmd: /.test(b));
  assert.equal(cmds.length, 4);
  for (const b of cmds) {
    assert.match(b, /<a:bodyPr wrap="none"/);
    const paras = [...b.matchAll(/<a:p>.*?<\/a:p>/g)].map(p => [...p[0].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(t => t[1]).join(''));
    for (const p of paras) assert.doesNotMatch(p, /^PS>/);
    for (const p of paras.slice(0, -1)) assert.ok(p.endsWith(' `') && !p.endsWith('` '), p);
    if (paras.length > 1) assert.match(b, /<a:pPr algn="l" marL="\d+" indent="0">/);
    for (const face of b.matchAll(/<a:latin typeface="([^"]+)"/g)) assert.equal(face[1], 'BIZ UDGothic');
  }
  assert.ok(boxes.some(b => /name="prompt: PS&gt;"/.test(b)));
  assert.match(xml, /<a:rPr lang="ja-JP" sz="\d+" b="0" u="sng" kern="0" dirty="0"><a:solidFill><a:srgbClr val="22201B"\/><\/a:solidFill><a:highlight><a:srgbClr val="DCE9F7"\/><\/a:highlight><a:uFill><a:solidFill><a:srgbClr val="1D5FA8"\/><\/a:solidFill><\/a:uFill><a:latin typeface="BIZ UDGothic"\/>/);
  // the note keeps the deck's font
  assert.ok(boxes.some(b => /name="note: /.test(b) && /typeface="Meiryo"/.test(b)));
});

test('a command unit that fits no line is an error with its place', async () => {
  await assert.rejects(checkDiagram(diagram({theme: 'blue', title: 't', width: 320}).add(terminal({shell: 'bash', lines: [{cmd: `acme --config-file=${'x'.repeat(40)}`}]}))),
    /lines\[0\]\.cmd: 「--config-file=x{10}…」\(54 字\)が 1 行に入らない: width を広げるか、コマンドを短くする/);
});

test('chunksOf, lineNumbers, terminalTexts and renderTerminal: the pieces the band is made of', async () => {
  assert.deepEqual(chunksOf('acme'), ['acme']);
  assert.deepEqual(chunksOf(undefined), []);
  const band = terminal({shell: 'bash', lines: [{cmd: 'a', n: true}, {out: 'b'}, {cmd: 'c', n: 5}, {cmd: 'd', n: true}, {cmd: 'e'}]});
  assert.deepEqual(lineNumbers(band), [1, undefined, 5, 6, undefined]);
  const texts = terminalTexts(terminal(D1), ROLES).map(t => t[0]);
  // the notes and the title whole; the monospaced text one grapheme each (its widths are summed)
  assert.ok(texts.includes('名前を設定') && texts.includes('acme を入れる') && texts.includes('Y') && !texts.includes('Taro Yamada'), texts.join('|'));
  const {band: laid} = await run(D1);
  const svg = renderTerminal(laid, 'blue');
  assert.match(svg, /^<rect x="[\d.]+" y="[\d.]+" width="[\d.]+" height="\d+" rx="8" fill="#/);
  assert.ok((await svgOf(D1)).includes(svg.slice(0, 200)), 'the band draws what renderTerminal writes');
});

test('PowerPoint: a command\'s box is named as one line and describes its slots\' hints (review of U1)', async () => {
  const {laidOut} = await run({shell: 'powershell', lines: [
    {cmd: ['acme config set user.name "', slot('Taro Yamada', '自分の名前'), '" --scopes "read write" --profile default --region east'], n: true},
  ]}, {width: 480});
  const xml = unzipEntry(Buffer.from(emitPptx(laidOut, {rasterFonts: [], font: 'Meiryo'})), 'ppt/slides/slide1.xml').toString();
  assert.match(xml, /descr="acme config set user\.name &quot;Taro Yamada&quot; --scopes &quot;read write&quot; --profile default --region east\(置き換える: 自分の名前\)"/);
});
