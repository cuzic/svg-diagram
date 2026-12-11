// The built-in robot (ADR 0117 D3): a rounded square head with an antenna and two ear bolts, all inside the person's head circle (radius HEAD_R), so the
// bubbles, the tails, the chat avatar's round crop and the layout treat it as a person. The face is on a dark screen in light marks (paper and ink swapped),
// one shape per expression of the 8. The shoulders are a person's, painted as a torso plate, with a neck under the head.
//
// The boundaries between two fills (the head on the neck and the torso, the neck on the torso, the screen and the chest plate on their parts) are drawn
// in three layers, as the person's are (lib/comic/face.ts); the light marks on the screen have no keyline (light on dark is seen alone). The colours are
// rgb() / hsl(), never #rrggbb: a comic keeps its colours in the dark appearance, whose recolouring maps hexes only.
import {COLOR, f1} from './constants.ts';
import type {ComicExpression, ComicLaidHead} from '../types/comic.ts';

/** Half the side of the head (s) and the radius of its corners (c): the head is inside the HEAD_R circle when (s - c)·√2 + c ≦ HEAD_R. */
export const ROBOT_HALF = 27;
export const ROBOT_CORNER = 11;
/** The antenna: a stem from the top of the head up to a ball, centred over the head (ball centre's height over the head centre, and its radius). */
export const ROBOT_ANTENNA = {y: 32.5, r: 2.5} as const;
/** The ink outline of the antenna ball: with half of it, the ball still ends inside the circle (y + r + stroke / 2 ≦ HEAD_R). */
export const ROBOT_ANTENNA_STROKE = 2;
/** The ear bolts on the sides: from the head's side out to `out`, `half` up and down from the centre. */
export const ROBOT_EAR = {out: 31.5, half: 7} as const;

const INK_W = 2.5;
const n = f1;
const path = (d: string, paint: string): string => `<path d="${d}" ${paint}/>`;
const fill = (d: string, color: string): string => path(d, `fill="${color}"`);
const ink = (d: string): string => path(d, `fill="none" stroke="${COLOR.ink}" stroke-width="${INK_W}"`);
/** A boundary in three layers: the paper keyline, then the ink line on it. */
const keyed = (d: string): string => path(d, `fill="none" stroke="${COLOR.paper}" stroke-width="${INK_W + 3}"`) + ink(d);
/** A part on paper: its fill and its outer edge in ink. */
const part = (d: string, color: string): string => fill(d, color) + ink(d);

/** The robot's paints from its hue: a light head and torso, a mid-tone neck and bolts, a dark screen, light marks. */
export const robotPaint = (hue: number): {shell: string; joint: string; screen: string; light: string} =>
  ({shell: `hsl(${hue} 24% 86%)`, joint: `hsl(${hue} 16% 60%)`, screen: `hsl(${hue} 38% 19%)`, light: `hsl(${hue} 90% 82%)`});

/** A rounded rectangle as a path. */
const rounded = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${n(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${n(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${n(2 * r - h)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

/** A filled disc as a path (the robot's shapes are paths: they are its own, not boxes placed on the 4px grid). */
const disc = (x: number, y: number, r: number): string => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

/** The face on the screen: two eyes and a mouth in the light colour, by expression. */
function screenFace(kind: ComicExpression, cx: number, cy: number, light: string): string {
  const ey = cy - 4, my = cy + 9, ex = 9;
  const line = (d: string, w = 3): string => path(d, `fill="none" stroke="${light}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`);
  const pill = (x: number, y: number, w = 5, h = 8): string => fill(rounded(x - w / 2, y - h / 2, w, h, w / 2), light);
  const eye = (s: -1 | 1): string => {
    const x = cx + s * ex;
    switch (kind) {
      case 'smile': case 'laugh': return line(`M${n(x - 4.5)} ${n(ey + 2)}q4.5 -7 9 0`);
      case 'surprise': return line(disc(x, ey, 4.5), 2.5);
      case 'worry': case 'sad': return pill(x, ey + 2.5, 5, 5);
      case 'angry': return line(`M${n(x - s * 4.5)} ${n(ey - 2.5)}L${n(x + s * 4.5)} ${n(ey + 2.5)}`, 3.5);
      case 'think': return pill(x - 3.5, ey - 2);
      default: return pill(x, ey);
    }
  };
  const mouth = ({
    neutral: line(`M${cx - 6} ${my}h12`),
    smile: line(`M${cx - 7} ${my - 2}q7 7 14 0`),
    laugh: fill(`M${cx - 8} ${my - 3}h16a8 8 0 0 1 -16 0Z`, light),
    surprise: line(`M${cx - 3.5} ${my + 1}a3.5 4.5 0 1 0 7 0a3.5 4.5 0 1 0 -7 0Z`, 2.5),
    worry: line(`M${cx - 7} ${my + 2}q3.5 -4 7 0t7 0`, 2.5),
    angry: line(`M${cx - 6} ${my + 3}l3 -3l3 3l3 -3l3 3`, 2.5),
    // the eyes look up to one side, and "…" runs at the screen's other edge
    think: line(`M${cx - 9} ${my}h7`) + fill([8, 12, 16].map(dx => disc(cx + dx, my + 4, 1.5)).join(''), light),
    sad: line(`M${cx - 7} ${my + 4}q7 -7 14 0`),
  } satisfies Record<ComicExpression, string>)[kind];
  return eye(-1) + eye(1) + mouth;
}

/**
 * One robot: the torso (cut by the panel's bottom edge), the neck, the head with its antenna and ear bolts, the screen with the face. Same frame as the
 * person's faceSvg: the head's centre is (cx, cy), and `idPrefix` makes the clip paths unique.
 */
export function robotSvg(h: Pick<ComicLaidHead, 'cx' | 'cy' | 'expression'>, hue: number, bottom: number, idPrefix: string): string {
  const {cx, cy} = h, s = ROBOT_HALF, c = ROBOT_CORNER, p = robotPaint(hue);
  const body = `M${cx - 56} ${bottom}c0 -34 20 -50 56 -50s56 16 56 50z`;
  const head = rounded(cx - s, cy - s, 2 * s, 2 * s, c);
  const neck = `M${cx - 9} ${cy + s - 4}h18v12h-18Z`;
  const ear = (side: -1 | 1): string => {
    const x0 = side < 0 ? cx - ROBOT_EAR.out : cx + s - 2;
    return rounded(x0, cy - ROBOT_EAR.half, ROBOT_EAR.out - s + 2, 2 * ROBOT_EAR.half, 2);
  };
  const ears = ear(-1) + ear(1);
  const screen = rounded(cx - 20, cy - 17, 40, 35, 7);
  const plate = rounded(cx - 18, cy + 42, 36, 22, 4);
  const bodyClip = `${idPrefix}-body`, silClip = `${idPrefix}-sil`;
  const ballY = n(cy - ROBOT_ANTENNA.y);
  return `<g data-face="${h.expression}" data-robot="">`
    + `<defs><clipPath id="${bodyClip}"><path d="${body}"/></clipPath><clipPath id="${silClip}"><path d="${body}"/><path d="${neck}"/><path d="${ears}"/></clipPath></defs>`
    // the torso with its chest plate, then the neck on it
    + part(body, p.shell) + fill(plate, p.screen) + keyed(plate) + fill(disc(cx - 7, cy + 53, 3) + disc(cx + 7, cy + 53, 3), p.light)
    + `${part(neck, p.joint)}<g clip-path="url(#${bodyClip})">${keyed(neck)}</g>`
    // the antenna and the ear bolts, then the head over them; where the head lies on the neck, the torso or a bolt, a boundary in three layers
    + ink(`M${cx} ${cy - s}V${n(cy - ROBOT_ANTENNA.y)}`) + path(disc(cx, ballY, ROBOT_ANTENNA.r), `fill="${p.light}" stroke="${COLOR.ink}" stroke-width="${ROBOT_ANTENNA_STROKE}"`)
    + part(ears, p.joint) + `${part(head, p.shell)}<g clip-path="url(#${silClip})">${keyed(head)}</g>`
    // the screen on the head (three layers), and the face on it in light marks
    + fill(screen, p.screen) + keyed(screen)
    + screenFace(h.expression, cx, cy, p.light)
    + '</g>';
}
