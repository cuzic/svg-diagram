// Drawing a JSON spec where there is no file system and no native code, such as a Cloudflare Worker ("svg-diagram/spec/edge"). The caller hands in
// the text engine; the result is an SVG with its text as outlines, so the picture does not depend on the fonts of whoever opens it.
import type {WebMeasurer, WebRender} from './web.ts';
import {lintGeometry} from './svg-lint.ts';
import type {TextBoxFn} from './svg-geom.ts';
import {outlineText, type OutlineFont} from './svg-outline.ts';
import {emojiMeasurer, emojiTextBox} from './emoji-edge.ts';
import type {SpecIssue} from './spec-kit.ts';
import {capped} from './spec-validation.ts';
import {checkSpecRendering} from './spec-render-checks.ts';
import {cappedMessages, fieldsHolding, layoutIssue, locateMessage, locateVerdict, messageOf} from './spec-result.ts';
import type {RenderSpecResult, SpecFields} from './spec-result.ts';
import {figureReserve, futureSlideWork} from './edge-deck-work.ts';
import {deckTooHeavyIssue, edgeBudget, LAYOUT_BUDGET_MESSAGE, LAYOUT_BUDGET_RULE, LAYOUT_SLIDE_WORK, LayoutBudgetReached, LayoutTooHeavy, reportEdgeWork, withEdgeBudget, type EdgeWorkReport, type LayoutWork} from './layout-work-budget.ts';

export interface TextEngine {measure: WebMeasurer; textBox: TextBoxFn; font: OutlineFont}
export const MAX_EDGE_HEIGHT = 6000;

/** Include the grouped line-scale finding when a height retry lets an edge PPTX plan be drawn. */
export function planFindings({warnings, problems, findings}: WebRender['verdict'], heightFit?: true): string[] {
  const dropped = heightFit && findings.find(f => f.rule === 'cause-line-scale-dropped');
  // ADR 0137 D7: the flags of findings that carry one (a terminal's wrapped command), with no brackets: ruleIds() keeps them as they are
  return warnings.concat(problems, dropped ? `[${dropped.rule}] ${dropped.message}` : [], findings.flatMap(f => f.data?.flag ?? []));
}

const nothing = (issues: SpecIssue[]): RenderSpecResult => ({ok: false, svg: null, width: 0, height: 0, issues, problems: [], findings: []});
export type EdgeIssue = SpecIssue & {work?: EdgeWorkReport};
export interface RenderSpecEdgeResult extends RenderSpecResult {
  issues: EdgeIssue[];
  work: EdgeWorkReport;
}
export const unusedSpecEdge = (issues: SpecIssue[], work?: LayoutWork | null): RenderSpecEdgeResult => ({...nothing(issues), work: reportEdgeWork(work)});
const clip = (s: string): string => s.length <= 200 ? s : `${s.slice(0, 200)}…`;

/** The text engine failed, not the figure: telling the caller to change the spec would be wrong. Thrown out of renderSpecEdge(). */
export class TextEngineError extends Error {
  constructor(cause: unknown) {
    super(`the text engine failed: ${messageOf(cause)}`, {cause});
    this.name = 'TextEngineError';
  }
}
function guarded<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R {
  return (...a) => {
    try {
      const r = f(...a);
      return r instanceof Promise ? r.catch((e: unknown) => { throw new TextEngineError(e); }) as R : r;
    } catch (e) { throw new TextEngineError(e); }
  };
}
/** The engine with each of its failures turned into a TextEngineError (also used by ./pptx-edge.ts). */
export function guardedEngine({measure, textBox, font}: TextEngine): TextEngine {
  // an emoji is measured as the viewer's emoji font draws it (./emoji-edge.ts): the engine's font has none
  const covers = guarded(font.covers.bind(font));
  return {
    measure: emojiMeasurer(guarded(measure), covers),
    textBox: emojiTextBox(guarded(textBox), covers),
    font: {shape: guarded(font.shape.bind(font)), path: guarded(font.path.bind(font)), covers},
  };
}

export function missingIssues(spec: unknown, missing: readonly {char: string}[]): SpecIssue[] {
  const issues: SpecIssue[] = [];
  for (const char of new Set(missing.map(m => m.char))) {
    const code = (char.codePointAt(0) as number).toString(16).toUpperCase().padStart(4, '0');
    const message = `"${char}" (U+${code}) cannot be drawn: the font has no glyph for it. Use Japanese or Latin text (emoji are fine)`;
    const fields = fieldsHolding(spec, char);
    for (const path of fields.length ? fields : ['']) issues.push({path, message});
  }
  return capped(issues);
}

type DrawEdge = (measure: WebMeasurer, maxHeight: number, work?: LayoutWork) => Promise<Pick<WebRender, 'svg' | 'height' | 'width' | 'verdict' | 'xml'>>;

export async function renderEdgeResult(spec: unknown, engine: TextEngine, maxHeight: number, draw: DrawEdge, counter?: LayoutWork | null, fields?: SpecFields): Promise<RenderSpecEdgeResult> {
  const {result, work} = await withEdgeBudget(mode => drawEdgeResult(spec, engine, maxHeight, draw, mode, fields), counter);
  return {...('svg' in result ? result : nothing(result.issues)), work};
}

export interface RenderDeckSpecEdgeResult {
  slides: (RenderSpecEdgeResult | null)[];
  issues: EdgeIssue[];
  work: EdgeWorkReport;
}

export async function renderDeckSpecEdgeWith(
  slides: readonly {figure?: unknown}[],
  draw: (figure: unknown, work: LayoutWork | null) => Promise<RenderSpecEdgeResult>,
  work: LayoutWork | null = edgeBudget(),
): Promise<RenderDeckSpecEdgeResult> {
  const results: RenderDeckSpecEdgeResult['slides'] = [];
  const future = work && !work.simplified ? futureSlideWork(slides, ({figure}) => figureReserve(figure, 'width', 1)) : [];
  try {
    for (const [i, {figure}] of slides.entries()) {
      if (work) {
        work.future = future[i] ?? 0;
        work.beginFigure(0);
        work.add(LAYOUT_SLIDE_WORK);
      }
      results.push(figure === undefined ? null : await draw(figure, work));
      if (work?.tooHeavy) throw new LayoutTooHeavy();
    }
  } catch (error) {
    if (!(error instanceof LayoutTooHeavy)) throw error;
    const report = reportEdgeWork(work);
    return {slides: [], issues: [deckTooHeavyIssue(report)], work: report};
  }
  return {slides: results, issues: [], work: reportEdgeWork(work)};
}

async function drawEdgeResult(spec: unknown, engine: TextEngine, maxHeight: number, draw: DrawEdge, work?: LayoutWork, fields?: SpecFields): Promise<RenderSpecResult> {
  let r: Awaited<ReturnType<typeof draw>>;
  try {
    r = await draw(engine.measure, maxHeight, work);
    if (work) work.check();
  }
  catch (e) {
    if (e instanceof TextEngineError || e instanceof LayoutBudgetReached) throw e;
    return nothing([layoutIssue(spec, e)]);
  }
  if (r.height > maxHeight) return nothing([{path: '', message: `the figure is ${r.height}px tall; the limit is ${maxHeight}px. Use fewer steps or parts, or shorter text`}]);
  const {problems, findings} = locateVerdict(spec, r.verdict, true, fields);
  if (work?.simplified) findings.unshift({path: null, rule: LAYOUT_BUDGET_RULE, severity: 'info', message: LAYOUT_BUDGET_MESSAGE});
  for (const message of r.xml) problems.push({path: locateMessage(spec, message), message, severity: 'problem'});
  if (r.xml.length) return {ok: false, svg: null, width: r.width, height: r.height, issues: [], problems: cappedMessages(problems), findings: cappedMessages(findings)};
  let svg: string;
  try {
    checkSpecRendering(spec, r.svg, svg => lintGeometry(svg, engine.textBox), problems, findings);
    const outlined = outlineText(r.svg, engine.font, engine.textBox, {liveEmoji: true});
    if (outlined.missing.length) return nothing(missingIssues(spec, outlined.missing));
    if (outlined.unsupported.length) problems.push({path: null, message: `the figure uses text features that outlines do not reproduce: ${outlined.unsupported.join(', ')}`, severity: 'problem', rule: 'outline'});
    svg = outlined.svg;
  } catch (e) {
    if (e instanceof TextEngineError) throw e;
    return {ok: false, svg: null, width: r.width, height: r.height, issues: [], problems: cappedMessages([...problems, {path: null, message: `the drawing could not be checked: ${clip(messageOf(e))}`, severity: 'problem', rule: 'render-check'}]), findings: cappedMessages(findings)};
  }
  return {ok: problems.length === 0, svg, width: r.width, height: r.height, issues: [], problems: cappedMessages(problems), findings: cappedMessages(findings)};
}
