// ADR 0094: a counter belongs to one edge request. Trial scopes are synchronous, including when a deck draws columns concurrently.
export class LayoutBudgetReached extends Error {}

export class LayoutWorkBudget {
  used = 0;
  private depth = 0;
  private limit: number;

  constructor(limit: number) { this.limit = limit; }

  get exceeded(): boolean { return this.used > this.limit; }

  check(): void {
    if (this.exceeded) throw new LayoutBudgetReached();
  }

  trial<T>(run: () => T, units = 1): T {
    this.used += units;
    this.check();
    this.depth++;
    try { return run(); }
    finally { this.depth--; }
  }

  add(units: number): void {
    if (this.depth) this.used += units;
  }
}

// Undefined uses the regular layout without counting, false uses the simplified layout.
export const SIMPLIFIED_LAYOUT = false;
export type LayoutWork = LayoutWorkBudget | typeof SIMPLIFIED_LAYOUT;

// Provisional Node calibration (ADR 0094 D4). The Worker measurement uses the same corpus in bench/edge-budget.
export const EDGE_WORK_BUDGET = 100_000;
export const LAYOUT_BUDGET_RULE = 'layout-budget-reached';
export const LAYOUT_BUDGET_MESSAGE = '重い図なので、交差の少ない並びを探さずに描いた。図を分けると探せる';

/** Check even when drawing returned an issue or a caller intercepted the signal. */
export async function withEdgeBudget<T>(draw: (work?: LayoutWork) => Promise<T>, work: LayoutWork | null = new LayoutWorkBudget(EDGE_WORK_BUDGET)) {
  if (!work) return {result: await draw(work ?? undefined), simplified: work === SIMPLIFIED_LAYOUT};
  try {
    const result = await draw(work);
    if (!work.exceeded) return {result, simplified: false};
  } catch (error) {
    if (!work.exceeded) throw error;
  }
  return {result: await draw(SIMPLIFIED_LAYOUT), simplified: true};
}
