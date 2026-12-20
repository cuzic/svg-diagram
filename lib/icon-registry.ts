// The project's installed path icons: svg-diagram.icons.json, found from the current directory like .svg-diagram.json. This is the
// shell side of icons.ts (it reads a file and process.cwd(), which the rendering core must not): box() resolves the glyph here
// and carries it on the band.
import {MANIFEST_FILE, parseManifest} from './icon-store.ts';
import type {IconGlyph, IconManifest} from './icon-store.ts';
import {EMOJIS, emojiIcons, own} from './icons.ts';
import {must} from './must.ts';
import type {IconName} from './icons.ts';

// Found like .svg-diagram.json: svg-diagram.icons.json in the current directory or the nearest parent. Read once per directory;
// icon.use() points a process at a file or a manifest explicitly (tests, tools that render for several projects).

// fs / path come from process.getBuiltinModule (Node 22.3+, engines >= 22.18), not an import: a bundle for a web page has no node:* to resolve, and
// there `process` is absent, so the manifest comes only from icon.use() (lib/web.ts).
const nodeFs = (): typeof import('node:fs') | undefined => globalThis.process?.getBuiltinModule?.('node:fs');
const nodePath = (): typeof import('node:path') | undefined => globalThis.process?.getBuiltinModule?.('node:path');

let explicit: IconManifest | undefined;
/** The icons used where the project has none of that name: the bundled ones (lib/icons-bundled.ts), set by the Node entry (lib/dsl.ts). Not imported here, so a bundle that draws boxes does not carry them. */
let fallback: ((name: string) => IconGlyph | undefined) | undefined;
/** ADR 0096 D2: the icons resolveIcon takes where the project has not installed one of that name (the Node entry sets the bundled ones). */
export function setIconFallback(f: ((name: string) => IconGlyph | undefined) | undefined): void { fallback = f; }
const found = new Map<string, IconManifest>();

/** Path of the manifest that applies from `from`, or undefined. */
export function findManifest(from?: string): string | undefined {
  from ??= globalThis.process?.cwd?.();
  const fs = nodeFs(), path = nodePath();
  if (!fs || !path || from === undefined) return undefined;
  let dir = path.resolve(from);
  for (;;) {
    const f = path.join(dir, MANIFEST_FILE);
    if (fs.existsSync(f)) return f;
    const up = path.dirname(dir);
    if (up === dir) return undefined;
    dir = up;
  }
}

function installed(): IconManifest | undefined {
  if (explicit) return explicit;
  const file = findManifest();
  if (!file) return undefined;
  let m = found.get(file);
  if (!m) found.set(file, m = parseManifest(must(nodeFs()).readFileSync(file, 'utf8'), file));
  return m;
}

/** The installed glyph for a name, or undefined. */
export function glyphOf(name: string): IconGlyph | undefined {
  const m = installed();
  return m && own(m.icons, name) ? m.icons[name] : undefined;
}

function installedNames(): string[] {
  return Object.keys(installed()?.icons ?? {});
}

export const icon = {
  ...emojiIcons,
  /** Which sets have this name: `path` for box({icon}) / iconRow() (installed in the project), `bundled` for one svg-diagram ships (used where the project has none of that name; known where the bundled icons are registered, as from the Node entry), `emoji` for icon.emoji(). */
  has(name: string): {path: boolean; bundled: boolean; emoji: boolean} {
    return {path: glyphOf(name) !== undefined, bundled: fallback?.(name) !== undefined, emoji: own(EMOJIS, name)};
  },
  /** The path icons this project installed. */
  get pathNames(): IconName[] { return installedNames(); },
  /** Use this manifest (an object, or the text of a svg-diagram.icons.json) instead of looking for the file. `undefined` goes back to the file. */
  use(manifest: IconManifest | string | undefined): void {
    explicit = typeof manifest === 'string' ? parseManifest(manifest, 'icon.use()') : manifest;
  },
};

/** box({icon}) / iconRow(): the installed glyph, or a throw that says how to install it. */
export function resolveIcon(name: string, caller: string): IconGlyph {
  const g = glyphOf(name) ?? fallback?.(name);
  if (g) return g;
  const have = installedNames();
  if (!nodeFs()) {
    throw new Error(`${caller}: icon "${name}" is not in the manifest given to icon.use()${explicit ? '' : ' (none given — this runtime cannot read svg-diagram.icons.json, so pass the manifest with icon.use(manifest))'}${have.length ? `; installed: ${have.join(', ')}` : ''}`);
  }
  const where = findManifest() ?? `${MANIFEST_FILE} (none found from ${globalThis.process?.cwd?.() ?? 'here'})`;
  throw new Error(`${caller}: icon "${name}" is not installed in ${where}${have.length ? ` — installed: ${have.join(', ')}` : ''}. Install one: svg-diagram icons add mdi:<icon>=${/^[A-Za-z][\w-]*$/.test(name) ? name : 'name'}  (find: svg-diagram icons search <word>)`);
}
