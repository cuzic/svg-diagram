// node spikes/image-annotation/run.ts [outdir]: image() with numbers, frames and leader lines on an invented screenshot, what the checks say
// about correct figures and about mistakes put in one at a time, and the size of the result. No files are read and nothing is fetched.
import {mkdirSync, writeFileSync} from 'node:fs';
import {crc32, deflateSync} from 'node:zlib';
import {box, connect, diagram, group, image, row} from '../../lib/dsl.ts';
import {checkSlideSvg} from '../../lib/present/svg-allow.ts';
import {lintGeometry} from '../../lib/svg-lint.ts';
import {renderInBrowser} from '../../lib/web.ts';
import {realEngine} from '../../test/helpers/text-engine.ts';

type Rgb = [number, number, number];
/** An invented settings window: a title bar, a menu, three rows with a switch, a red button. */
function png(w: number, h: number, noise = false): string {
  const at = (x: number, y: number): Rgb => {
    const fx = x / w, fy = y / h;
    if (noise) return [(x * 73 + y * 151 + x * y * 7) & 255, (x * 199 + y * 31 + x * y * 13) & 255, (x * 17 + y * 97 + x * y * 29) & 255];
    if (fy < 0.1) return [40, 60, 90];
    if (fx < 0.22) return [226, 230, 236];
    for (const r of [0.2, 0.4, 0.6]) if (fy > r && fy < r + 0.1) return fx > 0.82 && fx < 0.93 ? [29, 95, 168] : fx > 0.27 && fx < 0.6 ? [150, 150, 150] : [250, 250, 250];
    if (fy > 0.82 && fy < 0.93 && fx > 0.7 && fx < 0.93) return [185, 28, 28];
    return [250, 250, 250];
  };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(at(x, y), y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Buffer) => { const b = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(b)); return Buffer.concat([len, b, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]).toString('base64')}`;
}
const out = process.argv[2], engine = realEngine(), shot = png(640, 400);
if (out) mkdirSync(out, {recursive: true});
type D = Parameters<typeof renderInBrowser>[0];
const D0 = (parts: unknown[], opts: object = {}): D => (diagram({theme: 'blue', title: '設定画面の見方', ...opts}) as unknown as {add(...p: unknown[]): D}).add(...parts);
const pic = (o: object) => image(shot, {id: 'shot', alt: '設定画面。左にメニュー、右に 3 つのスイッチ', width: 560, ...o} as never);
const M = {row1: [0.25, 0.18, 0.7, 0.14], row2: [0.25, 0.38, 0.7, 0.14], save: [0.68, 0.8, 0.27, 0.15]} as const;
const note = (id: string, title: string) => box({id, title});
async function run(name: string, make: () => D): Promise<void> {
  try {
    const r = await renderInBrowser(make(), {measure: engine.measure});
    const lint = lintGeometry(r.svg, engine.textBox), allow = checkSlideSvg(r.svg);
    const said = (xs: readonly unknown[]) => xs.map(x => (typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 170));
    console.log(`\n## ${name}\n  problems ${JSON.stringify(said(r.verdict.problems))}\n  warnings ${JSON.stringify(said(r.verdict.warnings))}\n  lint ${JSON.stringify(lint)?.slice(0, 260)}\n  svg ${Math.round(r.svg.length / 1024)} KB, slide allowlist ${allow.ok ? 'ok' : JSON.stringify(allow.problems.slice(0, 1))}`);
    if (out) writeFileSync(`${out}/${name.replace(/\W+/g, '-')}.svg`, r.svg);
  } catch (e) { console.log(`\n## ${name}\n  THROW ${(e as Error).message.slice(0, 220)}`); }
}
const numbered = [{id: 'm1', rect: M.row1, label: '1'}, {id: 'm2', rect: M.row2, label: '2'}, {id: 'm3', rect: M.save, label: '3', tone: 'danger'}];
const notes = row([note('n1', '1 自動起動'), note('n2', '2 通知'), note('n3', '3 保存')]);
await run('ok-01 numbers and frames', () => D0([pic({marks: numbered}), notes]));
await run('ok-02 one leader line from the bottom mark', () => D0([pic({marks: numbered}), notes, connect('m3:bottom', 'n3:top')]));
await run('ok-03 auto', () => D0([pic({marks: numbered}), notes], {appearance: 'auto'}));
await run('lines-04 three leader lines down', () => D0([pic({marks: numbered}), notes, connect('m1:bottom', 'n1:top'), connect('m2:bottom', 'n2:top'), connect('m3:bottom', 'n3:top')]));
await run('lines-05 picture beside notes in a row', () => D0([row([pic({marks: numbered, width: 400}) as never, note('n1', '1 自動起動')]), connect('m1:right', 'n1:left')]));
const side = (w: number, body?: string) => [row([pic({marks: numbered, width: w}) as never, group([box({id: 'n1', title: '1 自動起動', body}), box({id: 'n2', title: '2 通知', body}), box({id: 'n3', title: '3 保存', body})], {id: 'notes'}) as never]), connect('m1:right', 'n1:left'), connect('m2:right', 'n2:left'), connect('m3:right', 'n3:left')];
await run('side-14 three notes at the right, three lines', () => D0(side(440)));
await run('side-15 the same with bodies', () => D0(side(440, '起動したときの動作を選ぶ。既定ではオフになっている')));
await run('side-16 the same at width 440', () => D0(side(440), {width: 440}));
await run('bad-06 plate overlaps plate', () => D0([pic({labels: [{text: '自動起動', at: [0.3, 0.2]}, {text: '通知を出す', at: [0.35, 0.22]}]})]));
await run('bad-07 plate wider than the picture', () => D0([pic({width: 200, labels: [{text: 'とても長い説明をここに書いてしまった例です', at: [0.1, 0.2]}]})]));
await run('bad-08 mark outside the picture', () => D0([pic({marks: [{rect: [0.8, 0.2, 0.4, 0.1]}]})]));
await run('bad-09 two marks overlap', () => D0([pic({marks: [{rect: [0.25, 0.18, 0.5, 0.3]}, {rect: [0.4, 0.3, 0.5, 0.3]}]})]));
await run('bad-10 plate covers another mark', () => D0([pic({marks: [{id: 'm3', rect: M.save}], labels: [{text: 'ここを押して保存', at: [0.7, 0.87], tone: 'solid'}]})]));
await run('bad-11 red frame on the red button', () => D0([pic({marks: [{rect: [0.7, 0.82, 0.23, 0.11], tone: 'danger'}]})]));
await run('bad-12 mark of 3px', () => D0([pic({marks: [{rect: [0.5, 0.5, 0.005, 0.008]}]})]));
await run('bad-13 low contrast tone', () => D0([pic({labels: [{text: '薄い', at: [0.3, 0.2], tone: 'accent'}]})], {tones: {accent: {fill: '#ffffff', text: '#eeeeee'}}}));
await run('bad-14 alt missing', () => D0([pic({alt: undefined})]));
for (const [w, h, noise] of [[640, 400, false], [1280, 800, false], [640, 400, true]] as const) {
  const src = png(w, h, noise);
  await run(`size ${w}x${h}${noise ? ' noise' : ''}: data URI ${Math.round(src.length / 1024)} KB`, () => D0([image(src, {alt: '画面', width: 560})]));
}
for (const src of ['data:image/svg+xml;base64,PHN2Zy8+', 'https://example.invalid/a.png', '/etc/hostname', 'data:image/png;base64,AAAA']) await run(`src ${src}`, () => D0([image(src, {alt: 'x'})]));
process.exit(0);
