// A video in a deck slide (ADR 0124): the figure object {video, poster?, title?}, the diagram that stands for it on the slide (the poster,
// or a grey plate, with a "▶ 動画" plate), and where the picture lands on the slide, for the page to lay a <video> over it. Pure: the deck
// file's reader (lib/deck-file.ts) checks the paths and the files.
import {band} from './band-def.ts';
import {imageDefinition} from './bands/image.ts';
import {diagram} from './dsl/diagram.ts';
import {image} from './dsl/image.ts';
import {snap4} from './emit-common.ts';
import type {Diagram} from './types/core.ts';
import type {LaidOutDiagram} from './types/index.ts';

export const VIDEO_EXT = /\.(mp4|webm)$/i, POSTER_EXT = /\.(png|jpe?g)$/i;
export const VIDEO_TITLE_MAX = 80;
/** The keys a video figure may have. */
export const VIDEO_KEYS = ['video', 'poster', 'title'] as const;
/** A video figure as read from the deck: the files as absolute paths. */
export interface DeckVideo {src: string; poster?: string; title: string}
/** A video laid on a slide: the files (absolute), and the picture's place as fractions of the slide. */
export interface SlideVideo {src: string; poster?: string; title: string; x: number; y: number; w: number; h: number}

/** A 16 × 9 grey PNG: the plate a video without a poster is drawn on. */
const PLATE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAACXBIWXMAAAABAAAAAQBPJcTWAAAAF0lEQVR4nGN88uwlAymAhSTVoxpopQEAwC4C1WZJrS4AAAAASUVORK5CYII=';
export const VIDEO_MARK = '▶ 動画';

export const isVideoFigure = (f: unknown): f is Record<string, unknown> => typeof f === 'object' && f !== null && !Array.isArray(f) && Object.hasOwn(f, 'video');

/** The diagram drawn in a video's place: the poster (or the grey plate and the file's name) with the "▶ 動画" plate. */
export function videoDiagram(v: DeckVideo): Diagram {
  const base = v.src.split(/[\\/]/).pop() ?? v.src, name = base.length > 40 ? `${base.slice(0, 39)}…` : base;
  const labels = [{text: VIDEO_MARK, at: [0.03, 0.06] as [number, number], tone: 'solid' as const}, ...(v.poster ? [] : [{text: name, at: [0.5, 0.5] as [number, number], anchor: 'middle' as const}])];
  return diagram({theme: 'blue', title: v.title}).add(band(imageDefinition, image(v.poster ?? PLATE, {alt: `動画: ${v.title}`, labels, pad: 0})));
}

/** Where the picture of a drawn video figure lands on the slide (1280 × 720), as fractions; `place` is where the layout put the figure. */
export function videoOnSlide(v: DeckVideo, laidOut: LaidOutDiagram, place: {x: number; y: number; k: number}, slide: {w: number; h: number}): SlideVideo {
  // the video's diagram holds its picture alone, as its first part (videoDiagram)
  const b = laidOut.laidOut[0] as unknown as {x: number; y: number; w: number; h: number};
  // as lib/emit-image.ts draws it: snapped to the 4px grid
  const r = {x: snap4(b.x), y: snap4(b.y), w: snap4(b.x + b.w) - snap4(b.x), h: snap4(b.y + b.h) - snap4(b.y)};
  const f = (n: number) => Math.round(n * 1e4) / 1e4;
  return {src: v.src, ...(v.poster ? {poster: v.poster} : {}), title: v.title,
    x: f((place.x + r.x * place.k) / slide.w), y: f((place.y + r.y * place.k) / slide.h), w: f(r.w * place.k / slide.w), h: f(r.h * place.k / slide.h)};
}

/** ADR 0137 D6: a command's copy button over a slide: what it copies, its slots' hints (or samples), its number, and its room as fractions of the slide. */
export interface SlideCopy {text: string; slots: string[]; n?: number; x: number; y: number; w: number; h: number}
/** More copy buttons than this on one slide are warned about, and a page drops the rest (ADR 0137 D6). */
export const MAX_SLIDE_COPIES = 30;
/** The copy targets of a figure's bands (`targets` of each laid-out band: a band definition's copyTargets), placed as videoOnSlide places a video. */
export function copiesOnSlide(laidOut: LaidOutDiagram, targets: (band: LaidOutDiagram['laidOut'][number]) => readonly {text: string; slots: readonly string[]; n?: number; rect: {x: number; y: number; w: number; h: number}}[] | undefined, place: {x: number; y: number; k: number}, slide: {w: number; h: number}): SlideCopy[] {
  const f = (n: number) => Math.round(n * 1e4) / 1e4;
  return laidOut.laidOut.flatMap(b => targets(b) ?? []).map(t => ({text: t.text, slots: [...t.slots], ...(t.n === undefined ? {} : {n: t.n}),
    x: f((place.x + t.rect.x * place.k) / slide.w), y: f((place.y + t.rect.y * place.k) / slide.h), w: f(t.rect.w * place.k / slide.w), h: f(t.rect.h * place.k / slide.h)}));
}

/** The content types of the files a slide's video may name. */
export const MEDIA_TYPES: Readonly<Record<string, string>> = {'.mp4': 'video/mp4', '.webm': 'video/webm', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg'};
/** Where a media file is served, relative to the deck's page (ADR 0124 D5): m/<16 hex of its SHA-256>.<extension>. */
export const mediaName = (file: string, sha256hex: string): string => `m/${sha256hex.slice(0, 16)}${/\.[^./\\]+$/.exec(file)?.[0].toLowerCase() ?? ''}`;
/** The video and poster files of `slides` (absolute), each once. */
export const mediaFiles = (slides: readonly {videos?: readonly SlideVideo[]}[]): string[] => [...new Set(slides.flatMap(s => (s.videos ?? []).flatMap(v => v.poster ? [v.src, v.poster] : [v.src])))];
/** A slide's videos as the page reads them, each file as its URL (`url`); nothing when it has none. */
export const pageVideos = (videos: readonly SlideVideo[] | undefined, url: (file: string) => string): {videos?: SlideVideo[]} =>
  videos?.length ? {videos: videos.map(v => ({...v, src: url(v.src), ...(v.poster ? {poster: url(v.poster)} : {})}))} : {};

/** Past this many bytes, a media file is warned about (ADR 0124 D5): the per-file limit of the host docs/deck-site-deploy.md suggests. */
export const MEDIA_WARN_BYTES = 25 * 1024 * 1024;
const mib = (n: number): string => `${(n / 1024 / 1024).toFixed(1)} MiB`;
/** What `site` and `serve` say of a deck's media files: a line each with its size, and a warning for each one past MEDIA_WARN_BYTES. */
export function mediaReport(files: readonly {file: string; bytes: number}[]): {lines: string[]; warnings: string[]} {
  return {lines: files.map(f => `動画・ポスター: ${f.file} (${mib(f.bytes)})`),
    warnings: files.filter(f => f.bytes > MEDIA_WARN_BYTES).map(f => `${f.file} は ${mib(f.bytes)} ある(${mib(MEDIA_WARN_BYTES)} を超える): Cloudflare の静的資産には置けない。短く切るか、解像度・ビットレートを下げる`)};
}

/** Whether the first bytes of a video file are those of its extension's container (ADR 0124 D2.5): mp4 has `ftyp` at byte 4, WebM the EBML magic. */
export function videoMagicOk(file: string, head: Uint8Array): boolean {
  if (/\.webm$/i.test(file)) return head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
  return String.fromCharCode(...head.subarray(4, 8)) === 'ftyp';
}

/** The bytes a `Range` header asks of a file of `size` bytes (one range): null for the whole file, 'bad' when it cannot be served (416). */
export function byteRange(header: string | undefined, size: number): {start: number; end: number} | null | 'bad' {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  // a form this does not read (several ranges, an empty or backwards one) is no Range at all: the whole file (RFC 9110)
  if (!m || (m[1] === '' && m[2] === '') || (m[1] !== '' && m[2] !== '' && Number(m[2]) < Number(m[1]))) return null;
  if (m[1] === '' && Number(m[2]) === 0) return 'bad';
  const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(size - 1, Number(m[2]));
  return start >= size ? 'bad' : {start, end};
}

/** ADR 0124 D4: each slide with videos gets "動画: <file>" lines at the head of its notes (for the .pptx, where the video is a picture). `videos` by figureKey. */
export function withVideoNotes<S extends {notes?: string}, D extends {slides: S[]}>(deck: D, videos: ReadonlyMap<string, DeckVideo> | undefined): D {
  if (!videos?.size) return deck;
  return {...deck, slides: deck.slides.map((s, i) => {
    const lines = [...videos].filter(([k]) => k === String(i) || k.startsWith(`${i}:`)).map(([, v]) => `動画: ${v.src.split(/[\\/]/).pop() ?? v.src}`);
    return lines.length ? {...s, notes: [...lines, ...(s.notes ? [s.notes] : [])].join('\n')} : s;
  })};
}
