// node spikes/brand-palette/edge-cases.ts: tokens of one side that share a hex (the light -> dark map needs them distinct), and dark page colours.
import {generate} from './generate.ts';
let n = 0, shared = 0; const ex: string[] = [], failed: string[] = [];
for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) {
  const main = `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`; n++;
  try {
    const p = generate(main);
    for (const side of ['light', 'dark'] as const) if (new Set(Object.values(p[side])).size < 8) { shared++; if (ex.length < 5) ex.push(`${main} ${side} ${JSON.stringify(p[side])}`); }
  } catch (e) { failed.push(`${main}: ${(e as Error).message}`); }
}
console.log({n, shared, failed: failed.length}); console.log(ex.join('\n')); console.log(failed.slice(0, 3).join('\n'));
for (const base of ['#faf6ee', '#e5e7eb', '#d1d5db', '#9ca3af', '#4b5563', '#111111']) { try { const p = generate('#0f766e', base); console.log(base, 'ok', p.light.accent, p.light.muted, p.light.danger); } catch (e) { console.log(base, 'FAILED', (e as Error).message); } }
