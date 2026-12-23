// tree(): an org chart / hierarchy. The nodes place themselves (graph-layout.ts layoutTree); each node is a box with a bold
// label and an optional muted sub line, wrapped to maxNodeW. Nodes with an id are anchors, so connect() can reach them.
import {textWidth, splitAtoms} from './atoms.ts';
import {layoutBalanced, layoutTree} from './graph-layout.ts';
import type {TreeLayout, TreeNode} from './graph-layout.ts';
import {layoutBrace, layoutFishbone, layoutHanging, layoutTimelineMap, mirror} from './map-layouts.ts';
import {fitLayout} from './fit-width.ts';
import {longestUnitWidth, wrapText} from './wrap.ts';
import type {FontFamily, ItemTag, Roles, TagTone, WidthOf, WrapEnv, WrapMode} from './types/core.ts';
import type {LaidOutTree, LaidOutTreeTag, TreeBand, TreeItem, TreeNodeText} from './types/diagrams.ts';
import type {Band} from './types/index.ts';

import {must} from './must.ts';
import {assignEdgeStyles, hasStyledEdge} from './tree-edge-style.ts';
export const PAD_X = 14;
const PAD_Y = 8, MIN_W = 88, GAP = 24, LEVEL_GAP = 44;

/** Every item of a tree in drawing order (a parent before its children). */
export function treeItems(root: TreeItem): TreeItem[] {
  const out: TreeItem[] = [];
  const walk = (n: TreeItem): void => { out.push(n); for (const c of n.children ?? []) walk(c); };
  walk(root);
  return out;
}

/** Every string a tree draws, registered before its geometry is calculated. */
export function treeTexts(band: TreeBand, roles: Roles): [string, number, number, FontFamily][] {
  const out: [string, number, number, FontFamily][] = [];
  for (const n of treeItems(band.root)) {
    for (const a of splitAtoms(n.label)) out.push([a, roles.body, 700, 'sans']);
    for (const a of splitAtoms(n.sub ?? '')) out.push([a, roles.note, 400, 'sans']);
    for (const t of normalizeTags(n.tags)) for (const a of splitAtoms(t.text)) out.push([a, tagMetrics(roles).f, 700, 'sans']);
  }
  return out;
}

/** A node's tags as written (ADR 0081 D4), each with its tone settled (a plain string is an accent tag). */
export interface TreeTag {text: string; tone: TagTone}
/** A list of tags as written, each with its tone settled (shared by tree items and cloud boxes; ADR 0087 D3). */
export function normalizeTags(tags: readonly ItemTag[] | undefined): TreeTag[] {
  return (tags ?? []).map(t => typeof t === 'string' ? {text: t, tone: 'accent' as const} : {text: t.text, tone: t.tone ?? 'accent' as const});
}
/** The sizes of a tree tag at the diagram's tag text size `f` (roles.tag, default 14): everything scales with s = f / 14. */
export function tagMetrics(roles: Roles): {f: number; h: number; base: number; padX: number; gap: number; below: number} {
  const f = roles.tag ?? 14, s = f / 14;
  return {f, h: Math.round(24 * s), base: Math.round(17 * s), padX: Math.round(8 * s), gap: Math.round(6 * s), below: Math.round(4 * s)};
}
/** `tagRowH`: the height the node's tag row takes at the top (0: no tags); `tagRow`: the tags with their widths. */
export interface NodeLines {label: string[]; sub: string[]; w: number; h: number; tagRowH?: number; tagRow?: (TreeTag & {w: number})[]}
const lineH = (s: number): number => Math.round(s * 1.4);

/** The wrapped texts (each a list of lines) that broke into several lines of 2.5 characters or fewer on average: what `fit: 'shrink'` squeezing a column too far does (rule shrink-narrow-text). Returns the joined texts, each once. */
export function narrowTexts(texts: string[][]): string[] {
  return texts.filter(lines => lines.length >= 3 && lines.join('').replace(/\s/g, '').length / lines.length <= 2.5).map(lines => lines.join('')).filter((t, i, a) => a.indexOf(t) === i);
}

/** `{narrow}` for a laid-out band, or nothing when no text broke that way (so a shrink that changed nothing leaves the band as it was). */
export function narrowField(texts: string[][]): {narrow?: string[]} { const n = narrowTexts(texts); return n.length ? {narrow: n} : {}; }

/** A node's text wrapped to maxW, and the box size it needs (bold label, muted sub line). Shared with states(). */
/** The widest katakana or Latin word of a text: a run of the characters `phrase` keeps whole (wrap.ts scriptRun: katakana with ー and ・, and
 *  half-width kana), or a word of letters and digits (the wrap breaks one wider than a line, ADR 0120 D1, so it needs the room as a katakana word does). */
export function katakanaWidth(text: string, widthOf: WidthOf, size: number, weight: 400 | 700): number {
  let widest = 0;
  for (const run of text.match(/[\u30A1-\u30FF\uFF66-\uFF9F]+|[A-Za-z0-9]+/g) ?? []) widest = Math.max(widest, splitAtoms(run).reduce((sum, a) => sum + widthOf(a, size, weight, 'sans'), 0));
  return widest;
}
/** The widest a keepWords floor may make a box (inner width) unless the component gives its own: a word past this breaks anyway. */
const KEEP_WORDS_CAP = 240;
/** The box a node's wrapped lines need: `tw` is the widest line. */
export function boxOf(label: string[], sub: string[], tw: number, roles: Roles): NodeLines {
  return {label, sub, w: Math.max(MIN_W, Math.ceil(tw + 2 * PAD_X)), h: 2 * PAD_Y + label.length * lineH(roles.body) + sub.length * lineH(roles.note)};
}
/** `mode`: the diagram's wrap mode; `floor`: whether the keepWords floor applies to this measurement (the diagram's keepWords, or the fit attempt's: see fitLayout). */
export function measureNode(label: string, sub: string | undefined, maxW: number, widthOf: WidthOf, roles: Roles, mode: WrapMode, floor: boolean, opts: {/** The widest inner width the keepWords floor may give this node (default 240): a task of a flow keeps to its own column width. */ keepWordsCap?: number; /** false: this node is not given the floor (a round node, a cloud's fixed column). */ keepWords?: boolean; /** ADR 0081: the tags of this node (a row at the top; the box only widens for it). */ tags?: readonly TreeTag[]} = {}): NodeLines {
  const L = roles.body, S = roles.note;
  let inner = maxW - 2 * PAD_X;
  if (floor && opts.keepWords !== false) { // keepWords (ADR 0029 D3): not narrower than the longest katakana word
    const word = Math.max(katakanaWidth(label, widthOf, L, 700), sub ? katakanaWidth(sub, widthOf, S, 400) : 0);
    inner = Math.max(inner, Math.min(Math.ceil(word), opts.keepWordsCap ?? KEEP_WORDS_CAP));
  }
  if (mode === 'bunsetsu') { // a box wide enough for its longest unit (up to 1.5 x maxNodeW; a longer unit breaks per character)
    const unit = Math.max(longestUnitWidth(splitAtoms(label), a => widthOf(a, L, 700, 'sans'), mode), sub ? longestUnitWidth(splitAtoms(sub), a => widthOf(a, S, 400, 'sans'), mode) : 0);
    inner = Math.max(inner, Math.min(Math.ceil(unit), Math.floor(1.5 * maxW) - 2 * PAD_X));
  }
  const lab = wrapText(label, {maxWidth: inner, atomWidth: a => widthOf(a, L, 700, 'sans'), mode});
  const sb = sub ? wrapText(sub, {maxWidth: inner, atomWidth: a => widthOf(a, S, 400, 'sans'), mode}) : [];
  const tw = Math.max(...lab.map(l => textWidth(widthOf, l, L, 700)), ...sb.map(l => textWidth(widthOf, l, S, 400)));
  return addTagRow(boxOf(lab, sb, tw, roles), opts.tags, widthOf, roles);
}

/** The tags with their pill widths, the width of the whole row (ADR 0087: the assumption's tag column; `addTagRow` keeps its own copy because routing the mindmap through this grew its bundle past the budget). */
export function tagRowOf(tags: readonly TreeTag[], widthOf: WidthOf, roles: Roles): {row: (TreeTag & {w: number})[]; rowW: number} {
  const m = tagMetrics(roles), row = tags.map(t => ({...t, w: Math.ceil(textWidth(widthOf, t.text, m.f, 700)) + 2 * m.padX}));
  return {row, rowW: row.reduce((sum, t) => sum + t.w, 0) + m.gap * (row.length - 1)};
}

/** A measured box with a top row for its tags: the box only widens for it (no tags: the box as it was). */
export function addTagRow(base: NodeLines, tags: readonly TreeTag[] | undefined, widthOf: WidthOf, roles: Roles): NodeLines {
  if (!tags?.length) return base;
  const m = tagMetrics(roles), row = tags.map(t => ({...t, w: Math.ceil(textWidth(widthOf, t.text, m.f, 700)) + 2 * m.padX}));
  const rowW = row.reduce((sum, t) => sum + t.w, 0) + m.gap * (row.length - 1), tagRowH = m.h + m.below;
  return {...base, w: Math.max(base.w, rowW + 2 * PAD_X), h: base.h + tagRowH, tagRowH, tagRow: row};
}

/** The centred text runs of a node laid in rectangle r. */
export function nodeRuns(r: {x: number; y: number; w: number}, l: NodeLines, roles: Roles): TreeNodeText[] {
  const L = roles.body, S = roles.note, out: TreeNodeText[] = [];
  let ty = r.y + PAD_Y + (l.tagRowH ?? 0);
  for (const line of l.label) { out.push({text: line, x: r.x + r.w / 2, y: ty + L, size: L, bold: true, muted: false}); ty += lineH(L); }
  for (const line of l.sub) { out.push({text: line, x: r.x + r.w / 2, y: ty + S, size: S, bold: false, muted: true}); ty += lineH(S); }
  return out;
}

/** The tags of a node laid in its rectangle: one centred row at the top, inside the padding. */
export function placeTags(r: {x: number; y: number; w: number}, row: (TreeTag & {w: number})[], roles: Roles): LaidOutTreeTag[] {
  const m = tagMetrics(roles), total = row.reduce((sum, t) => sum + t.w, 0) + m.gap * (row.length - 1), y = r.y + PAD_Y;
  let x = r.x + (r.w - total) / 2;
  return row.map(t => { const out = {text: t.text, tone: t.tone, x, y, w: t.w, h: m.h, size: m.f}; x += t.w + m.gap; return out; });
}

export function layoutTreeBand(band: TreeBand, x: number, y: number, w: number, widthOf: WidthOf, roles: Roles, env: WrapEnv, heightBudget?: number, /** The height a band node takes at a width (the layout shell measures it); without it a band node throws. */ bandHeight?: (band: Band, w: number) => number): LaidOutTree {
  const items = treeItems(band.root);
  const seen = new Set<string>();
  for (const n of items) {
    if (typeof n.label !== 'string' || !n.label.trim()) throw new Error('tree(): every node needs a label');
    if (n.id !== undefined) { if (seen.has(n.id)) throw new Error(`tree(): duplicate node id "${n.id}"`); seen.add(n.id); }
  }
  // node i of `items` is "n<i>" in the layout (ids of the band are the user's; the layout needs unique keys for all)
  const key = new Map<TreeItem, string>(items.map((n, i) => [n, `n${i}`]));
  const heights = new Map<Band, Map<number, number>>(); // fitLayout tries several widths: a band node is measured once per width
  const heightOf = (band: Band, w: number): number => {
    const byW = heights.get(band) ?? heights.set(band, new Map()).get(band) as Map<number, number>;
    const known = byW.get(w);
    if (known !== undefined) return known;
    const h = must(bandHeight)(band, w);
    byW.set(w, h);
    return h;
  };
  const widthProbeWork = env.budget
    ? 250 * items.reduce((n, item) => n + 1 + item.label.length + (item.sub?.length ?? 0), 0)
    : 0;
  // One whole attempt: the text wrapped at maxW, a plain tree growing `dirNow` (a balanced mindmap keeps its layout).
  const attemptWith = (dirNow: 'down' | 'right', maxW: number, floor: boolean) => {
    env.budget?.add(widthProbeWork);
    const lines = new Map<TreeItem, NodeLines>();
    const build = (n: TreeItem): TreeNode => {
      if (n.band) { // a band node keeps the width it was given; only its height is measured
        if (!bandHeight) throw new Error(`tree(): "${n.label}" is a band node, which this layout cannot place`);
        const bw = must(n.w), m = {label: [], sub: [], w: bw, h: heightOf(n.band, bw)};
        lines.set(n, m);
        return {id: must(key.get(n)), size: {w: m.w, h: m.h}, ...(n.children?.length ? {children: n.children.map(build)} : {})};
      }
      const m = measureNode(n.label, n.sub, maxW, widthOf, roles, env.nodeWrap ?? env.wrap, floor, n.tags ? {tags: normalizeTags(n.tags)} : {});
      lines.set(n, m);
      return {id: must(key.get(n)), size: {w: m.w, h: m.h}, ...(n.children?.length ? {children: n.children.map(build)} : {})};
    };
    const laidRoot = build(band.root);
    const sides = Object.fromEntries(Object.entries(band.sides ?? {}).map(([id, side]) => {
      const item = items.find(n => n.id === id);
      if (!item) throw new Error(`mindmap(): sides names unknown node id "${id}"`);
      if (!band.root.children?.includes(item)) throw new Error(`mindmap(): sides can pin only a child of the root ("${id}" is deeper)`);
      return [must(key.get(item)), side];
    }));
    const kind = band.balanced ? band.layout ?? 'radial' : dirNow;
    if (band.sides && kind !== 'radial') throw new Error(`mindmap(): sides applies to the radial layout (this is layout: '${kind}')`);
    const styled = band.edges !== undefined && band.edges !== 'elbow' && band.edges !== false;
    if (styled && !['radial', 'right', 'left', 'down', 'up'].includes(kind)) throw new Error(`mindmap(): edges: '${band.edges}' applies to the radial, right, left, down and up layouts (this is layout: '${kind}')`);
    // ADR 0081 D2: a tree with a styled line widens the segment that is the item's alone to 24px or more (a tree without one is laid out as before)
    const wide = hasStyledEdge(items);
    const levelGap = wide ? Math.max(Math.round(LEVEL_GAP * (env.space ?? 1)), 48) : Math.round(LEVEL_GAP * (env.space ?? 1));
    const grown = (dir: 'down' | 'right'): TreeLayout => layoutTree(laidRoot, {dir, gap: Math.round(GAP * (env.space ?? 1)), levelGap});
    const raw: TreeLayout = kind === 'radial' ? layoutBalanced(laidRoot, {gap: Math.round(GAP * (env.space ?? 1)), levelGap, sides})
      : kind === 'right' ? grown('right') : kind === 'left' ? mirror(grown('right'), 'x') : kind === 'down' ? grown('down') : kind === 'up' ? mirror(grown('down'), 'y')
      : kind === 'org' ? layoutHanging(laidRoot, wide ? {rowFirst: true, indent: 38, rowTop: laidRoot.size.h + 46, bus: true} : {rowFirst: true}) : kind === 'list' ? layoutHanging(laidRoot, wide ? {indent: 38} : {})
      : kind === 'brace' ? layoutBrace(laidRoot) : kind === 'fishbone' ? layoutFishbone(laidRoot) : layoutTimelineMap(laidRoot);
    // the line style: straight or smooth instead of the elbow (the first and last point of each line, the smooth one along the way the tree grows)
    const along: 'x' | 'y' = kind === 'down' || kind === 'up' ? 'y' : 'x';
    const {braces: _braces, ...bare} = raw;
    const tree: TreeLayout = band.edges === false ? {...bare, edges: bare.edges.filter(e => e.bold)} : !styled ? raw : {...raw, edges: raw.edges.map(e => ({...e, points: [must(e.points[0]), must(e.points[e.points.length - 1])], ...(band.edges === 'curve' ? {curve: along} : {})}))};
    return {size: {w: tree.w, h: tree.h}, score: {crossings: 0, bends: 0}, tree, lines, kind};
  };
  const explicitDir = !band.balanced && band.dir !== undefined && band.dir !== 'auto';
  const start: 'down' | 'right' = band.dir === 'right' ? 'right' : 'down';
  const balancedHint = band.balanced ? (['org', 'timeline', 'fishbone', 'down', 'up'].includes(band.layout ?? 'radial') ? "layout: 'list', 'right' or 'left'" : 'fewer branches') : undefined;
  const autoWidth = band.maxNodeW === 'auto';
  const fitted = fitLayout({
    who: band.balanced ? 'mindmap()' : 'tree()', w, start, keepWords: env.keepWords, ...(band.balanced ? {noDir: true} : {}), ...(band.balanced ? {axisKept: `another layout (a mindmap keeps its layout: '${band.layout ?? 'radial'}')`} : {alt: start === 'down' ? 'right' as const : 'down' as const}),
    explicitDir, mode: autoWidth || band.dir === 'auto' ? 'auto' : 'omitted', autoWidth, ...(band.maxNodeW === undefined || autoWidth ? {} : {maxNodeW: band.maxNodeW as number}),
    build: attemptWith, best: band.dir === 'auto' && !band.balanced, ...(heightBudget === undefined ? {} : {heightBudget}),
    ...(items.some(n => n.tags?.length) ? {tagsHint: true} : {}),
    ...(balancedHint ? {fix: `write ${balancedHint}${balancedHint.startsWith('layout') ? '' : ', or a wider figure'}`} : {}),
  });
  const {tree, lines} = fitted.result, fitApplied = fitted.applied;
  const dx = x + (w - tree.w) / 2, dy = y;
  const out: LaidOutTree = {
    type: 'tree', id: band.id, reveal: band.reveal, ...(band.until === undefined ? {} : {until: band.until}), x, y, w, h: tree.h,
    nodes: [], edges: [], texts: [], anchors: [], labelBoxes: [],
    ...(fitApplied.length ? {fitApplied} : {}), mindmap: band.balanced,
  };
  const parentOf = new Map<TreeItem, number>(items.flatMap((n, i) => (n.children ?? []).map(c => [c, i] as const)));
  for (const n of items) {
    const p = must(tree.nodes.get(must(key.get(n)))), l = must(lines.get(n)), up = parentOf.get(n);
    const r = {x: p.x + dx, y: p.y + dy, w: p.w, h: p.h};
    out.nodes.push({...r, tone: n.tone ?? 'plain', ...(n.band ? {band: true as const} : {}), ...(n.id ? {id: n.id} : {}), ...(up === undefined ? {} : {parent: up}), ...(l.tagRow ? {tags: placeTags(r, l.tagRow, roles)} : {})});
    if (n.id) out.anchors.push({id: n.id, ...r});
    if (n.band) continue; // the band draws its own text, and is checked as a band
    out.texts.push(...nodeRuns(r, l, roles));
    out.labelBoxes.push({label: n.label, ...r});
  }
  const indexOf = new Map(items.map((n, i) => [must(key.get(n)), i]));
  const funnels = items.some(n => n.from !== undefined);
  const ends = (e: {from: string; to: string}) => ({...(indexOf.has(e.from) ? {from: must(indexOf.get(e.from))} : {}), ...(indexOf.has(e.to) ? {to: must(indexOf.get(e.to))} : {})});
  for (const e of tree.edges) out.edges.push({points: e.points.map(p => ({x: p.x + dx, y: p.y + dy})), ...ends(e), ...(e.curve ? {curve: e.curve} : {}), ...(e.bold ? {bold: true} : {}), ...(band.focused && indexOf.has(e.to) && items[must(indexOf.get(e.to))]?.focusLit ? {lit: true as const} : {}), ...(funnels && indexOf.has(e.to) ? {child: must(indexOf.get(e.to))} : {})});
  assignEdgeStyles(out.edges, e => e.to === undefined ? undefined : items[e.to], band.focused === true);
  if (tree.braces?.length) out.braces = tree.braces.map(({of, ...b}) => ({...b, x: b.x + dx, tipX: b.tipX + dx, y1: b.y1 + dy, y2: b.y2 + dy, ymid: b.ymid + dy, ...(of !== undefined && indexOf.has(of) ? {of: must(indexOf.get(of))} : {})}));
  return out;
}
