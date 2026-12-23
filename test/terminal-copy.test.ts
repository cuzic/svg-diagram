// ADR 0137 U3 (D6): the copy buttons of a deck's commands. renderDeck places them on the slide, slides.json carries them, and the
// viewer's page puts a button over each and copies exactly the command (real clicks in Chromium; skipped where there is no browser).
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {Browser, Page} from 'playwright-chromium';
import {launchChromium} from '../lib/browser.ts';
import {loadDeck} from '../lib/deck-load.ts';
import {configureMeasure} from '../lib/measure.ts';
import {installResolveHook} from '../lib/resolve-hook.ts';
import {renderDeck} from '../lib/present/render-deck.ts';
import {copiesOnSlide, MAX_SLIDE_COPIES} from '../lib/deck-video.ts';
import {slidesJson} from '../lib/site.ts';
import {PRESENT_CSS, PRESENT_JS, viewerPage} from '../lib/present/ui.ts';
import type {LaidOutDiagram} from '../lib/types/index.ts';
import {JA_FONTS} from './helpers/text-engine.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
let browser: Browser | null = null, why = '';
before(async () => {
  try { browser = await launchChromium({args: ['--no-sandbox']}); } catch (e) { why = `no browser: ${(e as Error).message.split('\n')[0]}`; }
});
after(async () => { await browser?.close(); });

test('copiesOnSlide: a copy target\'s room as fractions of the slide, placed and scaled as the figure is', () => {
  const laidOut = {laidOut: [{type: 'box'}, {type: 'terminal'}]} as unknown as LaidOutDiagram;
  const got = copiesOnSlide(laidOut, b => b.type === 'terminal' ? [{text: 'acme init', slots: ['名前'], n: 2, rect: {x: 100, y: 40, w: 24, h: 20}}] : undefined, {x: 80, y: 60, k: 2}, {w: 1280, h: 720});
  assert.deepEqual(got, [{text: 'acme init', slots: ['名前'], n: 2, x: 0.2188, y: 0.1944, w: 0.0375, h: 0.0556}]);
});

test('renderDeck: each command of examples/terminal-deck.json has its copy button in the room right of its first line; slides.json carries them', async () => {
  installResolveHook();
  configureMeasure({measure: 'font', fonts: JA_FONTS});
  const got = loadDeck(path.join(ROOT, 'examples', 'terminal-deck.json'));
  assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
  if (!got.ok) return;
  const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  const copies = r.slides.map(s => s?.copies ?? []);
  assert.deepEqual(copies.map(c => c.map(x => [x.text, x.slots, x.n])), [
    [['winget install Acme.Cli', [], 1], ['acme --version', [], 2]],
    [['acme config set user.name "Taro Yamada"', ['自分の名前'], 3], ['acme login --host acme.example.com', [], 4]],
    [['acme deploy --env staging --tag v2.1.0 --message "first deploy of the training app" --wait --timeout 600 --retry 3', [], 1]],
  ]);
  for (const c of copies.flat()) assert.ok([c.x, c.y, c.w, c.h].every(v => v >= 0 && v <= 1) && c.x + c.w <= 1 && c.y + c.h <= 1, JSON.stringify(c));
  // the column's buttons stay in its column (left of the list), one under the other
  const [a, b] = copies[1] ?? [];
  assert.ok(a && b && a.x + a.w < 0.75 && b.y > a.y && Math.abs(a.x - b.x) < 1e-3, JSON.stringify(copies[1]));
  const json = JSON.parse(slidesJson('t', r.slides.filter(s => s !== null)));
  assert.deepEqual(json.slides[1].copies, copies[1]);
  assert.equal(json.slides[0].videos, undefined);
});

test('renderDeck warns of more than 30 commands on one slide (the page shows the first 30)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terminal-copy-'));
  try {
    const term = (n: number) => ({version: 1, title: 't', parts: [{type: 'terminal', shell: 'bash', lines: Array.from({length: n}, (_, i) => ({cmd: `acme step ${i}`}))}]});
    const f = path.join(dir, 'deck.json');
    fs.writeFileSync(f, JSON.stringify({slides: [{title: '多い', columns: [{figure: term(16)}, {figure: term(15)}]}]}));
    const got = loadDeck(f);
    assert.ok(got.ok, got.ok ? '' : got.errors.join('\n'));
    if (!got.ok) return;
    const r = await renderDeck(got.loaded, {measure: 'font', fonts: JA_FONTS});
    assert.equal(r.slides[0]?.copies?.length, 31);
    assert.ok(r.warnings.some(w => /31 commands to copy: a page shows the copy buttons of the first 30 only/.test(w)), r.warnings.join('\n'));
  } finally { fs.rmSync(dir, {recursive: true, force: true}); }
});

test('the page script: built with createElement and textContent, Enter and Space press a copy button, its touches and presses are its own', () => {
  const part = PRESENT_JS.slice(PRESENT_JS.indexOf('function showCopies'), PRESENT_JS.indexOf('// --- zoom'));
  assert.doesNotMatch(part, /innerHTML|insertAdjacentHTML|outerHTML/);
  assert.match(part, /navigator\.clipboard\.writeText\(c\.text\)/);
  assert.match(part, /document\.execCommand\('copy'\)/);
  assert.match(PRESENT_JS, /closest\('video,\.copy,\.copyta'\)/);
  assert.match(PRESENT_JS, /\(k === 'Enter' \|\| k === ' '\) && e\.target && e\.target\.closest && e\.target\.closest\('\.copy'\)\) return;/);
  assert.match(PRESENT_CSS, /\.copies \.copy\{[^}]*width:24px;height:24px/);
  assert.match(PRESENT_CSS, /@media \(pointer:coarse\)\{\.copies \.copy\{width:44px;height:44px/);
  assert.equal(MAX_SLIDE_COPIES, 30);
});

const CMD = 'acme config set user.name "Taro Yamada"';
/** A static viewer of one slide with `copies`, at `origin` (https: a secure context with a clipboard; http: none). */
async function viewer(origin: string, copies: unknown[]): Promise<{page: Page; errors: string[]}> {
  const context = await browser!.newContext({viewport: {width: 1280, height: 800}});
  if (origin.startsWith('https')) await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin});
  const page = await context.newPage(), errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const svg = fs.readFileSync(path.join(ROOT, 'examples/out/terminal.svg'), 'utf8');
  const files: Record<string, [string, string]> = {
    '/': ['text/html', viewerPage('題', {role: 'viewer', transport: 'static', events: '', slides: 'slides.json'}, {js: '/p.js', css: '/p.css'})],
    '/p.js': ['text/javascript', PRESENT_JS],
    '/p.css': ['text/css', PRESENT_CSS],
    '/slides.json': ['application/json', JSON.stringify({version: 1, title: '題', slides: [{url: 's/1.svg', title: '1', text: '', copies}]})],
    '/s/1.svg': ['image/svg+xml', svg],
  };
  await page.route(`${origin}/**`, route => {
    const f = files[new URL(route.request().url()).pathname];
    return f ? route.fulfill({contentType: f[0], body: f[1]}) : route.fulfill({status: 404, body: ''});
  });
  await page.goto(`${origin}/`);
  await page.waitForFunction(() => (document.getElementById('slide') as HTMLImageElement | null)?.complete && (document.getElementById('slide') as HTMLImageElement).naturalWidth > 0);
  return {page, errors};
}
const ONE = {text: CMD, slots: ['自分の名前'], n: 3, x: 0.6, y: 0.4, w: 0.02, h: 0.03};

test('a click copies the command exactly (no prompt, no mark, no line break) and says what to replace; the button keeps its size when zoomed', async t => {
  if (!browser) { t.skip(why); return; }
  const {page, errors} = await viewer('https://deck.test', [ONE, {...ONE, text: 'bad\u202etext'}, {...ONE, x: 2}, {...ONE, text: 'a\u00a0b'}, {...ONE, text: 'a\u3000b'}, {...ONE, x: 0.99, w: 0.02}]);
  const buttons = page.locator('#copies .copy');
  assert.equal(await buttons.count(), 1, 'a bidi control, a no-break or ideographic space, a place off the slide or past its edge: dropped');
  assert.equal(await buttons.first().getAttribute('aria-label'), 'コマンド ③ をコピー');
  assert.equal(await page.locator('#copyd0').textContent(), CMD);
  const before = await buttons.first().boundingBox();
  await buttons.first().click();
  await page.waitForFunction(() => document.getElementById('copylive')!.textContent !== '');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), CMD);
  assert.equal(await page.locator('#copylive').textContent(), 'コピーしました。置き換える所があります: 自分の名前');
  assert.equal(await page.locator('#copies .said').textContent(), '置き換える所があります: 自分の名前');
  assert.equal(await page.locator('#pos').textContent(), '1 / 1');
  // Enter on the focused button copies again and does not turn the slide
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.keyboard.press('Shift'); // from the keyboard now: the focus is visible
  await buttons.first().focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => navigator.clipboard.readText().then(t => t !== ''));
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), CMD);
  // zoomed: moved with the slide, its size kept
  await page.locator('body').press('+');
  const after = await buttons.first().boundingBox();
  assert.ok(before && after && Math.abs(after.width - before.width) < 0.5 && Math.abs(after.width - 24) < 0.5 && (Math.abs(after.x - before.x) > 1 || Math.abs(after.y - before.y) > 1), JSON.stringify([before, after]));
  assert.deepEqual(errors, []);
});

test('with no clipboard (http:// from another computer): the command selected in a box, Esc closes it', async t => {
  if (!browser) { t.skip(why); return; }
  const {page, errors} = await viewer('http://deck.test', [{...ONE, x: 0.95}]);
  assert.equal(await page.evaluate(() => window.isSecureContext), false);
  await page.locator('#copies .copy').first().click();
  const ta = page.locator('#copies .copyta');
  assert.equal(await ta.inputValue(), CMD);
  assert.equal(await page.evaluate(() => { const a = document.activeElement as HTMLTextAreaElement; return a.value.slice(a.selectionStart, a.selectionEnd); }), CMD);
  // the box stays inside the slide and the slide does not move (a focus scrolls a box that hides its overflow)
  const frame = await page.evaluate(() => { const z = document.getElementById('copies')!.parentElement!, r = z.getBoundingClientRect(), t = document.querySelector('.copyta')!.getBoundingClientRect(); return {scroll: [z.scrollLeft, z.scrollTop], inside: t.left >= r.left - 0.5 && t.right <= r.right + 0.5}; });
  assert.deepEqual(frame, {scroll: [0, 0], inside: true});
  await page.keyboard.press('Escape');
  assert.equal(await ta.count(), 0);
  assert.equal(await page.locator('#pos').textContent(), '1 / 1');
  assert.deepEqual(errors, []);
});

test('more than 30 copy buttons on a page: the first 30 are shown', async t => {
  if (!browser) { t.skip(why); return; }
  const {page} = await viewer('https://deck.test', Array.from({length: 31}, (_, i) => ({...ONE, n: undefined, y: i / 40})));
  assert.equal(await page.locator('#copies .copy').count(), 30);
  assert.equal(await page.locator('#copies .copy').first().getAttribute('aria-label'), 'コマンドをコピー');
});

test('after a click, Space turns the slide as before (the button takes Enter and Space only while it has the focus, which a click does not leave)', async t => {
  if (!browser) { t.skip(why); return; }
  const context = await browser.newContext({viewport: {width: 1280, height: 800}});
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: 'https://deck.test'});
  const page = await context.newPage();
  const svg = fs.readFileSync(path.join(ROOT, 'examples/out/terminal.svg'), 'utf8');
  const files: Record<string, [string, string]> = {
    '/': ['text/html', viewerPage('題', {role: 'viewer', transport: 'static', events: '', slides: 'slides.json'}, {js: '/p.js', css: '/p.css'})],
    '/p.js': ['text/javascript', PRESENT_JS], '/p.css': ['text/css', PRESENT_CSS],
    '/slides.json': ['application/json', JSON.stringify({version: 1, title: '題', slides: [{url: 's/1.svg', title: '1', text: '', copies: [ONE]}, {url: 's/1.svg', title: '2', text: ''}]})],
    '/s/1.svg': ['image/svg+xml', svg],
  };
  await page.route('https://deck.test/**', route => { const f = files[new URL(route.request().url()).pathname]; return f ? route.fulfill({contentType: f[0], body: f[1]}) : route.fulfill({status: 404, body: ''}); });
  await page.goto('https://deck.test/');
  await page.locator('#copies .copy').first().click();
  await page.keyboard.press(' ');
  await page.waitForFunction(() => document.getElementById('pos')!.textContent === '2 / 2');
});
