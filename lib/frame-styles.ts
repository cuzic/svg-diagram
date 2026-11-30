// Named group frames (ADR 0088 D1, U9): diagram({frameStyles}) and .svg-diagram.json "frameStyles".
// A style gives a group's icon, outline colour, tone, dash and title ink by name; values written on the
// group win, then the style's, then the group's defaults. The title ink is decided after the tone.
// Only bands/group.ts reaches this from a selective bundle (through its resolveFrameStyles hook);
// the shared paths ask the definition, so a bundle without groups pays nothing here.
import {resolveIcon} from './icon-registry.ts';
import {LIGHT_COLORS} from './tokens.ts';
import type {FrameStyle, FrameStyles, GroupBand, GroupStroke} from './types/containers.ts';
import type {BoxTone} from './types/text-bands.ts';

const HEX6 = /^#[0-9a-fA-F]{6}$/;
const BOX_TONES: readonly string[] = ['plain', 'accent', 'new', 'changed', 'removed', 'muted', 'danger'];
const TEXT_TONES: readonly string[] = ['text', 'accent', 'muted', 'danger'];
const STYLE_KEYS: readonly string[] = ['icon', 'stroke', 'tone', 'dashed', 'titleTone'];

/** A style's stroke, normalised to lower-case hex (a tone name is never one, as in group({stroke})). */
function checkStyleStroke(stroke: GroupStroke, where: string): string | {light: string; dark: string} {
  const bad = (): never => { throw new Error(`${where} must be '#rrggbb' or {light, dark} (a tone name is a tone: write tone) (got ${JSON.stringify(stroke)})`); };
  if (typeof stroke === 'string') {
    if (!HEX6.test(stroke)) bad();
    return stroke.toLowerCase();
  }
  if (typeof stroke !== 'object' || stroke === null || Array.isArray(stroke)) bad();
  const {light, dark, ...rest} = stroke as {light?: unknown; dark?: unknown} & Record<string, unknown>;
  if (Object.keys(rest).length || typeof light !== 'string' || !HEX6.test(light) || typeof dark !== 'string' || !HEX6.test(dark)) bad();
  const lightHex = (light as string).toLowerCase();
  if (LIGHT_COLORS.has(lightHex)) throw new Error(`${where}: ${lightHex} is a built-in colour (its dark colour is fixed); write it as '${lightHex}' without dark`);
  return {light: lightHex, dark: (dark as string).toLowerCase()};
}

/** Validate a `frameStyles` value (a diagram option or the config's). Returns it normalised (lower-case hex). */
export function checkFrameStyles(input: unknown, where: string): FrameStyles {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error(`${where} must be an object like {'private-subnet': {stroke: '#00a4a6'}}`);
  const out: FrameStyles = {};
  for (const [name, v] of Object.entries(input)) {
    const at = `${where}['${name}']`;
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`${at} must be an object like {icon, stroke, tone, dashed, titleTone}`);
    const style = v as Record<string, unknown>;
    for (const k of Object.keys(style)) if (!STYLE_KEYS.includes(k)) throw new Error(`${at}: unknown key "${k}" (one of ${STYLE_KEYS.join(', ')})`);
    const o: FrameStyle = {};
    if (style['icon'] !== undefined) {
      if (typeof style['icon'] !== 'string' || !style['icon']) throw new Error(`${at}.icon must be a non-empty icon name (got ${JSON.stringify(style['icon'])})`);
      o.icon = style['icon'] as FrameStyle['icon'];
    }
    if (style['stroke'] !== undefined) o.stroke = checkStyleStroke(style['stroke'] as GroupStroke, `${at}.stroke`);
    if (style['tone'] !== undefined) {
      if (typeof style['tone'] !== 'string' || !BOX_TONES.includes(style['tone'])) throw new Error(`${at}.tone must be ${BOX_TONES.map(t => `'${t}'`).join(' | ')} (got ${JSON.stringify(style['tone'])})`);
      o.tone = style['tone'] as BoxTone;
    }
    if (style['dashed'] !== undefined) {
      if (typeof style['dashed'] !== 'boolean') throw new Error(`${at}.dashed must be true or false (got ${JSON.stringify(style['dashed'])})`);
      o.dashed = style['dashed'];
    }
    if (style['titleTone'] !== undefined) {
      if (typeof style['titleTone'] !== 'string' || !TEXT_TONES.includes(style['titleTone'])) throw new Error(`${at}.titleTone must be ${TEXT_TONES.map(t => `'${t}'`).join(' | ')} (got ${JSON.stringify(style['titleTone'])})`);
      o.titleTone = style['titleTone'] as FrameStyle['titleTone'];
    }
    out[name] = o;
  }
  return out;
}

/** The project's frameStyles with a diagram's own on top, per name (a diagram's style replaces the project's whole). */
export function mergeFrameStyles(base: FrameStyles | undefined, own: FrameStyles | undefined): FrameStyles | undefined {
  if (!base) return own;
  if (!own) return base;
  return {...base, ...own};
}

/**
 * Fill one group's frameStyle (group-written > style > group default), in place. The title ink stays
 * unset when neither writes it, so the layout derives it from the resolved tone (accent for accent).
 * Throws for an unknown name, and for a style icon without a title to sit beside.
 */
export function resolveGroupFrameStyle(data: GroupBand, styles: FrameStyles | undefined): void {
  const name = data.frameStyle;
  if (name === undefined) return;
  const style = styles?.[name];
  if (!style) throw new Error(`frameStyle '${name}' is unknown (write it in diagram({frameStyles}) or .svg-diagram.json "frameStyles")`);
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
  if (data.icon !== undefined && !data.title) throw new Error(`group({frameStyle: '${name}'}) needs a title — the icon sits left of the title's first line`);
  delete data.frameStyle;
}
