import { at } from './finding-rules.js';
/** A wrapped run reads as vertical text when it has at least this many lines and fewer than this many characters per line on average. */
export const NARROW_WRAP_MIN_LINES = 3;
export const NARROW_WRAP_MAX_AVG = 4;
/** text-narrow-wrap: a box whose text the layout wrapped into 3 or more lines of under 4 characters each on average (a column too narrow for it). One finding per box. */
export function narrowWrapFindings(d) {
    const out = [];
    const seen = new WeakSet();
    const walk = (list) => {
        for (const o of list ?? []) {
            if (typeof o !== 'object' || o === null || seen.has(o))
                continue;
            seen.add(o);
            const b = o;
            for (const run of b.wrappedRuns ?? []) {
                // each authored paragraph (split at \n) is judged on its own: its lines are the wrapped lines that hold its characters
                const solid = (t) => [...t].filter(c => !/\s/.test(c)).length;
                let k = 0, hit;
                for (const para of run.text.split('\n')) {
                    const from = k;
                    for (let have = 0, want = solid(para); k < run.lines.length && have < want; k++)
                        have += solid(run.lines[k] ?? '');
                    const n = k - from, avg = run.lines.slice(from, k).reduce((c, l) => c + [...l].length, 0) / (n || 1);
                    if (n >= NARROW_WRAP_MIN_LINES && avg < NARROW_WRAP_MAX_AVG) {
                        hit = { avg, n };
                        break;
                    }
                }
                if (!hit)
                    continue;
                const name = b.id ?? b.title ?? '';
                out.push({ ...at(b), rule: 'text-narrow-wrap', severity: 'warn', message: `「${name}」の文字が 1 行平均 ${hit.avg.toFixed(1)} 字、${hit.n} 行に折れている。縦書きのように読める。列・箱を広げる（cols・span・flex・width）か、文言を短くする` });
                break;
            }
            walk(b.children);
        }
    };
    walk(d.laidOut);
    return out;
}
