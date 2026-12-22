// ADR 0124 D5: `serve` hands a slide's video to the page at /m/<name> (the content's hash): 200, Range (206), ETag (304), unknown names
// 404, and a video replaced alone gets a new name in the next deck message while the old one answers 404.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {JA_FONTS} from './helpers/text-engine.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-video-serve-'));
fs.mkdirSync(path.join(proj, 'media'));
fs.copyFileSync(path.join(ROOT, 'examples/media/demo.mp4'), path.join(proj, 'media/v.mp4'));
fs.writeFileSync(path.join(proj, '.svg-diagram.json'), JSON.stringify({measure: 'font', fonts: JA_FONTS}));
const deckFile = path.join(proj, 'deck.json');
fs.writeFileSync(deckFile, JSON.stringify({slides: [{title: '動画', figure: {video: 'media/v.mp4'}}]}));

const freePort = () => new Promise<number>(resolve => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => resolve(p)); }); });
const port = await freePort(), B = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [path.join(ROOT, 'serve-diagram.ts'), deckFile, '--port', String(port)], {cwd: proj, env: {...process.env, XDG_CONFIG_HOME: path.join(proj, 'config')}, stdio: ['ignore', 'pipe', 'pipe']});
let out = '';
child.stdout.on('data', (b: Buffer) => { out += b; });
child.stderr.on('data', (b: Buffer) => { out += b; });
test.after(() => { child.kill(); fs.rmSync(proj, {recursive: true, force: true}); });
await new Promise<void>((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`serve did not start:\n${out}`)), 60_000);
  const check = setInterval(() => { if (out.includes('watching')) { clearTimeout(t); clearInterval(check); resolve(); } }, 50);
});

/** The video URLs of the deck messages on the event stream, as they come. */
const srcs: string[] = [];
const ac = new AbortController();
test.after(() => ac.abort());
const res = await fetch(`${B}/api/events`, {headers: {'sec-fetch-site': 'same-origin'}, signal: ac.signal});
void (async () => {
  let buf = '';
  try {
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      buf += Buffer.from(chunk).toString();
      for (const m of buf.matchAll(/^data: (\{"type":"deck".*)$/gm)) srcs.push(JSON.parse(m[1] as string).slides[0]?.videos?.[0]?.src ?? '');
      buf = buf.slice(buf.lastIndexOf('\n\n') + 2);
    }
  } catch { /* aborted */ }
})();
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 600 && !ok(); i++) await new Promise(r => setTimeout(r, 50)); assert.ok(ok(), what); };

test('/m/<name>: the whole file, a range, a 304 for the same ETag, 404 for a name it does not hand out', async () => {
  await until(() => srcs.length > 0, 'a deck message');
  const src = srcs[0] as string, bytes = fs.readFileSync(path.join(proj, 'media/v.mp4'));
  assert.match(src, /^\/m\/[0-9a-f]{16}\.mp4$/);
  const whole = await fetch(B + src);
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('content-type'), 'video/mp4');
  assert.equal(whole.headers.get('accept-ranges'), 'bytes');
  assert.deepEqual(Buffer.from(await whole.arrayBuffer()), bytes);
  const part = await fetch(B + src, {headers: {range: 'bytes=4-11'}});
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 4-11/${bytes.length}`);
  assert.equal(Buffer.from(await part.arrayBuffer()).toString('latin1', 0, 4), 'ftyp');
  assert.equal((await fetch(B + src, {headers: {range: `bytes=${bytes.length}-`}})).status, 416);
  assert.equal((await fetch(B + src, {headers: {'if-none-match': whole.headers.get('etag') ?? ''}})).status, 304);
  assert.equal((await fetch(`${B}/m/0000000000000000.mp4`)).status, 404);
});

test('a video replaced alone: the next deck message names the new content, the old name is gone', async () => {
  await until(() => srcs.length > 0, 'a deck message');
  const before = srcs[srcs.length - 1] as string;
  fs.appendFileSync(path.join(proj, 'media/v.mp4'), Buffer.from([0]));
  await until(() => srcs.some(s => s !== before), `a new name after the save:\n${out}`);
  assert.equal((await fetch(B + before)).status, 404);
  assert.equal((await fetch(B + (srcs[srcs.length - 1] as string))).status, 200);
});
