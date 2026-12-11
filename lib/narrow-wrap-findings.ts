import {at} from './finding-rules.ts';
import type {LaidOutDiagram} from './types/index.ts';
import type {Finding} from './types/verdicts.ts';

/** A wrapped run reads as vertical text when it has at least this many lines and fewer than this many characters per line on average. */
export const NARROW_WRAP_MIN_LINES = 3;
export const NARROW_WRAP_MAX_AVG = 4;

/** Where a wrapped run reads as vertical text: the first of its authored paragraphs (split at \n, each judged on its own: its lines are the
 *  wrapped lines that hold its characters) with NARROW_WRAP_MIN_LINES or more lines of under NARROW_WRAP_MAX_AVG characters on average. */
export function narrowRun(run: {text: string; lines: readonly string[]}): {avg: number; n: number} | undefined {
  const solid = (t: string): number => [...t].filter(c => !/\s/.test(c)).length;
  let k = 0;
  for (const para of run.text.split('\n')) {
    const from = k;
    for (let have = 0, want = solid(para); k < run.lines.length && have < want; k++) have += solid(run.lines[k] ?? '');
    const n = k - from, avg = run.lines.slice(from, k).reduce((c, l) => c + [...l].length, 0) / (n || 1);
    if (n >= NARROW_WRAP_MIN_LINES && avg < NARROW_WRAP_MAX_AVG) return {avg, n};
  }
  return undefined;
}

/** text-narrow-wrap: a box whose text the layout wrapped into 3 or more lines of under 4 characters each on average (a column too narrow for it). One finding per box. Also steps-icon-dropped (ADR 0112): a steps() box whose icon the layout left out. */
export function narrowWrapFindings(d: Partial<Pick<LaidOutDiagram, 'laidOut'>>): Finding[] {
  const out: Finding[] = [];
  const seen = new WeakSet<object>();
  const walk = (list: readonly unknown[] | undefined): void => {
    for (const o of list ?? []) {
      if (typeof o !== 'object' || o === null || seen.has(o)) continue;
      seen.add(o);
      const b = o as {wrappedRuns?: readonly {text: string; lines: readonly string[]}[]; children?: unknown[]; id?: string; title?: string; iconDropped?: string};
      // a steps() box too narrow to hold its icon even above the title (ADR 0112): the layout left the icon out
      if (b.iconDropped !== undefined) out.push({...at(b as object), rule: 'steps-icon-dropped', severity: 'warn', message: `「${b.id ?? b.title ?? ''}」の箱は、中の幅がアイコン(32px)より狭いので、アイコン ${b.iconDropped} を描かなかった。項目を減らすか、図を広げる（width）`});
      for (const run of b.wrappedRuns ?? []) {
        const hit = narrowRun(run);
        if (!hit) continue;
        const name = b.id ?? b.title ?? '';
        out.push({...at(b as object), rule: 'text-narrow-wrap', severity: 'warn', message: `「${name}」の文字が 1 行平均 ${hit.avg.toFixed(1)} 字、${hit.n} 行に折れている。縦書きのように読める。列・箱を広げる（cols・span・flex・width）か、文言を短くする`});
        break;
      }
      walk(b.children);
    }
  };
  walk(d.laidOut);
  return out;
}
