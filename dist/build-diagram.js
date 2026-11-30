#!/usr/bin/env node
// CLI: build one or more diagram-source modules into public/svg/*.svg.
//
// A diagram source module default-exports a function that constructs (but
// does not write) a diagram():
//
//   import { diagram, caption, box, banner } from './lib/dsl.ts';
//   export default function define() {
//     const d = diagram({ day: 2 });
//     d.add(caption('...'));
//     d.add(box({ title: '...', body: '...' }));
//     return d;
//   }
//
// Usage:
//   node scripts/svg-diagram/build-diagram.ts diagrams/day2-11-example.ts
//   node scripts/svg-diagram/build-diagram.ts diagrams/*.ts
//   node scripts/svg-diagram/build-diagram.ts diagrams/day2-11-example.ts --out /tmp/preview.svg
//
// Output path defaults to <outDir of .svg-diagram.json, else svg>/<basename-without-extension>.svg.
// --out overrides it (only valid with exactly one input module).
// --locations <file> writes the source map for one diagram; --locations-dir <dir>
// writes one <name>.locations.json per input module.
// Always runs lint-svg.ts --strict on the result (via dsl.ts's build()) —
// a diagram that fails lint is reported as a failure, not written silently.
var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { installResolveHook } from './lib/resolve-hook.js';
import { must } from './lib/must.js';
import { assertBuildOutput } from './lib/build-verdict.js';
import { locationsMap } from './lib/locations-map.js';
import { captureSourceLocations } from './lib/source-capture.js';
import { installStackCapture, locateError, locateSource } from './lib/source-location-io.js';
// Run from source (.ts) or from the compiled dist/ (.js); sibling files share the extension.
const EXT = import.meta.url.endsWith('.ts') ? 'ts' : 'js';
installResolveHook();
installStackCapture();
const { build, renderDiagram, closeMeasurer } = await import('./lib/dsl.js');
const { loadConfig, svgDirOf } = await import('./lib/config.js');
const { MIN_FONT_SIZE } = await import('./lib/tokens.js');
const { loadDiagram } = await import('./lib/load-source.js');
const { depsSha256, depsOf } = await import('./lib/source-deps.js');
const { readProvenance, ownsOutput, sha256: sha } = await import('./lib/freshness.js');
const { prefixSvgIds, idPrefixFor, prepareForEmbedding, autoIdPrefix } = await import('./lib/svg-ids.js');
const { buildErrorSite, formatBuildError } = await import('./lib/error-format.js');
const config = loadConfig();
// --fit: ソースを書き換えずに、この図を使っているスライドを pages/*.md から探し、
// そのスライドの空き幅・空き高さ(実測)に合わせて作り直す(diagram({fill, slide}) と同じ)。
// 図は <img class="fill"> で、使用スライドがちょうど1枚のときだけ使える。
function locateSlide(svgName) {
    const hits = [];
    for (const f of fs.readdirSync('pages').filter(f => f.endsWith('.md'))) {
        const lines = fs.readFileSync(path.join('pages', f), 'utf8').split('\n');
        let fence = false, heading = null;
        for (const l of lines) {
            if (/^```/.test(l))
                fence = !fence;
            if (fence)
                continue;
            if (/^# /.test(l))
                heading = l.slice(2).trim();
            if (l.includes(`/svg/${svgName}`) && /<img\b/.test(l))
                hits.push({ page: path.join('pages', f), heading, isFill: /class="[^"]*\bfill\b/.test(l) });
        }
    }
    return hits;
}
const TOOL_VERSION = JSON.parse(fs.readFileSync(new URL(EXT === 'ts' ? './package.json' : '../package.json', import.meta.url), 'utf8')).version;
const args = process.argv.slice(2);
const argValue = (flag) => { const i = args.indexOf(flag); return i === -1 ? null : args[i + 1] ?? ''; };
const outOverride = argValue('--out');
const todayArg = argValue('--today'); // the day for gantt({today: 'auto'}); else SVG_DIAGRAM_TODAY, else "today" in .svg-diagram.json (ADR 0022)
const outDir = argValue('--out-dir');
const locationsFile = argValue('--locations');
const locationsDir = argValue('--locations-dir');
const pngDir = argValue('--png'); // also write <name>.png (the rasters of lib/raster.ts) here
const scaleArg = argValue('--scale');
const PNG_SCALE = scaleArg === null ? 2 : Number(scaleArg);
const INLINE = args.includes('--inline'); // for pasting into a page: the written SVG has no width/height (viewBox only) and no <?xml?> line
const idPrefixArg = argValue('--id-prefix'); // ADR 0012 D2: prefix every id of the written SVG / HTML (`auto`: a hash of the content)
const FIT = args.includes('--fit');
const NO_LINT = args.includes('--no-lint'); // iteration: skip the lint pass (check/CI or a final build runs it)
const HTML = args.includes('--html'); // also write <name>.html (boxes and text as HTML/CSS, the rest as an inline SVG overlay)
const DARK = args.includes('--dark'); // draw with the dark token set (overrides diagram({appearance}))
const TRANSPARENT = args.includes('--transparent'); // no page-colour background rectangle
const NO_SOURCE_LINE = args.includes('--no-source-line'); // ADR 0023 D11: draw without diagram({sourceLine}) (recorded in <metadata> as noSourceLine)
const STALE = args.includes('--stale'); // skip diagrams whose SVG already matches this source, tool version and project config
const valueFlags = ['--out', '--out-dir', '--locations', '--locations-dir', '--png', '--scale', '--id-prefix', '--today'];
const boolFlags = ['--fit', '--stale', '--no-lint', '--html', '--dark', '--transparent', '--no-source-line', '--inline'];
const modules = args.filter((a, i) => !valueFlags.includes(a) && !boolFlags.includes(a) && !valueFlags.includes(args[i - 1] ?? ''));
if (locationsFile !== null && (!locationsFile || locationsFile.startsWith('--'))) {
    console.error('--locations に出力ファイルを指定してください（--locations FILE）');
    process.exit(2);
}
if (locationsDir !== null && (!locationsDir || locationsDir.startsWith('--'))) {
    console.error('--locations-dir に出力先のディレクトリを指定してください（--locations-dir DIR）');
    process.exit(2);
}
if (locationsFile !== null && modules.length !== 1) {
    console.error('--locations はソースが 1 つのときだけ使えます（複数なら --locations-dir DIR を使ってください）');
    process.exit(2);
}
if (locationsFile !== null && locationsDir !== null) {
    console.error('--locations と --locations-dir はどちらか一方を指定してください');
    process.exit(2);
}
if (modules.length === 0) {
    console.error('Usage: svg-diagram build <diagram-source.ts>... [--out <file> | --out-dir <dir>] [--locations FILE | --locations-dir DIR] [--png <dir> [--scale N]] [--stale] [--no-lint] [--fit] [--html] [--dark] [--transparent] [--no-source-line] [--id-prefix <p|auto>] [--inline] [--today YYYY-MM-DD]');
    process.exit(2);
}
if (outOverride && modules.length > 1) {
    console.error('--out only makes sense with exactly one input module (use --out-dir for several)');
    process.exit(2);
}
if (pngDir !== null && (!pngDir || pngDir.startsWith('--'))) {
    console.error('--png needs a directory');
    process.exit(2);
}
if (scaleArg !== null && pngDir === null) {
    console.error('--scale is the PNG scale: use it with --png <dir>');
    process.exit(2);
}
if (!(PNG_SCALE > 0)) {
    console.error(`--scale is a positive number (got ${scaleArg})`);
    process.exit(2);
}
if (args.includes('--today')) {
    try {
        if (!todayArg || todayArg.startsWith('--'))
            throw new Error('--today needs a date (YYYY-MM-DD)');
        config._today = (await import('./lib/today.js')).checkToday(todayArg, '--today');
    }
    catch (e) {
        console.error(`✗ ${e.message}`);
        process.exit(2);
    }
}
if (idPrefixArg !== null && !/^[A-Za-z_][\w-]*$/.test(idPrefixArg)) {
    console.error(`--id-prefix is a name usable in an id (letters, digits, _ -; not starting with a digit) or "auto" (got ${idPrefixArg})`);
    process.exit(2);
}
if (outOverride && outDir) {
    console.error('use either --out or --out-dir, not both');
    process.exit(2);
}
if (locationsFile !== null || locationsDir !== null)
    captureSourceLocations(true);
// the project config changes what a build produces, so it takes part in "is this SVG current?"
const configSha256 = config._file ? sha(fs.readFileSync(config._file)) : '';
function matchesBuildProvenance(actual, expected) {
    return actual?.sourceSha256 === expected.sourceSha256 && actual.tool === expected.tool &&
        (actual.configSha256 ?? '') === (expected.configSha256 ?? '') &&
        (actual.depsSha256 ?? '') === expected.depsSha256 && !!actual.noSourceLine === !!expected.noSourceLine;
}
function locationsCurrent(file, source, expected) {
    try {
        const map = JSON.parse(fs.readFileSync(file, 'utf8'));
        return map?.source === source && !Object.hasOwn(map, 'issues') && matchesBuildProvenance(map.provenance, expected);
    }
    catch {
        return false;
    }
}
let failed = false;
const written = [];
let skipped = 0;
try {
    for (const modPath of modules) {
        const abs = path.resolve(modPath);
        const outPath = outOverride ?? path.join(outDir ?? svgDirOf(config), path.parse(modPath).name + '.svg');
        const locationsPath = locationsFile ?? (locationsDir === null ? null : path.join(locationsDir, path.parse(modPath).name + '.locations.json'));
        const source = path.relative(process.cwd(), abs);
        if (locationsPath && [abs, path.resolve(outPath)].includes(path.resolve(locationsPath))) {
            console.error('地図の出力先がソースまたは SVG と同じです。--locations または --locations-dir で別の出力先を指定してください');
            failed = true;
            continue;
        }
        const mapDir = locationsPath && path.dirname(path.resolve(locationsPath));
        const mapSource = mapDir && path.relative(mapDir, abs);
        const failedLocations = (err) => {
            console.error(`✗ ${locationsPath}: 地図を書けません。出力先を確認してください（${err.message}）`);
            failed = true;
        };
        const writeLocations = (layout, provenance, issues) => {
            if (!locationsPath || mapDir === null || mapSource === null)
                return;
            try {
                const map = locationsMap(layout, mapSource, provenance, ref => {
                    const { loc, via } = locateSource(ref, source);
                    return { loc: loc && { ...loc, file: path.relative(mapDir, path.resolve(loc.file)) }, via };
                }, issues);
                fs.mkdirSync(path.dirname(locationsPath), { recursive: true });
                fs.writeFileSync(locationsPath, JSON.stringify(map, null, 2) + '\n');
            }
            catch (err) {
                failedLocations(err);
            }
        };
        // ADR 0013: say when a failed build leaves the source's own previous SVG in place.
        const failedBuild = (err, provenance) => {
            if (locationsPath) {
                try {
                    const details = err instanceof Error ? err : undefined;
                    if (provenance && details?.laidOut)
                        writeLocations(details.laidOut, provenance, details.issues ?? []);
                    else
                        fs.rmSync(locationsPath, { force: true });
                }
                catch (mapError) {
                    failedLocations(mapError);
                }
            }
            console.error(formatBuildError(buildErrorSite(modPath, locateError(err, modPath).loc), err));
            if (ownsOutput(outPath, abs))
                console.error(`  ⚠ 前回の ${outPath} が残っている(ソースと一致しない古い絵)`);
            failed = true;
        };
        let define;
        try {
            define = (await import(__rewriteRelativeImportExtension(abs))).default;
        }
        catch (err) {
            failedBuild(err);
            continue;
        }
        if (typeof define !== 'function') {
            failedBuild(new Error('no default export function — see the header comment for the expected shape'));
            continue;
        }
        const srcSha = sha(fs.readFileSync(abs));
        for (const f of depsOf(abs).unfollowable)
            console.warn(`  ⚠ ${path.relative(process.cwd(), f)}: 変数で組み立てた import() は、変更の検出（--stale / check --drift）の対象にならない`);
        const depsSha = depsSha256(abs); // local files the source imports (shared parts): a change there makes the SVG stale too
        const svgProvenance = {
            sourceSha256: srcSha,
            ...(configSha256 ? { configSha256 } : {}),
            ...(depsSha ? { depsSha256: depsSha } : {}),
            ...(NO_SOURCE_LINE ? { noSourceLine: true } : {}),
        };
        const provenance = { ...svgProvenance, depsSha256: depsSha, tool: TOOL_VERSION };
        const pngPath = pngDir && path.join(pngDir, path.parse(outPath).name + '.png');
        const pngCurrent = () => !pngPath || (fs.existsSync(pngPath) && fs.statSync(pngPath).mtimeMs >= fs.statSync(outPath).mtimeMs);
        let skipSvg = false;
        if (STALE && idPrefixArg === null && !INLINE && !FIT && !DARK && !TRANSPARENT && fs.existsSync(outPath) && pngCurrent()) { // --png: a missing or older PNG is not up to date either
            const meta = readProvenance(outPath);
            if (meta && matchesBuildProvenance({ ...meta, tool: meta.toolVersion }, provenance)) {
                skipSvg = true;
                if (!locationsPath || (mapSource !== null && locationsCurrent(locationsPath, mapSource, provenance))) {
                    console.log(`· ${outPath} は最新（スキップ）`);
                    skipped++;
                    continue;
                }
            }
        }
        let layoutStarted = false;
        try {
            const d = await loadDiagram(abs, config); // .svg-diagram.json: project-wide accepted rules and max width
            // provenance for drift checks: which source (and which tool version) produced this SVG
            d.source = { generator: 'svg-diagram', toolVersion: TOOL_VERSION, source, ...svgProvenance };
            if (DARK && typeof d.appearance !== 'object')
                d.appearance = 'dark'; // a custom dark set the diagram names stays
            if (TRANSPARENT)
                d.transparent = true;
            if (NO_SOURCE_LINE)
                d.sourceLine = undefined; // before drawing, so the figure is the one the source would give without a sourceLine
            if (FIT) {
                const hits = locateSlide(path.basename(outPath));
                if (hits.length !== 1)
                    throw new Error(`--fit: ${path.basename(outPath)} を使っているスライドが${hits.length}枚です(ちょうど1枚が必要)`);
                if (!must(hits[0]).isFill)
                    throw new Error(`--fit: ${must(hits[0]).page} の「${must(hits[0]).heading}」の <img> に class="fill"(と frontmatter の fit-figure)がありません`);
                d.fill = true;
                d.slide = { page: must(hits[0]).page, heading: must(hits[0]).heading };
            }
            layoutStarted = true;
            if (skipSvg && locationsPath) {
                const rendered = await renderDiagram(d, { name: path.basename(outPath), budget: 'measure' });
                assertBuildOutput(rendered, outPath);
                writeLocations(rendered.laidOut, provenance);
                console.log(`· ${outPath} は最新（スキップ）`);
                skipped++;
                continue;
            }
            const result = await build(d, outPath, { lint: false, html: HTML }); // linted together below: one Chromium for all files
            if (idPrefixArg !== null) {
                const base = modules.length > 1 ? path.parse(modPath).name : null;
                for (const f of [outPath, ...result.revealPaths, ...(result.htmlPath ? [result.htmlPath] : [])]) {
                    const text = fs.readFileSync(f, 'utf8');
                    const prefix = idPrefixArg === 'auto' ? autoIdPrefix(text) : idPrefixFor(idPrefixArg, base);
                    fs.writeFileSync(f, prefixSvgIds(text, prefix, { rootId: /<div id="(sd-[0-9a-f]+)" class="sd"/.exec(text)?.[1] })); // <metadata id="svg-diagram"> stays
                }
            }
            if (INLINE)
                for (const f of [outPath, ...result.revealPaths])
                    fs.writeFileSync(f, prepareForEmbedding(fs.readFileSync(f, 'utf8'), { inline: true }));
            if (locationsPath)
                writeLocations(result.laidOut, provenance);
            written.push(outPath, ...result.revealPaths);
            if (result.htmlPath)
                console.log(`✓ ${result.htmlPath}`);
            if (result.fit.doc)
                console.log(`✓ ${outPath} (${result.width}x${result.height})`);
            else {
                const imgTag = d.fill ? '<img class="fill">' : `<img style="${result.fit.imgStyle}">`;
                console.log(`✓ ${outPath} (${result.width}x${result.height}) → ${imgTag} (text ~${result.fit.effectiveFont}px on slide${d.fill ? `, font scale x${result.fontScale}` : ''})`);
            }
            if (result.budget)
                console.log(`  budget: ${result.budget.maxHeight}px high x ${result.budget.contentWidth}px wide (slide ${result.budget.index}, ${result.budget.cached ? 'cached' : 'measured'})`);
            for (const w of [...result.fit.warnings, ...result.warnings])
                console.warn(`  ⚠ ${w}`);
            // ADR 0017: the lint's notice is not shown when it passes, so a figure that lowered the text floor says so here itself
            if (d.canvas && d.canvas.minText < MIN_FONT_SIZE)
                console.error(`⚠ ${outPath}: 文字の下限を ${d.canvas.minText}px に下げている(fontFloor ${config.fontFloor ?? MIN_FONT_SIZE}。投影には向かない)`);
        }
        catch (err) {
            failedBuild(err, layoutStarted ? provenance : undefined);
        }
    }
}
finally {
    await closeMeasurer();
}
if (pngDir && written.length) { // the SVG and its PNG come from one build, so they cannot disagree
    const { rasterize } = await import('./lib/raster.js');
    fs.mkdirSync(pngDir, { recursive: true });
    for (const svgPath of written) {
        try {
            const r = await rasterize(fs.readFileSync(svgPath, 'utf8'), { scale: PNG_SCALE, png: true });
            const pngPath = path.join(pngDir, path.parse(svgPath).name + '.png');
            fs.writeFileSync(pngPath, must(r.png));
            console.log(`✓ ${pngPath} (${r.width}x${r.height})`);
        }
        catch (err) {
            console.error(`✗ ${svgPath}: ${err.message}`);
            failed = true;
        }
    }
    await closeMeasurer();
}
if (written.length && !NO_LINT) { // lint-svg.ts renders every file in a single Chromium (it used to start one per diagram)
    const lintScript = fileURLToPath(new URL(`./lint-svg.${EXT}`, import.meta.url));
    const r = spawnSync(process.execPath, [lintScript, ...written, '--strict', ...(config._file ? ['--config', config._file] : [])], { encoding: 'utf8' });
    if (r.status !== 0) {
        console.error(`✗ lint-svg.ts --strict が通らない:\n${(r.stdout || '') + (r.stderr || '')}`);
        failed = true;
    }
}
if (STALE)
    console.log(`${written.length} 件を生成、${skipped} 件は最新でスキップ`);
process.exit(failed ? 1 : 0);
