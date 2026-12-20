// ADR 0118: in every golden (examples/out, rebuilt with CI's fonts and compared byte for byte by `pnpm golden`), the label of a badge, a
// pill and a one-line stamp has the middle of its ink (INK_MID above its baseline) on the middle of its shape, within the quarter-pixel
// rounding. The labels left out on purpose (ADR 0118 D7: the core-driver badge, a chat's input, wireframe buttons) are not pills or
// are not centred text, so they do not match the shapes looked at here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {INK_MID} from '../lib/badge.ts';
import {approvalParts} from '../lib/approval.ts';

const DIR = path.join(import.meta.dirname, '..', 'examples', 'out');
const num = (s: string, a: string): number => Number(new RegExp(`\\b${a}="([-\\d.]+)"`).exec(s)?.[1]);

/** Each shape that holds one centred label, with that label: the shape's vertical middle, the label's baseline and size. */
function labelled(svg: string): {what: string; mid: number; base: number; size: number}[] {
  const els = [...svg.matchAll(/<(rect|circle|text)\b[^>]*>/g)].map(m => ({tag: m[1] as string, s: m[0], i: m.index}));
  const out: {what: string; mid: number; base: number; size: number}[] = [];
  els.forEach((e, k) => {
    const next = els[k + 1], after = els[k + 2];
    if (next?.tag !== 'text') return;
    if (!/text-anchor="middle"/.test(next.s)) return;
    if (after?.tag === 'text' && num(after.s, 'y') > num(next.s, 'y') && num(after.s, 'y') - num(next.s, 'y') < 30 && num(after.s, 'x') === num(next.s, 'x')) return; // two lines
    const inBadge = /data-badge="">\s*$/.test(svg.slice(Math.max(0, e.i - 40), e.i));
    let mid: number, what: string;
    if (e.tag === 'circle') { if (!inBadge) return; mid = num(e.s, 'cy'); what = 'badge'; }
    else if (e.tag === 'rect') {
      const h = num(e.s, 'height'), rx = num(e.s, 'rx'), y = num(e.s, 'y');
      const pill = Math.abs(rx - h / 2) < 1e-9 && h <= 50, stamp = rx === 4 && h === 24 && /stroke-width="1"/.test(e.s);
      if (!inBadge && !pill && !stamp) return;
      mid = y + h / 2; what = inBadge ? 'badge' : pill ? 'pill' : 'stamp';
    } else return;
    const base = num(next.s, 'y');
    if (base < mid - 30 || base > mid + 30) return;
    out.push({what, mid, base, size: num(next.s, 'font-size')});
  });
  return out;
}

test('every badge, pill and stamp label in the goldens is centred on its shape by its ink, within an eighth of a pixel', () => {
  let n = 0;
  const off: string[] = [];
  for (const f of fs.readdirSync(DIR).filter(f => f.endsWith('.svg'))) {
    for (const l of labelled(fs.readFileSync(path.join(DIR, f), 'utf8'))) {
      n++;
      const d = l.base - l.size * INK_MID - l.mid;
      if (Math.abs(d) > 0.125 + 1e-9) off.push(`${f}: ${l.what} ${d.toFixed(2)}px`);
    }
  }
  assert.ok(n > 100, `found ${n} labels`);
  assert.deepEqual(off, []);
});

test('an approval chip\'s label is centred on the chip by its ink (it is set after the icon, not centred across)', () => {
  for (const [y, h, size] of [[10, 24, 14], [33.3, 32, 14], [0, 30, 15]] as const) {
    const t = approvalParts({x: 0, y, w: 80, h, size, label: '承認', icon: 'gate', glyph: undefined as never, tone: 'plain'}).text;
    assert.ok(Math.abs(t.y - size * INK_MID - (y + h / 2)) <= 0.125 + 1e-9, `${y} ${h} ${size}: ${t.y}`);
  }
});
