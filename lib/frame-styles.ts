// Named group frames (ADR 0088 D1, U9): diagram({frameStyles}) and .svg-diagram.json "frameStyles".
// A style gives a group's icon, outline colour, tone, dash and title ink by name; values written on the
// group win, then the style's, then the group's defaults. The title ink is decided after the tone.
// A style is validated when a group uses it (at resolve time), with the group's own checks, so bundles
// whose groups never name a style pay the resolver only; the config file checks every style eagerly.
// Only bands/group.ts reaches this from a selective bundle (through its resolveFrameStyles hook);
// the shared paths ask the definition, so a bundle without groups leaves this whole module out.
import {resolveIcon} from './icon-registry.ts';
import {assertNoMarkOnBand} from './rich.ts';
import {checkStroke} from './dsl/group.ts';
import {assertFrameTone, assertOneOf, EMPHASIS_TONES, TEXT_TONES} from './dsl/shared.ts';
import type {FrameStyle, FrameStyles, GroupBand, GroupStroke} from './types/containers.ts';
import type {BoxTone} from './types/text-bands.ts';

const STYLE_KEYS: readonly string[] = ['icon', 'stroke', 'tone', 'dashed', 'titleTone', 'header'];

/** One named style, validated and normalised (lower-case hex). `at` names the style for messages. */
function checkFrameStyle(style: unknown, at: string): FrameStyle {
  if (typeof style !== 'object' || style === null || Array.isArray(style)) throw new Error(`${at} must be an object like {icon, stroke, tone, dashed, titleTone, header}`);
  const s = style as Record<string, unknown>;
  for (const k of Object.keys(s)) if (!STYLE_KEYS.includes(k)) throw new Error(`${at}: unknown key "${k}" (one of ${STYLE_KEYS.join(', ')})`);
  const o: FrameStyle = {};
  if (s['icon'] !== undefined) {
    if (typeof s['icon'] !== 'string' || !s['icon']) throw new Error(`${at}.icon must be a non-empty icon name (got ${JSON.stringify(s['icon'])})`);
    o.icon = s['icon'] as FrameStyle['icon'];
  }
  if (s['stroke'] !== undefined) {
    const {stroke, strokeDark} = checkStroke(s['stroke'] as GroupStroke, `${at}.stroke`);
    o.stroke = strokeDark === undefined ? stroke : {light: stroke, dark: strokeDark};
  }
  if (s['tone'] !== undefined) {
    assertOneOf(s['tone'], EMPHASIS_TONES, `${at}.tone`);
    assertFrameTone(s['tone'] as string, at);
    o.tone = s['tone'] as BoxTone;
  }
  if (s['dashed'] !== undefined) {
    if (typeof s['dashed'] !== 'boolean') throw new Error(`${at}.dashed must be true or false (got ${JSON.stringify(s['dashed'])})`);
    o.dashed = s['dashed'];
  }
  if (s['titleTone'] !== undefined) {
    assertOneOf(s['titleTone'], TEXT_TONES, `${at}.titleTone`);
    o.titleTone = s['titleTone'] as FrameStyle['titleTone'];
  }
  if (s['header'] !== undefined) {
    assertOneOf(s['header'], ['text', 'band'], `${at}.header`);
    o.header = s['header'] as FrameStyle['header'];
  }
  return o;
}

/** Validate a `frameStyles` value wholesale (the config file's; node only). Returns it normalised. */
export function checkFrameStyles(input: unknown, where: string): FrameStyles {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error(`${where} must be an object like {'private-subnet': {stroke: '#00a4a6'}}`);
  const out: FrameStyles = {};
  for (const [name, v] of Object.entries(input)) out[name] = checkFrameStyle(v, `${where}['${name}']`);
  return out;
}

/** The project's frameStyles with a diagram's own on top, per name (a diagram's style replaces the project's whole). */
export function mergeFrameStyles(base: FrameStyles | undefined, own: FrameStyles | undefined): FrameStyles | undefined {
  if (!base) return own;
  if (!own) return base;
  return {...base, ...own};
}

/**
 * Fill one group's frameStyle (group-written > style > group default), in place. The used style is
 * validated here, so every entry (diagram, config, renderBands) is checked alike. The title ink stays
 * unset when neither writes it, so the layout derives it from the resolved tone (accent for accent).
 * Throws for an unknown name, and for a style icon without a title to sit beside.
 */
export function resolveGroupFrameStyle(data: GroupBand, styles: FrameStyles | undefined, selective = false): void {
  const name = data.frameStyle;
  if (name === undefined) return;
  const raw = styles?.[name];
  if (raw === undefined) throw new Error(`frameStyle '${name}' is unknown (write it in ${selective ? 'renderBands({frameStyles})' : 'diagram({frameStyles}) or .svg-diagram.json "frameStyles"'})`);
  const style = checkFrameStyle(raw, `frameStyle '${name}'`);
  if (data.icon === undefined && style.icon !== undefined) {
    data.icon = style.icon;
    data.iconGlyph = resolveIcon(style.icon, `frameStyle '${name}'`);
  }
  if (data.stroke === undefined && style.stroke !== undefined) {
    if (typeof style.stroke === 'string') data.stroke = style.stroke;
    else { data.stroke = style.stroke.light; data.strokeDark = style.stroke.dark; }
  }
  if (data.tone === undefined) data.tone = style.tone ?? 'muted';
  if (data.dashed === undefined) {
    if (style.dashed !== undefined) data.dashed = style.dashed;
    else if (data.tone === 'plain') data.dashed = true;
  }
  if (data.titleTone === undefined && style.titleTone !== undefined) data.titleTone = style.titleTone;
  if (data.header === undefined && style.header !== undefined) data.header = style.header;
  assertNoMarkOnBand(data.header, data.spans?.title, `group({frameStyle: '${name}'}) title`);
  if (data.header === 'band' && !data.title) throw new Error(`group({frameStyle: '${name}'}) needs a title — the style's header: 'band' is the title's strip`);
  if (data.icon !== undefined && !data.title) throw new Error(`group({frameStyle: '${name}'}) needs a title — the icon sits left of the title's first line`);
  delete data.frameStyle;
}
