#!/usr/bin/env node
// The svg-diagram command. Node, not a shell script, so the shim a package manager makes on Windows can run it.
// It runs the compiled dist/*.js when present (installed from a package), otherwise the .ts sources (a clone).
import {existsSync, realpathSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const USAGE = [
  "svg-diagram build <source.ts>... [--out file.svg | --out-dir DIR] [--stale] [--no-lint] [--fail-on error|advisory] [--html] [--id-prefix <p|auto>] [--inline]   (default out: ./svg/<name>.svg, or \"outDir\" of .svg-diagram.json)",
  "svg-diagram check [--strict] [--typecheck] [--verbose] [--drift [--svg-dir DIR] [--rebuild [--jobs N] [--no-cache] [--cache-dir DIR]]] <source.ts>...",
  "svg-diagram init [dir]                                 (package.json + tsconfig.json for a diagram project)",
  "svg-diagram icons add|remove|list|search|notice ...   (the project's own icons: svg-diagram.icons.json; add mdi:key-variant=key)",
  "svg-diagram typecheck [file.ts ...]                   (the project's tsc over its tsconfig.json, or over just the given files)",
  "svg-diagram md <page.md> [--out FILE] [--svg-dir DIR] [--inline | --html] [--root DIR]   (draw the diagrams a Markdown page points at: ![alt](flow.diagram.ts))",
  "svg-diagram notes <source.ts>                         (the figure's numbered notes as a Markdown list)",
  "svg-diagram diff old.svg new.svg                       (what changed, in words)",
  "svg-diagram diff --text old.svg new.svg [--no-added] [--strict]   (which words/numbers of old.svg are gone from new.svg)",
  "svg-diagram contact a.svg b.svg ... --out sheet.png [--cols N] [--width PX] [--per-page N | --pages N]   (a whole set on one picture)",
  "svg-diagram deck <a.ts|a.svg>... [--out deck.html] [--title TEXT] [--cols N] [--csp]   (several figures in one self-contained HTML to look through: arrows, overview, zoom, print)",
  "svg-diagram pptx <source.ts>... [--out FILE | --out-dir DIR] [--png-scale N] [--font NAME]   (one editable PowerPoint file per source)",
  "svg-diagram pptx-deck <deck.json> [--out FILE] [--png-scale N] [--font NAME]   (16:9 slides: heading, lead, figure, callouts, source, notes; a cover with layout \"cover\")",
  "svg-diagram slides <source.ts>... --out DIR [--title TEXT] [--created-at ISO]   (a deck of Claude's Slides type: project/deck.json, deck.css, slides; --urls DIR N=URL... puts uploaded pictures' addresses in)",
  "svg-diagram serve <deck.json> [--port N] [--host ADDR] [--allow-host NAME]... [--open]   (present the deck in the browser; every device follows the presenter)",
  "svg-diagram site <deck.json...|site.json> --out DIR [--png PNGDIR [--scale N]]   (several decks as a static site to put on any host: index, viewer, print; deploy it yourself. --png: every slide as PNGDIR/<slug>/001.png, ... in the same run; alone, without --out, only the PNGs)",
  "svg-diagram lint  [file.svg|file.ts|glob ...] [--svg-dir DIR] [--strict] [--fix] [--engine geometry|browser]   (default: ./svg/*.svg; geometry needs no browser)",
  "svg-diagram show <file.svg|file.ts>... [--png FILE] [--scale N] [--width PX] [--engine resvg|chromium] [--require-fresh]   (draw it in the terminal as sixel)",
  "svg-diagram preview <in.svg> [out.png] [scale] [--engine resvg|chromium] [--gray] [--no-stale-banner] [--require-fresh]   (warns when the SVG is older than its source)",
  "svg-diagram overlay <in.svg> --text TEXT [--at top-right|X,Y] [--size N] [--out FILE.svg]   (add a line of text, outlined with the project's fonts)",
  "svg-diagram annotate <config.json> [--out FILE.svg] [--png FILE.png] [--scale N]   (a screenshot with numbered marks, notes and labels from a JSON file of image()'s options)",
  "svg-diagram spec <spec.json> --part <name> [--part <name> ...]   (render JSON to SVG on stdout)",
  "Diagram sources import the DSL as:  import {diagram, box, ...} from 'svg-diagram'"
];
const SCRIPTS = {
  "spec": "spec-diagram",
  "overlay": "overlay-diagram",
  "annotate": "annotate-diagram",
  "build": "build-diagram",
  "init": "init-project",
  "icons": "manage-icons",
  "typecheck": "typecheck",
  "show": "show-diagram",
  "md": "markdown-diagram",
  "notes": "notes-diagram",
  "diff": "diff-svg",
  "contact": "contact-sheet",
  "deck": "deck-diagram",
  "pptx": "pptx-diagram",
  "serve": "serve-diagram",
  "site": "site-diagram",
  "pptx-deck": "pptx-deck-diagram",
  "slides": "slides-diagram",
  "check": "check-diagram",
  "lint": "lint-svg",
  "preview": "preview-svg"
};

// Match package.json engines. Node strips types by default starting at 22.18.
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 18)) {
  console.error(`svg-diagram: Node 22.18 以上が要る(今は v${process.versions.node})。Node を 22.18 以上に上げる`);
  process.exit(2);
}
const root = path.dirname(path.dirname(realpathSync(fileURLToPath(import.meta.url))));
const dist = existsSync(path.join(root, 'dist', 'build-diagram.js'));
const [cmd = '', ...args] = process.argv.slice(2);
const script = Object.hasOwn(SCRIPTS, cmd) ? SCRIPTS[cmd] : undefined;
// --help / -h: the command's usage line (check, overlay, annotate and site print their own, longer help)
if (script && !['check', 'overlay', 'annotate', 'site'].includes(cmd) && args.some(a => a === '--help' || a === '-h')) {
  console.log(USAGE.filter(l => l.startsWith(`svg-diagram ${cmd} `)).join('\n'));
  process.exit(0);
}
// svg-diagram --help prints the list and succeeds; no command or an unknown one prints it and fails
if (!script) { console.log(USAGE.join('\n')); process.exit(cmd === '--help' || cmd === '-h' ? 0 : 2); }
const file = dist ? path.join(root, 'dist', `${script}.js`) : path.join(root, `${script}.ts`);
// run the script in this process, as `exec` did: a signal or Ctrl-C reaches it directly, and nothing is left behind
process.argv = [process.argv[0], file, ...args];
await import(pathToFileURL(file).href);
