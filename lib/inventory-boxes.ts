import {frameGeometry, stampGeometry, tagGeometry} from './emit-box-frame.ts';
import {quoteGeometry} from './quote-geometry.ts';
import {QUOTE_PAD_X, QUOTE_TAIL} from './layout-util.ts';
import {boxTextPlacement} from './emit-box-text.ts';
import {captionTextPlacement} from './emit-caption.ts';
import {runLineOrigin} from './emit-common.ts';
import {pathItems} from './inventory-lines.ts';
import type {InventoryContext} from './inventory-core.ts';
import {lineWidth} from './layout-text.ts';
import {must} from './must.ts';
import type {LaidOutGroup, LaidOutRow} from './types/containers.ts';
import type {Align} from './types/core.ts';
import type {FramedLine, InventoryItem} from './types/inventory.ts';
import type {LaidOutBanner, LaidOutBox, LaidOutCaption, WrappedRun} from './types/text-bands.ts';

export const INK_ASCENT = 1.0;
export const INK_HEIGHT = 1.3;
const INK_SIDE_PAD = 0.125;

export const captionItems = (band: LaidOutCaption, ctx: InventoryContext) =>
  wrappedText(band.wrappedRuns, captionTextPlacement(band), ctx);
export const groupItems = (band: LaidOutGroup, {owner}: InventoryContext) => boxChrome(band, owner);

function wrappedText(
  runs: WrappedRun[],
  placement: {originX: number; originY: number; w: number; align: Align},
  {owner, widthOf}: InventoryContext,
): InventoryItem[] {
  return runs.flatMap(run => {
    const {lx, anchor} = runLineOrigin(run, placement), {size} = run;
    return run.lines.map((_, i) => {
      const w = lineWidth(widthOf, run, i);
      const x = anchor === 'middle' ? lx - w / 2 : anchor === 'end' ? lx - w : lx;
      const y = placement.originY + must(run.lineYs[i]) - INK_ASCENT * size;
      const pad = INK_SIDE_PAD * size;
      return {kind: 'text', owner, rect: {x: x - pad, y, w: w + 2 * pad, h: INK_HEIGHT * size}, size};
    });
  });
}

function boxChrome(band: LaidOutBox | LaidOutBanner | LaidOutGroup, owner: string): InventoryItem[] {
  const items: InventoryItem[] = [];
  if (band.type === 'banner' || band.frame !== false) {
    const {x, y, w, h} = frameGeometry(band);
    items.push({kind: 'frame', owner, poly: [{x, y}, {x: x + w, y}, {x: x + w, y: y + h}, {x, y: y + h}]});
  }
  if (band.type === 'box' && band.tagBox) items.push({kind: 'badge', owner, what: 'tag', rect: tagGeometry(band.tagBox)});
  if (band.stampW !== undefined) items.push({kind: 'badge', owner, what: 'stamp', rect: stampGeometry(band, band.stampW, band.stampH)});
  if ('quoteBoxes' in band && band.quoteBoxes) for (const q of quoteGeometry(band).boxes) items.push({kind: 'badge', owner, what: 'quote', rect: {x: q.x, y: q.y - QUOTE_TAIL, w: q.w, h: q.h + QUOTE_TAIL}});
  return items;
}

export function boxItems(band: LaidOutBox | LaidOutBanner, ctx: InventoryContext): InventoryItem[] {
  return [...boxChrome(band, ctx.owner), ...wrappedText(band.wrappedRuns, boxTextPlacement(band), ctx), ...framedBoxText(band, ctx.owner), ...framedQuotes(band, ctx.owner)];
}

/** The quote balloon's 1.5px line (renderQuotes): its ink reaches this far inside the body. */
const QUOTE_STROKE_HALF = 0.75;

/** ADR 0149 D4: each quote's lines inside its balloon's body (not the tail, so a line over the top edge is still caught). */
function framedQuotes(band: LaidOutBox | LaidOutBanner, owner: string): InventoryItem[] {
  if (!('quoteBoxes' in band) || !band.quoteBoxes) return [];
  const k = QUOTE_STROKE_HALF, size = band.quoteSize ?? 14;
  // a balloon a character does not fit is reported once, as quote-too-wide, not again as text crossing its line
  return quoteGeometry(band).boxes.filter(q => !q.over).map(q => ({kind: 'framed-text', owner, size, frame: {x: q.x + k, y: q.y + k, w: q.w - 2 * k, h: q.h - 2 * k}, ruled: {left: true, right: true, top: true, bottom: true},
    lines: q.lines.map((text, i): FramedLine => ({x: q.x + QUOTE_PAD_X, y: must(q.baselines[i]), anchor: 'start', size, runs: [{text, weight: 400, font: 'sans'}]}))}));
}

/** The frame's stroke (renderBoxRect): its ink reaches this far inside the drawn rectangle. */
const BOX_STROKE_HALF = 1.25;

/** ADR 0120 D5: a framed box's lines as they are drawn (renderTextRuns), inside its frame's ink. */
function framedBoxText(band: LaidOutBox | LaidOutBanner, owner: string): InventoryItem[] {
  if (('frame' in band && band.frame === false) || !band.wrappedRuns.some(r => r.lines.length)) return []; // (a banner has no frame option: always framed)
  const placement = boxTextPlacement(band), f = frameGeometry(band), k = BOX_STROKE_HALF;
  const lines = band.wrappedRuns.flatMap(run => {
    const {lx, anchor} = runLineOrigin(run, placement), font = run.mono ? 'mono' as const : 'sans' as const;
    return run.lines.map((line, i): FramedLine => ({x: lx, y: placement.originY + must(run.lineYs[i]), anchor, size: run.size,
      runs: run.lineSpans ? must(run.lineSpans[i]).map(sp => ({text: sp.text, weight: sp.bold ? 700 : run.weight, font})) : [{text: line, weight: run.weight, font}]}));
  });
  return [{kind: 'framed-text', owner, size: Math.max(...lines.map(l => l.size)), lines, frame: {x: f.x + k, y: f.y + k, w: f.w - 2 * k, h: f.h - 2 * k},
    ruled: {left: true, right: true, top: true, bottom: true}}];
}

export function childBoxes({children}: {children: LaidOutBox[]}, {owner, widthOf}: InventoryContext): InventoryItem[] {
  return children.flatMap((child, i) => boxItems(child, {owner: child.id ?? `${owner}/${i}`, widthOf}));
}

export function rowItems(band: LaidOutRow, ctx: InventoryContext): InventoryItem[] {
  return [
    ...childBoxes(band, ctx),
    ...band.arrows.flatMap(({x1, y1, x2, y2}, i) =>
      pathItems([{x: x1, y: y1}, {x: x2, y: y2}], 'end', `${ctx.owner}>${i}`)),
    // an approval chip (ADR 0096 D4) is the label of its arrow
    ...(band.approvals ?? []).map(({x, y, w, h, after, size}): InventoryItem => ({kind: 'text', owner: `${ctx.owner}>${after - 1}`, rect: {x, y, w, h}, size})),
  ];
}

