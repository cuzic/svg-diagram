// ADR 0094: a counter belongs to one edge request. Deck columns sharing a counter are planned in order.
export class LayoutBudgetReached extends Error {}
export class LayoutTooHeavy extends LayoutBudgetReached {}

export const placementWork = (nodes: number, edges: number) => 80 * nodes + 60 * edges + 2 * edges ** 2;

export class LayoutWorkBudget {
  used = 0;
  total = 0;
  /** Estimated mandatory work for the slides after the current one (ADR 0094 A1-7). */
  future = 0;
  simplified = false;
  unscaled = false;
  private stopped = false;
  private depth = 0;
  private beforeFigure = 0;
  private bands = 0;
  private seen = 0;
  private visited = 0;
  private limit: number;
  private totalLimit: number;

  constructor(limit: number, totalLimit = Infinity, simplified = false) {
    this.limit = limit;
    this.totalLimit = totalLimit;
    this.simplified = simplified;
  }

  get exceeded(): boolean { return this.stopped || this.used > this.limit; }
  get tooHeavy(): boolean { return this.total > this.totalLimit; }

  beginFigure(bands: number): void {
    this.bands = bands;
    this.beforeFigure = this.total - this.used;
    this.seen = this.visited = 0;
  }

  beginPass(bands: number): void {
    this.bands = bands;
    this.visited = 0;
  }

  beginBand(): void {
    this.seen = Math.max(this.seen, ++this.visited);
  }

  check(): void {
    if (this.tooHeavy) throw new LayoutTooHeavy();
    if (!this.simplified && this.exceeded) throw new LayoutBudgetReached();
  }

  trial<T>(run: () => T, units = 0): T {
    this.check();
    this.depth++;
    try { if (units) this.add(units); return run(); }
    finally { this.depth--; }
  }

  place(nodes: number, edges: number): void { this.add(placementWork(nodes, edges)); }

  route(edges: number): void { this.add(12 * edges + Math.ceil(edges ** 2 / 3)); }

  add(units: number): void {
    this.total += units;
    if (this.depth && !this.simplified) this.used += units;
    if (!this.simplified && this.seen) {
      // Exclude saved slides and other figures. Extrapolate this figure's mandatory work over bands not yet placed.
      const reserve = (this.total - this.used - this.beforeFigure) * Math.max(1, this.bands / this.seen);
      if (this.total + reserve + this.future > this.totalLimit) this.stopped = true;
    }
    this.check();
  }
}

// Undefined uses the regular layout without counting.
export type LayoutWork = LayoutWorkBudget;

export const LAYOUT_SLIDE_WORK = 15_000;
export const LAYOUT_PART_WORK = 1_000;
// ADR 0094 A3-4 (2026-12-27, Node, load average 6-10): r_min 7,016 units/ms, C 400 ms. TOTAL = (T - C) x r_min, HEAVY = r_min x 1 s.
// S is kept at PR #562's value (owner's decision): A2-1's condition 2 cannot hold at this TOTAL, and S measured the same as before.
export const EDGE_WORK_BUDGET = 9_352_800;
export const EDGE_TOTAL_BUDGET = 137_513_600;
export const EDGE_TIME_LIMIT_MS = 20_000;
export const EDGE_HEAVY_UNITS = 7_016_000;
export const edgeBudget = () => new LayoutWorkBudget(EDGE_WORK_BUDGET, EDGE_TOTAL_BUDGET);
export const LAYOUT_BUDGET_RULE = 'layout-budget-reached';
export const LAYOUT_BUDGET_MESSAGE = '重い図なので、交差の少ない並びを探さずに描いた。図を分けると探せる';
export interface EdgeWorkReport {total: number; heavy: boolean}
export const reportEdgeWork = (counter?: LayoutWork | null): EdgeWorkReport => {
  const total = counter?.total ?? 0;
  return {total, heavy: total > EDGE_HEAVY_UNITS};
};
export const layoutTooHeavyIssue = (work?: EdgeWorkReport) => ({
  path: '', message: '図が大きすぎて、時間内に描けない。図を分けるか、帯や節を減らす', ...(work && {work}),
});
export const deckTooHeavyIssue = (work: EdgeWorkReport) => ({path: '', message: 'デッキが重すぎて、時間内に描けない。デッキを分ける', work});

/** Check even when drawing returned an issue or a caller intercepted the signal. */
export async function withEdgeBudget<T>(draw: (work?: LayoutWork) => Promise<T>, work: LayoutWork | null = edgeBudget()) {
  if (!work) return {result: await draw(), simplified: false, work: reportEdgeWork()};
  for (;;) {
    try {
      const result = await draw(work);
      work.check();
      return {result, simplified: work.simplified, work: reportEdgeWork(work)};
    } catch (error) {
      if (error instanceof LayoutTooHeavy || work.tooHeavy) {
        const report = reportEdgeWork(work);
        return {result: {issues: [layoutTooHeavyIssue(report)]}, simplified: work.simplified, work: report};
      }
      if (work.simplified || !work.exceeded) throw error;
      work.simplified = true;
    }
  }
}
