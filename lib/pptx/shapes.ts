import {resolveBoxStyle} from '../box-style.ts';
import type {ToneEnv} from '../tokens.ts';
import {BOX_PAD_X, BOX_PAD_Y} from '../layout-util.ts';
import type {LaidOutDiagram} from '../types/index.ts';
import type {LaidOutBox} from '../types/text-bands.ts';
import type {FontWeight} from '../types/core.ts';
import {WRAP_SLACK_PX, emu, xfrm, solidFill, roundRectAdj, slackInsets, sp, attr, type Rect, type Fonts} from './xml.ts';
import {estimatedWidth} from './prims.ts';
import {paragraphsOf, pitchOf} from './text.ts';

/** What `boxXml` reads of a box: a layout box passes as is, a badge or label is built by `plainBox`. */
export type TextBox = Rect & Pick<LaidOutBox, 'tone' | 'dashed' | 'frame' | 'padX' | 'padY' | 'align' | 'wrappedRuns' | 'dim'> & {noWrap?: true; /** a banded group title's colour (ADR 0143) */ ink?: string};

/** The text-only box of a badge or label the layout does not carry as a box: one centred run on one line, never wrapped. */
export function plainBox(rect: Rect, text: string, o: {size: number; weight: FontWeight; tone: LaidOutBox['tone']; frame: boolean; padX: number; padY: number}, lines: readonly string[] = [text]): TextBox {
  return {...rect, ...(o.frame ? {} : {frame: false as const}), padX: o.padX, padY: o.padY, tone: o.tone, align: 'center', noWrap: true, wrappedRuns: [{text, size: o.size, weight: o.weight, mono: false, lines: [...lines], lineYs: lines.length === 1 ? [o.size] : lines.map((_, i) => (rect.h * (i + 0.5)) / lines.length + o.size * 0.35)}]};
}

/** A shape's fill and outline. */
const frameFill = (style: {fill: string; stroke: string; dashed?: boolean}, strokePx = 2.5): string => `${solidFill(style.fill)}<a:ln w="${emu(strokePx)}">${solidFill(style.stroke)}${style.dashed ? '<a:prstDash val="dash"/>' : ''}</a:ln>`;

/** `geom`: the shape's geometry in place of the rounded rectangle (a custGeom whose text area is the whole box, see prims.ts). */
export function boxXml(id: number, name: string, b: TextBox, day: LaidOutDiagram['day'], tones: ToneEnv, fonts: Fonts, geom?: string, strokePx = 2.5): string {
  const style = resolveBoxStyle(tones, b.tone, day, b.dashed);
  const px = b.padX ?? BOX_PAD_X, py = b.padY ?? BOX_PAD_Y;
  const frame = b.frame !== false;
  const al = b.align ?? 'left';
  const align = al === 'center' ? 'ctr' : al === 'right' ? 'r' : 'l';
  const paras = paragraphsOf(b.wrappedRuns, b.tone, day, tones, align, fonts, b.ink, b.dim);
  // the first baseline is lineYs[0] below the content top (the svg puts text at band.y + padY + lineYs[i]); with exact line spacing the
  // baseline sits ~0.8 of the pitch below the line's top -- that factor is what S2 measures on a real PowerPoint
  const first = b.wrappedRuns[0];
  const topInset = first ? Math.max(0, py + (first.lineYs[0] ?? 0) - pitchOf(first) * 0.8) : py;
  const fill = frame ? frameFill(style, strokePx) : '<a:noFill/><a:ln><a:noFill/></a:ln>';
  // the text area is wider than the layout's wrap width (WRAP_SLACK_PX): PowerPoint wraps a line that comes close to the width
  // a box whose padding cannot give the slack does not wrap when its widest line (estimated) comes within the slack of the edges
  // shortcut: an icon's or step badge's indent is not taken off the width; count it if such a box with no padding still wraps again
  const slack = b.noWrap ? undefined : slackInsets(px, px, align);
  const widest = Math.max(0, ...b.wrappedRuns.flatMap(r => r.lines.map(text => estimatedWidth({text, size: r.size}))));
  const noWrap = !slack || (slack.short && b.w - slack.l - slack.r - widest < WRAP_SLACK_PX);
  const ins = slack && !noWrap ? slack : {l: px, r: Math.max(0, px - 2)};
  return sp(id, name, `${xfrm(b)}${geom ?? `<a:prstGeom prst="${frame ? 'roundRect' : 'rect'}"><a:avLst>${frame ? `<a:gd name="adj" fmla="val ${roundRectAdj(b)}"/>` : ''}</a:avLst></a:prstGeom>`}${fill}`, `<a:bodyPr wrap="${noWrap ? 'none' : 'square'}" lIns="${emu(ins.l)}" tIns="${emu(topInset)}" rIns="${emu(ins.r)}" bIns="${emu(py)}" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras || '<a:p><a:endParaRPr lang="ja-JP"/></a:p>'}`);
}

/** The frame of a `group` band: an empty rounded rectangle the boxes inside sit on. */
export function groupFrameXml(id: number, name: string, r: Rect, tone: LaidOutBox['tone'], dashed: boolean | undefined, day: LaidOutDiagram['day'], tones: ToneEnv, stroke?: string): string {
  const style = resolveBoxStyle(tones, tone, day, dashed);
  if (stroke !== undefined) style.stroke = stroke;
  return sp(id, name, `${xfrm(r)}<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${roundRectAdj(r)}"/></a:avLst></a:prstGeom>${frameFill(style)}`, '<a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ja-JP"/></a:p>');
}

/** `p:grpSp` whose child coordinate space is the slide's own (chOff = off), so children keep their absolute positions. */
export function groupXml(id: number, name: string, r: Rect, inner: string): string {
  return `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${id}" name="${attr(name)}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="${emu(r.x)}" y="${emu(r.y)}"/><a:ext cx="${emu(r.w)}" cy="${emu(r.h)}"/><a:chOff x="${emu(r.x)}" y="${emu(r.y)}"/><a:chExt cx="${emu(r.w)}" cy="${emu(r.h)}"/></a:xfrm></p:grpSpPr>${inner}</p:grpSp>`;
}

/** An invisible rectangle standing in for an image band, so connectors can still glue to it. */
export function anchorXml(id: number, name: string, r: Rect): string {
  return sp(id, name, `${xfrm(r)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln>`, '<a:bodyPr/><a:lstStyle/><a:p/>');
}

/** A PNG picture carrying its SVG twin as `svgBlip` (PowerPoint 2016+ draws the SVG, older readers the PNG). */
export function picXml(id: number, name: string, r: Rect, pngRid: string, svgRid: string): string {
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${attr(name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${pngRid}"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${svgRid}"/></a:ext></a:extLst></a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(r)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}
