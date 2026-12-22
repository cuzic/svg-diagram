// `svg-diagram annotate` (ADR 0101): a JSON file of image()'s options, as the diagram source `build` draws. Pure: the paths come in resolved
// against the config's folder, and the source is a string.
import path from 'node:path';

/** The config's own fields; every other field is one of image()'s options (lib/image.ts), passed as written. */
export const ANNOTATE_FIELDS = ['image', 'title', 'theme'] as const;
export interface AnnotateConfig {image: string; title: string; theme?: string; options: Record<string, unknown>}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The config, its image path made absolute against `dir`; or what is wrong with it. image() checks its own options when it is drawn. */
export function parseAnnotate(raw: unknown, dir: string): {ok: true; config: AnnotateConfig} | {ok: false; errors: string[]} {
  if (!isObject(raw)) return {ok: false, errors: ['needs an object: {"image": "shot.png", "alt": "…", "marks": [...]}']};
  const errors: string[] = [];
  const {image, title, theme, $schema: _s, ...options} = raw;
  if (typeof image !== 'string' || !image) errors.push('image: needs the picture\'s path (relative to the config file)');
  if (title !== undefined && (typeof title !== 'string' || !title)) errors.push('title: needs a string (the figure\'s accessible name; the alt when left out)');
  if (theme !== undefined && typeof theme !== 'string') errors.push('theme: needs a string');
  if (options['alt'] === undefined && options['decorative'] !== true) errors.push('alt: needs what the picture shows (or "decorative": true)');
  for (const k of ['over', 'reveal']) if (options[k] !== undefined) errors.push(`${k}: is for a .ts source (it holds parts, not JSON): write the figure in TypeScript`);
  if (errors.length) return {ok: false, errors};
  const abs = path.isAbsolute(image as string) ? image as string : path.join(dir, image as string);
  const name = (title as string | undefined) ?? (typeof options['alt'] === 'string' ? options['alt'] : path.basename(abs));
  return {ok: true, config: {image: abs, title: name, ...(typeof theme === 'string' ? {theme} : {}), options}};
}

/** The diagram source for `build`: one image() with the config's options, in a diagram of the config's title and theme. */
export function annotateSource(c: AnnotateConfig): string {
  // diagram() needs a theme: the one written, else blue (the examples' and the deck's)
  const opts = {title: c.title, theme: c.theme ?? 'blue'};
  return [
    "import {diagram, image} from 'svg-diagram';",
    '// written by svg-diagram annotate from a JSON config; not kept',
    'export default function define() {',
    `  return diagram(${JSON.stringify(opts)} as never).add(image(${JSON.stringify(c.image)}, ${JSON.stringify(c.options)} as never));`,
    '}',
    '',
  ].join('\n');
}

/**
 * The SVG with its recorded source (`<metadata>`'s source and sourceSha256) set to the config: the .ts it was drawn from is not kept, and the
 * config is what to edit (so an SVG older than its config is reported stale, as one older than its .ts is). `rel` is the config's path from the SVG.
 */
export function withConfigSource(svg: string, rel: string, sha256: string): string {
  return svg.replace(/(<metadata id="svg-diagram">)(\{[^<]*\})(<\/metadata>)/, (m, open: string, json: string, close: string) => {
    let meta: Record<string, unknown>;
    try { meta = JSON.parse(json) as Record<string, unknown>; } catch { return m; }
    return `${open}${JSON.stringify({...meta, source: rel, sourceSha256: sha256})}${close}`;
  });
}
