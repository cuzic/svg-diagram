#!/usr/bin/env node
// ADR 0122 S1 spike: figures → a deck of Claude's Slides type (the files its artifact holds), one slide per figure.
//
//   node spike/slides/run.ts --out <dir> [--title <deck title>] [--created-at <ISO>] <source.ts>...
//
// Writes <dir>/project/deck.json, project/deck.css, project/slides/sNN.html and prints what it could not map (spike/slides/README.md).
import fs from 'node:fs';
import path from 'node:path';

import {loadConfig} from '../../lib/config.ts';
import {loadDiagram} from '../../lib/load-source.ts';
import {renderDiagram} from '../../lib/dsl/render.ts';
import {closeMeasurer} from '../../lib/measure.ts';
import {planMarked, readSlide, type Part, type Stats} from './slides.ts';
import {writeSection} from './write.ts';

const {register} = await import('node:module');
register(new URL('../../lib/resolve-hook.ts', import.meta.url));

const argv = process.argv.slice(2);
const opt = (name: string): string | undefined => { const i = argv.indexOf(name); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const out = opt('--out'), deckTitle = opt('--title'), createdAt = opt('--created-at');
const sources = argv;
if (!out || !sources.length) { console.error('usage: node spike/slides/run.ts --out <dir> [--title <t>] [--created-at <ISO>] <source.ts>...'); process.exit(2); }

const stats: Stats = {};
const order: string[] = [];
const report: string[] = [];
const dir = path.resolve(out, 'project', 'slides');
fs.mkdirSync(dir, {recursive: true});
let firstTitle = '';
try {
  for (const [i, source] of sources.entries()) {
    const abs = path.resolve(source), id = `s${String(i + 1).padStart(2, '0')}`;
    const r = await renderDiagram(await loadDiagram(abs, loadConfig(path.dirname(abs))), {name: path.basename(abs, '.ts') + '.svg', budget: 'cacheOnly'});
    const plan = planMarked(r.laidOut);
    const {parts, bg} = readSlide(plan.xml, plan.pictures, stats);
    markAnnotations(parts, r.laidOut.connects.map(c => !!(c as {annot?: unknown}).annot));
    const W = plan.cx / 9525, H = plan.cy / 9525, k = Math.min(1664 / W, 824 / H);
    const w = writeSection(id, parts, bg, {k, ox: 128 + (1664 - W * k) / 2, oy: 128 + (824 - H * k) / 2}, stats);
    fs.writeFileSync(path.join(dir, `${id}.html`), w.html);
    order.push(id);
    firstTitle ||= plan.title ?? '';
    const kb = Buffer.byteLength(w.html) / 1024;
    report.push(`${id} ${path.basename(abs, '.ts')}: ×${k.toFixed(2)}, ${Math.round(kb)} KB` + (w.smallRuns ? ` — ⚠ 24px 未満の字が ${w.smallRuns} 件(最小 ${w.minPx.toFixed(1)}px)` : '') + (kb > 500 ? ' — ✗ 500KB を超える' : ''));
  }
} finally { await closeMeasurer(); }

const deck = {v: 5, createdOnFiles: {v: 1, at: createdAt ?? new Date().toISOString().replace(/\.\d+Z$/, 'Z')}, lists: 'css', format: {v: 1, shared: ['project/deck.css']},
  title: deckTitle ?? (firstTitle || 'Figures'), order, cover: order[0], sections: {s1: {description: '図', start: order[0]}},
  faces: {'biz-udpgothic': {family: 'BIZ UDPGothic', href: 'https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700&display=swap'}}, designSystems: []};
fs.writeFileSync(path.resolve(out, 'project', 'deck.json'), JSON.stringify(deck, null, 2) + '\n');
fs.writeFileSync(path.resolve(out, 'project', 'deck.css'), "section { padding: 128px; background: #ffffff; font-family: 'BIZ UDPGothic', sans-serif; color: #22201b; }\nsection p { margin: 0; }\n");
console.log(report.join('\n'));
console.log('\n' + Object.entries(stats).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, v]) => `${String(v).padStart(6)}  ${k}`).join('\n'));

/** The lines after the last band are the diagram's connects, one each in ld.connects order (ADR 0122 D1): mark the annotations. */
function markAnnotations(parts: Part[], annot: boolean[]): void {
  let i = 0;
  for (const p of parts) {
    if (p.band !== 'connects') continue;
    const isLine = p.kind === 'line' || (p.kind === 'shape' && p.geo?.k === 'path' && p.geo.open && !p.paint?.fill);
    if (!isLine) continue;
    if (annot[i]) p.annot = true;
    i++;
  }
  if (i !== annot.length) stats['connects lines ≠ ld.connects'] = (stats['connects lines ≠ ld.connects'] ?? 0) + 1;
}
