import {prefixTagIds} from '../svg-ids.ts';
import type {LaidOutDiagram, LaidOutBand} from '../types/index.ts';
import type {Rect} from './xml.ts';

const INK_PAD = 12; // the band's rectangle plus this much on every side (until the ink extent is measured)

/** One band drawn on its own: `svg` is what `svgBlip` carries, `pngSvg` the twin resvg can draw (it ignores `auto-start-reverse`). */
export interface Picture {svg: string; pngSvg: string}

/** resvg ignores `orient="auto-start-reverse"`: give each such marker a rotated twin for the start end. */
function resvgMarkers(svg: string): string {
  const copies: string[] = [];
  let out = svg.replace(/<marker\b([^>]*\bid="([^"]+)"[^>]*)orient="auto-start-reverse"([^>]*)>([\s\S]*?)<\/marker>/g, (_m, a: string, id: string, z: string, body: string) => {
    copies.push(`<marker${a.replace(`id="${id}"`, `id="${id}-start"`)}orient="auto"${z}><g transform="rotate(180 5 5)">${body}</g></marker>`);
    return `<marker${a}orient="auto"${z}>${body}</marker>`;
  });
  if (copies.length) out = out.replace('</defs>', copies.join('') + '</defs>').replace(/marker-start="url\(#([^)]+)\)"/g, 'marker-start="url(#$1-start)"');
  return out;
}

/** The picture of a band and the rectangle it covers on the slide. */
export function bandPicture(ld: LaidOutDiagram, band: LaidOutBand, index: number, emit: (figure: LaidOutDiagram) => string): {picture: Picture; rect: Rect} {
  // a picture with its notes' column beside it covers its outer box
  const outer = 'outer' in band && band.outer ? band.outer as {x: number; y: number; w: number; h: number} : undefined;
  const box: {x: number; y: number; w: number} = outer ?? band;
  const bottom = band.type === 'grid' ? Math.max(band.y, ...band.children.map(child => child.y + child.h)) : outer ? outer.y + outer.h : band.y + band.h;
  const x = Math.max(0, box.x - INK_PAD), y = Math.max(0, box.y - INK_PAD);
  const w = Math.min(ld.width, box.x + box.w + INK_PAD) - x, bh = Math.min(ld.canvasHeight, bottom + INK_PAD) - y;
  // drawn light: the slide recolours its shapes and pictures together (slide.ts), so a dark figure is not recoloured twice
  // with parts: the converter groups the shapes of one part (ADR 0054); a picture draws the same with or without the attributes
  let svg = emit({...ld, transparent: true, laidOut: [band], connects: []});
  svg = svg.replace(/width="[^"]+" height="[^"]+" viewBox="[^"]+"/, `width="${w}" height="${bh}" viewBox="${x} ${y} ${w} ${bh}"`);
  svg = prefixTagIds(svg, `pptx-band-${index}`);
  return {picture: {svg, pngSvg: resvgMarkers(svg)}, rect: {x, y, w, h: bh}};
}
