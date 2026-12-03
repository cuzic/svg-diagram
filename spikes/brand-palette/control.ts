// node spikes/brand-palette/control.ts: (1) the built-in dark combo's own finding, (2) the checks do see a custom set: an unreadable accent is reported.
import {partCatalog, specToDiagram} from '../../lib/spec.ts';
import {renderInBrowser} from '../../lib/web.ts';
import {lintGeometry} from '../../lib/svg-lint.ts';
import {realEngine} from '../../test/helpers/text-engine.ts';
import {generate} from './generate.ts';
const engine = realEngine();
const parts = (partCatalog as unknown as () => {type: string; example: Record<string, unknown>}[])();
async function said(type: string, look: unknown) {
  const d = specToDiagram({version: 1, title: type, parts: [parts.find(p => p.type === type)?.example]}); (d as unknown as {appearance: unknown}).appearance = look;
  const r = await renderInBrowser(d, {measure: engine.measure});
  return {verdict: [...r.verdict.problems, ...r.verdict.warnings], contrast: lintGeometry(r.svg, engine.textBox)?.contrast ?? []};
}
console.log('combo, built-in dark', JSON.stringify(await said('combo', 'dark')));
const good = generate('#5eead4').light;
let hit = 0;
for (const p of parts) { const r = await said(p.type, {dark: {...good, accent: '#5eead4', soft: '#e0fff8'}}); if (r.verdict.length || r.contrast.length) hit++; }
console.log(`raw #5eead4 as accent on white: ${hit} of ${parts.length} parts have findings`);
hit = 0;
for (const p of parts) { const r = await said(p.type, {dark: good}); if (r.verdict.length || r.contrast.length) hit++; }
console.log(`adjusted ${good.accent}: ${hit} of ${parts.length}`);
process.exit(0);
