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

export type LayoutWork = LayoutWorkBudget | 'simplified';
