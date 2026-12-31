// The ids of RULE_DOCS (lib/rules.ts) without their descriptions, for a check that only asks whether an id names a rule (ADR 0095 C6:
// an unknown id in accept) without bringing the descriptions into a bundle. test/rule-ids.test.ts keeps it equal to RULE_DOCS.
export const RULE_IDS: ReadonlySet<string> = new Set([
  'a11y-color-only-emphasis', 'a11y-no-title', 'a11y-nontext-contrast', 'a11y-text-contrast', 'accept-unknown-rule', 'arrow-labels', 'aspect-tall',
  'auto-fit-applied', 'bars-thin-bar', 'bars-values-hidden', 'block-arrow-alone', 'bowtie-barrier-missing', 'box-size-ignored', 'bpmn-deprecated', 'canvas-region-empty',
  'cause-line-scale-dropped', 'chart-axis-mismatch', 'chat-name-wide', 'chat-self-missing', 'chat-speaker-unknown', 'cjk-line-long',
  'comic-bubble-wide', 'comic-cast-similar', 'comic-follower-split', 'comic-orphan-line', 'comic-value-invalid', 'comic-values-unknown',
  'concentric-label-crossing', 'connect-label-covers-arrow', 'curve-plot-size', 'deck-fill-width', 'deck-full-width', 'density', 'density-compact-restored', 'doc-alt-empty', 'doc-alt-long',
  'doc-image-missing', 'doc-images-keep-unused', 'doc-notes-mismatch', 'doc-notes-missing', 'doc-orphan-png', 'doc-orphan-svg', 'doc-png-has-svg', 'doc-png-no-source',
  'doc-small-text', 'doc-svg-no-source', 'doc-width', 'draft-status', 'edge-bends', 'edge-crossings', 'edge-parallel', 'flowchart-decision-edges', 'font-floor-lowered',
  'forest-clipped', 'forest-weight-partial', 'fta-gate-one-input', 'fta-single-point', 'fta-top-is-leaf', 'fta-undeveloped-left',
  'fta-vote-degenerate', 'funnel-values-rise',
  'geo-map-distorted', 'geo-map-listed', 'geo-map-markers-overlap', 'geo-map-no-source', 'geo-map-outline-outside', 'geo-map-routes-alike',
  'geo-map-simplified', 'geo-map-unexplained', 'glyph-missing', 'graph-disconnected', 'graph-orphan-node', 'gray-tone-collision', 'image-large',
  'image-mark-clamped', 'image-note-covers', 'image-note-covers-content', 'image-redact-embedded', 'image-text-small', 'isisnot-no-distinct-at-all',
  'isisnot-no-hypothesis-stands', 'isisnot-no-isnot', 'ladder-height-bound', 'layout-align-mixed', 'layout-budget-reached', 'layout-edge-misalign', 'layout-figure-narrow',
  'layout-figure-offset', 'layout-gutter-uneven', 'layout-sibling-size', 'layout-unused-space', 'legend-incomplete', 'legend-missing',
  'legend-swatch-identical', 'one-story', 'quadrant-empty-cell', 'quadrant-item-moved', 'quadrant-size-floor', 'quadrant-tone-only',
  'calendar-listed', 'calendar-narrow', 'ref-in-figure', 'route-strip-distorted', 'route-strip-narrow', 'route-strip-padded', 'route-strip-unexplained',
  'rowheader-tone-collides', 'semantic-table-warning', 'shrink-narrow-text', 'slide-canvas-overflow', 'slide-min-text', 'slot-overflow',
  'source-wraps', 'stat-fit-shrunk', 'stat-no-source', 'stat-tone-unused', 'states-outer-hint', 'steps-icon-dropped', 'swimlane-hand-offs', 'swimlane-lane-order',
  'swimlane-lanes', 'swimlane-shared-end', 'table-note-rows', 'table-share-not-100', 'table-sum-mismatch', 'term-avoid', 'terminal-long-command', 'terminal-note-long',
  'terminal-slot-like', 'terminal-slot-space', 'terminal-too-many-lines', 'terminal-wrapped', 'term-variant', 'text-mid-word-break', 'text-near-rule',
  'text-narrow-wrap', 'text-placeholder', 'text-stock-phrase', 'title-duplicated', 'toc-chain-only', 'toc-cycle-undeclared', 'toc-injection-to-obstacle',
  'toc-legend-suggested', 'toc-mirror', 'toc-nbr-no-tipping', 'toc-nbr-parts', 'toc-nbr-tipping-not-and', 'toc-nbr-trim-too-late',
  'toc-no-desired-result', 'toc-obstacle-phrase', 'toc-orphan', 'toc-parts', 'toc-prt-bottom-not-action', 'toc-prt-one-to-one', 'toc-role-indistinct',
  'toc-source-has-cause', 'toc-tt-unit', 'toc-ude-count', 'wf-callout-duplicate', 'wf-callout-gap', 'wf-callout-no-note', 'wf-callout-order',
  'wf-note-no-callout', 'wf-states-ragged', 'wf-states-required', 'wf-states-todo', 'whywhy-dig-below-root', 'whywhy-measure-without-root',
  'whywhy-no-root', 'whywhy-single-chain', 'wrap-fell-back',
]);
/** The ids of DECK_RULE_DOCS (lib/deck-rules.ts), for the same reason. */
export const DECK_RULE_IDS: ReadonlySet<string> = new Set([
  'deck-callout-repeats-title', 'deck-chart-no-message', 'deck-list-chips-many', 'deck-list-emphasis-long', 'deck-list-emphasis-many', 'deck-list-flow-long', 'deck-list-long', 'deck-list-many',
  'deck-list-stat-many', 'deck-list-stat-text', 'deck-list-when-many', 'deck-same-form', 'deck-table-heavy',
  'deck-term-variant', 'deck-text-wall', 'deck-title-count', 'deck-title-count-mismatch', 'deck-title-label', 'deck-title-polite', 'text-two-sentences',
]);
