// The rule of blockArrow() (ADR 0150 D4): an arrow with no tier before or after it. The figure is drawn either way.
export const blockArrowRules = /* @__PURE__ */ Object.freeze({
  'block-arrow-alone': {doc: 'blockArrow(): 矢羽根の前か後ろに段が無い(並びの最初・最後、group の最初・最後の子、矢羽根が続く)。矢羽根は上の段から下の段を指すので、段と段の間に 1 つ書く', scope: 'band'},
} as const);
