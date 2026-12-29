// ADR 0140 D1, D5: `site`'s slide cache. Each case draws a project once with the cache, changes one file, and draws it again with the cache
// and without: the two must be the same bytes, and only the slides the change reaches are drawn again. The cases are the ones the ADR's
// reviews tried (rounds 3 to 5): a helper reached by `./` and by `#imports`, a diamond, a cycle, a module only a later slide reaches through
// an earlier one's, a constant import(), a JSON import, createRequire, a changed `imports` target, the deck through a symlink, a caught
// import() of a file made later.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {JA_FONTS} from './helpers/text-engine.ts';
import type {SlideKeyParts} from '../lib/site-cache.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'site-cache-'));
test.after(() => fs.rmSync(base, {recursive: true, force: true}));

const fig = (title: string, imports: string, value: string) =>
  `import {diagram, box} from 'svg-diagram';\n${imports}\nexport default () => diagram({theme: 'blue', title: '${title}'}).add(box({id: 'a', title: '${title}:' + ${value}}));\n`;
/** The project of the review rounds' trials, one slide per case (slide 7 reaches m.ts only through what slide 5 loaded first). */
const PROJECT: Record<string, string> = {
  '.svg-diagram.json': JSON.stringify({measure: 'font', fonts: JA_FONTS}),
  'package.json': JSON.stringify({name: 'proj', type: 'module', imports: {'#shared/*': './shared/*'}}),
  'A.ts': fig('A', `import g from './shared/g.ts';`, 'g'),
  'B.ts': fig('B', `import g from '#shared/g.ts';`, 'g'),
  'D.ts': fig('D', `import x from '#shared/x.ts';\nimport y from '#shared/y.ts';`, 'x + y'),
  'C.ts': fig('C', `import {c2} from '#shared/c2.ts';\nexport const c1 = 'c1';`, 'c2()'),
  'S1.ts': fig('S1', `import m from '#shared/m.ts';`, 'm'),
  'S7.ts': fig('S7', `import n from '#shared/n.ts';`, 'n'),
  'Y.ts': fig('Y', `import data from '#shared/data.json' with {type: 'json'};\nimport {createRequire} from 'node:module';\nconst require = createRequire(import.meta.url);\nconst cj = require('#shared/e.cjs');\nconst dyn = (await import('#shared/dyn.ts')).default;`, 'dyn + data.v + cj'),
  'O.ts': fig('O', `let o = 'none';\ntry { o = (await import('#shared/opt.ts')).default; } catch { /* not there */ }`, 'o'),
  'shared/g.ts': `import h from './h.ts';\nexport default 'g' + h;\n`,
  'shared/h.ts': `export default 'h1';\n`,
  'shared/x.ts': `import z from './z.ts';\nexport default 'x' + z;\n`,
  'shared/y.ts': `import z from '#shared/z.ts';\nexport default 'y' + z;\n`,
  'shared/z.ts': `export default 'z';\n`,
  'shared/c2.ts': `import {c1} from '../C.ts';\nimport w from '#shared/w.ts';\nexport const c2 = () => c1 + w;\n`,
  'shared/w.ts': `export default 'w';\n`,
  'shared/k.ts': `export default 'k';\n`,
  'shared/m.ts': `import k from '#shared/k.ts';\nexport default 'm' + k;\n`,
  'shared/n.ts': `import m from './m.ts';\nexport default 'n' + m;\n`,
  'shared/dyn.ts': `export default 'dyn';\n`,
  'shared/data.json': `{"v": 1}\n`,
  'shared/e.cjs': `module.exports = 'e' + require('./f.cjs');\n`,
  'shared/f.cjs': `module.exports = 'f';\n`,
  // loads every figure's modules first, so a later slide reads none of them while it is drawn: it can know them only by the imports noted
  'P.ts': `${['A', 'B', 'D', 'C', 'S1', 'S7', 'Y', 'O'].map(f => `import './${f}.ts';`).join('\n')}\n${fig('P', '', "'p'")}`,
  'deck.json': JSON.stringify({slides: [
    {title: 'P', figure: 'P.ts'}, {title: 'A', figure: 'A.ts'}, {title: 'B', figure: 'B.ts'}, {title: 'D', figure: 'D.ts'}, {title: 'C', figure: 'C.ts'},
    {title: 'S1', figure: 'S1.ts'}, {title: '文だけ', lead: 'リード'}, {title: 'S7', figure: 'S7.ts'},
    {title: 'Y', figure: 'Y.ts'}, {title: 'O', figure: 'O.ts'}, {title: 'BL', figure: 'BL.ts'},
  ]}),
};
const SLIDES = ['P', 'A', 'B', 'D', 'C', 'S1', '文だけ', 'S7', 'Y', 'O', 'BL'];

const run = (cwd: string, ...args: string[]): Promise<{status: number | null; stdout: string; stderr: string}> => new Promise(resolve => {
  const p = spawn(process.execPath, [path.join(ROOT, 'site-diagram.ts'), ...args], {cwd});
  let stdout = '', stderr = '';
  p.stdout.on('data', d => { stdout += d; });
  p.stderr.on('data', d => { stderr += d; });
  p.on('close', status => resolve({status, stdout, stderr}));
});
const slidesOf = (out: string): string[] => {
  const slug = (JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')) as {decks: {slug: string}[]}).decks[0]?.slug ?? '';
  return (JSON.parse(fs.readFileSync(path.join(out, slug, 'slides.json'), 'utf8')) as {slides: {url: string}[]}).slides.map(s => s.url);
};
const drawnOf = (stdout: string): number => Number(/✓ \d+ slides: (\d+) drawn/.exec(stdout)?.[1] ?? NaN);

/** A fresh copy of the project, drawn once with the cache; `change` edits it; drawn again with the cache and without. */
async function trial(name: string, change: (dir: string) => void, redrawn: string[], opts: {deckVia?: 'link'; drawn?: number} = {}): Promise<void> {
  const dir = path.join(base, name);
  for (const [f, body] of Object.entries(PROJECT)) { fs.mkdirSync(path.dirname(path.join(dir, f)), {recursive: true}); fs.writeFileSync(path.join(dir, f), body); }
  fs.symlinkSync('B.ts', path.join(dir, 'BL.ts')); // a figure that is itself a link
  const deckDir = opts.deckVia === 'link' ? path.join(base, `${name}-link`) : dir;
  if (opts.deckVia === 'link') fs.symlinkSync(dir, deckDir);
  const deck = path.join(deckDir, 'deck.json');
  const first = await run(dir, deck, '--out', 'o1');
  assert.equal(first.status, 0, first.stderr);
  assert.equal(drawnOf(first.stdout), SLIDES.length, first.stdout);
  change(dir);
  const [cached, plain] = await Promise.all([run(dir, deck, '--out', 'o2'), run(dir, deck, '--out', 'o3', '--no-cache')]);
  assert.equal(cached.status, 0, cached.stderr);
  assert.equal(plain.status, 0, plain.stderr);
  const before = slidesOf(path.join(dir, 'o1')), after = slidesOf(path.join(dir, 'o2')), truth = slidesOf(path.join(dir, 'o3'));
  assert.deepEqual(after.map((u, k) => u === truth[k] ? 'same' : `stale ${SLIDES[k]}`), truth.map(() => 'same'), 'with the cache as without it');
  assert.deepEqual(SLIDES.filter((_s, k) => before[k] !== truth[k]), redrawn, 'the change reaches these slides');
  // P loaded every module, so every change reaches it too (its picture does not change)
  assert.equal(drawnOf(cached.stdout), opts.drawn ?? redrawn.length + 1, `only those are drawn again: ${cached.stdout}`);
}

const edit = (rel: string, body: string) => (dir: string): void => fs.writeFileSync(path.join(dir, rel), body);
// eslint-disable-next-line
test('the slide cache follows what each .ts figure imports, however it is imported', {concurrency: 4}, async t => {
  await Promise.all([
    // M1‴: g.ts is loaded first through A's `./shared/g.ts`; B reaches it through `#shared/g.ts` and must see h.ts change too
    t.test('a helper of a helper, through ./ and through #imports', () => trial('h', edit('shared/h.ts', `export default 'h2';\n`), ['A', 'B', 'BL'])),
    t.test('a diamond: z.ts through x.ts (./z.ts) and through y.ts (#shared/z.ts)', () => trial('z', edit('shared/z.ts', `export default 'Z';\n`), ['D'])),
    t.test('a cycle: C.ts → c2.ts → C.ts, and w.ts', () => trial('w', edit('shared/w.ts', `export default 'W';\n`), ['C'])),
    t.test('slide 7 reaches k.ts only through m.ts, which slide 5 loaded first', () => trial('k', edit('shared/k.ts', `export default 'K';\n`), ['S1', 'S7'])),
    t.test('a constant import()', () => trial('dyn', edit('shared/dyn.ts', `export default 'DYN';\n`), ['Y'])),
    t.test('a JSON import', () => trial('json', edit('shared/data.json', `{"v": 2}\n`), ['Y'])),
    t.test('createRequire, and a relative require in what it required', () => trial('cjs', edit('shared/f.cjs', `module.exports = 'F';\n`), ['Y'])),
    t.test('the target of package.json imports changed to another folder', () => trial('remap', dir => {
      fs.cpSync(path.join(dir, 'shared'), path.join(dir, 'shared2'), {recursive: true});
      fs.writeFileSync(path.join(dir, 'shared2', 'h.ts'), `export default 'h9';\n`);
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({name: 'proj', type: 'module', imports: {'#shared/*': './shared2/*'}}));
    }, ['B', 'BL'], {drawn: 9})), // every slide reaching a `#shared/` module is drawn again (the package.json is what maps it); two come out different
    // M1⁗: the loader follows the link, so the walk starts from where it resolved the figure to
    t.test('the deck given through a symlinked folder', () => trial('link', edit('shared/h.ts', `export default 'h3';\n`), ['A', 'B', 'BL'], {deckVia: 'link'})),
    // m1⁗: an import() that failed is noted too, so making the file later draws the slide again
    // (a `./` one is in the key already: the files a source imports relatively are, ADR 0038)
    t.test('a caught import() of a file that is made later', () => trial('opt', edit('shared/opt.ts', `export default 'opt';\n`), ['O'])),
  ]);
});

// ---- the files a slide reads, and the folder ------------------------------------------------------------------------------------
const png = async (color: string): Promise<Buffer> => {
  const {Resvg} = await import('@resvg/resvg-js');
  return Buffer.from(new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${color}"/></svg>`).render().asPng());
};
const tree = (dir: string): Record<string, string> => Object.fromEntries((fs.readdirSync(dir, {recursive: true}) as string[]).filter(f => fs.statSync(path.join(dir, f)).isFile()).sort().map(f => [f, fs.readFileSync(path.join(dir, f), 'latin1')]));

test('pictures, data a helper reads, icons, videos, settings; broken entries; the folder', async () => {
  const dir = path.join(base, 'files');
  const icon = (d: string) => JSON.stringify({version: 1, icons: {mine: {d, vb: [0, 0, 24], from: 'mdi:x', license: 'Apache-2.0', licenseUrl: 'https://example.com/LICENSE', author: 'x'}}});
  const files: Record<string, string | Buffer> = {
    '.svg-diagram.json': JSON.stringify({measure: 'font', fonts: JA_FONTS}),
    'svg-diagram.icons.json': icon('M2 2h20v20H2z'),
    'a.png': await png('#c00'), 'b.png': await png('#0c0'),
    'I1.ts': `import {diagram, image} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: 'I1'}).add(image(new URL('./a.png', import.meta.url), {alt: 'a'}));\n`,
    'I2.ts': `import {diagram, image} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: 'I2'}).add(image(new URL('./b.png', import.meta.url), {alt: 'b'}));\n`,
    'helper.ts': `import {readFileSync} from 'node:fs';\nexport const v = JSON.parse(readFileSync(new URL('./data.json', import.meta.url), 'utf8')).v;\n`,
    'data.json': '{"v": "d1"}',
    'T.ts': fig('T', `import {v} from './helper.ts';`, 'v'),
    'N1.ts': `import {diagram, box} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: 'N1'}).add(box({id: 'a', title: 'N1', icon: 'mine'}));\n`,
    'N2.ts': `import {diagram, box} from 'svg-diagram';\nexport default () => diagram({theme: 'blue', title: 'N2'}).add(box({id: 'a', title: 'N2', icon: 'mine'}));\n`,
    'media/v.mp4': fs.readFileSync(path.join(ROOT, 'examples/media/demo.mp4')), 'media/p.jpg': fs.readFileSync(path.join(ROOT, 'examples/media/demo.jpg')),
  };
  for (const [f, body] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), {recursive: true}); fs.writeFileSync(path.join(dir, f), body); }
  const slides = (video: object) => [{title: 'I1', figure: 'I1.ts'}, {title: 'I2', figure: 'I2.ts'}, {title: 'J', lead: '文'}, {title: 'T', figure: 'T.ts'},
    {title: 'N1', figure: 'N1.ts'}, {title: 'N2', figure: 'N2.ts'}, {title: 'V', figure: {video: 'media/v.mp4', poster: 'media/p.jpg', ...video}}];
  const deck = path.join(dir, 'deck.json');
  fs.writeFileSync(deck, JSON.stringify({slides: slides({title: '録画'})}));
  /** Drawn with the cache, then without: the same files; the slides drawn are `drawn` (by title). */
  let n = 0;
  const check = async (drawn: string[] | ((titles: string[]) => void), cwd = dir, extra: string[] = []): Promise<void> => {
    n++;
    const a = await run(cwd, deck, '--out', path.join(dir, `c${n}`), ...extra), b = await run(cwd, deck, '--out', path.join(dir, `n${n}`), '--no-cache');
    assert.equal(a.status, 0, a.stderr);
    assert.equal(b.status, 0, b.stderr);
    assert.deepEqual(tree(path.join(dir, `c${n}`)), tree(path.join(dir, `n${n}`)), `run ${n}: with the cache as without`);
    const count = drawnOf(a.stdout);
    if (Array.isArray(drawn)) assert.equal(count, drawn.length, `run ${n}: ${drawn.join(' ')} drawn: ${a.stdout}`);
    else drawn([String(count)]);
  };
  await check(['I1', 'I2', 'J', 'T', 'N1', 'N2', 'V']);
  await check([]);
  fs.writeFileSync(path.join(dir, 'a.png'), await png('#00c'));
  await check(['I1'], dir); // a picture is read again at each drawing: it is only its slide's
  fs.writeFileSync(path.join(dir, 'data.json'), '{"v": "d2"}');
  await check(([c]) => assert.ok(Number(c) >= 1 && Number(c) <= 4, `T and maybe the slides after it: ${c}`)); // read once, at T's import: it counts for every later slide
  fs.writeFileSync(path.join(dir, 'svg-diagram.icons.json'), icon('M4 4h16v16H4z'));
  await check(([c]) => assert.ok(Number(c) >= 2, `N1 and N2 (the manifest is read once, by N1): ${c}`));
  fs.writeFileSync(deck, JSON.stringify({slides: slides({title: '別の題'})}));
  await check(['V']);
  fs.writeFileSync(path.join(dir, 'media/p.jpg'), Buffer.concat([fs.readFileSync(path.join(ROOT, 'examples/media/demo.jpg')), Buffer.from([0])]));
  await check(['V']);
  // a slide edited in the middle: hits and misses mixed
  const edited = slides({title: '別の題'});
  edited[2] = {title: 'J', lead: '直した文'};
  fs.writeFileSync(deck, JSON.stringify({slides: edited}));
  await check(['J']);
  // broken entries are drawn again: unreadable, and an SVG that is not the one stored
  const site = path.join(dir, '.svg-diagram-cache', 'site'), entries = fs.readdirSync(site).filter(f => f.endsWith('.json')).map(f => path.join(site, f));
  const ofTitle = (t: string) => entries.find(f => (JSON.parse(fs.readFileSync(f, 'utf8')) as {slide: {slide: {title: string}}}).slide.slide.title === t) as string;
  const i2 = ofTitle('I2'), j = ofTitle('T');
  fs.writeFileSync(i2, '{');
  const e = JSON.parse(fs.readFileSync(j, 'utf8')) as {slide: {slide: {svg: string}}};
  e.slide.slide.svg = e.slide.slide.svg.replace('</svg>', '<g/></svg>');
  fs.writeFileSync(j, JSON.stringify(e));
  await check(['I2', 'T']);
  // the settings are in the key
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS, wrap: 'char'}));
  await check(['I1', 'I2', 'J', 'T', 'N1', 'N2', 'V']);
  // another working folder (the icons are found from it) with the same cache: nothing is reused
  fs.mkdirSync(path.join(dir, 'sub'));
  fs.writeFileSync(path.join(dir, 'sub', '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS, wrap: 'char'}));
  await check(['I1', 'I2', 'J', 'T', 'N1', 'N2', 'V'], path.join(dir, 'sub'), ['--cache-dir', path.join(dir, '.svg-diagram-cache')]);
  // the folder: not inside --out, not a folder of someone else's
  const inside = await run(dir, deck, '--out', path.join(dir, 'o'), '--cache-dir', path.join(dir, 'o', 'cache'));
  assert.equal(inside.status, 2);
  assert.match(inside.stderr, /--cache-dir .* and --out .* overlap/);
  fs.mkdirSync(path.join(dir, 'other', 'site'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'other', 'site', 'notes.txt'), 'mine');
  const other = await run(dir, deck, '--out', path.join(dir, 'o'), '--cache-dir', path.join(dir, 'other'));
  assert.equal(other.status, 2);
  assert.match(other.stderr, /is not empty and is not svg-diagram site's cache/);
  assert.equal(fs.readFileSync(path.join(dir, 'other', 'site', 'notes.txt'), 'utf8'), 'mine');
  assert.ok(fs.existsSync(path.join(site, '.svg-diagram-site-cache')) && fs.readFileSync(path.join(site, '.gitignore'), 'utf8') === '*\n');
});

test('--keep-going: a placeholder is never kept; the slides drawn are, even when nothing is written', async () => {
  const dir = path.join(base, 'kg');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
  const deck = path.join(dir, 'deck.json');
  fs.writeFileSync(path.join(dir, 'boom.ts'), `throw new Error('boom');\n`);
  fs.writeFileSync(deck, JSON.stringify({slides: [{title: '最初'}, {title: '壊れた図', figure: 'boom.ts'}, {title: '次'}]}));
  const strict = await run(dir, deck, '--out', 'o');
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /✓ 3 slides: 3 drawn, 0 reused/);
  for (let k = 0; k < 2; k++) {
    const r = await run(dir, deck, '--out', 'o', '--keep-going');
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /✓ 3 slides: 1 drawn, 2 reused from the cache/, 'the broken slide and its placeholder are drawn each time');
  }
  assert.equal(fs.readdirSync(path.join(dir, '.svg-diagram-cache', 'site')).filter(f => f.endsWith('.json')).length, 2, 'no entry for the placeholder');
  // D5: once a day, the entries unused for 30 days go, and the temporary files older than a day (not a running one's)
  const site = path.join(dir, '.svg-diagram-cache', 'site'), day = 86_400_000, ago = (f: string, days: number) => { const t = new Date(Date.now() - days * day); fs.utimesSync(path.join(site, f), t, t); };
  const old = 'a'.repeat(64) + '.json';
  fs.writeFileSync(path.join(site, old), '{}');
  fs.writeFileSync(path.join(site, `${old}.123.tmp`), '');
  fs.writeFileSync(path.join(site, `${old}.456.tmp`), '');
  fs.writeFileSync(path.join(site, 'keep.txt'), '');
  ago(old, 31); ago(`${old}.123.tmp`, 2); ago('keep.txt', 40);
  const again = await run(dir, deck, '--out', 'o', '--keep-going');
  assert.match(again.stdout, /2 reused/);
  assert.ok(fs.existsSync(path.join(site, old)), 'not yet: the cleaning ran less than a day ago');
  ago('.svg-diagram-site-cache', 2);
  await run(dir, deck, '--out', 'o', '--keep-going');
  assert.deepEqual(fs.readdirSync(site).filter(f => !/^[0-9a-f]{64}\.json$/.test(f) || f === old).sort(), ['.gitignore', '.svg-diagram-site-cache', `${old}.456.tmp`, 'keep.txt']);
  assert.equal(fs.readdirSync(site).filter(f => f.endsWith('.json')).length, 2, 'the used entries stay (their time is renewed when used)');
});

test('the key holds every part; an entry holds only when what it read and its SVG are unchanged', async () => {
  const {slideKey, siteEntryHolds, makeSiteEntry, listingHash} = await import('../lib/site-cache.ts');
  const parts = {tool: 't', fonts: 'f', slide: 's', deckDir: '/d', sources: [{key: '0', path: '/d/a.ts', sha256: 'x', deps: ''}], videos: [], cwd: '/w', measure: 'font' as const};
  const k = slideKey(parts);
  // ADR 0148 D4: a deck of default exports keeps the key it had (no `export` written), and a named export is in the key
  assert.equal(k, '22a730a3f995202849f15f3cd80a2d99eb9207351a358567d379e3fd58334287');
  assert.notEqual(slideKey({...parts, sources: [{...parts.sources[0] as SlideKeyParts['sources'][number], export: 'a'}]}), k);
  for (const [name, v] of Object.entries({tool: 'T', fonts: 'F', slide: 'S', deckDir: '/e', sources: [], videos: [{key: '0', video: {}}], cwd: '/v', measure: 'chromium'})) assert.notEqual(slideKey({...parts, [name]: v}), k, name);
  const svg = '<svg/>', {createHash} = await import('node:crypto');
  const e = makeSiteEntry(k, {slide: {svg, hash: createHash('sha256').update(svg).digest('hex'), text: '', title: ''}, warnings: []}, [{path: '/r', sha256: 'h'}], [{path: '/p', exists: false}], [{path: '/l', sha256: listingHash(['a'])}]);
  const world = {hashOf: () => 'h', exists: () => false, listingOf: () => listingHash(['a'])};
  assert.ok(siteEntryHolds(e, k, world));
  assert.ok(!siteEntryHolds(e, 'other', world));
  assert.ok(!siteEntryHolds(e, k, {...world, hashOf: () => 'H'}));
  assert.ok(!siteEntryHolds(e, k, {...world, exists: () => true}));
  assert.ok(!siteEntryHolds(e, k, {...world, listingOf: () => listingHash(['a', 'b'])}));
  assert.ok(!siteEntryHolds({...e, slide: {...e.slide, slide: {...e.slide.slide, svg: '<svg></svg>'}}}, k, world), 'an SVG that is not the one stored');
});

// review 1 of PR #712: a file read as data stays data when the loader reads it after; the deck itself is not in a slide's key
test('a file read as data by a helper: also when a later slide imports it, and when it is the deck', async () => {
  const dir = path.join(base, 'data');
  fs.mkdirSync(dir);
  const listing = `import {diagram, box} from 'svg-diagram';\nimport {readFileSync} from 'node:fs';\nconst code = readFileSync(new URL('./snippet.ts', import.meta.url), 'utf8').trim();\nconst titles = JSON.parse(readFileSync(new URL('./deck.json', import.meta.url), 'utf8')).slides.map(s => s.title).join(' / ');\nimport {readdirSync} from 'node:fs';\nconst more = readFileSync(new URL('./snippet.ts', import.meta.url), 'base64').length + readdirSync(new URL('./parts/', import.meta.url), {recursive: true}).length;\nexport default () => diagram({theme: 'blue', title: 'L'}).add(box({id: 'a', title: code}), box({id: 'b', title: titles + more}));\n`;
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
  fs.writeFileSync(path.join(dir, 'L.ts'), listing);
  fs.writeFileSync(path.join(dir, 'snippet.ts'), `export const s = 'one';\n`);
  fs.mkdirSync(path.join(dir, 'parts', 'sub'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'parts', 'sub', 'a.txt'), '');
  fs.writeFileSync(path.join(dir, 'M.ts'), fig('M', `import {s} from './snippet.ts';`, 's'));
  const deck = path.join(dir, 'deck.json'), slides = (m: string) => JSON.stringify({slides: [{title: 'L1', figure: 'L.ts'}, {title: m, figure: 'M.ts'}, {title: 'L2', columns: [{figure: 'L.ts'}, {text: '右'}]}]});
  fs.writeFileSync(deck, slides('M'));
  let n = 0;
  const same = async (): Promise<void> => {
    n++;
    const [a, b] = await Promise.all([run(dir, deck, '--out', `c${n}`), run(dir, deck, '--out', `n${n}`, '--no-cache')]);
    assert.equal(a.status, 0, a.stderr);
    assert.equal(b.status, 0, b.stderr);
    if (n > 1) assert.deepEqual(slidesOf(path.join(dir, `c${n}`)), slidesOf(path.join(dir, `n${n}`)), `run ${n}: with the cache as without`);
  };
  await same();
  fs.writeFileSync(path.join(dir, 'snippet.ts'), `export const s = 'two';\n`);
  await same();
  fs.writeFileSync(deck, slides('M を直した'));
  await same();
  // a text read with another encoding, and a recursive listing, hold as they were read: nothing changed, nothing is drawn
  const again = await run(dir, deck, '--out', 'again');
  assert.equal(drawnOf(again.stdout), 0, again.stdout);
  fs.writeFileSync(path.join(dir, 'parts', 'sub', 'b.txt'), '');
  const listed = await run(dir, deck, '--out', 'listed');
  assert.match(listed.stdout, /✓ 3 slides: [23] drawn/, 'a file added deep in a folder listed recursively');
});

// review 2 of PR #712: imageFile() reads its picture when it is called (once a process), not at each drawing like image()
test('a picture read by imageFile(), on two slides', async () => {
  const dir = path.join(base, 'imagefile');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
  fs.writeFileSync(path.join(dir, 'a.png'), await png('#c00'));
  fs.writeFileSync(path.join(dir, 'F.ts'), `import {diagram} from 'svg-diagram';\nimport {imageFile} from 'svg-diagram/bands/image/node';\nexport default () => diagram({theme: 'blue', title: 'F'}).add(imageFile(new URL('./a.png', import.meta.url), {alt: 'a'}));\n`);
  const deck = path.join(dir, 'deck.json');
  fs.writeFileSync(deck, JSON.stringify({slides: [{title: '一', figure: 'F.ts'}, {title: '二', figure: 'F.ts'}]}));
  assert.equal((await run(dir, deck, '--out', 'o1')).status, 0);
  fs.writeFileSync(path.join(dir, 'a.png'), await png('#00c'));
  const [a, b] = await Promise.all([run(dir, deck, '--out', 'o2'), run(dir, deck, '--out', 'o3', '--no-cache')]);
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  assert.deepEqual(slidesOf(path.join(dir, 'o2')), slidesOf(path.join(dir, 'o3')));
  assert.equal(drawnOf(a.stdout), 2);
});

// review 2 of PR #712: a module changed while the run goes on is kept with the content the figures ran, not the content at the end
test('a module saved during the run', async () => {
  const dir = path.join(base, 'during');
  fs.mkdirSync(path.join(dir, 'shared'), {recursive: true});
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({name: 'p', type: 'module', imports: {'#shared/*': './shared/*'}}));
  fs.writeFileSync(path.join(dir, 'shared', 'h.ts'), `export default 'h1';\n`);
  // the first figure stands for a save made while the run goes on: it rewrites h.ts after loading it
  fs.writeFileSync(path.join(dir, 'S0.ts'), `${fig('S0', `import h from '#shared/h.ts';\nimport {writeFileSync} from 'node:fs';\nwriteFileSync(new URL('./shared/h.ts', import.meta.url), "export default 'h2';\\n");`, 'h')}`);
  fs.writeFileSync(path.join(dir, 'S1.ts'), fig('S1', `import h from '#shared/h.ts';`, 'h'));
  const deck = path.join(dir, 'deck.json');
  fs.writeFileSync(deck, JSON.stringify({slides: [{title: 'S0', figure: 'S0.ts'}, {title: 'S1', figure: 'S1.ts'}]}));
  assert.equal((await run(dir, deck, '--out', 'o1')).status, 0);
  const a = await run(dir, deck, '--out', 'o2'), b = await run(dir, deck, '--out', 'o3', '--no-cache');
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  assert.deepEqual(slidesOf(path.join(dir, 'o2')), slidesOf(path.join(dir, 'o3')), 'S1 was drawn with h1: it is not reused once h.ts is h2');
});

// review 3 of PR #712: a helper's own renderDiagram() at import reads its picture once, for the first slide only: data, not the slide's picture
test('a picture drawn by a helper with renderDiagram(), on two slides', async () => {
  const dir = path.join(base, 'helper-render');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
  fs.writeFileSync(path.join(dir, 'a.png'), await png('#c00'));
  fs.writeFileSync(path.join(dir, 'pic.ts'), `import {createHash} from 'node:crypto';\nimport {diagram, image, renderDiagram} from 'svg-diagram';\nconst {svg} = await renderDiagram(diagram({theme: 'blue', title: 'sub'}).add(image(new URL('./a.png', import.meta.url), {alt: 'a'})), {name: 'sub', budget: 'cacheOnly'});\nexport const tag = createHash('sha1').update(svg).digest('hex').slice(0, 8);\n`);
  fs.writeFileSync(path.join(dir, 'F0.ts'), fig('F0', `import {tag} from './pic.ts';`, 'tag'));
  fs.writeFileSync(path.join(dir, 'F1.ts'), fig('F1', `import {tag} from './pic.ts';`, 'tag'));
  const deck = path.join(dir, 'deck.json');
  fs.writeFileSync(deck, JSON.stringify({slides: [{title: '一', figure: 'F0.ts'}, {title: '二', figure: 'F1.ts'}]}));
  assert.equal((await run(dir, deck, '--out', 'o1')).status, 0);
  fs.writeFileSync(path.join(dir, 'a.png'), await png('#00c'));
  const [a, b] = await Promise.all([run(dir, deck, '--out', 'o2'), run(dir, deck, '--out', 'o3', '--no-cache')]);
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  assert.deepEqual(slidesOf(path.join(dir, 'o2')), slidesOf(path.join(dir, 'o3')));
});

test('ADR 0148 D4: a named export (plan.ts#a) is in the key: another name, the file and its helper each draw the slide again', async () => {
  const dir = path.join(base, 'named');
  fs.mkdirSync(dir);
  const put = (f: string, body: string) => fs.writeFileSync(path.join(dir, f), body);
  put('.svg-diagram.json', JSON.stringify({measure: 'font', fonts: JA_FONTS}));
  put('helper.ts', `export const WORD = '一';\n`);
  put('plan.ts', `import {diagram, box} from 'svg-diagram';\nimport {WORD} from './helper.ts';\n${['a', 'b'].map(x => `export function ${x}() { return diagram({theme: 'blue', title: '${x}'}).add(box({id: 'a', title: '${x}' + WORD})); }`).join('\n')}\n`);
  const deck = path.join(dir, 'deck.json'), slide = (name: string) => fs.writeFileSync(deck, JSON.stringify({slides: [{title: '文だけ'}, {title: '名前付き', figure: `plan.ts#${name}`}]}));
  // the text slide first: a slide drawn after a .ts figure counts what that read as its own (ADR 0140), so it would be drawn again too
  /** Drawn with the cache and without: the same slides; how many slides were drawn. */
  const again = async (): Promise<number> => {
    const [cached, plain] = await Promise.all([run(dir, deck, '--out', 'o1'), run(dir, deck, '--out', 'o2', '--no-cache')]);
    assert.equal(cached.status, 0, cached.stderr);
    assert.equal(plain.status, 0, plain.stderr);
    assert.deepEqual(slidesOf(path.join(dir, 'o1')), slidesOf(path.join(dir, 'o2')), 'with the cache as without it');
    return drawnOf(cached.stdout);
  };
  slide('a');
  assert.equal(await again(), 2);
  assert.equal(await again(), 0, 'nothing changed: both reused');
  slide('b');
  assert.equal(await again(), 1, '#a → #b');
  put('helper.ts', `export const WORD = '二';\n`);
  assert.equal(await again(), 1, 'the helper');
  put('plan.ts', fs.readFileSync(path.join(dir, 'plan.ts'), 'utf8').replace("title: 'b'", "title: 'B'"));
  assert.equal(await again(), 1, 'the file');
});
