// ADR 0124: a video in a deck slide — the figure {video, poster?, title?} and its checks, the slide drawn with a picture in its place
// (no <video> in the SVG), where the page lays the <video>, site's copies and slides.json, the .pptx's picture and notes, and the page script.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {loadDeck} from '../lib/deck-load.ts';
import {validateDeck} from '../lib/deck-spec.ts';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {checkSlideSvg} from '../lib/present/svg-allow.ts';
import {PAGE_CSP_META, PRESENT_JS} from '../lib/present/ui.ts';
import {byteRange, isVideoFigure, mediaName, videoDiagram, videoOnSlide, mediaReport, MEDIA_WARN_BYTES, pageVideos, videoMagicOk, withVideoNotes} from '../lib/deck-video.ts';
import {JA_FONTS} from './helpers/text-engine.ts';
import {unzipEntry, unzipNames} from './helpers/pptx/unzip.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const MEDIA = path.join(ROOT, 'examples', 'media');
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-video-'));
test.after(() => fs.rmSync(proj, {recursive: true, force: true}));
const write = (rel: string, v: unknown): string => { const f = path.join(proj, rel); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, typeof v === 'string' || v instanceof Uint8Array ? v : JSON.stringify(v)); return f; };
write('d/.svg-diagram.json', {measure: 'font', fonts: JA_FONTS});
fs.mkdirSync(path.join(proj, 'd/media'), {recursive: true});
for (const f of ['demo.mp4', 'demo.jpg', 'demo2.webm']) fs.copyFileSync(path.join(MEDIA, f), path.join(proj, 'd/media', f));
write('outside.mp4', fs.readFileSync(path.join(MEDIA, 'demo.mp4')));
write('d/media/fake.mp4', 'not a video at all');
write('d/media/anim.png', Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00', 'latin1'));
write('d/media/clip.mov', 'x');
fs.symlinkSync(path.join(proj, 'outside.mp4'), path.join(proj, 'd/media/link.mp4'));
const video = {video: 'media/demo.mp4', poster: 'media/demo.jpg', title: '操作の録画'};
const deckFile = write('d/deck.json', {title: '動画', slides: [
  {title: '全体', figure: video, notes: 'もとのノート'},
  {title: '列', columns: [{caption: '録画', figure: video}, {text: '・一\n・二'}]},
  {title: 'ポスター無し', figure: {video: 'media/demo2.webm'}},
  {title: 'セル', areas: ['a b'], cols: [2, 1], cells: [{area: 'b', text: '・手順'}, {area: 'a', figure: video}]},
]});

test('the figure is taken out of the deck as a video (slide, column, cell); a deck without files says it needs one', () => {
  const got = loadDeck(deckFile);
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  assert.deepEqual([...got.loaded.videos?.keys() ?? []], ['0', '1:0', '2', '3:1']);
  assert.equal(got.loaded.videos?.get('0')?.poster, fs.realpathSync(path.join(proj, 'd/media/demo.jpg')));
  assert.equal(got.loaded.videos?.get('2')?.title, 'demo2.webm');
  assert.equal(got.loaded.sources.get('2'), fs.realpathSync(path.join(proj, 'd/media/demo2.webm')));
  const cells = write('d/cells.json', {slides: [{areas: ['a b'], cells: [{area: 'a', figure: video}, {area: 'b', text: 'x'}]}]});
  const c = loadDeck(cells);
  assert.ok(c.ok && c.loaded.videos?.has('0:0'), c.ok ? '' : c.errors.join('\n'));
  // MCP / the Worker: no files, so one message, not the spec catalog's
  assert.deepEqual(validateDeck({slides: [{title: 't', figure: video}]}).map(x => x.path), ['slides[0].figure.video']);
});

test('the paths and files are checked, each error where it is written (ADR 0124 D2)', () => {
  const errors = (figure: unknown, extra: object = {}) => {
    const got = loadDeck(write('d/bad.json', {slides: [{title: 't', figure, ...extra}]}));
    return got.ok ? [] : got.errors;
  };
  const one = (figure: unknown, want: RegExp) => { const e = errors(figure); assert.equal(e.length, 1, e.join('\n')); assert.match(e[0] as string, want); };
  one({video: '../outside.mp4'}, /^slides\[0\]\.figure\.video: .*outside the deck's folder/);
  one({video: 'media/link.mp4'}, /outside the deck's folder/);
  one({video: path.join(proj, 'outside.mp4')}, /relative path/);
  one({video: 'media/clip.mov'}, /must end in \.mp4 or \.webm.*ffmpeg/);
  one({video: 'media/none.mp4'}, /does not exist/);
  one({video: 'media/fake.mp4'}, /is not an MP4 file inside/);
  one({video: 'media/demo.mp4', poster: 'media/anim.png'}, /^slides\[0\]\.figure\.poster: .*not a PNG or JPEG/);
  one({video: 'media/demo.mp4', parts: []}, /^slides\[0\]\.figure\.parts: a video figure has only video, poster and title/);
  one({video: 'media/demo.mp4', title: ''}, /^slides\[0\]\.figure\.title/);
  // the same video with another poster: the drawn picture is kept by the video file
  const twice = loadDeck(write('d/twice.json', {slides: [{title: 'a', figure: video}, {title: 'b', figure: {video: 'media/demo.mp4'}}]}));
  assert.ok(!twice.ok && twice.errors.some(e => /^slides\[1\]\.figure\.video: the same video/.test(e)));
  // a figure taken out still counts: a text beside it, and more figure cells than a slide takes
  const both = loadDeck(write('d/both.json', {slides: [{columns: [{figure: video, text: 'x'}, {text: 'y'}]}]}));
  assert.ok(!both.ok && both.errors.some(e => e === 'slides[0].columns[0]: has both figure and text: write one of them'), both.ok ? '' : both.errors.join('\n'));
  const withCols = loadDeck(write('d/withcols.json', {slides: [{figure: video, columns: [{text: 'a'}, {text: 'b'}]}]}));
  assert.ok(!withCols.ok && withCols.errors.some(e => /^slides\[0\]: has both figure and columns/.test(e)), withCols.ok ? '' : withCols.errors.join('\n'));
  const many = ['a', 'b', 'c', 'd', 'e'];
  const five = loadDeck(write('d/five.json', {slides: [{areas: [many.join(' ')], cells: many.map(area => ({area, figure: video}))}]}));
  assert.ok(!five.ok && five.errors.some(e => /^slides\[0\]\.cells: has 5 figure cells/.test(e)), five.ok ? '' : five.errors.join('\n'));
});

test('serve draws a picture in the video\'s place, and says where the page lays the <video> (ADR 0124 D3, D4)', async () => {
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const got = loadDeck(deckFile);
  assert.ok(got.ok);
  if (!got.ok) return;
  const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  for (const [i, s] of r.slides.entries()) {
    assert.ok(s, `slide ${i}`);
    if (!s) continue;
    assert.deepEqual(checkSlideSvg(s.svg), {ok: true});
    assert.doesNotMatch(s.svg, /<video/);
    const v = s.videos?.[0];
    assert.ok(v && s.videos?.length === 1, `slide ${i} has one video`);
    if (!v) continue;
    // the <video> covers the picture: the nested figure's <image>, scaled from its viewBox to where it sits on the slide
    const m = /<svg viewBox="0 0 ([\d.]+) ([\d.]+)" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)">[\s\S]*?<image x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(s.svg);
    assert.ok(m, `slide ${i} nests its figure`);
    const [vw, , sx, sy, sw, , ix, iy, iw, ih] = (m?.slice(1) ?? []).map(Number) as number[];
    const k = (sw as number) / (vw as number), near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.002, `${a} ≈ ${b}`);
    near(v.x, ((sx as number) + (ix as number) * k) / 1280); near(v.y, ((sy as number) + (iy as number) * k) / 720);
    near(v.w, (iw as number) * k / 1280); near(v.h, (ih as number) * k / 720);
  }
  assert.equal(r.slides[2]?.videos?.[0]?.poster, undefined);
  assert.match(r.slides[2]?.svg ?? '', /data:image\/png;base64/);
});

test('examples/video-deck.json draws with no error or warning', async () => {
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const got = loadDeck(path.join(ROOT, 'examples', 'video-deck.json'));
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  assert.equal(r.slides.filter(s => s?.videos?.length).length, 3);
});

test('site copies the videos by their content\'s hash, lists them in slides.json, manifest.json and _headers (ADR 0124 D5)', () => {
  const out = path.join(proj, 'dist');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'site-diagram.ts'), deckFile, '--out', out], {cwd: proj, encoding: 'utf8', timeout: 120_000});
  assert.equal(r.status, 0, r.stderr);
  const slug = (JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')).decks as {slug: string}[])[0]?.slug ?? '';
  const slides = JSON.parse(fs.readFileSync(path.join(out, slug, 'slides.json'), 'utf8')).slides as {videos?: {src: string; poster?: string}[]}[];
  const v = slides[0]?.videos?.[0];
  assert.match(v?.src ?? '', /^m\/[0-9a-f]{16}\.mp4$/);
  assert.match(v?.poster ?? '', /^m\/[0-9a-f]{16}\.jpg$/);
  assert.deepEqual(fs.readFileSync(path.join(out, slug, v?.src ?? '')), fs.readFileSync(path.join(MEDIA, 'demo.mp4')));
  const files = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8')).files as string[];
  assert.ok(files.includes(`${slug}/${v?.src}`) && files.includes(`${slug}/${v?.poster}`));
  assert.match(fs.readFileSync(path.join(out, '_headers'), 'utf8'), /\/:slug\/m\/\*\n {2}Cache-Control: public, max-age=31536000, immutable/);
  assert.match(r.stdout, /動画・ポスター: .*demo\.mp4 \(0\.0 MiB\)/);
});

test('pptx-deck draws the poster as a picture and names the video in the notes (ADR 0124 D4)', () => {
  const out = path.join(proj, 'o.pptx');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'pptx-deck-diagram.ts'), deckFile, '--out', out], {cwd: proj, encoding: 'utf8', timeout: 120_000});
  assert.equal(r.status, 0, r.stderr);
  const zip = fs.readFileSync(out), names = unzipNames(zip);
  assert.match(unzipEntry(zip, 'ppt/slides/slide1.xml').toString('utf8'), /<p:pic>/);
  assert.ok(!names.some(n => /\.(mp4|webm)$/.test(n)), 'no video is embedded');
  const notes = names.filter(n => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n)).map(n => unzipEntry(zip, n).toString('utf8')).join('\n');
  assert.match(notes, /動画: demo\.mp4/);
  assert.match(notes, /もとのノート/);
});

test('the helpers: Range, names, magic bytes, notes, sizes', () => {
  assert.ok(isVideoFigure({video: 'a.mp4'}) && !isVideoFigure({version: 1}) && !isVideoFigure('a.mp4'));
  assert.equal(videoDiagram({src: '/a/v.mp4', title: 't'}).bands.length, 1);
  const laid = {laidOut: [{x: 21, y: 20, w: 900, h: 506}]} as unknown as Parameters<typeof videoOnSlide>[1];
  assert.deepEqual(videoOnSlide({src: '/a/v.mp4', title: 't'}, laid, {x: 100, y: 50, k: 0.5}, {w: 1000, h: 500}), {src: '/a/v.mp4', title: 't', x: 0.11, y: 0.12, w: 0.45, h: 0.508});
  assert.equal(byteRange(undefined, 100), null);
  assert.deepEqual(byteRange('bytes=0-', 100), {start: 0, end: 99});
  assert.deepEqual(byteRange('bytes=10-19', 100), {start: 10, end: 19});
  assert.deepEqual(byteRange('bytes=90-500', 100), {start: 90, end: 99});
  assert.deepEqual(byteRange('bytes=-10', 100), {start: 90, end: 99});
  assert.equal(byteRange('bytes=100-', 100), 'bad');
  assert.equal(byteRange('bytes=20-10', 100), null);
  assert.equal(byteRange('bytes=-', 100), null);
  assert.equal(byteRange('bytes=-0', 100), 'bad');
  assert.equal(byteRange('bytes=0-1,5-6', 100), null);
  assert.equal(mediaName('/a/B.MP4', 'ab'.repeat(32)), `m/${'ab'.repeat(8)}.mp4`);
  assert.ok(videoMagicOk('x.mp4', fs.readFileSync(path.join(MEDIA, 'demo.mp4')).subarray(0, 8)));
  assert.ok(videoMagicOk('x.webm', fs.readFileSync(path.join(MEDIA, 'demo2.webm')).subarray(0, 8)));
  assert.ok(!videoMagicOk('x.mp4', fs.readFileSync(path.join(MEDIA, 'demo2.webm')).subarray(0, 8)));
  const notes = withVideoNotes({slides: [{notes: 'n'}, {}]}, new Map([['0', {src: '/a/v.mp4', title: 't'}], ['1:1', {src: '/a/w.webm', title: 't'}]]));
  assert.deepEqual(notes.slides.map(s => s.notes), ['動画: v.mp4\nn', '動画: w.webm']);
  assert.deepEqual(pageVideos(undefined, f => f), {});
  assert.deepEqual(pageVideos([{src: '/a', poster: '/b', title: 't', x: 0, y: 0, w: 1, h: 1}], f => `u${f}`).videos?.[0], {src: 'u/a', poster: 'u/b', title: 't', x: 0, y: 0, w: 1, h: 1});
  const big = mediaReport([{file: 'a.mp4', bytes: MEDIA_WARN_BYTES + 1}, {file: 'b.mp4', bytes: 10}]);
  assert.equal(big.lines.length, 2);
  assert.equal(big.warnings.length, 1);
});

test('the page lays a <video> over the slide and leaves its controls to it (ADR 0124 D4a)', () => {
  assert.match(PAGE_CSP_META, /media-src 'self'/);
  for (const s of ["  showVideos(s);", "el.preload = 'metadata'", "el.setAttribute('playsinline', '')", 'el.controls = true', "$('vids').style.transform = img.style.transform",
    "if (k === 'Escape') { e.target.blur(); return; } if (k !== 'PageDown' && k !== 'PageUp') return;", "if (onVideo(e)) { sx = null; panFrom = null; return; }", "layer.getAttribute('data-for') === key", "poster: v.poster ? new URL(String(v.poster), base).href : ''", "src: new URL(String(v.src), base).href"]) {
    assert.ok(PRESENT_JS.includes(s), s);
  }
  assert.doesNotMatch(PRESENT_JS, /autoplay|\.muted\s*=/);
});
