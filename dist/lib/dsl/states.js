import { graphTones, litLink, resolveFocus } from '../focus.js';
import { resolveIcon } from '../icon-registry.js';
import { statesWords } from '../states-words.js';
import { revealOf, scopeOpt, withAnchors, withHandle } from './shared.js';
export function stateDiagram(states, transitions, opts = {}) {
    return statesBandOf(states, transitions, opts);
}
/** focus on a state diagram / flowchart: the tones of the states (solid / accent / muted) and of the arrows (lit: accent, the rest muted). */
function focusGraph(states, transitions, focus, who) {
    const ids = states.map(x => x.id), hit = resolveFocus(focus, ids, who);
    const tones = graphTones(states.length, transitions.map(t => [ids.indexOf(t.from), ids.indexOf(t.to)]), hit);
    return {
        states: states.map((x, i) => ({ ...x, tone: tones[i] })),
        transitions: transitions.map(t => ({ ...t, tone: litLink(ids.indexOf(t.from), ids.indexOf(t.to), hit) ? 'accent' : 'muted' })),
    };
}
/** The band of stateDiagram() and flowchart(): the same checks, with the words of the one that was called. */
function statesBandOf(states, transitions, opts, flavor, arrange, numbered) {
    const w = statesWords(flavor, arrange);
    // a flowchart goes back to a decision as often as forward: its return arrows take the lane outside the figure (inline they run through other nodes)
    const returns = opts.returns ?? (flavor === 'flowchart' && !arrange ? 'outer' : undefined);
    if (!Array.isArray(states) || states.length === 0)
        throw new Error(flavor === 'flowchart' ? 'flowchart(nodes, edges) needs at least one node' : 'stateDiagram(states, transitions) needs at least one state');
    if (opts.dir !== undefined && opts.dir !== 'right' && opts.dir !== 'down' && opts.dir !== 'auto')
        throw new Error(`${w.who}: dir must be 'right', 'down' or 'auto' (got ${String(opts.dir)})`);
    if (opts.maxNodeW !== undefined && !(opts.maxNodeW >= 80 && Number.isFinite(opts.maxNodeW)))
        throw new Error(`${w.who}: maxNodeW must be a number >= 80 (got ${opts.maxNodeW})`);
    if (opts.straighten !== undefined && typeof opts.straighten !== 'boolean')
        throw new Error(`${w.who}: straighten must be true or false (got ${String(opts.straighten)})`);
    if (opts.returns !== undefined && opts.returns !== 'inline' && opts.returns !== 'outer')
        throw new Error(`${w.who}: returns must be 'inline' or 'outer' (got ${String(opts.returns)})`);
    for (const t of transitions)
        if (t.line !== undefined && !['solid', 'dashed', 'dotted'].includes(t.line))
            throw new Error(`${w.who}: ${w.edge} ${t.from} -> ${t.to} has line ${String(t.line)}`);
    for (const s of states)
        if (s.tone !== undefined && !['plain', 'accent', 'new', 'changed', 'removed', 'muted', 'danger', 'solid', 'solid-danger'].includes(s.tone))
            throw new Error(`${w.who}: ${w.node} "${s.id}" has tone ${String(s.tone)} (use plain, accent, new, changed, removed, muted, danger, solid or solid-danger)`);
    for (const s of states)
        if (s.shape !== undefined && !['box', 'circle', 'diamond', 'pill'].includes(s.shape))
            throw new Error(`${w.who}: ${w.node} "${s.id}" has shape ${String(s.shape)} (use 'box', 'circle', 'diamond' or 'pill')`);
    for (const s of states)
        if ((s.shape === 'diamond' || s.shape === 'pill') && s.final)
            throw new Error(`${w.who}: ${w.node} "${s.id}" is a ${s.shape} and final: the double outline is a rectangle's (use a box)`);
    for (const t of transitions) {
        const s = states.find(x => x.id === t.from);
        if (t.from === t.to && (s?.shape === 'diamond' || s?.shape === 'pill'))
            throw new Error(`${w.who}: a ${s.shape} cannot loop to itself ("${t.from}": the loop leaves from the side of a rectangle)`);
    }
    for (const t of transitions)
        if (t.tone !== undefined && !['danger', 'accent', 'muted'].includes(t.tone))
            throw new Error(`${w.who}: ${w.edge} ${t.from} -> ${t.to} has tone ${String(t.tone)} (use danger, accent or muted)`);
    if (opts.focus !== undefined)
        ({ states, transitions } = focusGraph(states, transitions, opts.focus, w.who));
    const band = { type: 'states', ...(flavor ? { flavor } : {}), states: states.map(s => s.icon === undefined ? s : { ...s, iconGlyph: resolveIcon(s.icon, w.who + ' ' + w.node + ' "' + s.id + '" icon') }), transitions: [...transitions], ...(opts.dir === undefined ? {} : { dir: opts.dir }), ...(opts.initial === undefined ? {} : { initial: opts.initial }), ...(opts.maxNodeW === undefined ? {} : { maxNodeW: opts.maxNodeW }), ...(returns === undefined ? {} : { returns }), ...(flavor === 'flowchart' && opts.dir === undefined && !arrange ? { defaultDir: 'down' } : {}), ...(arrange ? { arrange } : {}), ...(numbered ? { numbered: true } : {}), ...(opts.straighten === undefined ? {} : { straighten: opts.straighten }), ...(opts.id === undefined ? {} : { id: opts.id }), ...scopeOpt(opts, w.who), ...revealOf(opts) };
    if (opts.focus !== undefined && band.initial !== undefined)
        band.initialTone = resolveFocus(opts.focus, states.map(x => x.id), w.who).has(states.findIndex(x => x.id === band.initial)) ? 'accent' : 'muted';
    return withAnchors(withHandle(band, opts.id), states.map(s => s.id));
}
const FLOW_SHAPE = { process: undefined, decision: 'diamond', terminator: 'pill' };
const FLOW_NODE_KEYS = ['id', 'label', 'sub', 'kind', 'tone', 'icon'];
export function flowchart(nodes, edges, opts = {}) {
    if (!Array.isArray(nodes) || nodes.length === 0)
        throw new Error('flowchart(nodes, edges) needs at least one node');
    if ('initial' in opts)
        throw new Error("flowchart(): has no `initial`: start with a node of kind 'terminator'");
    const items = nodes.map(n => {
        const extra = Object.keys(n).filter(k => !FLOW_NODE_KEYS.includes(k));
        if (extra.length)
            throw new Error(`flowchart(): node "${n.id}" has an unknown option ${extra.map(k => `'${k}'`).join(', ')} (id, label, sub, kind, tone, icon)`);
        if (n.kind !== undefined && !(n.kind in FLOW_SHAPE))
            throw new Error(`flowchart(): node "${n.id}" has kind ${String(n.kind)} (use 'process', 'decision' or 'terminator')`);
        const { kind: _kind, ...rest } = n, kind = n.kind ?? 'process', shape = FLOW_SHAPE[kind];
        return { ...rest, ...(shape === undefined ? {} : { shape }) };
    });
    return statesBandOf(items, edges, opts, 'flowchart');
}
const LADDER_STEP_KEYS = ['q', 'yes', 'sub', 'tone', 'yesLabel', 'noLabel'], LADDER_END_KEYS = ['label', 'sub', 'tone'], LADDER_OPT_KEYS = ['yes', 'no', 'question', 'numbered', 'maxNodeW', 'id', 'scope', 'reveal', 'until'];
export function decisionLadder(steps, otherwise, opts = {}) {
    const bad = (m) => { throw new Error(`decisionLadder(): ${m}`); };
    // `blank`: '' is allowed (the words on the arrows, a second line)
    const text = (v, of, blank = false) => typeof v === 'string' && (blank || v.trim()) ? v : bad(`${of} must be ${blank ? "text ('' for none)" : 'text'} (got ${String(v)})`);
    const only = (o, ok, of, hint = '') => {
        if (typeof o !== 'object' || o === null || Array.isArray(o))
            bad(`${of} must be an object {${ok.join(', ')}} (got ${String(o)})`);
        const x = Object.keys(o).filter(k => !ok.includes(k));
        if (x.length)
            bad(`${of} has no option ${x.map(k => `'${k}'`).join(', ')} (${ok.join(', ')})${hint}`);
    };
    if (!Array.isArray(steps) || !steps.length)
        bad('needs at least one step');
    const end = typeof otherwise === 'string' ? { label: otherwise } : otherwise;
    only(end, LADDER_END_KEYS, '`otherwise`');
    text(end.label, '`otherwise`');
    if (end.sub !== undefined)
        text(end.sub, '`otherwise` sub', true);
    only(opts, LADDER_OPT_KEYS, 'the options', ': the ladder is always two columns, the questions down the left, so dir / focus / returns do not apply');
    if (opts.question !== undefined && opts.question !== 'box' && opts.question !== 'diamond')
        bad(`question must be 'box' or 'diamond' (got ${String(opts.question)})`);
    if (opts.numbered !== undefined && typeof opts.numbered !== 'boolean')
        bad(`numbered must be true or false (got ${String(opts.numbered)})`);
    if (opts.numbered && opts.question === 'diamond')
        bad("numbered needs question: 'box' (the badge sits at the left of a box; a diamond has no room for it)");
    const words = [opts.yes ?? 'はい', opts.no ?? 'いいえ'].map((v, k) => text(v, ['yes', 'no'][k], true));
    const items = [], edges = [];
    const arrow = (from, to, label) => ({ from, to, ...(label ? { label } : {}) });
    steps.forEach((st, i) => {
        const at = `step ${i + 1}`, id = (p) => `${p}${i + 1}`;
        only(st, LADDER_STEP_KEYS, `${at} (each step is {q, yes, ...}: the question and the answer its yes leads to)`);
        text(st.q, `${at} q`);
        text(st.yes, `${at} yes`);
        for (const k of ['sub', 'yesLabel', 'noLabel'])
            if (st[k] !== undefined)
                text(st[k], `${at} ${k}`, true);
        items.push({ id: id('q'), label: st.q, ...(opts.question === 'diamond' ? { shape: 'diamond' } : {}) }, { id: id('a'), label: st.yes, ...(st.sub ? { sub: st.sub } : {}), ...(st.tone ? { tone: st.tone } : {}) });
        edges.push(arrow(id('q'), id('a'), st.yesLabel ?? words[0]), arrow(id('q'), i + 1 < steps.length ? `q${i + 2}` : 'otherwise', st.noLabel ?? words[1]));
    });
    items.push({ id: 'otherwise', label: end.label, ...(end.sub ? { sub: end.sub } : {}), ...(end.tone ? { tone: end.tone } : {}) });
    const { question: _question, yes: _yes, no: _no, numbered: _numbered, ...rest } = opts;
    return statesBandOf(items, edges, rest, 'flowchart', 'ladder', opts.numbered === true);
}
