import {searchesWidth, type FigureFit} from './deck-layout.ts';
import {LAYOUT_PART_WORK, LAYOUT_SLIDE_WORK, placementWork} from './layout-work-budget.ts';

// Medians of simplified deck layouts, normalized by the placement charge (bench/edge-budget).
// Slots: width (single, columns), fill (single, columns). A3-2 measurements include wideSearch
// after a failed first plan and count each width once across chooseColumns' seven candidates.
// Neither fillWidth nor the state diagram hint runs after simplification.
const reserveFactors: Record<string, readonly number[]> = {
  causeTree: [54, 88, 89, 54],
  pdpc: [5, 11, 55, 5],
  flowchart: [103, 206, 235, 103],
  whyWhyTree: [5, 5, 5, 5],
  relationDiagram: [4, 4, 7, 32],
  classDiagram: [2, 2, 6, 19],
};
const basicReserveFactors = [1, 1, 3, 5];

export function figureReserve(spec: unknown, fit: FigureFit, columns: number): number {
  const {parts, width} = (spec ?? {}) as {width?: number; parts?: {type: string; nodes?: unknown[]; links?: {from?: unknown}[]; edges?: {from?: unknown}[]}[]};
  if (!Array.isArray(parts)) return 0;
  // A written width also bypasses the column-width attempt and its document-width fallback.
  const slot = width !== undefined ? 0 : (searchesWidth(fit) ? 2 : 0) + Number(columns > 1);
  let units = 0;
  for (const part of parts) {
    const {type, nodes, links, edges} = part ?? {};
    if (typeof type !== 'string') continue;
    const factor = reserveFactors[type]?.[slot];
    if (factor === undefined) { units += (basicReserveFactors[slot] ?? 1) * LAYOUT_PART_WORK; continue; }
    const connections = links ?? edges;
    const edgeCount = Array.isArray(connections) ? connections.reduce((n, edge) => n + (Array.isArray(edge?.from) ? edge.from.length : 1), 0) : 0;
    units += factor * (LAYOUT_PART_WORK + placementWork(Array.isArray(nodes) ? nodes.length : 0, edgeCount));
  }
  return units;
}

export function futureSlideWork<T>(slides: readonly T[], estimate: (slide: T) => number): number[] {
  let units = 0;
  return slides.toReversed().map(slide => {
    const future = units;
    units += LAYOUT_SLIDE_WORK + estimate(slide);
    return future;
  }).reverse();
}
