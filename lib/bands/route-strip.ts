import {band} from '../band-def.ts';
import type {BandDef, DiagramFindings, WithBandDef} from '../band-def.ts';
import {formatDuration, parseClock} from '../clock.ts';
import {oneLine} from '../diagram-description.ts';
import {routeStrip as build} from '../dsl/route-strip.ts';
import {renderRouteStrip} from '../emit-route-strip.ts';
import {at} from '../finding-rules.ts';
import {must} from '../must.ts';
import {layoutRouteStrip, routeStripTexts} from '../route-strip.ts';
import {routeStripRules} from '../route-strip-rules.ts';
import type {LaidOutRouteStrip, RouteStripBand, RouteStripInput, RouteStripOpts} from '../types/route-strip.ts';
import type {Finding} from '../types/verdicts.ts';

/** What the layout noticed (D8). A routeStrip is always a placed band at the top level, wherever it was written (row() and areas() wrap it in a group). */
const routeStripFindings: DiagramFindings = d => {
  const out: Finding[] = [];
  for (const b of d.laidOut) if (b.type === 'routeStrip') for (const n of b.notes) out.push({...at(b), rule: n.rule, severity: n.severity, message: n.message});
  return out;
};

/** One sentence per strip: '8:30 駅前 → 車 2時間20分 → 10:50 展望台(40分) → …' (D9). */
function describeStrip(strip: RouteStripInput, lang: 'ja' | 'en'): string {
  const m = (t: string) => must(parseClock(t));
  const parts: string[] = [];
  strip.stops.forEach((s, j) => {
    const stay = s.until === undefined ? '' : lang === 'en' ? ` (${formatDuration(m(s.until) - m(s.at), lang)})` : `(${formatDuration(m(s.until) - m(s.at), lang)})`;
    parts.push(`${s.at} ${oneLine(s.label)}${stay}`);
    const next = strip.stops[j + 1];
    if (next) {
      const leg = [s.leg ?? strip.leg, formatDuration(m(next.at) - m(s.until ?? s.at), lang)].filter(Boolean).join(' ');
      if (leg) parts.push(leg);
    }
  });
  return `${strip.title ? `${oneLine(strip.title)}: ` : ''}${parts.join(' → ')}`;
}

const definition = {
  type: 'routeStrip',
  textSizes: laid => laid.texts.map(t => t.size),
  measure(data, {atoms, roles}) {
    for (const [text, size, weight, font] of routeStripTexts(data, roles)) atoms(text, size, weight, font);
  },
  layout(data, env) {
    const {laid, h, texts} = layoutRouteStrip(data, env);
    return {laid, h, texts};
  },
  emit: (laid, {theme}) => renderRouteStrip(laid, theme),
  describe: data => ['structure', data.strips.map(s => describeStrip(s, data.lang ?? 'ja')).join(data.lang === 'en' ? '. ' : '。')],
  rules: routeStripRules,
  verify: {
    // the text blocks as line boxes (D8): the overlap and bounds checks are core's
    rects: laid => laid.boxes.map(r => ({id: null, label: r.label, x: r.x, y: r.y, w: r.w, h: r.h})),
    tones: data => [...new Set(data.strips.flatMap(s => s.stops.flatMap(x => x.until === undefined ? [] : [x.tone ?? 'accent'])))],
    layoutTones: laid => laid.tones,
    diagramFindings: routeStripFindings,
  },
} satisfies BandDef<RouteStripBand, LaidOutRouteStrip>;

/** Builds a route strip band for renderBands(). */
export function routeStrip<const Id extends string = never>(strips: readonly RouteStripInput[], opts?: RouteStripOpts & {id?: Id}): WithBandDef<ReturnType<typeof build<Id>>, LaidOutRouteStrip> {
  const data = build<Id>(strips, opts);
  return band<typeof data, LaidOutRouteStrip>(definition, data);
}

/** @internal Definition used by the full renderer. */
export const routeStripDefinition: BandDef<RouteStripBand, LaidOutRouteStrip> = definition;
