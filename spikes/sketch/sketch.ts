// node spikes/sketch/sketch.ts <outdir>: the requested `sketch` part tried on top of raw(): local coordinates, rect / circle / line / text, tone names only.
// Then each kind of mistake is put in by hand, to see which of them today's checks already find and which would need a new check.
import {mkdirSync, writeFileSync} from 'node:fs';
import {box, diagram, raw} from '../../lib/dsl.ts';
import {judge} from './lib.ts';

const out = process.argv[2] ?? 'out';
mkdirSync(out, {recursive: true});
type Tone = 'text' | 'muted' | 'accent' | 'danger' | 'accent-soft' | 'bg' | 'border';
type Shape = {rect: [number, number, number, number]; fill?: Tone; stroke?: Tone} | {circle: [number, number, number]; fill?: Tone; stroke?: Tone}
  | {line: [number, number][]; tone?: Tone; dashed?: boolean} | {text: string; at: [number, number]; anchor?: 'start' | 'middle' | 'end'; size?: number; tone?: Tone};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** w × h are the local size; the frame is centred in the column. Nothing is scaled, so the text keeps its size. */
const sketch = (w: number, h: number, shapes: Shape[]) => raw({h, draw: ctx => {
  const x0 = Math.round(ctx.x + (ctx.w - w) / 2), y0 = ctx.y, c = ctx.color as (t: string) => string;
  return shapes.map(s => {
    if ('rect' in s) { const [x, y, rw, rh] = s.rect; return `<rect x="${x0 + x}" y="${y0 + y}" width="${rw}" height="${rh}" rx="4" fill="${c(s.fill ?? 'bg')}" stroke="${c(s.stroke ?? 'text')}" stroke-width="1.5"/>`; }
    if ('circle' in s) { const [x, y, r] = s.circle; return `<circle cx="${x0 + x}" cy="${y0 + y}" r="${r}" fill="${c(s.fill ?? 'bg')}" stroke="${c(s.stroke ?? 'text')}" stroke-width="1.5"/>`; }
    if ('line' in s) return `<path d="M${s.line.map(([x, y]) => `${x0 + x},${y0 + y}`).join('L')}" fill="none" stroke="${c(s.tone ?? 'muted')}" stroke-width="1.5"${s.dashed ? ' stroke-dasharray="4 4"' : ''}/>`;
    return `<text x="${x0 + s.at[0]}" y="${y0 + s.at[1]}" text-anchor="${s.anchor ?? 'start'}" font-size="${s.size ?? 14}" fill="${c(s.tone ?? 'text')}">${esc(s.text)}</text>`;
  }).join('');
}});
// "wait at the door until the room is ready": two guide lines over two lanes, and the same two things drawn before and after. No spec part draws this picture.
const good: Shape[] = [
  {line: [[90, 24], [90, 130]], dashed: true}, {line: [[260, 24], [260, 130]], dashed: true},
  {text: '開場', at: [90, 16], anchor: 'middle'}, {text: '準備が終わる', at: [260, 16], anchor: 'middle'},
  {text: '部屋', at: [0, 56]}, {rect: [90, 36, 170, 30], fill: 'accent-soft', stroke: 'accent'}, {text: '準備する', at: [175, 56], anchor: 'middle'},
  {text: '来客', at: [0, 104]}, {rect: [120, 84, 30, 30]}, {text: '1', at: [135, 104], anchor: 'middle'}, {rect: [170, 84, 30, 30]}, {text: '2', at: [185, 104], anchor: 'middle'},
  {rect: [280, 84, 30, 30], stroke: 'accent'}, {text: '1', at: [295, 104], anchor: 'middle'}, {rect: [320, 84, 30, 30], stroke: 'accent'}, {text: '2', at: [335, 104], anchor: 'middle'},
];
const cases: [string, Shape[]][] = [
  ['good', good],
  ['text wider than its rect', good.map(s => 'text' in s && s.text === '準備する' ? {...s, text: '会場の準備をして机を並べて待つ'} : s)],
  ['two texts on each other', [...good, {text: '待つ', at: [94, 18]}]],
  ['a line through a text', [...good, {line: [[100, 51], [250, 51]], tone: 'text'}]],
  ['pale text (border on bg)', [...good, {text: '薄い', at: [0, 140], tone: 'border'}]],
  ['text outside the local frame, inside the figure', [...good, {text: '枠の外の文字', at: [120, 170]}]],
  ['shape outside the local frame, on the next band', [...good, {rect: [150, 140, 60, 60], stroke: 'danger'}]],
  ['two rects partly on each other', [...good, {rect: [135, 90, 50, 30], stroke: 'danger'}]],
  ['text outside the figure', [...good, {text: '図の外まで長く続いていく文字', at: [340, 60]}]],
  ['text smaller than the floor (9px)', [...good, {text: '小さい文字', at: [0, 140], size: 9}]],
];
const html: string[] = [];
for (const [name, shapes] of cases) {
  const r = await judge(diagram({title: name, theme: 'blue', width: 440}).add(sketch(360, 146, shapes), box({id: 'after', title: '次の帯'})) as never);
  console.log(`${name}: ${r.errors.length ? 'ERROR' : r.warnings.length ? 'WARNING' : 'nothing found'}`, r.errors.map(e => e.slice(0, 200)), r.warnings.join(' '));
  html.push(`<div>${name}<br>${r.svg}</div>`);
}
writeFileSync(`${out}/sketch.html`, `<meta charset="utf-8"><style>body{font:13px sans-serif;display:grid;grid-template-columns:repeat(4,440px);gap:10px}svg{width:430px;height:auto;border:1px solid #ddd}</style>${html.join('')}`);
process.exit(0);
