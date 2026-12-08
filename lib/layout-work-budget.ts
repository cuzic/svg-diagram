// ADR 0094: a counter belongs to one edge request. Figure and trial scopes are synchronous, even in a deck with concurrent column plans.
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
// Provisional Node calibration. Recheck the same corpus in workerd before shipping.
export const EDGE_WORK_BUDGET = 5_630_832;
export const EDGE_TOTAL_BUDGET = 26_000_000;
export const edgeBudget = () => new LayoutWorkBudget(EDGE_WORK_BUDGET, EDGE_TOTAL_BUDGET);
export const LAYOUT_BUDGET_RULE = 'layout-budget-reached';
export const LAYOUT_BUDGET_MESSAGE = '重い図なので、交差の少ない並びを探さずに描いた。図を分けると探せる';
export const layoutTooHeavyIssue = () => ({path: '', message: '図が大きすぎて、時間内に描けない。図を分けるか、帯や節を減らす'});

/** Check even when drawing returned an issue or a caller intercepted the signal. */
export async function withEdgeBudget<T>(draw: (work?: LayoutWork) => Promise<T>, work: LayoutWork | null = edgeBudget()) {
  if (!work) return {result: await draw(work ?? undefined), simplified: false};
  for (;;) {
    try {
      const result = await draw(work);
      work.check();
      return {result, simplified: work.simplified};
    } catch (error) {
      if (error instanceof LayoutTooHeavy || work.tooHeavy) {
        return {result: {issues: [layoutTooHeavyIssue()]}, simplified: work.simplified};
      }
      if (work.simplified || !work.exceeded) throw error;
      work.simplified = true;
    }
  }
}
