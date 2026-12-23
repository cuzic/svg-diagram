import {band} from '../band-def.ts';
import type {BandDef, VerifyCtx, WithBandDef} from '../band-def.ts';
import {oneLine} from '../diagram-description.ts';
import {geoMap as build} from '../dsl/geo-map.ts';
import {geoInk, renderGeoMap} from '../emit-geo-map.ts';
import {at} from '../finding-rules.ts';
import {geoMapTexts, layoutGeoMap, routeLabel} from '../geo-map.ts';
import {geoMapRules} from '../geo-map-rules.ts';
import {paintOf, relativeLuminance} from '../tokens.ts';
import type {GeoMapBand, GeoMapOpts, LaidOutGeoMap} from '../types/geo-map.ts';
import type {Finding} from '../types/verdicts.ts';

const lightness = (hex: string): number => { const y = relativeLuminance(hex); return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y; };

/** Two drawn routes a grey print cannot tell apart: lightness within L* 10 and the same line (D5), in the figure's own colours. */
function routesAlike(laid: LaidOutGeoMap, ctx: VerifyCtx): Finding[] {
  const sides = ctx.appearance === 'auto' ? (['light', 'dark'] as const) : [ctx.appearance];
  const out: Finding[] = [];
  laid.routes.forEach((a, i) => laid.routes.slice(i + 1).forEach(b => {
    if (a.dotted !== b.dotted || (a.dotted ? a.gap !== b.gap : a.width !== b.width)) return;
    const near = sides.findIndex(side => {
      const paint = paintOf(ctx.tones, side), l = (tone: typeof a.tone) => lightness(paint(geoInk(ctx.tones, tone, ctx.theme)));
      return Math.abs(l(a.tone) - l(b.tone)) < 10;
    });
    if (near < 0) return;
    const side = ctx.appearance === 'auto' ? (near ? '(暗い図で)' : '(明るい図で)') : '';
    out.push({...at(laid), rule: 'geo-map-routes-alike', severity: 'warn', message: `geoMap: 経路「${a.label}」と「${b.label}」の色の明るさが近く${side}、白黒で見分けられない。tone を変える`});
  }));
  return out;
}

/** 'North-up map. 1 駅前, 2 展望台. 行き: 駅前 → 展望台 (order of visits). Source: …' (D10). */
function describeMap(data: GeoMapBand): string {
  const en = data.lang === 'en', name = (id: string) => oneLine(data.places.find(p => p.id === id)?.label ?? id);
  const parts = [en ? 'A north-up map' : '北が上の地図', data.places.map((p, i) => `${i + 1} ${oneLine(p.label)}`).join(en ? ', ' : '、')];
  (data.routes ?? []).forEach((r, i) => {
    const how = r.path ? (en ? ' (road shape)' : '(道の形)') : (en ? ' (order of visits)' : '(立ち寄る順)');
    parts.push(`${oneLine(routeLabel(data, i))}: ${r.through.map(name).join(' → ')}${how}`);
  });
  if (data.source) parts.push(`${en ? 'Source' : '出典'}: ${oneLine(data.source)}`);
  return parts.join(en ? '. ' : '。');
}

const definition = {
  type: 'geoMap',
  textSizes: laid => [laid.size, ...laid.texts.map(t => t.size)],
  measure(data, {atoms, roles}) {
    for (const [text, size, weight, font] of geoMapTexts(data, roles)) atoms(text, size, weight, font);
  },
  layout(data, env) {
    const {laid, h, texts} = layoutGeoMap(data, env);
    return {laid, h, texts};
  },
  emit: (laid, {theme, tones}) => renderGeoMap(laid, theme, tones),
  describe: data => ['structure', describeMap(data)],
  rules: geoMapRules,
  verify: {
    // the markers overlap one another on purpose (D9: the warning tells, core does not fail); the text blocks are core's to check
    rects: laid => [
      ...laid.markers.map(m => ({id: null, label: `${m.n}`, x: m.cx - m.r - laid.scale, y: m.cy - m.r - laid.scale, w: 2 * (m.r + laid.scale), h: 2 * (m.r + laid.scale), holds: [`@intentional-overlap:${laid.x},${laid.y}`]})),
      ...laid.boxes.map(r => ({id: null, label: r.label, x: r.x, y: r.y, w: r.w, h: r.h})),
    ],
    layoutFindings: (laid, ctx) => [...laid.notes.map(n => ({...at(laid), rule: n.rule, severity: n.severity, message: n.message})), ...routesAlike(laid, ctx)],
  },
} satisfies BandDef<GeoMapBand, LaidOutGeoMap>;

/** Builds a simple map band for renderBands(). */
export function geoMap<const Id extends string = never>(opts: GeoMapOpts & {id?: Id}): WithBandDef<ReturnType<typeof build<Id>>, LaidOutGeoMap> {
  const data = build<Id>(opts);
  return band<typeof data, LaidOutGeoMap>(definition, data);
}

/** @internal Definition used by the full renderer. */
export const geoMapDefinition: BandDef<GeoMapBand, LaidOutGeoMap> = definition;
