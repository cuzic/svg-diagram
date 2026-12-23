import {readDataImage} from '../image-sniff.ts';
import {EMPHASIS_TONES, LABEL_ROLES} from '../tokens.ts';
import type {ImageBand, ImageMark, ImageOpts, ImageRect, ImageZoom} from '../types/image.ts';
import type {Band} from '../types/index.ts';
import type {AnchorsOf, Declares, IdsOf, HandleOf, Refers, RefsOf} from '../strict.ts';
import {assertTextRole, revealOf, scopeOpt, withAnchors, withHandle} from './shared.ts';

type MarkIds<M extends readonly ImageMark[]> = Extract<M[number]['id'], string>;
type ZoomIds<Z extends readonly ImageZoom[]> = Extract<Z[number]['id'], string>;
const IMAGE_TONES: readonly string[] = EMPHASIS_TONES;
/** The marks with their labels settled: the next number for a mark without one (when numbering from `start`), none for `label: false`. */
function numbered(marks: readonly ImageMark[], start: number | undefined): ImageMark[] {
  let next = start ?? 0;
  return marks.map(({label, ...m}) => label === false ? m : label !== undefined ? {...m, label} : start === undefined ? m : {...m, label: String(next++)});
}
/**
 * A picture (PNG / JPEG / GIF / WebP) as a part, embedded as a data URI (a file is read when the diagram is drawn or checked) so the SVG stays one file. `marks` outline regions
 * (spotlight and connect() can point at their ids); `labels` put words on opaque plates. Positions are fractions of the picture.
 * `src`: a path (relative: next to the diagram source), `new URL('./a.png', import.meta.url)`, or a data URI.
 */
export function image<const M extends readonly ImageMark[] = [], const Id extends string = never, C extends Band | Band[] = [], const Z extends readonly ImageZoom[] = []>(src: string | URL, opts: Omit<ImageOpts, 'over'> & {id?: Id; marks?: M; zooms?: Z; over?: C}): ImageBand & Declares<Id | MarkIds<M> | ZoomIds<Z> | IdsOf<C>> & Refers<RefsOf<C>> & HandleOf<Id> & AnchorsOf<MarkIds<M> | ZoomIds<Z>>;
export function image(src: string | URL, opts: ImageOpts = {}): ImageBand {
  if (opts.pad !== undefined && !(opts.pad >= 0 && Number.isFinite(opts.pad))) throw new Error(`image(): pad must be a finite number >= 0 (got ${opts.pad})`);
  const over = opts.over === undefined ? [] : [opts.over].flat() as Band[];
  for (const [i, c] of over.entries()) if (c?.type === 'connect') throw new Error(`image(): over[${i}] is a connect() — add connectors at the top level of the diagram (they may point at ids inside the picture)`);
  if (!opts.alt?.trim() && !opts.decorative) throw new Error('image(): alt is required (what the picture shows) — or pass decorative: true when it adds nothing');
  if (opts.alt && opts.decorative) throw new Error('image(): alt and decorative: true contradict each other');
  for (const k of ['width', 'height'] as const) { const v = opts[k]; if (v !== undefined && (!(v > 0) || !Number.isFinite(v))) throw new Error(`image(): ${k} must be a finite number > 0 (got ${opts[k]})`); }
  if (opts.width !== undefined && opts.height !== undefined) throw new Error('image(): give width or height, not both (the other follows the picture\'s aspect ratio)');
  assertTextRole(opts.labelRole, LABEL_ROLES, 'image() labelRole');
  if (opts.align !== undefined && !['left', 'center', 'right'].includes(opts.align)) throw new Error(`image(): align must be 'left', 'center' or 'right' (got ${opts.align})`);
  const px = opts.units === 'px';
  if (opts.units !== undefined && opts.units !== 'px' && opts.units !== 'fraction') throw new Error(`image(): units must be 'fraction' or 'px' (got ${opts.units})`);
  const unit = (n: number) => Number.isFinite(n) && (px ? n >= 0 : n >= 0 && n <= 1);
  const how = px ? 'in px of the file' : 'as fractions of the picture';
  const rectOk = (r: unknown, where: string) => {
    const [x, y, w, h] = Array.isArray(r) ? r : [];
    const loose = opts.clamp && /^(mark|redact)/.test(where); // clamp: true cuts these to the picture when they are laid out
    if (!Array.isArray(r) || r.length !== 4 || ![x, y, w, h].every(n => typeof n === 'number' && (loose ? Number.isFinite(n) : unit(n))) || !(w > 0 && h > 0) || (!px && !loose && (x + w > 1.0001 || y + h > 1.0001))) throw new Error(`image(): ${where} must be [x, y, w, h] ${how}, inside it (got ${JSON.stringify(r)})${/^(mark|redact)/.test(where) && !opts.clamp ? ' — clamp: true cuts a rect that reaches past the edge to the picture' : ''}`);
  };
  const pointOk = (p: unknown, where: string) => { if (!Array.isArray(p) || p.length !== 2 || !p.every(n => typeof n === 'number' && unit(n))) throw new Error(`image(): ${where} must be [x, y] ${how}${px ? '' : ' (0 to 1)'} (got ${JSON.stringify(p)})`); };
  const tone = (t: string | undefined, where: string) => { if (t !== undefined && !IMAGE_TONES.includes(t)) throw new Error(`image(): ${where} tone "${t}" is not one of ${IMAGE_TONES.join(', ')}`); };
  const oneOf = (v: string | undefined, list: readonly string[], where: string) => { if (v !== undefined && !list.includes(v)) throw new Error(`image(): ${where} must be one of ${list.map(x => `'${x}'`).join(', ')} (got ${v})`); };
  const BADGES = ['inside', 'auto', 'outside-left', 'outside-top', 'outside-right', 'outside-bottom'], SIDES = ['auto', 'right', 'left', 'below', 'above'];
  if (opts.crop !== undefined) rectOk(opts.crop, 'crop');
  oneOf(opts.badge, BADGES, 'badge');
  const start = opts.numbers === true ? 1 : opts.numbers === false ? undefined : opts.numbers?.start;
  if (opts.numbers !== undefined && opts.numbers !== false && !(typeof start === 'number' && Number.isSafeInteger(start) && start >= 0)) throw new Error(`image(): numbers must be true, false or {start: n} with an integer n >= 0 (got ${JSON.stringify(opts.numbers)})`);
  oneOf(opts.notes, ['over', 'right', 'left'], 'notes');
  if (opts.notesWidth !== undefined && !(opts.notesWidth >= 80 && Number.isFinite(opts.notesWidth))) throw new Error(`image(): notesWidth must be a number >= 80 (got ${opts.notesWidth})`);
  if (opts.notesWidth !== undefined && opts.notes !== 'right' && opts.notes !== 'left') throw new Error("image(): notesWidth is the width of the notes' column — give notes: 'right' or 'left' too");
  if (opts.scale !== undefined && !(opts.scale > 0 && opts.scale <= 8)) throw new Error(`image(): scale must be more than 0 and at most 8 (px of the drawing per pixel of the file; got ${opts.scale})`);
  if (opts.scale !== undefined && (opts.width !== undefined || opts.height !== undefined)) throw new Error('image(): give scale, or width / height, not both (scale sets the size from the file\'s pixels)');
  if (opts.clamp !== undefined && typeof opts.clamp !== 'boolean') throw new Error(`image(): clamp must be true or false (got ${String(opts.clamp)})`);
  if (opts.textPx !== undefined && !(opts.textPx > 0 && Number.isFinite(opts.textPx))) throw new Error(`image(): textPx must be a number > 0 (got ${opts.textPx})`);
  if (opts.minScale !== undefined && !(opts.minScale > 0 && opts.minScale <= 4)) throw new Error(`image(): minScale must be a number > 0 (got ${opts.minScale})`);
  (opts.marks ?? []).forEach((m, i) => {
    rectOk(m.rect, `mark ${i + 1} rect`);
    tone(m.tone, `mark ${i + 1}`);
    assertTextRole(m.role, LABEL_ROLES, `image() mark ${i + 1} role`);
    if (m.label !== undefined && m.label !== false && (typeof m.label !== 'string' || !m.label.trim())) throw new Error(`image(): mark ${i + 1} label must be text or false (no number; got ${JSON.stringify(m.label)})`);
    oneOf(m.badge, BADGES, `mark ${i + 1} badge`);
    if (m.note !== undefined) {
      const n = typeof m.note === 'string' ? {text: m.note} : m.note;
      if (!n || typeof n.text !== 'string' || !n.text.trim()) throw new Error(`image(): mark ${i + 1} note has no text`);
      oneOf(n.side, SIDES, `mark ${i + 1} note side`);
      if (n.at !== undefined) pointOk(n.at, `mark ${i + 1} note at`);
      if (n.at !== undefined && n.side !== undefined) throw new Error(`image(): mark ${i + 1} note: give side or at, not both`);
      tone(n.tone, `mark ${i + 1} note`);
      assertTextRole(n.role, LABEL_ROLES, `image() mark ${i + 1} note role`);
      if (n.maxWidth !== undefined && !(n.maxWidth >= 60 && Number.isFinite(n.maxWidth))) throw new Error(`image(): mark ${i + 1} note maxWidth must be a number >= 60 (got ${n.maxWidth})`);
    }
  });
  (opts.labels ?? []).forEach((l, i) => {
    if (!l.text?.trim()) throw new Error(`image(): label ${i + 1} has no text`);
    pointOk(l.at, `label ${i + 1} "at"`);
    if (l.anchor !== undefined && !['start', 'middle', 'end'].includes(l.anchor)) throw new Error(`image(): label ${i + 1} anchor must be 'start', 'middle' or 'end' (got ${l.anchor})`);
    tone(l.tone, `label ${i + 1}`);
    assertTextRole(l.role, LABEL_ROLES, `image() label ${i + 1} role`);
  });
  (opts.zooms ?? []).forEach((z, i) => {
    rectOk(z.rect, `zoom ${i + 1} rect`);
    if (z.scale !== undefined && !(z.scale > 1 && z.scale <= 8)) throw new Error(`image(): zoom ${i + 1} scale must be more than 1 and at most 8 (got ${z.scale})`);
    oneOf(z.side, SIDES, `zoom ${i + 1} side`);
    if (z.at !== undefined) pointOk(z.at, `zoom ${i + 1} at`);
    tone(z.tone, `zoom ${i + 1}`);
  });
  (opts.redact ?? []).forEach((r, i) => { rectOk(r.rect, `redact ${i + 1} rect`); oneOf(r.style, ['fill', 'blur', 'pixelate'], `redact ${i + 1} style`); tone(r.tone, `redact ${i + 1}`); });
  (opts.clicks ?? []).forEach((c, i) => { pointOk(c.at, `click ${i + 1} at`); tone(c.tone, `click ${i + 1}`); });
  (opts.avoid ?? []).forEach((a, i) => rectOk(a, `avoid ${i + 1}`));
  const ids = [...(opts.marks ?? []).map(m => m.id), ...(opts.zooms ?? []).map(z => z.id)].filter((id): id is string => !!id);
  if (new Set(ids).size !== ids.length) throw new Error('image(): each mark and zoom id must be unique');
  if (opts.id !== undefined && ids.includes(opts.id)) throw new Error(`image(): the band's id "${opts.id}" is also a mark's id — each id must be unique`);
  // a data URI is read at once; a file waits for the diagram to be drawn (its relative path means "next to the source", which only the loader knows)
  const text = src instanceof URL ? src.href : src;
  const file = text.startsWith('data:') ? readDataImage(text) : undefined;
  const band: ImageBand = {
    type: 'image', src: text, ...(file ? {} : {unresolved: true as const}), href: file?.href ?? '', naturalW: file?.w ?? 0, naturalH: file?.h ?? 0, bytes: file?.bytes ?? 0, alt: opts.alt?.trim() ?? '',
    ...(opts.id === undefined ? {} : {id: opts.id}), ...scopeOpt(opts, 'image()'), ...revealOf(opts),
    ...(opts.width === undefined ? {} : {width: opts.width}), ...(opts.height === undefined ? {} : {height: opts.height}), ...(opts.align === undefined ? {} : {align: opts.align}), ...(opts.labelRole === undefined ? {} : {labelRole: opts.labelRole}),
    ...(opts.marks?.length ? {marks: numbered(opts.marks, start).map(m => ({...m, rect: [...m.rect] as unknown as ImageRect}))} : {}),
    ...(opts.labels?.length ? {labels: opts.labels.map(l => ({...l}))} : {}),
    ...(opts.badge === undefined ? {} : {badge: opts.badge}), ...(opts.notes === undefined ? {} : {notes: opts.notes}), ...(opts.notesWidth === undefined ? {} : {notesWidth: opts.notesWidth}),
    ...(opts.crop === undefined ? {} : {crop: [...opts.crop] as unknown as ImageRect}), ...(opts.units === undefined ? {} : {units: opts.units}),
    ...(opts.zooms?.length ? {zooms: opts.zooms.map(z => ({...z}))} : {}), ...(opts.redact?.length ? {redact: opts.redact.map(r => ({...r}))} : {}),
    ...(opts.clicks?.length ? {clicks: opts.clicks.map(c => ({...c}))} : {}), ...(opts.avoid?.length ? {avoid: opts.avoid.map(a => [...a] as unknown as ImageRect)} : {}),
    ...(opts.textPx === undefined ? {} : {textPx: opts.textPx}), ...(opts.scale === undefined ? {} : {scale: opts.scale}), ...(opts.clamp ? {clamp: true} : {}), ...(opts.minScale === undefined ? {} : {minScale: opts.minScale}),
    ...(over.length ? {children: over} : {}), ...(opts.pad === undefined ? {} : {pad: opts.pad}),
  };
  return withHandle(withAnchors(band, [...(opts.marks ?? []).map(m => m.id), ...(opts.zooms ?? []).map(z => z.id)]), opts.id);
}
