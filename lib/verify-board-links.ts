import {headAt} from './board-link.ts';
import {connectSegmentHits} from './connect-geometry.ts';
import type {LaidOutDiagram} from './types/index.ts';
import type {BoardLink, BoardLoop} from './board-link.ts';
import {must} from './must.ts';
import {SourceRef} from './source-ref.ts';
import type {LaidOutConnect} from './types/containers.ts';
import type {Point, Rect} from './types/core.ts';
import type {CheckRect, Issue} from './types/verdicts.ts';
import {issueAt, outsideBox, rectOverlap} from './verify-base.ts';

type Segment = readonly [Point, Point];
type Entry = {link: LaidOutConnect; meta: BoardLink; legs: Segment[]};
const PARALLEL_DISTANCE = 6;
const PARALLEL_LENGTH = 8;

const boardLinkSource = ({part, index}: BoardLink, field: 'route' | 'label'): SourceRef =>
  new SourceRef(undefined, `${part}.links[${index}].${field}`);

const BOARD_LABEL_FIX = 'ラベルを短くするか省くか、箱の body に書いてください';

function oppositeFix({opposite}: BoardLoop): string {
  return opposite ? `両端を反対側 (${opposite}) にするか、` : '';
}

function boardObstacleFix(loop: BoardLoop, rect: CheckRect): string {
  if ((rect.id !== null && loop.between.has(rect.id)) || rect.holds?.some(id => loop.between.has(id))) {
    return `${oppositeFix(loop)}箱を並べ替えてください`;
  }
  return loop.side === 'bottom' ? 'rowGap を広げてください' : 'gap を広げてください';
}

/** Clip the centreline to the interior of the label or box, including diagonal lines. */
function throughRect([a, b]: Segment, r: Rect): boolean {
  let start = 0, end = 1;
  for (const [p, q, lo, hi] of [[a.x, b.x, r.x, r.x + r.w], [a.y, b.y, r.y, r.y + r.h]] as const) {
    if (p === q) {
      if (p <= lo || p >= hi) return false;
      continue;
    }
    const u = (lo - p) / (q - p), v = (hi - p) / (q - p);
    start = Math.max(start, Math.min(u, v));
    end = Math.min(end, Math.max(u, v));
  }
  return start < end;
}

/** A board loop is orthogonal, so only horizontal or vertical runs of the other link can be parallel to it. */
function parallel([a, b]: Segment, [c, d]: Segment): boolean {
  const near = (axis: 'x' | 'y', across: 'x' | 'y') => a[across] === b[across] && c[across] === d[across]
    && Math.abs(a[across] - c[across]) < PARALLEL_DISTANCE
    && Math.min(Math.max(a[axis], b[axis]), Math.max(c[axis], d[axis])) - Math.max(Math.min(a[axis], b[axis]), Math.min(c[axis], d[axis])) >= PARALLEL_LENGTH;
  return near('x', 'y') || near('y', 'x');
}

function sharedLoopLeg(a: Entry, b: Entry, i: number, j: number): boolean {
  const x = a.meta.loop, y = b.meta.loop;
  if (!x || !y || x.side !== y.side) return false;
  const atEnd = (entry: Entry, k: number) => k === 0 ? 'from' : k === entry.legs.length - 1 ? 'to' : undefined;
  const s = atEnd(a, i), t = atEnd(b, j);
  if (!s || !t || (s === t) !== (x.forward === y.forward)) return false;
  const idOf = (c: LaidOutConnect, end: 'from' | 'to') => end === 'from' ? c.fromId : c.toId;
  return idOf(a.link, s) === idOf(b.link, t) && headAt(a.link.arrow, s) === headAt(b.link.arrow, t);
}

function overlapFix(a: Entry, b: Entry, loop: BoardLoop, rects: readonly CheckRect[]): string {
  const opposite = oppositeFix(loop);
  const other = [a, b].find(e => e.link.route === 'elbow' && !e.link.fromVia && !e.link.toVia);
  const gap = loop.side === 'bottom' ? 'rowGap' : 'gap や rowGap';
  let straight = '';
  if (other) {
    const line: Segment = [other.link.from, other.link.to];
    const looping = other === a ? b : a;
    if (!rects.some(r => throughRect(line, r)) && !looping.legs.some(leg => parallel(line, leg))) {
      straight = `links[${other.meta.index}] の route を straight にするか、`;
    }
  }
  return `${opposite}${gap} を変えて曲がり角をずらすか、${straight}矢印を減らしてください`;
}

function checkLoopRoom({link, meta}: Entry, loop: BoardLoop, canvas: Rect, rects: readonly CheckRect[], issues: Issue[]): void {
  const routeLoc = boardLinkSource(meta, 'route'), labelLoc = boardLinkSource(meta, 'label');
  for (const rect of rects) {
    if (link.pathSegments.some(segment => connectSegmentHits(link, segment, rect))) {
      issues.push(issueAt(`回り込む矢印の線が「${rect.label}」に重なります。${boardObstacleFix(loop, rect)}`, routeLoc, rect.loc));
    }
    if (link.labelBox && rectOverlap(link.labelBox, rect)) {
      issues.push(issueAt(`回り込む矢印のラベルが「${rect.label}」に重なります。${BOARD_LABEL_FIX}`, labelLoc, rect.loc));
    }
  }
  const fix = '回り込む側の areas の端に空の列 (.) を足してください';
  if (link.pathSegments.some(segment => outsideBox(segment, canvas))) {
    issues.push(issueAt(`回り込む矢印の線が図の外にはみ出します。${fix}`, routeLoc));
  } else if (link.labelBox && outsideBox(link.labelBox, canvas)) {
    issues.push(issueAt(`回り込む矢印のラベルが図の外にはみ出します。${fix}`, labelLoc));
  }
}

export function checkBoardLinks(diagram: LaidOutDiagram, rects: readonly CheckRect[]): Issue[] {
  const canvas = {x: 0, y: 0, w: diagram.width, h: diagram.canvasHeight};
  const boards = new Map<string, Entry[]>();
  for (const link of diagram.connects) {
    const meta = link.boardLink;
    if (!meta) continue;
    const legs = link.points.slice(1).map((p, i): Segment => [must(link.points[i]), p]);
    const entry = {link, meta, legs};
    const board = boards.get(meta.part);
    if (board) board.push(entry);
    else boards.set(meta.part, [entry]);
  }
  const issues: Issue[] = [];
  for (const board of boards.values()) {
    board.sort((a, b) => a.meta.index - b.meta.index);
    for (const [j, b] of board.entries()) {
      const label = b.link.labelBox;
      if (b.meta.loop) {
        checkLoopRoom(b, b.meta.loop, canvas, rects, issues);
        if (label) {
          const crosses = board.find(a => (a !== b || !b.link.chip) && a.legs.some(leg => throughRect(leg, label)));
          if (crosses) issues.push(issueAt(`links[${crosses.meta.index}] の線が回り込む矢印のラベルを通ります。${BOARD_LABEL_FIX}`, boardLinkSource(b.meta, 'label')));
        }
      }
      for (const a of board.slice(0, j)) {
        const target = b.meta.loop ? b : a, loop = target.meta.loop;
        if (!loop || !a.legs.some((s, i) => b.legs.some((t, k) => parallel(s, t) && !sharedLoopLeg(a, b, i, k)))) continue;
        const other = target === b ? a : b;
        issues.push(issueAt(`links[${other.meta.index}] の線と近い間隔で平行に走り、1 本に見えます。${overlapFix(a, b, loop, rects)}`, boardLinkSource(target.meta, 'route')));
      }
    }
  }
  return issues;
}
