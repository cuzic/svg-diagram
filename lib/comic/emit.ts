// The drawing of a comic() band (ADR 0074 D1 / D2 / D4): the panels, the characters, the bubbles and their tails, the blanks in
// their three states. Text widths come from the layout or the supplied value measurements.
import {escapeAttr, escapeXml} from '../emit-common.ts';
import {qualify, scopeOf} from '../scope-name.ts';
import {balloonPath} from './balloon-path.ts';
import {BADGE_OVERHANG, COLOR, FONT, FRAME, TAIL_HALF, metricsOf} from './constants.ts';
import {characterSvg} from './character.ts';
import {faceSvg} from './face.ts';
import {robotSvg} from './robot.ts';
import {slotSvg} from './slot-svg.ts';
import {slotValue} from './slot-values.ts';
import type {ValueTable} from './slot-values.ts';
import {fillTemplate, parseTemplate} from './template.ts';
import type {ComicLaidBubble, ComicLaidHead, ComicLaidPanel, LaidOutComic} from '../types/comic.ts';
import type {WidthOf} from '../types/core.ts';

const tintOf = (p: ComicLaidPanel): string => p.tint === 'warm' ? COLOR.warm : p.tint === 'cool' ? COLOR.cool : COLOR.paper;

const shouldersOut = (h: ComicLaidHead, p: ComicLaidPanel): boolean => h.cx - 56 < p.x || h.cx + 56 > p.x + p.w;

function personSvg(h: ComicLaidHead, p: ComicLaidPanel, characters: LaidOutComic['characters'], namespace: string, clipId: string): string {
  // Dots are reserved in comic ids. Escaping hyphens keeps the two components distinct when joined.
  const prefix = `ch-${namespace}${p.id.replaceAll('-', '.')}-${h.who.replaceAll('-', '.')}`;
  const look = h.look;
  // the shoulders are 112px wide: a person standing closer than 56px to a side of a narrow (row) panel is clipped to the panel's inner edge (see panelSvg)
  const builtIn = (drawing: string): string => `<g data-head="${h.id}"${shouldersOut(h, p) ? ` clip-path="url(#${clipId}-in)"` : ''}>${drawing}</g>`;
  switch (look.kind) {
    case 'asset': {
      const ch = characters[look.asset];
      const svg = ch && characterSvg(ch, h.expression, h, `${prefix}-`);
      // the layout names an asset only when it has the expression; a character that is not there after all is drawn as the default person
      // (unreachable in practice; kept as-is for byte identity)
      return svg ? `<g data-head="${h.id}" clip-path="url(#${clipId})">${svg}</g>` : builtIn(faceSvg(h, {kind: 'face', hue: 210, hair: 'short'}, p.y + p.h, prefix));
    }
    case 'face': return builtIn(faceSvg(h, look, p.y + p.h, prefix));
    case 'robot': return builtIn(robotSvg(h, look.hue, p.y + p.h, prefix));
    default: { const unknown: never = look; throw new Error(`no drawing for the look ${JSON.stringify(unknown)}`); }
  }
}

function panelSvg(p: ComicLaidPanel, characters: LaidOutComic['characters'], namespace: string, node: string, font: number = FONT): string {
  const clipId = `pc-${namespace}${p.id}`;
  // the inner edge of the frame's stroke (its inner half is inside the panel rectangle): one clip for the panel's built-in people whose shoulders leave it
  const inner = p.heads.some(h => shouldersOut(h, p)) ? `<clipPath id="${clipId}-in"><rect x="${p.x + FRAME / 2}" y="${p.y + FRAME / 2}" width="${p.w - FRAME}" height="${p.h - FRAME}"/></clipPath>` : '';
  const out = [`<g data-panel="${p.id}"><clipPath id="${clipId}"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/></clipPath>${inner}<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${tintOf(p)}" stroke="${COLOR.ink}" stroke-width="${FRAME}"${node}/>`];
  if (p.label !== undefined) {
    const x = p.x - BADGE_OVERHANG, y = p.y - BADGE_OVERHANG;
    const m = metricsOf(font);
    out.push(`<rect x="${x}" y="${y}" width="${m.badge}" height="${m.badge}" fill="${COLOR.ink}"/><text x="${x + m.badge / 2}" y="${y + m.badgeBase}" text-anchor="middle" font-size="${m.badgeText}" font-weight="700" fill="${COLOR.paper}">${escapeXml(p.label)}</text>`);
  }
  for (const h of p.heads) out.push(personSvg(h, p, characters, namespace, clipId));
  out.push('</g>');
  return out.join('');
}

/** The body and the tail are one closed path (lib/comic/balloon-path.ts). */
function outlineSvg(b: ComicLaidBubble, node: string): string {
  const {d} = balloonPath(b, b.kind, b.tail ? {tip: b.tail.tip, halfWidth: TAIL_HALF} : undefined);
  const style = b.kind === 'think' ? ' stroke-dasharray="6 3"' : '';
  return `<path d="${d}" fill="${COLOR.bubble}" stroke="${COLOR.ink}" stroke-width="${b.kind === 'shout' ? 3.5 : b.kind === 'narration' ? 2 : 2.5}" stroke-linejoin="round"${style}${node}/>`;
}

function bubbleSvg(b: ComicLaidBubble, blank: 'prompt' | 'line', node: (id: string) => string, values: ValueTable, widthOf?: WidthOf, font: number = FONT): string {
  const texts = new Map<string, string>();
  const slots = b.slots.map(s => {
    const value = slotValue(s, values);
    if (value) texts.set(s.id, value.text);
    return slotSvg(s, blank, node(s.id), value, widthOf, font);
  }).join('');
  const title = b.template && texts.size ? fillTemplate(parseTemplate(b.template), id => texts.get(id) ?? '＿＿') : b.title;
  return `<g data-bubble="${b.id}"><title>${escapeXml(title)}</title>${outlineSvg(b, node(b.id))}`
    + b.runs.map(r => `<text x="${r.x}" y="${r.y}" font-size="${font}" fill="${COLOR.ink}">${escapeXml(r.text)}</text>`).join('') + slots + '</g>';
}

export function renderComicBand(b: LaidOutComic, values: ValueTable = {}, widthOf?: WidthOf): string {
  const scope = scopeOf(b);
  // A leading hyphen reserves the scoped namespace. Scope names can contain characters that are unsafe in url(#id).
  const namespace = scope ? `-${scope.split('').map(c => c.charCodeAt(0).toString(16)).join('_')}-` : '';
  const node = (id: string) => b.nodeIds ? ` data-node="${escapeAttr(qualify(scope, id))}"` : '';
  return `<g data-comic="${b.layout}"><title>${escapeXml(b.title)}</title>${b.panels.map(p => panelSvg(p, b.characters, namespace, node(p.id), b.fontSize)).join('')}${b.bubbles.map(x => bubbleSvg(x, b.blank, node, values, widthOf, b.fontSize)).join('')}</g>`;
}
