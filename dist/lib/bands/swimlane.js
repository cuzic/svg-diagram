import { layoutBoxLike } from '../layout-box-like.js';
import { ownRunSizes, textsAndLabels } from '../band-text-sizes.js';
import { whole } from '../inventory-core.js';
import { describeSwimlaneFigure } from '../diagram-description.js';
import { narrowTextFindings } from '../verify-shrink.js';
import { band } from '../band-def.js';
import { withAnchors } from '../dsl/shared.js';
import { swimlane as build } from '../dsl/swimlane.js';
import { renderSwimlane } from '../emit-swimlane.js';
import { layoutSwimlane } from '../layout-swimlane.js';
import { swimlaneFindings } from '../swimlane-rules.js';
import { CONNECT_LABEL_SIZE } from '../tokens.js';
import { checked } from '../reveal-visibility.js';
import { boxDefinition, boxDiagramFindings } from './box.js';
import { layoutSwimlaneAuto, swimlaneAutoTexts } from '../layout-swimlane-auto.js';
import { layoutSwimlaneAutoVertical } from '../layout-swimlane-auto-vertical.js';
import { renderSwimlaneAuto } from '../emit-swimlane-auto.js';
import { swimlaneAutoProblems } from '../verify-swimlane-auto.js';
import { edgeBendFindings } from '../verify-edge-bends.js';
import { nameBpmnNodes } from '../emit-node-ids.js';
import { anchorRects } from '../verify-rects.js';
import { anchoredSpotlightTarget } from '../emit-spotlight.js';
import { at } from '../finding-rules.js';
import { appendPlacedBand } from '../layout-placed.js';
import { must } from '../must.js';
/** one-story: more than one swimlane in a diagram. A figure built through the deprecated `bpmn()` alias is still one bpmn figure, so it does not count. */
const oneStoryFindings = (diagram) => {
    const count = diagram.bands.filter(b => b.type === 'swimlane' && !(b.arrange === 'auto' && b.via === 'bpmn')).length;
    return count > 1 ? [{ rule: 'one-story', severity: 'warn', message: `スイムレーンが ${count} つある。1 図 1 話にして、図を分けることを検討する` }] : [];
};
const CANNOT_DRAW_BPMN_DATA = '帯「bpmn」のデータは描けなくなりました。`bpmn()` か `swimlane({cols: \'auto\'})` で作り直してください（ADR 0086）';
/** The placed hooks of a `cols: 'auto'` figure (its laid-out shape keeps `type: 'bpmn'`), shared by outputDefinitions and FULL_DEFINITIONS. Raw `{type: 'bpmn'}` data no longer draws and says how to rebuild it. */
const autoDefinition = {
    type: 'bpmn',
    selfDimming: true,
    textSizes: textsAndLabels,
    ids: (data) => data.nodes.map(item => item.id),
    measure() {
        throw new Error(CANNOT_DRAW_BPMN_DATA);
    },
    layout() {
        throw new Error(CANNOT_DRAW_BPMN_DATA);
    },
    emit: (laid, { theme, tones }) => renderSwimlaneAuto(laid, theme, tones),
    locations: { drawsFrame: (laid, item) => item !== undefined && must(laid.nodes[item]).kind === 'task' },
    nameNodes: nameBpmnNodes,
    // a node is reachable by its id (ADR 0089 D7): its shape is the target; a figure with the id is lit when one of its nodes is, as one with the id itself is
    spotlight: {
        targets: (laid, id) => anchoredSpotlightTarget(laid, id),
        dim: (laid, focus) => { laid.dim = !(focus.contains(laid) || laid.nodes.some(n => focus.contains(n))); },
    },
    verify: {
        diagramFindings: edgeBendFindings,
        rects: laid => anchorRects(laid),
        layoutFindings: narrowTextFindings,
        check: laid => swimlaneAutoProblems(laid).map(message => ({ rule: 'bpmn', severity: 'problem', message })),
    },
};
/** A `cols: 'auto'` figure: the auto engine lays it out, and the placed figure (`type: 'bpmn'`) is appended like a band the public layout shape placed. The duplicate-anchor message is the authored one: the branch cannot see core's `authored`. */
function layoutSwimlaneAutoBand(band, ctx, x, w) {
    const placed = (band.dir === 'v' ? layoutSwimlaneAutoVertical : layoutSwimlaneAuto)(band, x, ctx.originOf(band, ctx.y), w, ctx.widthOf, ctx.roles, { wrap: ctx.wrap, keepWords: ctx.keepWords, space: ctx.space });
    appendPlacedBand(band, placed, ctx, 'each band needs a unique id', 'a figure item takes an id that another anchor already has');
}
const definition = {
    type: 'swimlane',
    // the laid.type === 'bpmn' branches below (textSizes, emit, rects) never run: a placed auto figure resolves
    // through outputDefinitions.bpmn (and FULL_DEFINITIONS.bpmn in the full renderer). They exist only so this
    // definition can be typed BandDef<SwimlaneBand, LaidOutSwimlane | LaidOutBpmn>.
    textSizes: (laid) => laid.type === 'bpmn' ? textsAndLabels(laid) : ownRunSizes(laid),
    // an auto figure's node ids, for graph-disconnected attribution (connect.ts); explicit columns keep the old behavior (no ids)
    ids: (data) => data.arrange === 'auto' ? data.nodes.map(item => item.id) : [],
    inventory: whole,
    describe: (data, stage) => {
        const text = describeSwimlaneFigure(data, stage);
        return text === undefined ? undefined : ['structure', text];
    },
    internal: true,
    layoutBoxLike,
    layout: (band, ctx, x, w) => {
        if (band.arrange === 'auto')
            layoutSwimlaneAutoBand(band, ctx, x, w);
        else
            layoutSwimlane(band, ctx, x, w);
    },
    outputDefinitions: { box: boxDefinition, bpmn: autoDefinition },
    measure(data, env) {
        if (data.arrange === 'auto') {
            for (const [text, size, weight, font] of swimlaneAutoTexts(data, env.roles))
                env.atoms(text, size, weight, font);
            return;
        }
        const { atoms, roles } = env;
        for (const lane of data.lanes)
            atoms(lane.label, roles.title, 700);
        for (const phase of data.phases ?? [])
            atoms(phase.label, roles.note, 700);
        for (const boundary of data.boundaries ?? [])
            if (boundary.label)
                atoms(boundary.label, roles.note, 700);
        for (const step of data.steps) {
            if (step.kind !== undefined && step.kind !== 'task') {
                if (step.title)
                    atoms(step.title, roles.body, 400);
                continue;
            } // an event / gateway's title, as swimlaneAutoTexts measures it (ADR 0089)
            boxDefinition.measure?.(step, env);
        }
        for (const u of data.underFlows ?? [])
            if (u.label)
                atoms(u.label, roles.connectLabel ?? CONNECT_LABEL_SIZE, 400); // a connect band measures its own label; these are laid out inside the swimlane
    },
    revealElements(data, start, end) {
        // an auto figure's nodes carry no reveal timing of their own (the DSL refuses it); they register their ids like a bpmn figure's
        if (data.arrange === 'auto')
            return { last: start, warnings: [], items: data.nodes };
        let last = start;
        for (const [index, step] of data.steps.entries()) {
            const label = `swimlane() step ${index + 1}`;
            const reveal = Math.max(start, checked(step.reveal, label) ?? 0);
            const until = Math.min(end ?? Infinity, checked(step.until, `${label} (until)`) ?? Infinity);
            if (until <= reveal)
                throw new Error(`${label}: until ${until} must be later than its reveal ${reveal}`);
            if (reveal)
                step.reveal = reveal;
            if (Number.isFinite(until))
                step.until = until;
            last = Math.max(last, step.until ?? reveal);
        }
        return { last, warnings: [], items: data.steps };
    },
    emit: (laid, env) => laid.type === 'bpmn'
        ? renderSwimlaneAuto(laid, env.theme, env.tones)
        : renderSwimlane(laid, env.theme, env.roles),
    verify: {
        diagramFindings: [...boxDiagramFindings, oneStoryFindings, edgeBendFindings],
        findings: (data, { connects }) => {
            // an auto figure keeps the bpmn check behavior: no swimlane findings, and the alias warns that it is deprecated
            if (data.arrange === 'auto') {
                return data.via === 'bpmn'
                    ? [{ ...at(data), rule: 'bpmn-deprecated', severity: 'warn', message: '`bpmn()` は非推奨です。`swimlane()` に `kind` と `cols: \'auto\'` を書いてください（ADR 0086）' }]
                    : [];
            }
            return swimlaneFindings(data, connects);
        },
        layoutFindings: narrowTextFindings,
        rects: (laid) => laid.type === 'bpmn' ? anchorRects(laid) : [],
    },
};
export function swimlane(lanes, steps, opts, connectors) {
    const bands = build(lanes, steps, opts).map(data => {
        if (data.type === 'swimlane') {
            return data.arrange === 'auto'
                ? band(definition, data)
                : band(definition, data);
        }
        if (!connectors?.internal || !connectors.resolveConnect)
            throw new Error('bands/swimlane: flows を使う場合は bands/connect の connectDefinition を第4引数に渡してください');
        return band(connectors, data);
    });
    return withAnchors(bands, [opts?.id, ...steps.map(step => step.id)]);
}
/** @internal Definition used by the full renderer. */
export const swimlaneDefinition = definition;
/** @internal The placed hooks of a `cols: 'auto'` figure, for FULL_DEFINITIONS. */
export const swimlaneAutoDefinition = autoDefinition;
