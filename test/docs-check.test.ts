// Documents <-> diagrams, SVG change explanations, project config, output formats.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {scanPngRefs, scanRasterUses, scanSvgUses, scanMarkdown, parseItem, compareNotes, formatNotes, formatMap, checkFigures, chapterOf, globToRegExp, matchesAny} from '../lib/docs-check.ts';
import {checkFidelity} from '../lib/covers.ts';
import {explainChange} from '../lib/svg-diff.ts';
import {loadConfig, applyConfig, readConfigFile} from '../lib/config.ts';
import type {DiagramData} from '../lib/types/core.ts';

const CHECK = new URL('../check-diagram.ts', import.meta.url).pathname;

test('scanMarkdown: finds figures, their alt text and the numbered list that follows', () => {
  const md = ['# T', '', '![概要](../a/x.svg)', '', '図中の番号に対応する注釈：', '', '1. **題名一**：本文一', '2. **題名二**：本文二', '', '次の段落', '![](y.svg)', '- 箇条書き'].join('\n');
  const [a, b] = scanMarkdown(md);
  assert.deepEqual([a!.line, a!.alt, a!.ref], [3, '概要', '../a/x.svg']);
  assert.deepEqual(a!.items, [{n: 1, title: '題名一', text: '本文一'}, {n: 2, title: '題名二', text: '本文二'}]);
  assert.deepEqual([b!.alt, b!.items.length], ['', 0]);
  assert.deepEqual(parseItem('**A**: b'), {title: 'A', text: 'b'});
});

test('compareNotes: a figure note that is missing, reworded or renamed in the page is reported', () => {
  const notes = [{title: '検索', text: '品名で絞る。'}, {title: '一覧', text: '結果を出す。'}];
  const same = [{n: 1, title: '検索', text: '品名で絞る。'}, {n: 2, title: '一覧', text: '結果を出す。'}];
  assert.deepEqual(compareNotes(same, notes, 'f'), []);
  assert.deepEqual(compareNotes(same.map(i => ({...i, text: i.text.replace('。', ' 。')})), notes, 'f'), [], 'spacing does not matter');
  assert.match(compareNotes([same[0]!, {...same[1]!, text: '違う本文。'}], notes, 'f')[0]!.message, /注釈 2「一覧」の本文が違う/);
  assert.match(compareNotes([same[0]!, {...same[1]!, title: '別名'}], notes, 'f')[0]!.message, /題名が違う/);
  assert.match(compareNotes([same[0]!], notes, 'f').map(f => f.message).join(), /数が違う/);
  assert.equal(compareNotes([], notes, 'f')[0]!.rule, 'doc-notes-missing');
});

test('explainChange: metadata-only and invisible-backing changes are not visual; moved text and new shapes are', () => {
  const svg = (meta: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><metadata id="svg-diagram">${meta}</metadata>${body}</svg>`;
  const base = svg('{"v":"0.2.0"}', '<rect x="0" y="0" width="10" height="10" fill="#fff"/><text x="4" y="20" font-size="14">文字</text>');
  assert.equal(explainChange(base, base).identical, true);
  const meta = explainChange(base, svg('{"v":"0.3.0"}', '<rect x="0" y="0" width="10" height="10" fill="#fff"/><text x="4" y="20" font-size="14">文字</text>'));
  assert.equal(meta.visual, false); assert.match(meta.lines.join(), /メタデータのみ/);
  const inv = explainChange(base, svg('{"v":"0.2.0"}', '<rect x="0" y="0" width="10" height="10" fill="#fff"/><rect x="1" y="1" width="24" height="24" fill="#fff" fill-opacity="0"/><text x="4" y="20" font-size="14">文字</text>'));
  assert.equal(inv.visual, false); assert.match(inv.lines.join(), /不可視の下地.*\+1/);
  const moved = explainChange(base, svg('{"v":"0.2.0"}', '<rect x="0" y="0" width="10" height="10" fill="#fff"/><text x="4" y="30" font-size="14">文字</text>'));
  assert.equal(moved.visual, true); assert.match(moved.lines.join(), /文字の移動: 1 件/);
  const shape = explainChange(base, svg('{"v":"0.2.0"}', '<rect x="0" y="0" width="10" height="10" fill="#fff"/><circle cx="5" cy="5" r="4" fill="#000"/><text x="4" y="20" font-size="14">文字</text>'));
  assert.match(shape.lines.join(), /図形の増減: \+1/);
});

test('config: .svg-diagram.json is found from a subdirectory; a diagram own accept wins', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cfg-'));
  fs.mkdirSync(path.join(root, 'a', 'b'), {recursive: true});
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({accept: {density: '一覧のため', 'edge-crossings': '依存が多い'}, maxWidth: 1000}));
  const cfg = loadConfig(path.join(root, 'a', 'b'));
  assert.equal(cfg.maxWidth, 1000);
  const d = applyConfig<Pick<DiagramData, 'accept' | 'maxWidth'>>({accept: {density: '図ごとの理由'}}, cfg);
  assert.deepEqual(d.accept, {density: '図ごとの理由', 'edge-crossings': '依存が多い'});
  assert.equal(d.maxWidth, 1000);
  assert.deepEqual(loadConfig(os.tmpdir()), {}, 'no config found');
});

// ---- the command, end to end (no browser is needed for --docs) ---------------------------------
function project(mdBody: string, extra: {orphan?: boolean} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-'));
  fs.mkdirSync(path.join(root, 'docs'), {recursive: true}); fs.mkdirSync(path.join(root, 'src')); fs.mkdirSync(path.join(root, 'svg'));
  fs.writeFileSync(path.join(root, 'svg', 'fig.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
  if (extra.orphan) fs.writeFileSync(path.join(root, 'svg', 'orphan.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
  fs.writeFileSync(path.join(root, 'src', 'fig.mjs'), `import {diagram, wireframe, wf} from 'svg-diagram';
export default () => { const d = diagram({theme: 'blue', title: 't'}); d.add(wireframe(wf.col([wf.btn('a', {n: 1}), wf.btn('b', {n: 2})]), {title: 'S', notes: [{title: '一つ目', text: '本文一'}, {title: '二つ目', text: '本文二'}]})); return d; };`);
  fs.writeFileSync(path.join(root, 'docs', 'page.md'), mdBody);
  return root;
}
const run = (root: string, ...extra: string[]) => spawnSync('node', [CHECK, '--docs', 'docs', '--svg-dir', 'svg', '--src-dir', 'src', ...extra], {cwd: root, encoding: 'utf8'});
const GOOD = '# P\n\n![二つのボタンを持つ画面](../svg/fig.svg)\n\n1. **一つ目**：本文一\n2. **二つ目**：本文二\n';

test('check --docs: a page that agrees with its figure passes', () => {
  const r = run(project(GOOD), '--strict');
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('check --docs: a note edited in the figure but not in the page, a missing image, a long alt and an orphan are all reported', () => {
  const stale = run(project(GOOD.replace('本文二', '古い本文')), '--strict');
  assert.equal(stale.status, 1); assert.match(stale.stdout, /\[doc-notes-mismatch\].*注釈 2「二つ目」の本文が違う/);
  const missing = run(project(GOOD + '\n![x](../svg/none.svg)\n'));
  assert.equal(missing.status, 1); assert.match(missing.stdout, /\[doc-image-missing\]/);
  const long = run(project(GOOD.replace('二つのボタンを持つ画面', 'あ'.repeat(160))), '--strict');
  assert.equal(long.status, 1); assert.match(long.stdout, /\[doc-alt-long\].*160 文字/);
  const orphan = run(project(GOOD, {orphan: true}), '--strict');
  assert.equal(orphan.status, 1); assert.match(orphan.stdout, /orphan\.svg \[doc-orphan-svg\]/);
});

test('check --docs --format json / github', () => {
  const root = project(GOOD.replace('本文二', '古い本文'));
  const j = JSON.parse(run(root, '--format', 'json').stdout);
  assert.equal(j.warnings, 1); assert.equal(j.findings[0].rule, 'doc-notes-mismatch'); assert.equal(j.findings[0].line, 3);
  assert.match(run(root, '--format', 'github').stdout, /^::warning file=docs\/page\.md,line=3,title=doc-notes-mismatch::/m);
});

test('check --docs marks a static SVG with an acceptance reason', t => {
  const root = project(GOOD);
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.unlinkSync(path.join(root, 'src', 'fig.mjs'));
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({accept: {'doc-svg-no-source': '手描きの図'}}));
  const r = run(root, '--strict', '--format', 'json');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const finding = JSON.parse(r.stdout).findings[0];
  assert.equal(finding.rule, 'doc-svg-no-source');
  assert.equal(finding.severity, 'info');
  assert.equal(finding.accepted, '手描きの図');
  assert.match(finding.message, /（許容: 手描きの図）$/);
});

test('check --docs text separates warnings, notes and accepted findings, including baselined ones', t => {
  const root = project('# P\n\n![](../svg/fig.svg)\n\n![図の写し](fig.png)\n');
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.unlinkSync(path.join(root, 'src', 'fig.mjs'));
  fs.writeFileSync(path.join(root, 'docs', 'fig.png'), 'x');
  const reason = '手描きの図で、'.repeat(20) + '原本をそのまま掲載するため';
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({accept: {'doc-svg-no-source': reason}}));
  const details = (stdout: string) => stdout.split('\n').filter(line => line.startsWith('   '));

  const plain = run(root);
  assert.match(plain.stdout, /^△ docs\/page\.md（図 1、受け入れ済み 1）$/m);
  const plainDetails = details(plain.stdout);
  assert.equal(plainDetails.length, 2);
  assert.equal(plainDetails[0], '   ⚠ docs/page.md:3 [doc-alt-empty] fig: 代替テキストが空');
  assert.match(plainDetails[1] ?? '', /^ {3}ℹ docs\/page\.md:5 \[doc-png-has-svg\]/);
  assert.doesNotMatch(plain.stdout, /doc-svg-no-source/);
  const verbose = details(run(root, '--verbose').stdout);
  assert.equal(verbose.length, 3);
  assert.match(verbose[0] ?? '', /^ {3}⚠ docs\/page\.md:3 \[doc-alt-empty\]/);
  assert.match(verbose[1] ?? '', /^ {3}ℹ docs\/page\.md:5 \[doc-png-has-svg\]/);
  assert.equal(verbose[2], `   ◦ docs/page.md:3 [doc-svg-no-source] 受け入れ済み: ${reason}`);

  assert.equal(run(root, '--write-baseline', 'baseline.json').status, 0);
  const baselined = run(root, '--baseline', 'baseline.json', '--strict', '--verbose');
  assert.equal(baselined.status, 0, baselined.stdout + baselined.stderr);
  assert.match(baselined.stdout, /^✓ docs\/page\.md（図 1、受け入れ済み 2）$/m);
  const [note, ...accepted] = details(baselined.stdout);
  assert.match(note ?? '', /^ {3}ℹ docs\/page\.md:5 \[doc-png-has-svg\]/);
  assert.deepEqual(accepted, [
    '   ◦ docs/page.md:3 [doc-alt-empty] 受け入れ済み: ベースライン済み',
    `   ◦ docs/page.md:3 [doc-svg-no-source] 受け入れ済み: ${reason}`,
  ]);
});

test('check --docs --verbose locates accepted findings with the same reason on different pages', t => {
  const root = project('# P\n\n![最初の図](../svg/fig.svg)\n');
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.unlinkSync(path.join(root, 'src', 'fig.mjs'));
  fs.copyFileSync(path.join(root, 'svg', 'fig.svg'), path.join(root, 'svg', 'other.svg'));
  fs.writeFileSync(path.join(root, 'docs', 'second.md'), '# P\n\n本文\n\n![次の図](../svg/other.svg)\n');
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({accept: {'doc-svg-no-source': '手描きの図'}}));

  const r = run(root, '--strict', '--verbose');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(r.stdout.split('\n').filter(line => line.startsWith('   ◦')), [
    '   ◦ docs/page.md:3 [doc-svg-no-source] 受け入れ済み: 手描きの図',
    '   ◦ docs/second.md:5 [doc-svg-no-source] 受け入れ済み: 手描きの図',
  ]);
});

test('formatNotes writes the list that compareNotes accepts', () => {
  const notes = ['題名なし', {title: '検索', text: '品名で絞る。'}, {n: 5, title: '保存', text: '右下に出す。'}];
  const md = formatNotes(notes);
  assert.equal(md, '1. 題名なし\n2. **検索**：品名で絞る。\n5. **保存**：右下に出す。');
  const items = scanMarkdown(`![a](x.svg)\n\n${md}\n`)[0]!.items;
  assert.deepEqual(compareNotes(items, notes, 'x'), []);
});

test('formatMap lists each figure once with its documents, and marks the unreferenced', () => {
  const t = formatMap([
    {name: 'b', svg: 'svg/b.svg', doc: 'd/1.md:3', src: 'src/b.ts'},
    {name: 'b', svg: 'svg/b.svg', doc: 'd/2.md:9', src: 'src/b.ts'},
    {name: 'a', svg: 'svg/a.svg', doc: '', src: ''},
  ]);
  const rows = t.split('\n');
  assert.equal(rows.length, 4);
  assert.match(rows[2]!, /^\| a \| — \| `svg\/a.svg` \| （参照なし） \|$/);
  assert.match(rows[3]!, /`d\/1.md:3`<br>`d\/2.md:9`/);
});

test('formatNotes keeps an item on one line; formatMap keeps same-named figures in different folders apart', () => {
  assert.equal(formatNotes([{title: 'T', text: '一行目\n  二行目'}]), '1. **T**：一行目 二行目');
  const t = formatMap([{name: 'f', svg: 'a/f.svg', doc: 'd.md:1', src: ''}, {name: 'f', svg: 'b/f.svg', doc: '', src: ''}]);
  assert.equal(t.split('\n').length, 4);
});

test('checkFigures: captions must run 図N-1, N-2 ... in the file chapter; references must name a real figure', () => {
  const page = (raw: string, ch: number | null = 3) => { const body = raw.replace(/!\[([a-z])\]/g, '![説明$1]'); const figs = scanMarkdown(body); return checkFigures(body, figs, ch).map(f => `${f.rule}@${f.line}`); };
  const ok = '![画面](a.svg)\n*図3-1　画面*\n\n本文は図3-2を見る。\n\n![表](b.svg)\n*図3-2　表*\n';
  assert.deepEqual(page(ok), []);
  assert.deepEqual(page('![a](a.svg "t")\n![x](a.svg)\n*図3-1 x*\n\n![y](b.svg)\n*図3-3 y*\n'), ['doc-fig-number@6'], 'gap');
  assert.deepEqual(page('![a](a.svg)\n図3-1 a\n\n![b](b.svg)\n図3-1 b\n'), ['doc-fig-number@5'], 'duplicate');
  assert.deepEqual(page('![a](a.svg)\n図3-2 a\n\n![b](b.svg)\n図3-1 b\n'), ['doc-fig-number@2', 'doc-fig-number@5'], 'out of order');
  assert.deepEqual(page('![a](a.svg)\n図4-1 a\n'), ['doc-fig-number@2'], 'chapter of the file is 3');
  assert.deepEqual(page('![a](a.svg)\n図4-1 a\n', null), [], 'no chapter in the file name: only consistency');
  assert.deepEqual(page('![図3-1 画面](a.svg)\n\n図3-4 を参照。図2-9 は別章。\n'), ['doc-fig-ref-missing@3'], 'alt caption; dangling reference');
  assert.deepEqual(page('![a](a.svg)\n図3-1 a\n\n```\n図3-7\n```\n'), [], 'fenced code is ignored');
  assert.deepEqual(page('![image](a.svg)\n![a](a.svg)\n1. x\n3. y\n'), ['doc-alt-placeholder@1', 'doc-notes-number@2']);
  assert.deepEqual(page('![構成図](a.svg)\n\n図3-1と同じく…\n\n![流れ](b.svg)\n*図3-1 流れ*\n'), [], 'a sentence starting with 図N-M is not a caption');
  assert.deepEqual(page('図3-1 構成\n\n![a](a.svg)\n\n図3-2 流れ\n\n![b](b.svg)\n'), [], 'captions above the figures');
  assert.deepEqual(page('![a](a.svg)\n*図3-1 a*\n\n1. **a**：x\n1. **b**：y\n\n`図3-9` と書く。\n'), [], 'lazy 1. numbering; inline code');
  assert.equal(chapterOf('2026-10-13-post.md'), null);
  assert.deepEqual([3, 12, 7, null].map((_, i) => chapterOf(['03-a.md', 'ch12.md', 'chapter-7_x.md', 'intro.md'][i]!)), [3, 12, 7, null]);
  assert.ok(globToRegExp('docs/**/03-*.md').test('docs/a/b/03-x.md') && !globToRegExp('docs/*.md').test('docs/a/x.md'));
  assert.ok(matchesAny([globToRegExp('03-*.md')], 'docs/03-x.md') && matchesAny([], 'any.md'));
});

test('check --docs: one chapter alone (file or --only), several --docs, and orphans only when every page is in scope', () => {
  const root = project(GOOD, {orphan: true});
  fs.writeFileSync(path.join(root, 'docs', '02-other.md'), '# O\n\n![別の図](../svg/orphan.svg)\n\n図2-1 別\n');
  const one = run(root, '--strict', '--only', 'docs/page.md');
  assert.equal(one.status, 0, one.stdout + one.stderr); assert.match(one.stdout, /検査は行わない/); assert.doesNotMatch(one.stdout, /\[doc-orphan-svg\]/);
  const file = spawnSync('node', [CHECK, '--docs', 'docs/page.md', '--svg-dir', 'svg', '--strict'], {cwd: root, encoding: 'utf8'});
  assert.equal(file.status, 0, file.stdout + file.stderr);
  const two = spawnSync('node', [CHECK, '--docs', 'docs/page.md', '--docs', 'docs/02-other.md', '--svg-dir', 'svg', '--strict'], {cwd: root, encoding: 'utf8'});
  assert.equal(two.status, 0, two.stdout + two.stderr);
  fs.writeFileSync(path.join(root, 'svg', 'lonely.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
  const all = run(root, '--strict');
  assert.equal(all.status, 1); assert.match(all.stdout, /lonely\.svg \[doc-orphan-svg\]/);
  fs.writeFileSync(path.join(root, 'docs', '02-other.md'), '# O\n\n![別の図](../svg/orphan.svg)\n図2-2 別\n');
  const none = run(root, '--only', 'docs/nope-*.md');
  assert.equal(none.status, 2); assert.match(none.stderr, /合う文書がない/);
  const bad = run(root, '--strict', '--only', '02-*.md');
  assert.equal(bad.status, 1); assert.match(bad.stdout, /02-other\.md:4 \[doc-fig-number\]/);
});

test('scanPngRefs finds PNG references outside code fences', () => {
  const r = scanPngRefs('![a](images/x.png)\n```\n![b](images/y.png)\n```\n![c](https://e/z.PNG) ![d](f.svg)');
  assert.deepEqual(r.map(x => [x.line, x.ref]), [[1, 'images/x.png'], [5, 'https://e/z.PNG']]);
});

test('check --docs: PNG references - missing file, no matching figure, orphan PNG', () => {
  const root = project(GOOD + '\n![ボタンの画面](images/fig.png)\n\n![手描き](images/hand.png)\n\n![無い](images/none.png)\n\n![大文字](images/FIG.PNG)\n\n![壊れた参照](images/100%.png)\n');
  fs.mkdirSync(path.join(root, 'docs', 'images'));
  for (const n of ['fig.png', 'hand.png', 'old.png', 'FIG.PNG', '100%.png']) fs.writeFileSync(path.join(root, 'docs', 'images', n), 'x');
  fs.writeFileSync(path.join(root, 'svg', 'FIG.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
  const r = run(root);
  assert.match(r.stdout, /\[doc-image-missing\].*images\/none\.png/);
  assert.match(r.stdout, /\[doc-png-no-source\].*hand\.png/);
  assert.doesNotMatch(r.stdout, /doc-png-no-source\].*fig\.png/);
  assert.match(r.stdout, /old\.png \[doc-orphan-png\]/);
  assert.doesNotMatch(r.stdout, /(fig|hand)\.png \[doc-orphan-png\]/);
  assert.doesNotMatch(r.stdout, /no-source\] FIG/, 'an upper-case extension finds FIG.svg');
  assert.doesNotMatch(r.stdout, /image-missing\].*100%/, 'a stray % is read as written');
  const scoped = run(root, '--only', 'docs/page.md');
  assert.match(scoped.stdout, /画像（PNG・JPG。doc-orphan-png）の検査は行わない/); assert.doesNotMatch(scoped.stdout, /\[doc-orphan-png\]/);
});

// ---- check --docs --fidelity: the figure carries no number or term the page never writes ----
test('checkFidelity: numbers (two digits or more) and Latin words of the figure that no document text mentions', () => {
  assert.deepEqual(checkFidelity('売上 1,240 件 API 5', '売上は1240件。API で取る。'), []); // 5 is one digit: not judged; 1,240 = 1240
  assert.deepEqual(checkFidelity('売上 1,240 件 API 99%', '売上は1240件。'), ['API', '99%']);
  assert.deepEqual(checkFidelity('30 と 300', '300 件'), ['30'], '30 is not part of 300');
  assert.deepEqual(checkFidelity('API 99', '旧: API 99', '新: 本文'), [], 'any of the texts is enough (the older version of the page)');
});

function fidelityProject(md: string) {
  const root = project(md);
  fs.writeFileSync(path.join(root, 'svg', 'fig.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text x="1" y="1">離脱率 76% OAuth</text></svg>');
  return root;
}
test('check --docs --fidelity: a figure term the page never states is reported; without --fidelity nothing is checked', () => {
  const md = '# P\n\n![離脱率の内訳を示す図](../svg/fig.svg)\n\n1. **一つ目**：本文一\n2. **二つ目**：本文二\n\n離脱率は 76% である。\n';
  const root = fidelityProject(md);
  assert.equal(run(root, '--strict').status, 0);
  const r = run(root, '--fidelity', '--strict');
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /doc-fidelity-missing/);
  assert.match(r.stdout + r.stderr, /「OAuth」/);
  assert.doesNotMatch(r.stdout + r.stderr, /「76%」/);
  assert.equal(run(fidelityProject(md.replace('である。', 'で、OAuth を使う。')), '--fidelity', '--strict').status, 0);
});

test('check --docs --fidelity --base REF: a word the page had at REF still counts', () => {
  const root = fidelityProject('# P\n\n![離脱率の内訳を示す図](../svg/fig.svg)\n\n1. **一つ目**：本文一\n2. **二つ目**：本文二\n\n離脱率は 76% で、OAuth を使う。\n');
  const git = (...a: string[]) => spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], {encoding: 'utf8'});
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'old');
  fs.writeFileSync(path.join(root, 'docs', 'page.md'), '# P\n\n![離脱率の内訳を示す図](../svg/fig.svg)\n\n1. **一つ目**：本文一\n2. **二つ目**：本文二\n\n離脱率は 76% である。\n');
  assert.equal(run(root, '--fidelity', '--strict').status, 1);
  assert.equal(run(root, '--fidelity', '--base', 'HEAD', '--strict').status, 0);
});

test('check --docs: a PNG reference with a same-named SVG gets the replacement to write, also when the PNG is gone', () => {
  const root = project(GOOD + '\n![まだPNG](images/fig.png)\n\n![PNGは消えた](images/gone.png)\n');
  fs.mkdirSync(path.join(root, 'docs', 'images'));
  fs.writeFileSync(path.join(root, 'docs', 'images', 'fig.png'), 'x');
  fs.writeFileSync(path.join(root, 'docs', 'images', 'gone.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'); // beside the page's images: the same folder as the missing PNG
  const r = run(root, '--verbose');
  assert.match(r.stdout, /\[doc-png-has-svg\].*fig\.png.*\.\.\/svg\/fig\.svg/); // in --svg-dir
  assert.match(r.stdout, /\[doc-image-missing\].*images\/gone\.png がない。同名の SVG がある: !\[\]\(images\/gone\.svg\)/);
  assert.doesNotMatch(run(project(GOOD)).stdout, /doc-png-has-svg/);
});

// ---- ADR 0142: orphan PNG / JPG in the folders of the figures, the forms a page uses an image in, docImages.keep ----
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
const put = (root: string, rel: string, body = 'x') => { fs.mkdirSync(path.dirname(path.join(root, rel)), {recursive: true}); fs.writeFileSync(path.join(root, rel), body); };
const orphans = (out: string) => [...out.matchAll(/(\S+) \[doc-orphan-(?:png|svg)\]/g)].map(m => m[1]!.split(path.sep).join('/')).sort();

test('check --docs (ADR 0142): a folder of SVGs only is looked at, for PNG and JPG; copies and frames of an unused PNG are reported; a missing --svg-dir is fine', () => {
  const root = project(GOOD);
  for (const f of ['svg/stale.png', 'svg/photo.JPEG', 'svg/fig.png', 'svg/fig.reveal0.png', 'svg/notes.txt']) put(root, f);
  const r = run(root);
  assert.deepEqual(orphans(r.stdout), ['svg/fig.png', 'svg/fig.reveal0.png', 'svg/photo.JPEG', 'svg/stale.png'], r.stdout + r.stderr);
  assert.match(r.stdout, /photo\.JPEG \[doc-orphan-png\] どの文書からも参照されていない JPG/);
  assert.match(r.stdout, /stale\.png \[doc-orphan-png\] どの文書からも参照されていない PNG$/m, 'the PNG message is as before (baselines)');
  // --svg-dir is looked at though no page uses an SVG of it (ADR 0142 D2.3)
  put(root, 'built/unused.png'); put(root, 'built/unused.svg', SVG);
  const built = spawnSync('node', [CHECK, '--docs', 'docs', '--svg-dir', 'built'], {cwd: root, encoding: 'utf8'});
  assert.deepEqual(orphans(built.stdout).filter(f => f.startsWith('built/')), ['built/unused.png', 'built/unused.svg'], built.stdout + built.stderr);
  const none = run(root, '--svg-dir', 'nowhere');
  assert.equal(none.stderr.includes('ENOENT'), false, none.stderr);
  // a frame goes with its PNG
  fs.writeFileSync(path.join(root, 'docs', 'page.md'), `${GOOD}\n![図の写し](../svg/fig.png)\n`);
  assert.deepEqual(orphans(run(root).stdout), ['svg/photo.JPEG', 'svg/stale.png']);
});

test('check --docs (ADR 0142): every form of reference counts; a comment, a code block and an unused definition do not', () => {
  const page = `${GOOD}
![t](img/title.png "題")
![s](<img/sp ace.jpg>)
![d](img/dark.png#gh-dark-mode-only) ![q](img/raw.png?raw=true)
[![th](img/th.png)](img/full.jpeg)
![r][one] ![Two] ![three][]
<img
  src="img/multi.png" alt="複数行">
<picture><source srcset="img/s1.png 2x, img/s2.jpg 1x"></picture>
<!-- ![c](img/comment.png) -->
\`\`\`
![k](img/code.png)
\`\`\`
[one]: img/one.png
[TWO]: img/two.png
[three]: img/three.png
[unused]: img/unused.png
`;
  const root = project(page);
  const used = ['title.png', 'sp ace.jpg', 'dark.png', 'raw.png', 'th.png', 'full.jpeg', 'one.png', 'two.png', 'three.png', 'multi.png', 's1.png', 's2.jpg'];
  for (const f of [...used, 'comment.png', 'code.png', 'unused.png']) put(root, `docs/img/${f}`);
  const r = run(root);
  assert.deepEqual(orphans(r.stdout), ['docs/img/code.png', 'docs/img/comment.png', 'docs/img/unused.png'], r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /doc-image-missing/);
});

test('check --docs (ADR 0142): a JPG written as ![]() is checked for its file and alt text, but has no figure source to look for', () => {
  const root = project(`${GOOD}\n![](img/shot.jpg)\n\n![無い写真](img/gone.jpeg)\n`);
  put(root, 'docs/img/shot.jpg');
  const r = run(root);
  assert.match(r.stdout, /\[doc-image-missing\] img\/gone\.jpeg がない/);
  assert.match(r.stdout, /\[doc-alt-empty\] shot\.jpg: 代替テキストが空/);
  assert.doesNotMatch(r.stdout, /doc-png-no-source/);
});

test('check --docs (ADR 0142): the picture an annotate SVG was drawn from is in use', () => {
  const root = project(`${GOOD}\n![注釈つきの画面](../svg/shot.svg)\n`);
  put(root, 'shots/shot.json', JSON.stringify({image: 'kitchen.png', alt: 'a', marks: []}));
  put(root, 'shots/kitchen.png');
  put(root, 'shots/other.png');
  put(root, 'svg/shot.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><metadata id="svg-diagram">${JSON.stringify({source: 'shots/shot.json'}).replace(/"/g, '&quot;')}</metadata></svg>`);
  put(root, 'svg/kitchen-copy.png');
  // the picture lives in another folder: that folder is scanned too, and only the unused one there is reported
  fs.writeFileSync(path.join(root, 'docs', 'page.md'), `${GOOD}\n![注釈つきの画面](../svg/shot.svg)\n\n![別の写真](../shots/other.png)\n`);
  fs.rmSync(path.join(root, 'shots', 'other.png')); put(root, 'shots/other.png');
  const r = run(root);
  assert.deepEqual(orphans(r.stdout), ['svg/kitchen-copy.png'], r.stdout + r.stderr);
  const sub = spawnSync('node', [CHECK, '--docs', '.', '--svg-dir', '../svg', '--src-dir', '../src'], {cwd: path.join(root, 'docs'), encoding: 'utf8'});
  assert.doesNotMatch(sub.stdout, /kitchen\.png \[doc-orphan-png\]/, 'found from another folder too');
});

test('check --docs (ADR 0142): docImages.keep turns an orphan into info with its reason, by the path from the config folder', () => {
  const root = project(GOOD);
  for (const f of ['svg/qr-1.png', 'svg/deep/x.png', 'svg/qr.png', 'svg/keep.svg', 'svg/stale.jpg']) put(root, f, f.endsWith('.svg') ? SVG : 'x');
  put(root, 'docs/img/qr.png'); put(root, 'docs/img/used.jpg');
  fs.writeFileSync(path.join(root, 'docs', 'page.md'), `${GOOD}\n![使う](img/used.jpg)\n`);
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({docImages: {keep: {'./svg/qr-*.png': '印刷の版下', 'svg/keep.svg': '別の資料が使う', 'qr.png': 'ファイル名だけ', 'gone/*.png': '消えたフォルダ', 'docs/img/used.jpg': '使っている画像'}}, accept: {}}));
  const r = run(root, '--verbose');
  assert.match(r.stdout, /svg\/qr-1\.png \[doc-orphan-png\] 受け入れ済み: 印刷の版下/, r.stdout);
  assert.match(r.stdout, /\[doc-orphan-svg\] 受け入れ済み: 別の資料が使う/);
  assert.match(r.stdout, /svg\/qr\.png \[doc-orphan-png\] どの文書からも参照されていない PNG$/m, 'a bare file name is not a path');
  assert.match(r.stdout, /docs\/img\/qr\.png \[doc-orphan-png\]/);
  assert.match(r.stdout, /\[doc-images-keep-unused\] docImages\.keep の "gone\/\*\.png"/);
  assert.match(r.stdout, /doc-images-keep-unused\] docImages\.keep の "qr\.png"/, 'a bare file name matches no path');
  assert.doesNotMatch(r.stdout, /doc-images-keep-unused\] docImages\.keep の "docs\/img\/used\.jpg"/, 'a pattern that names a scanned image is in use, orphan or not');
  assert.match(run(root, '--map').stdout, /\| keep \| — \| `svg\/keep\.svg` \| （許容: 別の資料が使う） \|/);
  // **/ crosses folders; a run from a subfolder matches from the config's folder
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({docImages: {keep: {'svg/**/*.png': '版下', 'svg/*.jpg': '写真', 'svg/keep.svg': '別'}}}));
  const sub = spawnSync('node', [CHECK, '--docs', '.', '--svg-dir', '../svg', '--src-dir', '../src', '--strict'], {cwd: path.join(root, 'docs'), encoding: 'utf8'});
  assert.deepEqual(orphans(sub.stdout).filter(f => !sub.stdout.includes(`${f} [doc-orphan-png] 受け入れ済み`)), ['img/qr.png'], sub.stdout);
  // outside the config's folder: only a ../ pattern reaches
  fs.writeFileSync(path.join(root, 'docs', '.svg-diagram.json'), JSON.stringify({docImages: {keep: {'**/*.png': '全部', '**/*.jpg': '全部', '*.svg': '全部'}}}));
  const inner = spawnSync('node', [CHECK, '--docs', '.', '--svg-dir', '../svg', '--src-dir', '../src'], {cwd: path.join(root, 'docs'), encoding: 'utf8'});
  assert.match(inner.stdout, /svg\/qr-1\.png \[doc-orphan-png\] どの文書からも参照されていない PNG$/m, inner.stdout);
  fs.writeFileSync(path.join(root, 'docs', '.svg-diagram.json'), JSON.stringify({docImages: {keep: {'../svg/**/*.png': '外', '../svg/*.jpg': '外', '../svg/*.svg': '外', '**/*.png': '中'}}}));
  assert.equal(spawnSync('node', [CHECK, '--docs', '.', '--svg-dir', '../svg', '--src-dir', '../src', '--strict'], {cwd: path.join(root, 'docs'), encoding: 'utf8'}).status, 0);
});

test('check --docs (ADR 0142): a rule-level accept covers doc-orphan-png; a baseline written with the old message still covers a PNG', () => {
  const root = project(GOOD);
  put(root, 'svg/stale.png'); put(root, 'docs/img/used.jpg'); put(root, 'docs/img/old.png');
  fs.writeFileSync(path.join(root, 'docs', 'page.md'), `${GOOD}\n![使う](img/used.jpg)\n`);
  fs.writeFileSync(path.join(root, 'baseline.json'), JSON.stringify({warnings: [path.join('docs', 'img', 'old.png'), path.join('svg', 'stale.png')].map(file => ({file, rule: 'doc-orphan-png', message: 'どの文書からも参照されていない PNG'}))}));
  assert.equal(run(root, '--baseline', 'baseline.json', '--strict').status, 0);
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({accept: {'doc-orphan-png': '配布用の写し'}}));
  const r = run(root, '--strict', '--verbose');
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /受け入れ済み: 配布用の写し/);
});

test('check --docs (ADR 0142): one folder reached twice through a symlink is reported once', t => {
  const root = project(`${GOOD}\n![a](img/a.png)\n\n![b](link/b.png)\n`);
  put(root, 'docs/img/a.png'); put(root, 'docs/img/b.png'); put(root, 'docs/img/c.png');
  try { fs.symlinkSync('img', path.join(root, 'docs', 'link')); } catch { t.skip('no symlinks here'); return; }
  const r = run(root);
  assert.deepEqual(orphans(r.stdout), ['docs/img/c.png'], r.stdout);
});

test('.svg-diagram.json docImages: a wrong shape is an error, not a silent no-op', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-images-'));
  const bad = (v: unknown) => { const f = path.join(dir, '.svg-diagram.json'); fs.writeFileSync(f, JSON.stringify({docImages: v})); return () => readConfigFile(f); };
  assert.throws(bad([]), /"docImages" must be an object/);
  assert.throws(bad({kept: {}}), /unknown key "kept"/);
  assert.throws(bad({keep: ['a']}), /docImages\.keep must be an object/);
  assert.throws(bad({keep: {'a.png': ' '}}), /non-empty reason/);
  assert.doesNotThrow(bad({keep: {'a.png': '理由'}}));
});

test('scanRasterUses (PR #729 review): code spans, fences, parentheses, HTML attributes, definitions', () => {
  const uses = (md: string) => [...new Set(scanRasterUses(md))].sort();
  // a `<!--` quoted in backticks opens no comment
  assert.deepEqual(uses('Write `<!--` to start a comment.\n\n![a](a.png)\n\n<!-- ![b](b.png) -->\n'), ['a.png']);
  // a fence closes only with the same character, at least as long
  assert.deepEqual(uses('````\n```\n![x](x.png)\n````\n![y](y.png)\n~~~\n![z](z.png)\n```\n~~~\n'), ['y.png']);
  assert.deepEqual(uses('![a](img/fig(1).png) [l](img/b(2).jpg)'), ['img/b(2).jpg', 'img/fig(1).png']);
  assert.deepEqual(uses('<img src=img/u.png> <img alt="a > b" src="img/g.png"> <img src="q.png?a=1&amp;b=2">'), ['img/g.png', 'img/u.png', 'q.png']);
  assert.deepEqual(uses('![s][s] ![d][d]\n[s]: <img/s p.png>\n[d]: first.png\n[d]: second.png\n'), ['first.png', 'img/s p.png'], 'the first definition wins');
  assert.deepEqual(uses('![w](C:/pics/w.png) ![h](https://x/h.png)'), ['C:/pics/w.png'], 'a drive letter is not a URL scheme');
});

test('check --docs (PR #729 review): a picture a referenced SVG loads is used; keep wins over accept; the annotate config next to the SVG is found', () => {
  const root = project(`${GOOD}\n![手描き](../svg/hand.svg)\n`);
  put(root, 'svg/hand.svg', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="photo.jpg" width="1" height="1"/><image href=\'p2.png\'/></svg>');
  put(root, 'svg/photo.jpg'); put(root, 'svg/p2.png'); put(root, 'svg/stale.png');
  fs.writeFileSync(path.join(root, '.svg-diagram.json'), JSON.stringify({accept: {'doc-orphan-png': '全体の理由'}, docImages: {keep: {'svg/stale.png': '個別の理由'}}}));
  const r = run(root, '--verbose');
  assert.deepEqual(orphans(r.stdout), ['svg/stale.png'], r.stdout);
  assert.match(r.stdout, /stale\.png \[doc-orphan-png\] 受け入れ済み: 個別の理由/);
  // annotate config recorded as built from another folder, now beside the SVG
  const a = project(`${GOOD}\n![注釈](../svg/shot.svg)\n`);
  put(a, 'svg/shot.json', JSON.stringify({image: 'kitchen.png', alt: 'a', marks: []}));
  put(a, 'svg/kitchen.png');
  put(a, 'svg/shot.svg', `<svg xmlns="http://www.w3.org/2000/svg"><metadata id="svg-diagram">${JSON.stringify({source: 'elsewhere/shot.json'}).replace(/"/g, '&quot;')}</metadata></svg>`);
  assert.deepEqual(orphans(run(a).stdout), []);
});

test('scanRasterUses (PR #729 round 2): a backtick in a comment, unbalanced quotes, escapes, a fence info string with a backtick', () => {
  const uses = (md: string) => [...new Set(scanRasterUses(md))].sort();
  assert.deepEqual(uses('<!-- a ` b -->\n\n![used](u.png)\n\nlater `code`\n\n<!-- c -->\n'), ['u.png'], 'a backtick inside a comment does not pair with a later one');
  assert.deepEqual(uses("<img alt='Bob's photo' src=\"bob.png\"> <img alt=it's src=x.jpg>"), ['bob.png', 'x.jpg']);
  assert.deepEqual(uses("<img alt='Bob's photo' src=\"bob.png\">\n"), ['bob.png'], 'an unbalanced quote, alone');
  assert.deepEqual(uses('a stray ` here\n\n<!-- ![h](h.png) -->\n\nend `x`\n'), [], 'a code span does not cross a blank line, so the comment is still a comment');
  assert.deepEqual(uses('![a](img/fig\\(1\\).png)'), ['img/fig(1).png']);
  assert.deepEqual(uses('```js`\n![a](a.png)\n'), ['a.png'], 'an info string with a backtick opens no fence');
});

test('check --docs (PR #729 round 2): an SVG used through <img src> also lends its <image href> pictures', () => {
  const root = project(`${GOOD}\n<img src="../svg/hand.svg" alt="手描き">\n`);
  put(root, 'svg/hand.svg', '<svg xmlns="http://www.w3.org/2000/svg"><image href="bg.png"/></svg>');
  put(root, 'svg/bg.png');
  const r = run(root);
  assert.doesNotMatch(r.stdout, /bg\.png \[doc-orphan-png\]/, r.stdout);
});

test('scanRasterUses / scanSvgUses (PR #729 round 3): HTML keeps its backslashes; an SVG with a title or a query; a longer backtick run; CRLF', () => {
  const uses = (md: string) => [...new Set(scanRasterUses(md))].sort();
  assert.deepEqual(uses('<img src="..\\_img\\a.png">'), ['..\\_img\\a.png'], 'a backslash in an attribute is a character');
  assert.deepEqual([...new Set(scanSvgUses('![a](x.svg "題") ![b](y.svg?v=2)'))].sort(), ['x.svg', 'y.svg']);
  assert.deepEqual(uses('Write ``<!-- `x`` here.\n\n![a](a.png)\n\n<!-- end -->\n'), ['a.png'], 'a code span holding a shorter backtick run');
  assert.deepEqual(uses('a stray ` here\r\n\r\n<!-- ![h](h.png) -->\r\n\r\nend `x`\r\n'), [], 'a CRLF blank line ends a code span');
});

test('check --docs (PR #729 round 3): an SVG used with a title or through <img> is not an orphan, and lends its pictures', () => {
  const root = project(`${GOOD}\n![手描き](../svg/hand.svg "題")\n\n<img src="../svg/other.svg" alt="別">\n`);
  put(root, 'svg/hand.svg', '<svg xmlns="http://www.w3.org/2000/svg"><image href="bg.png"/></svg>');
  put(root, 'svg/other.svg', SVG);
  put(root, 'svg/bg.png');
  const r = run(root);
  assert.deepEqual(orphans(r.stdout), [], r.stdout);
});

test('scanRasterUses (PR #729 round 4): a code span starts at a whole backtick run, so a stray ``` does not reach over a comment; a hostile page stays fast', () => {
  assert.deepEqual(scanRasterUses('Open a fence with ``` here `x`. <!-- ![old](old.png) --> and `y`.\n'), []);
  const hostile = Array.from({length: 4000}, (_, i) => '`'.repeat(1 + (i % 7)) + 'a').join(' ');
  const t0 = performance.now();
  scanRasterUses(hostile);
  assert.ok(performance.now() - t0 < 5000, 'too slow');
});
