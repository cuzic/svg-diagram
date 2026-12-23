// Types: rules, verification, fit, budget.
import type {SourceRef} from '../source-ref.ts';
import type {LaidOutConnect} from './containers.ts';
import type {DiagramData, Rect} from './core.ts';
import type {LaidOutBand, LaidOutDiagram} from './index.ts';

export type Severity = 'warn' | 'info';
/** One rule result (rules.ts). `rule` is a key of RULE_DOCS. */
/** What a machine reads about a finding (`check --format json`): the measured number against the threshold it was judged by, and how to fix it. */
export interface FindingData {band?: string; measured: number; threshold: number; fix?: string; /** ADR 0123 D5 (`states-outer-hint`): the measure after the fix was tried, and the transitions it names (by their index). */ after?: number; edges?: {index: number; from: string; to: string}[]; /** ADR 0137 D7: the id a deck's 'fill' search compares, past the rule ids (`terminal-wrapped@<band>:<line>`). */ flag?: string}
export interface Finding extends Issue {
  rule: string;
  severity: Severity;
  data?: FindingData;
  /** Reason the finding was accepted. */
  accepted?: string;
}
/** What the lint rules read: the diagram's bands plus (optionally) layout results. */
export interface LintTarget extends DiagramData {
  laidOut?: LaidOutBand[];
  wrapFellBack?: true;
  connects?: LaidOutConnect[];
  contentHeight?: number;
  canvasHeight?: number;
}
/** One layout problem, with the source references of the parts involved when available. */
export interface Issue {message: string; loc?: SourceRef; related?: SourceRef[]}
/** verifyDiagram() result: `problems` fail the build, `warnings` never do. */
export interface Verdict {
  ok: boolean;
  issues?: Issue[];
  problems: string[];
  warnings: string[];
  findings: Finding[];
}
/** A checkable rect in verify.ts (id null when the band has none). */
/** `holds`: ids of anchors drawn inside this rect (an image's marks): a connector that starts on one may cross the rect. `backdrop`: a picture with parts over it, not an obstacle or an overlap partner. */
/** `life`: when it is on screen, if not always (a bar that another `replaces` shares its place with it). */
/** `title`: a group title's ink (ADR 0088): a line across it guides to an elbow, not a loop. */
export interface CheckRect extends Rect {id: string | null; label: string; loc?: SourceRef; life?: {reveal?: number; until?: number}; holds?: string[]; backdrop?: boolean; title?: true}
export interface FitReport {
  scale: number;
  effectiveFont: number;
  recommendedMaxHeight: number;
  imgStyle: string;
  bannerHeight: number;
  warnings: string[];
  /** Present (true) only for doc-medium diagrams. */
  doc?: true;
}
export interface BudgetLimits {boxBody: number; total: number; boxes: number}
export interface BudgetMeasure {boxes: number; total: number; maxBody: {width: number; label: string}}
/** getSlideBudget() result. */
export interface SlideBudget {
  maxHeight: number;
  contentWidth: number;
  index: number;
  cached: boolean;
}
/** build() result. */
export interface BuildResult {
  outPath: string;
  /** The layout used to write the SVG. Non-enumerable. */
  readonly laidOut: LaidOutDiagram;
  /** The .html written beside the SVG (build(..., {html: true})). */
  htmlPath?: string;
  revealPaths: string[];
  width: number;
  height: number;
  fit: FitReport;
  budget: SlideBudget | null;
  fontScale: number | undefined;
  warnings: string[];
  findings: Finding[];
}
/** renderDiagram() result: everything build() knows before it touches the disk. */
export interface RenderResult {
  svg: string;
  /** The HTML/CSS rendering (lib/emit-html.ts); set only when renderDiagram() was asked for it. */
  html?: string;
  laidOut: LaidOutDiagram;
  verdict: Verdict;
  /** Problems that would keep an <img> from loading the SVG as XML (empty when well-formed). */
  xml: string[];
  /** Things the caller should tell the person (a slide budget that was not measured, ...). */
  notes: string[];
  width: number;
  height: number;
  fit: FitReport;
  budget: SlideBudget | null;
  /** Where the slide budget came from; null when the diagram names no slide. */
  budgetSource: 'measured' | 'cache' | 'default' | null;
  fontScale: number | undefined;
}
/** checkDiagram() result. */
export interface CheckResult {laidOut: LaidOutDiagram; verdict: Verdict}
