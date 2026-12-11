// The built-in people of comic() and chat() (ADR 0076 D4, ADR 0117): the check of a cast entry, the named presets, how an entry is drawn
// (its look), and which two people of a cast look the same. One check for both bands: comic() and chat() call checkCastMember.
import {COMIC_HAIR, COMIC_SKIN, COMIC_TOP} from '../tokens.ts';
import type {ComicCast, ComicGlasses, ComicHair, ComicHairColor, ComicLook, ComicPreset, ComicSkin, ComicTop} from '../types/comic.ts';

export const COMIC_HAIRS: readonly ComicHair[] = ['short', 'long', 'bob', 'none'];
export const COMIC_GLASSES: readonly ComicGlasses[] = ['none', 'round', 'square'];
export const COMIC_PRESETS: readonly ComicPreset[] = ['person1', 'person2', 'person3', 'person4', 'person5', 'person6', 'robot'];
/** The robot's hue when it names none: a grey-blue. */
export const ROBOT_HUE = 210;

/** A person preset: a named face (ADR 0117 D2). No two share both the hair style and the glasses, so they are told apart in black and white. */
export interface PersonPreset {hair: ComicHair; glasses: ComicGlasses; hairColor: ComicHairColor; skin: ComicSkin; top: ComicTop}
export const PERSON_PRESETS: Readonly<Record<Exclude<ComicPreset, 'robot'>, PersonPreset>> = {
  person1: {hair: 'short', glasses: 'none', hairColor: 'black', skin: 'light', top: 'navy'},
  person2: {hair: 'long', glasses: 'none', hairColor: 'brown', skin: 'fair', top: 'orange'},
  person3: {hair: 'bob', glasses: 'round', hairColor: 'chestnut', skin: 'medium', top: 'teal'},
  person4: {hair: 'none', glasses: 'square', hairColor: 'gray', skin: 'tan', top: 'gray'},
  person5: {hair: 'short', glasses: 'round', hairColor: 'black', skin: 'brown', top: 'green'},
  person6: {hair: 'long', glasses: 'square', hairColor: 'blond', skin: 'light', top: 'purple'},
};

/** A fixed hue by cast position, stepping around the colour wheel by approximately the golden angle. */
export const defaultHue = (cast: Readonly<Record<string, unknown>>, who: string): number => (210 + 137 * Math.max(0, Object.keys(cast).indexOf(who))) % 360;

const PERSON_KEYS: readonly string[] = ['hue', 'hair', 'hairColor', 'skin', 'glasses', 'top'];

/**
 * Checks one cast entry's `preset` and `face` (ADR 0117 D4: the same check for comic() and chat()). Throws, naming the field, on what cannot be drawn
 * or would be dropped without a word: an unknown preset, a preset with an asset, an unknown field or value, a colour that is not a palette name, a person's
 * field on the robot.
 */
export function checkCastMember(what: string, key: string, c: ComicCast | undefined): void {
  const fail = (m: string): never => { throw new Error(`${what}: cast "${key}": ${m}`); };
  const oneOf = (field: string, v: unknown, names: readonly string[]): void => {
    if (v !== undefined && !names.includes(v as string)) fail(`${field} ${JSON.stringify(v)} is not one of ${names.join(' / ')}${String(v).startsWith('#') ? ' (a palette name, not #rrggbb)' : ''}`);
  };
  const preset = c?.preset, f = c?.face;
  oneOf('preset', preset, COMIC_PRESETS);
  if (preset !== undefined && c?.asset !== undefined) fail('preset and asset do not go together (a built-in face, or an artist\'s character)');
  if (f === undefined) return;
  if (!f || typeof f !== 'object' || Array.isArray(f)) fail("face is {hue, hair, hairColor, skin, glasses, top} or {kind: 'robot', hue}");
  oneOf('face.kind', f.kind, ['robot']);
  const robot = f.kind === 'robot' || preset === 'robot';
  if (f.kind === 'robot' && preset !== undefined && preset !== 'robot') fail(`preset ${preset} is a person, not face.kind 'robot'`);
  for (const k of Object.keys(f)) if (k !== 'hue' && k !== 'kind' && (robot || !PERSON_KEYS.includes(k))) fail(robot ? `face.${k} has no effect on the robot (it takes hue only)` : `face.${k} is not a field of face (${PERSON_KEYS.join(' / ')})`);
  // over a person preset, face.hue changes nothing (the preset names its hair colour and top: ADR 0117 D2); that is by design and not reported
  if (f.hue !== undefined && (!Number.isInteger(f.hue) || f.hue < 0 || f.hue > 359)) fail('face.hue is a whole number from 0 to 359');
  if (f.kind === 'robot') return;
  oneOf('face.hair', f.hair, COMIC_HAIRS);
  oneOf('face.glasses', f.glasses, COMIC_GLASSES);
  oneOf('face.hairColor', f.hairColor, Object.keys(COMIC_HAIR));
  oneOf('face.skin', f.skin, Object.keys(COMIC_SKIN));
  oneOf('face.top', f.top, Object.keys(COMIC_TOP));
}

export type BuiltInLook = Exclude<ComicLook, {kind: 'asset'}>;

/**
 * How a cast entry is drawn by the built-in face: the robot; a person with no `preset` and no `face` in the hue of their place in the cast (as ever); otherwise
 * the preset's fields with the face's own over them, field by field (only the fields written: the drawing settles the defaults).
 */
export function builtInLook(cast: Readonly<Record<string, ComicCast>>, who: string): BuiltInLook {
  const c = Object.hasOwn(cast, who) ? cast[who] : undefined;
  const preset = c?.preset, f = c?.face;
  if (preset === 'robot' || f?.kind === 'robot') return {kind: 'robot', hue: f?.hue ?? ROBOT_HUE};
  if (preset === undefined && f === undefined) return {kind: 'face', hue: defaultHue(cast, who), hair: 'short'};
  const p = preset === undefined ? undefined : PERSON_PRESETS[preset];
  const look: Record<string, unknown> = {kind: 'face', hue: f?.hue, hair: f?.hair ?? p?.hair ?? 'short', hairColor: f?.hairColor ?? p?.hairColor, skin: f?.skin ?? p?.skin,
    glasses: f?.glasses ?? p?.glasses, top: f?.top ?? p?.top};
  for (const k of Object.keys(look)) if (look[k] === undefined) delete look[k];
  return look as BuiltInLook;
}

/** What a look shows, with the defaults filled in: two people with the same are not told apart. */
const appearance = (l: BuiltInLook): string => {
  if (l.kind === 'robot') return `robot ${l.hue}`;
  const byHue = l.hue === undefined ? undefined : `hue ${l.hue}`;
  return [l.hair, l.hairColor ?? byHue ?? 'brown', l.skin ?? 'fair', l.glasses ?? 'none', l.top ?? byHue ?? 'gray'].join(' ');
};

/**
 * The pairs of a cast drawn by the built-in face that look the same in every field (hair, hair colour or hue, skin, glasses, top; or two robots of one hue):
 * the advice `comic-cast-similar`. Only the keys in `drawn` are compared (the people on a stage, or the speakers with a face); people drawn from an asset are left out.
 */
export function similarCast(cast: Readonly<Record<string, ComicCast>>, drawn: readonly string[]): [string, string][] {
  const seen: {who: string; look: string}[] = [], pairs: [string, string][] = [];
  for (const who of Object.keys(cast)) {
    if (cast[who]?.asset !== undefined || !drawn.includes(who)) continue;
    const look = appearance(builtInLook(cast, who));
    const twin = seen.find(s => s.look === look);
    if (twin) pairs.push([twin.who, who]);
    else seen.push({who, look});
  }
  return pairs;
}

/** The message of `comic-cast-similar` for one pair. */
export const similarMessage = ([a, b]: readonly [string, string]): string =>
  `cast "${a}" and "${b}" look the same (hair, hair colour or hue, skin, glasses, top; a robot's hue): change the hair, glasses or top of one`;
