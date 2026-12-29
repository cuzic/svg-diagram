import {fitLineScale} from '../layout-cause-fit.ts';
import {must} from '../must.ts';
import {qualify, scopeOf} from '../scope-name.ts';
import {nameCauseNodes} from '../emit-node-ids.ts';
import {layoutFitRules, layoutFitVerification} from '../verify-layout-fit.ts';
import {edgeBendFindings} from '../verify-edge-bends.ts';
import {parallelEdgeFindings} from '../verify-cause-spacing.ts';
import {densityRestorationFindings} from '../verify-density.ts';
import {texts} from '../band-text-sizes.ts';
import {CORE_BADGE_SIZE} from '../cause-roles.ts';
import {analysisFindings} from '../finding-rules.ts';
import {tocFindings, tocLegendFinding} from '../toc-rules.ts';
import {band, walkDefinedBands} from '../band-def.ts';
import type {BandDef, DiagramFindings, WithBandDef} from '../band-def.ts';
import {causeTree as buildTree, pdpc as buildPdpc, relationDiagram as buildRelation} from '../dsl/cause.ts';
import type {PdpcLink, PdpcNode, RelationNode, RelationOpts} from '../dsl/cause.ts';
import {renderCause} from '../emit-cause.ts';
import {placeCause} from '../layout-cause.ts';
import {causeTexts} from '../toc.ts';
import type {CauseBand, CauseLink, CauseNode, CauseOpts, LaidOutCause} from '../types/diagrams.ts';
import {causeFindings} from '../verify-cause.ts';
import {anchorRects} from '../verify-rects.ts';

export {transitionUnits} from '../dsl/cause.ts';

const tocDiagramFindings: DiagramFindings = d => {
  const causes = walkDefinedBands(d.bands).filter(b => b.type === 'cause');
  const findings = causes.flatMap(b => analysisFindings(b, tocFindings(b), d.tocCheck === 'strict' ? 'warn' : 'info'));
  // Match the legacy TOC pass: a single diagram-wide suggestion precedes the tree findings.
  // roleTags writes only some roles in words (root, goal, injection, start): a legend is still wanted for the others (ADR 0029),
  // and a tree that has roleTags is not told to add them again
  const trees = causes.filter(b => b.tree !== undefined);
  const untagged = (b: CauseBand): boolean => !b.roleTags || b.nodes.some(n => n.role !== undefined && n.role !== 'effect' && n.role !== 'step' && !b.roleTags?.[n.role as keyof typeof b.roleTags]);
  if (d.legend === undefined && trees.some(untagged)) findings.unshift(tocLegendFinding(trees.some(b => !b.roleTags)));
  return findings;
};

export const causeDefinition: BandDef<CauseBand, LaidOutCause> = {
  type: 'cause',
  selfDimming: true,
  textSizes: b => b.nodes.some(n => n.core) ? [...texts(b), CORE_BADGE_SIZE] : texts(b), // the core badge's fixed size too (ADR 0144 D1: doc-small-text, slide-min-text)
  ids: data => data.nodes.filter(node => !data.unanchored?.includes(node.id)).map(node => node.id),
  measure(data, {atoms, roles}) {
    for (const [text, size, weight, font] of causeTexts(data, roles)) atoms(text, size, weight, font);
  },
  internal: true,
  fitLineScale,
  layout: placeCause,
  emit: (laid, {theme, tones}) => renderCause(laid, theme, tones),
  locations: {
    drawsFrame: (laid, item) => item !== undefined && !must(laid.nodes[item]).hex,
    synthetic: (laid, id) => laid.unanchored?.some(name => qualify(scopeOf(laid), name) === id) === true,
  },
  nameNodes: nameCauseNodes,
  rules: layoutFitRules,
  verify: {
    ...layoutFitVerification,
    diagramFindings: [tocDiagramFindings, densityRestorationFindings, parallelEdgeFindings, edgeBendFindings],
    findings: (data, {rcaCheck}) => analysisFindings(data, data.rca?.findings ?? [], rcaCheck === 'strict' ? 'warn' : 'info'),
    rects: laid => anchorRects(laid),
    check(laid) {
      const {problems, warnings} = causeFindings(laid);
      return [
        ...problems.map(message => ({rule: 'cause', severity: 'problem' as const, message})),
        ...warnings.map(message => ({rule: 'cause', severity: 'warn' as const, message})),
      ];
    },
  },
};

function define<D extends CauseBand>(data: D): WithBandDef<D, LaidOutCause> {
  return band<D, LaidOutCause>(causeDefinition, data);
}

export function causeTree<const N extends readonly CauseNode[], const Id extends string = never>(nodes: N, links: readonly CauseLink[], opts?: CauseOpts & {id?: Id}) {
  return define(buildTree<N, Id>(nodes, links, opts));
}

export function pdpc<const N extends readonly PdpcNode[], const Id extends string = never>(nodes: N, links: readonly PdpcLink[], opts?: CauseOpts & {id?: Id}) {
  return define(buildPdpc<N, Id>(nodes, links, opts));
}

export function relationDiagram<const N extends readonly RelationNode[], const Id extends string = never>(nodes: N, links: Parameters<typeof buildRelation>[1], opts?: RelationOpts & {id?: Id}) {
  return define(buildRelation<N, Id>(nodes, links, opts));
}
