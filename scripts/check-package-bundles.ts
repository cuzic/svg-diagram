import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {build as esbuild} from 'esbuild';

type Budget = {esbuild: number; Vite: number};
type ExportTarget = string | {default?: string; node?: string; types?: string};
type JsChunk = {fileName: string; code: string};
class ExportClassificationError extends Error {}

function importedEntries(source: string): string[] {
  return [...source.matchAll(/\bfrom ['"]svg-diagram(\/[^'"]+)?['"]/g)].map(([, subpath]) => '.' + (subpath ?? ''));
}

function reviewSvg(svg: string, label: string): void {
  assert.match(svg, /<svg\b[\s\S]*<text[^>]*>Review<\/text>/, label);
}

function reviewDrawing(result: {svg: string; verdict: {ok: boolean}; xml: string[]}, label: string): void {
  assert.equal(result.verdict.ok, true, label);
  assert.deepEqual(result.xml, [], label);
  reviewSvg(result.svg, label);
}

function reviewHtml(html: string, label: string): void {
  assert.match(html, /class="sd-b"[\s\S]*>Review<\/div>/, label);
  assert.doesNotMatch(html, /<svg\b/, label);
}

function zipHeader(zip: Uint8Array, label: string): void {
  assert.deepEqual([...zip.subarray(0, 4)], [0x50, 0x4b, 3, 4], label);
}

const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
// Use the same Vite version as the docs build.
const viteRequire = createRequire(require.resolve('vitepress/package.json'));
const viteRoot = path.dirname(viteRequire.resolve('vite/package.json'));
const {build: viteBuild} = await import(pathToFileURL(path.join(viteRoot, 'dist/node/index.js')).href);

const consumer = mkdtempSync(path.join(tmpdir(), 'svg-diagram-consumer-'));
try {
  mkdirSync(path.join(consumer, 'node_modules'));
  symlinkSync(root, path.join(consumer, 'node_modules/svg-diagram'), 'junction');
  const entry = path.join(consumer, 'entry.js');
  const bandSource = (name: 'box' | 'gantt') => `
    import {renderBands} from 'svg-diagram/core';
    import {${name}} from 'svg-diagram/bands/${name}';
    export const draw = () => renderBands([${name === 'box'
      ? "box({title: 'Review', size: 18})"
      : "gantt([{section: '第一段階'}, {id: 'review', label: 'Review', start: '2026-11-23', days: 3, progress: 0.5}, {label: '公開', start: '2026-11-27', milestone: true, after: 'review'}], {today: 'auto', todayLabel: '基準日'})"}], {
      ${name === 'gantt' ? "today: '2026-11-24'," : ''}
      measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
    });
  `;
  const composedSource = (components: string[], bands: string, extraImports = '') => `
    import {renderBands} from 'svg-diagram/core';
    ${components.map(name => `import {${name}} from 'svg-diagram/bands/${name.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase())}';`).join('\n')}
    ${extraImports}
    export const draw = () => renderBands([${bands}], {
      measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
    });
  `;
  const fullRenderer = ['web.js', 'layout-handlers.js', 'verify-handlers.js', 'emit-handlers.js', 'fit-handlers.js', 'rules.js', 'inventory.js', 'math-tex.js', 'spotlight.js', 'full-definitions.js'];
  const legacy = [...fullRenderer, 'spotlight-core.js', 'slide-fill.js'];
  // the swimlane auto engine (ADR 0086): the moved layout/emit/verify files, plus the bpmn alias shells that reach them (the old 'bpmn.js' endsWith entry covered those shells too)
  const swimlaneAutoEngine = ['layout-swimlane-auto.js', 'layout-swimlane-auto-vertical.js', 'emit-swimlane-auto.js', 'verify-swimlane-auto.js', 'bands/bpmn.js', 'dsl/bpmn.js'];
  const otherSpotlightBands = ['emit-spotlight-chart.js', 'emit-bars.js', 'emit-flow-shape.js', 'emit-image.js'];
  const flowSamples = [
    ['chevron', 'layoutChevron', "chevron([{label: 'Review'}, {label: 'Release'}])"],
    ['funnel', 'layoutFunnel', "funnel([{label: 'Review', value: 1}, {label: 'Release', value: 2}], {scale: 'value'})"],
    ['cycle', 'layoutCycleShape', "cycle([{label: 'Review'}, {label: 'Revise'}, {label: 'Release'}])"],
    ['venn', 'layoutVenn', "venn([{name: 'Review'}, {name: 'Release'}])"],
    ['concentric', 'layoutConcentricShape', "concentric([{label: 'Review'}, {label: 'Release'}])"],
    ['emblem', 'layoutEmblem', "emblem('Review')"],
    ['valueChain', 'layoutValueChain', "valueChain({primary: ['Review', 'Release']})"],
  ] as const;
  const quantitySamples = [
    ['people', 'layoutPeople', "people(10, 7, {side: {value: 'Review'}})"],
    ['dots', 'layoutDots', "dots([0.2, 0.2, 0.8], {lowLabel: 'Review'})"],
  ] as const;
  const tableSamples = [
    ['sequence', 'layoutSequence', "sequence([{id: 'a', label: 'Review'}, {id: 'b', label: 'API'}], [{from: 'a', to: 'b', label: 'Send'}])"],
    ['table', 'layoutTable', "table([{label: 'Review'}, {label: 'Value', mono: true}], [['Name', 'ABC']])"],
  ] as const;
  const screenSamples = [
    ['wireframe', 'layoutWireframe', "wireframe(wf.col([wf.region('Review')]))"],
    ['screens', 'layoutScreenGrid', "screens([{id: 'review', title: 'Review', root: wf.col([wf.region('Details')])}], {cols: 1})"],
  ] as const;
  // Every public spec part must draw its example with only the band adapters it can build.
  const specBands = {
    'box caption grid group group-row': ['affinity'],
    'areas box caption connect group': ['board'],
    'box connect row': ['steps'],
    'box caption connect group group-row row spacer': ['versus'],
    'caption cause': ['why-why-tree'],
    'box connect swimlane': ['swimlane'],
    'box bpmn swimlane': ['bpmn'],
    bars: ['bars', 'histogram', 'pareto', 'range-bars'],
    catplot: ['boxplot'],
    causal: ['causal-loop'],
    cause: ['cause-tree', 'pdpc', 'relation-diagram'],
    classes: ['class-diagram'],
    dependency: ['dependency-network'],
    fta: ['fault-tree'],
    plane: ['burndown', 'burnup', 'control-chart', 'lines', 'scatter', 'strategy-canvas'],
    stacked: ['mekko', 'stacked-bars'],
    states: ['decision-ladder', 'flowchart', 'state-diagram'],
    table: ['check-sheet', 'fmea', 'is-is-not', 'journey-map', 'matrix', 'qfd', 'raci', 'table', 'why-why-table'],
    tree: ['mindmap', 'tree'],
  };
  const standaloneSpecBands = [
    'bowtie', 'bubble', 'butterfly', 'chevron', 'cloud', 'combo', 'compare', 'concentric', 'cycle',
    'forest', 'funnel', 'gantt', 'harvey', 'heatmap', 'pert', 'pyramid', 'quadrant', 'radar', 'sankey', 'sequence',
    'timeline', 'tornado', 'treemap', 'value-chain', 'venn', 'waterfall',
  ];
  const specBandEntries = [
    ...Object.entries(specBands).flatMap(([bands, parts]) => parts.map(part => ({
      part, bands: bands.split(' ').map(band => band + '.js').sort(),
    }))),
    ...standaloneSpecBands.map(part => ({part, bands: [part + '.js']})),
  ];
  const {exports: published} = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {exports: Record<string, ExportTarget>};
  // Minified byte budgets for the catalog examples, with 10% headroom rounded up to 1,000 bytes (mindmap and tree: measured + about 200 bytes, ADR 0081).
  const specBudgets = new Map<string, Budget>([
    ['affinity', {esbuild: 127353, Vite: 161706}],  // (measured 150428, ADR 0088 U2); (measured 119192/150867, ADR 0088 U4); esbuild 119232 -> 121920 (measured 121860, ADR 0088 U9 + U4/U8 merged); Vite 150912 -> 154112 (measured 154108, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 121920 -> 123670 (measured 123370); Vite 154112 -> 156335 (measured 156035); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 156335 -> 156648 (measured 156348); ADR 0108、要オーナー承認: esbuild 123670 -> 124100 (measured 123800); ADR 0108、要オーナー承認: Vite 156648 -> 156970 (measured 156670); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 124100 -> 124507 (measured 124207); Vite 156970 -> 157843 (measured 157543); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 124507 -> 125965 (measured 125665); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 157843 -> 159839 (measured 159539); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 159839 -> 160140 (measured 159840); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 159839 -> 160156 (measured 159856); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 159839 -> 160298 (measured 159998); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 125965 -> 126291 (measured 125991); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 125965 -> 126302 (measured 126002); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 159839 -> 160341 (measured 160041); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 125965 -> 126311 (measured 126011); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 126311 -> 126682 (measured 126682); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 160156 -> 160893 (measured 160893); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 126682 -> 127353 (measured 127353); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 160893 -> 161706 (measured 161706)
    ['bars', {esbuild: 98858, Vite: 128869}],  // (measured 112153, ADR 0088 U2); (measured 86388/112506, ADR 0088 U4); esbuild 86400 -> 86592 (measured 86562, ADR 0088 U9 + U4/U8 merged); Vite 112512 -> 112768 (measured 112767, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 86592 -> 88373 (measured 88073); Vite 112768 -> 114977 (measured 114677); ADR 0104、要オーナー承認: esbuild 88373 -> 91348 (measured 91048); ADR 0104、要オーナー承認: Vite 114977 -> 118734 (measured 118434); ADR 0108、要オーナー承認: Vite 118734 -> 119056 (measured 118756); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 91348 -> 92008 (measured 91708); Vite 119056 -> 119979 (measured 119679); ADR 0113、要オーナー承認: esbuild 92008 -> 97642 (measured 97342); ADR 0113、要オーナー承認: Vite 119979 -> 127252 (measured 126952); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 97642 -> 98187 (measured 98187); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 127252 -> 128059 (measured 128059); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 98187 -> 98858 (measured 98858); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 128059 -> 128869 (measured 128869)
    ['board', {esbuild: 192579, Vite: 245866}], // (measured 169452/214828, ADR 0088 U4); esbuild 169472 -> 172160 (measured 172117, ADR 0088 U9 + U4/U8 merged); Vite 214848 -> 218112 (measured 218071, ADR 0088 U9 + U4/U8 merged); esbuild 172160 -> 173056 (measured 172633, ADR 0089 U1); Vite 218112 -> 219136 (measured 218820, ADR 0089 U1) ; limits raised to (measured 175076/222316, ADR 0088 U5, owner OK 2026-12-01); ADR 0092 U1 (measured 182137/232034, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 182437 -> 184052 (measured 183752); Vite 232334 -> 234329 (measured 234029); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 184052 -> 186335 (measured 186035); Vite 234329 -> 236879 (measured 236579); ADR 0108、要オーナー承認: Vite 236879 -> 237234 (measured 236934); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 186335 -> 186832 (measured 186532); Vite 237234 -> 237960 (measured 237660); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: Vite 237960 -> 238331 (measured 238031); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 186832 -> 188378 (measured 188078); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 238331 -> 240056 (measured 239756); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 188378 -> 188707 (measured 188407); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 240056 -> 240650 (measured 240350); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 188707 -> 189844 (measured 189544); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 240650 -> 242127 (measured 241827); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 240650 -> 241072 (measured 240772); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 189844 -> 191291 (measured 190991); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 242127 -> 244168 (measured 243868); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 242127 -> 242494 (measured 242194); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 189844 -> 190147 (measured 189847); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 242127 -> 242569 (measured 242269); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 189844 -> 190186 (measured 189886); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 242127 -> 242614 (measured 242314); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 244168 -> 244542 (measured 244242); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 191291 -> 191908 (measured 191908); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 244542 -> 245056 (measured 245056); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 191908 -> 192579 (measured 192579); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 245056 -> 245866 (measured 245866)
    ['bowtie', {esbuild: 82200, Vite: 105055}],  // (measured 98647, ADR 0088 U2); (measured 77780/99002, ADR 0088 U4); esbuild 77824 -> 78016 (measured 77958, ADR 0088 U9 + U4/U8 merged); Vite 99008 -> 99328 (measured 99268, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 78016 -> 79755 (measured 79455); Vite 99328 -> 101474 (measured 101174); ADR 0108、要オーナー承認: Vite 101474 -> 101875 (measured 101575); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 79755 -> 80476 (measured 80176); Vite 101875 -> 102802 (measured 102502); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 80476 -> 81051 (measured 80751); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 102802 -> 103547 (measured 103247); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 80476 -> 81150 (measured 80850); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 102802 -> 103694 (measured 103394); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 80476 -> 81159 (measured 80859); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 102802 -> 103705 (measured 103405); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 81159 -> 81529 (measured 81529); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 103705 -> 104245 (measured 104245); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 81529 -> 82200 (measured 82200); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 104245 -> 105055 (measured 105055)
    ['boxplot', {esbuild: 85287, Vite: 114067}], // (measured 81159/108383, ADR 0088 U4); esbuild 81216 -> 81408 (measured 81348, ADR 0088 U9 + U4/U8 merged); Vite 108416 -> 108672 (measured 108656, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 81408 -> 83253 (measured 82953); Vite 108672 -> 111009 (measured 110709); ADR 0108、要オーナー承認: Vite 111009 -> 111412 (measured 111112); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 83253 -> 83978 (measured 83678); Vite 111412 -> 112337 (measured 112037); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 112337 -> 112662 (measured 112362); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112337 -> 112705 (measured 112405); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112337 -> 112716 (measured 112416); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 83978 -> 84616 (measured 84616); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 112716 -> 113257 (measured 113257); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 84616 -> 85287 (measured 85287); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 113257 -> 114067 (measured 114067)
    ['bpmn', {esbuild: 170000, Vite: 222000}], // 128000/170000 -> 170000/222000 (measured 154194/202085): the alias part draws through the swimlane auto engine (ADR 0086)
    ['bubble', {esbuild: 80068, Vite: 107347}], // (measured 75988/101707, ADR 0088 U4); esbuild 76032 -> 76160 (measured 76160, ADR 0088 U9 + U4/U8 merged); Vite 101760 -> 102016 (measured 101964, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 76288 -> 78033 (measured 77733); Vite 102016 -> 104296 (measured 103996); ADR 0108、要オーナー承認: Vite 104296 -> 104699 (measured 104399); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 78033 -> 78758 (measured 78458); Vite 104699 -> 105617 (measured 105317); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 105617 -> 105942 (measured 105642); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 105617 -> 105985 (measured 105685); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 105617 -> 105996 (measured 105696); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 78758 -> 79397 (measured 79397); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 105996 -> 106537 (measured 106537); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 79397 -> 80068 (measured 80068); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 106537 -> 107347 (measured 107347)
    ['burndown', {esbuild: 86607, Vite: 114675}], // (measured 81917/108081, ADR 0088 U4); esbuild 81920 -> 82112 (measured 82079, ADR 0088 U9 + U4/U8 merged); Vite 108096 -> 108352 (measured 108345, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 82112 -> 83838 (measured 83538); Vite 108352 -> 110463 (measured 110163); ADR 0108、要オーナー承認: esbuild 83838 -> 84827 (measured 84527); ADR 0108、要オーナー承認: Vite 110463 -> 112020 (measured 111720); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 84827 -> 85297 (measured 84997); Vite 112020 -> 112945 (measured 112645); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 112945 -> 113270 (measured 112970); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112945 -> 113313 (measured 113013); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112945 -> 113324 (measured 113024); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 85297 -> 85936 (measured 85936); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 113324 -> 113865 (measured 113865); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 85936 -> 86607 (measured 86607); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 113865 -> 114675 (measured 114675)
    ['burnup', {esbuild: 86802, Vite: 114937}], // (measured 82110/108340, ADR 0088 U4); esbuild 82112 -> 82304 (measured 82276, ADR 0088 U9 + U4/U8 merged); Vite 108352 -> 108608 (measured 108601, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 82304 -> 84033 (measured 83733); Vite 108608 -> 110725 (measured 110425); ADR 0108、要オーナー承認: esbuild 84033 -> 85022 (measured 84722); ADR 0108、要オーナー承認: Vite 110725 -> 112282 (measured 111982); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 85022 -> 85492 (measured 85192); Vite 112282 -> 113207 (measured 112907); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 113207 -> 113532 (measured 113232); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113207 -> 113575 (measured 113275); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113207 -> 113586 (measured 113286); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 85492 -> 86131 (measured 86131); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 113586 -> 114127 (measured 114127); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 86131 -> 86802 (measured 86802); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 114127 -> 114937 (measured 114937)
    ['butterfly', {esbuild: 74766, Vite: 100368}], // (measured 70679/94734, ADR 0088 U4); esbuild 70720 -> 70912 (measured 70860, ADR 0088 U9 + U4/U8 merged); Vite 94784 -> 95040 (measured 94997, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 70912 -> 72737 (measured 72437); Vite 95040 -> 97317 (measured 97017); ADR 0108、要オーナー承認: Vite 97317 -> 97720 (measured 97420); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 72737 -> 73458 (measured 73158); Vite 97720 -> 98639 (measured 98339); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 98639 -> 98964 (measured 98664); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 98639 -> 99007 (measured 98707); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 98639 -> 99018 (measured 98718); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 73458 -> 74095 (measured 74095); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 99018 -> 99558 (measured 99558); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 74095 -> 74766 (measured 74766); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 99558 -> 100368 (measured 100368)
    ['causal-loop', {esbuild: 160000, Vite: 216000}],
    ['cause-tree', {esbuild: 191000, Vite: 254000}],
    ['check-sheet', {esbuild: 103839, Vite: 128325}], // (measured 95940/117971, ADR 0088 U4); esbuild 96000 -> 96128 (measured 96122, ADR 0088 U9 + U4/U8 merged); Vite 118016 -> 118272 (measured 118229, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96128 -> 97918 (measured 97618); Vite 118272 -> 120443 (measured 120143); ADR 0108、要オーナー承認: esbuild 97918 -> 98221 (measured 97921); ADR 0108、要オーナー承認: Vite 120443 -> 120892 (measured 120592); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 98221 -> 98754 (measured 98454); Vite 120892 -> 121925 (measured 121625); ADR 0114、要オーナー承認: esbuild 98754 -> 102289 (measured 101989); ADR 0114、要オーナー承認: Vite 121925 -> 126234 (measured 125934); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 126234 -> 126557 (measured 126257); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 102289 -> 102653 (measured 102353); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 102289 -> 102622 (measured 102322); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 126557 -> 126975 (measured 126675); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 102653 -> 103168 (measured 103168); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 126975 -> 127515 (measured 127515); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103168 -> 103839 (measured 103839); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 127515 -> 128325 (measured 128325)
    ['chevron', {esbuild: 73696, Vite: 96508}],  // 69340 -> 69400 esbuild (measured 69351): the shared rule catalog grows (ADR 0086's bpmn-deprecated); (measured 69466/90784, ADR 0088 U2); (measured 69729/91139, ADR 0088 U4); esbuild 69760 -> 69952 (measured 69905, ADR 0088 U9 + U4/U8 merged); Vite 91200 -> 91456 (measured 91399, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 69952 -> 71704 (measured 71404); Vite 91456 -> 93597 (measured 93297); ADR 0108、要オーナー承認: Vite 93597 -> 93999 (measured 93699); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 71704 -> 72373 (measured 72073); Vite 93999 -> 94759 (measured 94459); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 94759 -> 95103 (measured 94803); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 94759 -> 95146 (measured 94846); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 94759 -> 95157 (measured 94857); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 72373 -> 72675 (measured 72375); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 72675 -> 73025 (measured 73025); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 95157 -> 95698 (measured 95698); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 73025 -> 73696 (measured 73696); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 95698 -> 96508 (measured 96508)
    ['class-diagram', {esbuild: 147000, Vite: 203000}],
    ['cloud', {esbuild: 78680, Vite: 102039}],  // 72100 -> 74500 esbuild, 93300 -> 96400 Vite (measured 73189 / 94659 for U2; room for U3) (2026-11-30 owner: ADR 0087 U2/U3 cloud の前提の tone・札); (measured 74487/96342, ADR 0088 U2); (measured 74764/96718, ADR 0088 U4); esbuild 74816 -> 75008 (measured 74956, ADR 0088 U9 + U4/U8 merged); Vite 96768 -> 97024 (measured 96975, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 75008 -> 76750 (measured 76450); Vite 97024 -> 99155 (measured 98855); ADR 0108、要オーナー承認: Vite 99155 -> 99556 (measured 99256); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 76750 -> 77402 (measured 77102); Vite 99556 -> 100337 (measured 100037); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 100337 -> 100664 (measured 100364); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 100337 -> 100677 (measured 100377); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 100337 -> 100688 (measured 100388); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 77402 -> 78009 (measured 78009); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 100688 -> 101229 (measured 101229); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 78009 -> 78680 (measured 78680); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 101229 -> 102039 (measured 102039)
    ['combo', {esbuild: 85286, Vite: 114654}], // (measured 79481/106457, ADR 0088 U4); esbuild 79488 -> 79680 (measured 79668, ADR 0088 U9 + U4/U8 merged); Vite 106496 -> 106752 (measured 106714, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 79680 -> 81546 (measured 81246); Vite 106752 -> 109010 (measured 108710); ADR 0108、要オーナー承認: esbuild 81546 -> 83511 (measured 83211); ADR 0108、要オーナー承認: Vite 109010 -> 112004 (measured 111704); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 83511 -> 83976 (measured 83676); Vite 112004 -> 112924 (measured 112624); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 112924 -> 113249 (measured 112949); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112924 -> 113292 (measured 112992); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112924 -> 113303 (measured 113003); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 83976 -> 84615 (measured 84615); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 113303 -> 113844 (measured 113844); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 84615 -> 85286 (measured 85286); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 113844 -> 114654 (measured 114654)
    ['compare', {esbuild: 79616, Vite: 106157}], // (measured 103522 Vite, ADR 0088 U4); Vite 103552 -> 104448 (measured 73596/98254, ADR 0088 U4); esbuild 73600 -> 75264 (measured 75251, ADR 0088 U4 + U7 merged); Vite 98304 -> 100224 (measured 100182, ADR 0088 U4 + U7 merged); esbuild 75264 -> 75456 (measured 75426, ADR 0088 U9 + U4/U8 merged); Vite 100224 -> 100480 (measured 100449, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 75776 -> 77585 (measured 77285); Vite 100864 -> 103106 (measured 102806); ADR 0108、要オーナー承認: Vite 103106 -> 103509 (measured 103209); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 77585 -> 78306 (measured 78006); Vite 103509 -> 104427 (measured 104127); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 104427 -> 104752 (measured 104452); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104427 -> 104795 (measured 104495); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104427 -> 104806 (measured 104506); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 78306 -> 78945 (measured 78945); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 104806 -> 105347 (measured 105347); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 78945 -> 79616 (measured 79616); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 105347 -> 106157 (measured 106157)
    ['concentric', {esbuild: 87366, Vite: 116223}], // (measured 83284/110612, ADR 0088 U4); esbuild 83328 -> 83456 (measured 83450, ADR 0088 U9 + U4/U8 merged); Vite 110656 -> 110912 (measured 110877, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 83456 -> 85252 (measured 84952); Vite 110912 -> 113069 (measured 112769); ADR 0108、要オーナー承認: Vite 113069 -> 113471 (measured 113171); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 85252 -> 86019 (measured 85719); Vite 113471 -> 114453 (measured 114153); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 114453 -> 114819 (measured 114519); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 114453 -> 114862 (measured 114562); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 86019 -> 86325 (measured 86025); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 114453 -> 114873 (measured 114573); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 86325 -> 86695 (measured 86695); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 114873 -> 115413 (measured 115413); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 86695 -> 87366 (measured 87366); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 115413 -> 116223 (measured 116223)
    ['control-chart', {esbuild: 106816, Vite: 136227}], // (measured 102920/130836, ADR 0088 U4); esbuild 102976 -> 103104 (measured 103092, ADR 0088 U9 + U4/U8 merged); Vite 130880 -> 131136 (measured 131087, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 103104 -> 104834 (measured 104534); Vite 131136 -> 133210 (measured 132910); ADR 0108、要オーナー承認: Vite 133210 -> 133610 (measured 133310); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 104834 -> 105488 (measured 105188); Vite 133610 -> 134475 (measured 134175); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 134475 -> 134822 (measured 134522); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 134475 -> 134865 (measured 134565); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 134475 -> 134876 (measured 134576); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 105488 -> 105795 (measured 105495); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 105795 -> 106145 (measured 106145); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 134876 -> 135417 (measured 135417); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 106145 -> 106816 (measured 106816); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 135417 -> 136227 (measured 136227)
    ['cycle', {esbuild: 76478, Vite: 101209}],  // (measured 95374, ADR 0088 U2); (measured 72426/95728, ADR 0088 U4); esbuild 72448 -> 72640 (measured 72602, ADR 0088 U9 + U4/U8 merged); Vite 95744 -> 96000 (measured 95992, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 72640 -> 74405 (measured 74105); Vite 96000 -> 98195 (measured 97895); ADR 0108、要オーナー承認: Vite 98195 -> 98597 (measured 98297); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 74405 -> 75153 (measured 74853); Vite 98597 -> 99461 (measured 99161); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 99461 -> 99805 (measured 99505); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 99461 -> 99848 (measured 99548); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 99461 -> 99859 (measured 99559); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 75153 -> 75457 (measured 75157); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 75457 -> 75807 (measured 75807); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 99859 -> 100399 (measured 100399); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 75807 -> 76478 (measured 76478); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 100399 -> 101209 (measured 101209)
    ['decision-ladder', {esbuild: 176319, Vite: 238067}],  // ADR 0083 U4: numbered badges, even rows and the width search of ladder-height-bound (+~1 KB; cannot be trimmed without dropping them); (measured 170681/229602, ADR 0088 U2); (measured 170948/230022, ADR 0088 U4); esbuild 171008 -> 171136 (measured 171131, ADR 0088 U9 + U4/U8 merged); Vite 230080 -> 230336 (measured 230314, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 171136 -> 172110 (measured 171810); Vite 230336 -> 231914 (measured 231614); ADR 0108、要オーナー承認: esbuild 172110 -> 172431 (measured 172131); ADR 0108、要オーナー承認: Vite 231914 -> 232380 (measured 232080); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 172431 -> 172778 (measured 172478); Vite 232380 -> 233096 (measured 232796); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 172778 -> 174476 (measured 174176); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 233096 -> 235583 (measured 235283); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 235583 -> 235948 (measured 235648); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 174476 -> 175144 (measured 174844); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 235583 -> 236496 (measured 236196); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 174476 -> 175221 (measured 174921); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 235583 -> 236643 (measured 236343); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 174476 -> 175230 (measured 174930); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 235583 -> 236654 (measured 236354); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 175230 -> 175650 (measured 175650); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 236654 -> 237257 (measured 237257); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 175650 -> 176319 (measured 176319); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 237257 -> 238067 (measured 238067)
    ['dependency-network', {esbuild: 148000, Vite: 200000}],
    ['fault-tree', {esbuild: 98214, Vite: 125629}], // (measured 93809/119603, ADR 0088 U4); esbuild 93824 -> 94016 (measured 93987, ADR 0088 U9 + U4/U8 merged); Vite 119616 -> 119872 (measured 119864, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 94016 -> 95784 (measured 95484); Vite 119872 -> 122066 (measured 121766); ADR 0108、要オーナー承認: Vite 122066 -> 122468 (measured 122168); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 95784 -> 96507 (measured 96207); Vite 122468 -> 123388 (measured 123088); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 96507 -> 97065 (measured 96765); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 123388 -> 124121 (measured 123821); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 96507 -> 97164 (measured 96864); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 123388 -> 124268 (measured 123968); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 96507 -> 97173 (measured 96873); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 123388 -> 124279 (measured 123979); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 97173 -> 97543 (measured 97543); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 124279 -> 124819 (measured 124819); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 97543 -> 98214 (measured 98214); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 124819 -> 125629 (measured 125629)
    ['flowchart', {esbuild: 182744, Vite: 246228}], // (measured 169021/228022, ADR 0088 U4); esbuild 169024 -> 169216 (measured 169204, ADR 0088 U9 + U4/U8 merged); Vite 228032 -> 228352 (measured 228314, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 169216 -> 170183 (measured 169883); Vite 228352 -> 229914 (measured 229614); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 170183 -> 172613 (measured 172313); Vite 229914 -> 232599 (measured 232299); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 172613 -> 175759 (measured 175459); Vite 232599 -> 236629 (measured 236329); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 175759 -> 176189 (measured 175889); Vite 236629 -> 237191 (measured 236891); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 176189 -> 176522 (measured 176222); Vite 237191 -> 238033 (measured 237733); ADR 0113、要オーナー承認: esbuild 176522 -> 177053 (measured 176753); ADR 0113、要オーナー承認: Vite 238033 -> 238572 (measured 238272); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 177053 -> 180903 (measured 180603); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 238572 -> 243750 (measured 243450); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 243750 -> 244115 (measured 243815); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 180903 -> 181567 (measured 181267); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 243750 -> 244654 (measured 244354); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 180903 -> 181644 (measured 181344); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 243750 -> 244804 (measured 244504); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 180903 -> 181653 (measured 181353); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 243750 -> 244815 (measured 244515); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 181653 -> 182073 (measured 182073); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 244815 -> 245418 (measured 245418); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 182073 -> 182744 (measured 182744); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 245418 -> 246228 (measured 246228)
    ['fmea', {esbuild: 104361, Vite: 128607}], // (measured 96462/118256, ADR 0088 U4); esbuild 96512 -> 96704 (measured 96643, ADR 0088 U9 + U4/U8 merged); Vite 118272 -> 118528 (measured 118514, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96704 -> 98440 (measured 98140); Vite 118528 -> 120725 (measured 120425); ADR 0108、要オーナー承認: esbuild 98440 -> 98743 (measured 98443); ADR 0108、要オーナー承認: Vite 120725 -> 121174 (measured 120874); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 98743 -> 99275 (measured 98975); Vite 121174 -> 122207 (measured 121907); ADR 0114、要オーナー承認: esbuild 99275 -> 102811 (measured 102511); ADR 0114、要オーナー承認: Vite 122207 -> 126516 (measured 126216); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 126516 -> 126839 (measured 126539); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 102811 -> 103175 (measured 102875); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 102811 -> 103144 (measured 102844); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 126839 -> 127257 (measured 126957); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 103175 -> 103690 (measured 103690); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 127257 -> 127797 (measured 127797); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103690 -> 104361 (measured 104361); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 127797 -> 128607 (measured 128607)
    ['funnel', {esbuild: 68372, Vite: 90296}], // (measured 64408/84928, ADR 0088 U4); esbuild 64448 -> 64640 (measured 64584, ADR 0088 U9 + U4/U8 merged); Vite 84928 -> 85248 (measured 85187, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 64640 -> 66380 (measured 66080); Vite 85248 -> 87385 (measured 87085); ADR 0108、要オーナー承認: Vite 87385 -> 87787 (measured 87487); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 66380 -> 67049 (measured 66749); Vite 87787 -> 88547 (measured 88247); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 88547 -> 88891 (measured 88591); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 88547 -> 88934 (measured 88634); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 88547 -> 88945 (measured 88645); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 67049 -> 67351 (measured 67051); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 67351 -> 67701 (measured 67701); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 88945 -> 89486 (measured 89486); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 67701 -> 68372 (measured 68372); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 89486 -> 90296 (measured 90296)
    ['gantt', {esbuild: 79792, Vite: 104485}], // esbuild 68608 -> 76288 (measured 76011), Vite 90112 -> 99328 (measured 99254): plan and actual rows, ADR 0090 (owner-approved 2026-12-01); (measured 68410/89513, ADR 0088 U4); esbuild 68416 -> 68608 (measured 68586, ADR 0088 U9 + U4/U8 merged); Vite 89536 -> 89792 (measured 89780, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 76288 -> 77776 (measured 77476); Vite 99328 -> 101433 (measured 101133); ADR 0108、要オーナー承認: Vite 101433 -> 101835 (measured 101535); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 77776 -> 78482 (measured 78182); Vite 101835 -> 102755 (measured 102455); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 102755 -> 103080 (measured 102780); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 102755 -> 103123 (measured 102823); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 102755 -> 103134 (measured 102834); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 78482 -> 79121 (measured 79121); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 103134 -> 103675 (measured 103675); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 79121 -> 79792 (measured 79792); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 103675 -> 104485 (measured 104485)
    ['harvey', {esbuild: 78647, Vite: 105575}],  // (measured 98277, ADR 0088 U2); (measured 104815 Vite, ADR 0088 U4); Vite 104832 -> 105088 (measured 73722/98856, ADR 0088 U4); esbuild 73728 -> 74304 (measured 74292, ADR 0088 U4 + U7 merged); Vite 98880 -> 99584 (measured 99551, ADR 0088 U4 + U7 merged); esbuild 74304 -> 74496 (measured 74467, ADR 0088 U9 + U4/U8 merged); Vite 99584 -> 99840 (measured 99818, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 74752 -> 76617 (measured 76317); Vite 100352 -> 102525 (measured 102225); ADR 0108、要オーナー承認: Vite 102525 -> 102928 (measured 102628); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 76617 -> 77338 (measured 77038); Vite 102928 -> 103845 (measured 103545); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 103845 -> 104170 (measured 103870); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 103845 -> 104213 (measured 103913); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 103845 -> 104224 (measured 103924); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 77338 -> 77976 (measured 77976); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 104224 -> 104765 (measured 104765); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 77976 -> 78647 (measured 78647); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 104765 -> 105575 (measured 105575)
    ['heatmap', {esbuild: 78246, Vite: 104791}], // (measured 73333/98022, ADR 0088 U4); esbuild 73344 -> 73536 (measured 73511, ADR 0088 U9 + U4/U8 merged); Vite 98048 -> 98304 (measured 98282, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 74240 -> 76216 (measured 75916); Vite 98816 -> 101739 (measured 101439); ADR 0108、要オーナー承認: Vite 101739 -> 102142 (measured 101842); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 76216 -> 76938 (measured 76638); Vite 102142 -> 103061 (measured 102761); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 103061 -> 103386 (measured 103086); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 103061 -> 103429 (measured 103129); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 103061 -> 103440 (measured 103140); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 76938 -> 77575 (measured 77575); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 103440 -> 103981 (measured 103981); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 77575 -> 78246 (measured 78246); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 103981 -> 104791 (measured 104791)
    ['histogram', {esbuild: 98940, Vite: 129326}],  // (measured 116134, ADR 0088 U2); (measured 89507/116484, ADR 0088 U4); esbuild 89536 -> 89728 (measured 89681, ADR 0088 U9 + U4/U8 merged); Vite 116544 -> 116800 (measured 116746, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 89728 -> 91490 (measured 91190); Vite 116800 -> 118960 (measured 118660); ADR 0104、要オーナー承認: esbuild 91490 -> 93963 (measured 93663); ADR 0104、要オーナー承認: Vite 118960 -> 122122 (measured 121822); ADR 0108、要オーナー承認: Vite 122122 -> 122444 (measured 122144); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 93963 -> 94623 (measured 94323); Vite 122444 -> 123367 (measured 123067); ADR 0113、要オーナー承認: esbuild 94623 -> 97722 (measured 97422); ADR 0113、要オーナー承認: Vite 123367 -> 127707 (measured 127407); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 97722 -> 98269 (measured 98269); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 127707 -> 128516 (measured 128516); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 98269 -> 98940 (measured 98940); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 128516 -> 129326 (measured 129326)
    ['is-is-not', {esbuild: 104237, Vite: 127774}], // (measured 96338/117420, ADR 0088 U4); esbuild 96384 -> 96576 (measured 96520, ADR 0088 U9 + U4/U8 merged); Vite 117440 -> 117696 (measured 117678, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96576 -> 98316 (measured 98016); Vite 117696 -> 119892 (measured 119592); ADR 0108、要オーナー承認: esbuild 98316 -> 98619 (measured 98319); ADR 0108、要オーナー承認: Vite 119892 -> 120341 (measured 120041); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 98619 -> 99152 (measured 98852); Vite 120341 -> 121374 (measured 121074); ADR 0114、要オーナー承認: esbuild 99152 -> 102687 (measured 102387); ADR 0114、要オーナー承認: Vite 121374 -> 125683 (measured 125383); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 125683 -> 126006 (measured 125706); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 102687 -> 103051 (measured 102751); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 102687 -> 103020 (measured 102720); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 126006 -> 126424 (measured 126124); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 103051 -> 103566 (measured 103566); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 126424 -> 126964 (measured 126964); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103566 -> 104237 (measured 104237); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 126964 -> 127774 (measured 127774)
    ['journey-map', {esbuild: 103541, Vite: 128072}], // (measured 95642/117721, ADR 0088 U4); esbuild 95680 -> 95872 (measured 95824, ADR 0088 U9 + U4/U8 merged); Vite 117760 -> 118016 (measured 117976, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 95872 -> 97620 (measured 97320); Vite 118016 -> 120187 (measured 119887); ADR 0108、要オーナー承認: esbuild 97620 -> 97923 (measured 97623); ADR 0108、要オーナー承認: Vite 120187 -> 120636 (measured 120336); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 97923 -> 98456 (measured 98156); Vite 120636 -> 121672 (measured 121372); ADR 0114、要オーナー承認: esbuild 98456 -> 101991 (measured 101691); ADR 0114、要オーナー承認: Vite 121672 -> 125981 (measured 125681); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 125981 -> 126304 (measured 126004); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 101991 -> 102355 (measured 102055); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 101991 -> 102324 (measured 102024); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 126304 -> 126722 (measured 126422); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 102355 -> 102870 (measured 102870); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 126722 -> 127262 (measured 127262); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 102870 -> 103541 (measured 103541); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 127262 -> 128072 (measured 128072)
    ['lines', {esbuild: 88371, Vite: 116726}], // (measured 82895/109072, ADR 0088 U4); esbuild 82944 -> 83072 (measured 83063, ADR 0088 U9 + U4/U8 merged); Vite 109120 -> 109376 (measured 109333, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 83072 -> 84818 (measured 84518); Vite 109376 -> 111448 (measured 111148); ADR 0108、要オーナー承認: esbuild 84818 -> 86585 (measured 86285); ADR 0108、要オーナー承認: Vite 111448 -> 114077 (measured 113777); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 86585 -> 87055 (measured 86755); Vite 114077 -> 115002 (measured 114702); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 115002 -> 115327 (measured 115027); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 115002 -> 115370 (measured 115070); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 115002 -> 115381 (measured 115081); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 87055 -> 87700 (measured 87700); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 115381 -> 115916 (measured 115916); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 87700 -> 88371 (measured 88371); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 115916 -> 116726 (measured 116726)
    ['matrix', {esbuild: 104669, Vite: 128849}], // (measured 96770/118495, ADR 0088 U4); esbuild 96832 -> 96960 (measured 96951, ADR 0088 U9 + U4/U8 merged); Vite 118528 -> 118784 (measured 118753, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96960 -> 98748 (measured 98448); Vite 118784 -> 120964 (measured 120664); ADR 0108、要オーナー承認: esbuild 98748 -> 99051 (measured 98751); ADR 0108、要オーナー承認: Vite 120964 -> 121413 (measured 121113); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 99051 -> 99583 (measured 99283); Vite 121413 -> 122449 (measured 122149); ADR 0114、要オーナー承認: esbuild 99583 -> 103119 (measured 102819); ADR 0114、要オーナー承認: Vite 122449 -> 126758 (measured 126458); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 126758 -> 127081 (measured 126781); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 103119 -> 103483 (measured 103183); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 103119 -> 103452 (measured 103152); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 127081 -> 127499 (measured 127199); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 103483 -> 103998 (measured 103998); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 127499 -> 128039 (measured 128039); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103998 -> 104669 (measured 104669); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 128039 -> 128849 (measured 128849)
    ['mekko', {esbuild: 82380, Vite: 109703}], // (measured 77720/103277, ADR 0088 U4); esbuild 77760 -> 77952 (measured 77898, ADR 0088 U9 + U4/U8 merged); Vite 103296 -> 103552 (measured 103546, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 77952 -> 80353 (measured 80053); Vite 103552 -> 106647 (measured 106347); ADR 0108、要オーナー承認: Vite 106647 -> 107050 (measured 106750); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 80353 -> 81070 (measured 80770); Vite 107050 -> 107973 (measured 107673); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 107973 -> 108298 (measured 107998); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 107973 -> 108341 (measured 108041); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 107973 -> 108352 (measured 108052); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 81070 -> 81709 (measured 81709); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 108352 -> 108893 (measured 108893); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 81709 -> 82380 (measured 82380); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 108893 -> 109703 (measured 109703)
    ['mindmap', {esbuild: 104595, Vite: 135624}],  // (measured 100035/129462, ADR 0088 U2); (measured 100293/129812, ADR 0088 U4); esbuild 100352 -> 100480 (measured 100480, ADR 0088 U9 + U4/U8 merged); Vite 129856 -> 130112 (measured 130064, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 100480 -> 102275 (measured 101975); Vite 130112 -> 132271 (measured 131971); ADR 0108、要オーナー承認: Vite 132271 -> 132681 (measured 132381); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 102275 -> 102909 (measured 102609); Vite 132681 -> 133411 (measured 133111); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 102909 -> 103446 (measured 103146); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 133411 -> 134116 (measured 133816); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 102909 -> 103545 (measured 103245); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 133411 -> 134263 (measured 133963); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 102909 -> 103554 (measured 103254); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 133411 -> 134274 (measured 133974); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 103554 -> 103924 (measured 103924); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 134274 -> 134814 (measured 134814); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103924 -> 104595 (measured 104595); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 134814 -> 135624 (measured 135624)
    ['pareto', {esbuild: 96943, Vite: 126740}],  // 113240 -> 113300 Vite (measured 113265): the shared rule catalog grows (ADR 0086's bpmn-deprecated); (measured 113506, ADR 0088 U2); (measured 87506/113859, ADR 0088 U4); esbuild 87552 -> 87680 (measured 87680, ADR 0088 U9 + U4/U8 merged); Vite 113920 -> 114176 (measured 114120, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 87680 -> 89491 (measured 89191); Vite 114176 -> 116333 (measured 116033); ADR 0104、要オーナー承認: esbuild 89491 -> 91960 (measured 91660); ADR 0104、要オーナー承認: Vite 116333 -> 119491 (measured 119191); ADR 0108、要オーナー承認: Vite 119491 -> 119813 (measured 119513); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 91960 -> 92620 (measured 92320); Vite 119813 -> 120736 (measured 120436); ADR 0113、要オーナー承認: esbuild 92620 -> 95727 (measured 95427); ADR 0113、要オーナー承認: Vite 120736 -> 125123 (measured 124823); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 95727 -> 96272 (measured 96272); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 125123 -> 125930 (measured 125930); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 96272 -> 96943 (measured 96943); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 125930 -> 126740 (measured 126740)
    ['pdpc', {esbuild: 191000, Vite: 254000}],
    ['pert', {esbuild: 148000, Vite: 199000}],
    ['pyramid', {esbuild: 60776, Vite: 80361}], // (measured 55982/73805, ADR 0088 U4); esbuild 56000 -> 56192 (measured 56154, ADR 0088 U9 + U4/U8 merged); Vite 73856 -> 74112 (measured 74065, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 56192 -> 58747 (measured 58447); Vite 74112 -> 77313 (measured 77013); ADR 0108、要オーナー承認: Vite 77313 -> 77715 (measured 77415); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 58747 -> 59469 (measured 59169); Vite 77715 -> 78631 (measured 78331); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 78631 -> 78956 (measured 78656); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 78631 -> 78999 (measured 78699); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 78631 -> 79010 (measured 78710); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 59469 -> 60105 (measured 60105); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 79010 -> 79551 (measured 79551); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 60105 -> 60776 (measured 60776); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 79551 -> 80361 (measured 80361)
    ['qfd', {esbuild: 104393, Vite: 128805}], // (measured 96494/118451, ADR 0088 U4); esbuild 96512 -> 96704 (measured 96676, ADR 0088 U9 + U4/U8 merged); Vite 118464 -> 118720 (measured 118709, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96704 -> 98472 (measured 98172); Vite 118720 -> 120920 (measured 120620); ADR 0108、要オーナー承認: esbuild 98472 -> 98775 (measured 98475); ADR 0108、要オーナー承認: Vite 120920 -> 121369 (measured 121069); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 98775 -> 99308 (measured 99008); Vite 121369 -> 122405 (measured 122105); ADR 0114、要オーナー承認: esbuild 99308 -> 102843 (measured 102543); ADR 0114、要オーナー承認: Vite 122405 -> 126714 (measured 126414); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 126714 -> 127037 (measured 126737); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 102843 -> 103207 (measured 102907); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 102843 -> 103176 (measured 102876); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 127037 -> 127455 (measured 127155); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 103207 -> 103722 (measured 103722); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 127455 -> 127995 (measured 127995); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103722 -> 104393 (measured 104393); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 127995 -> 128805 (measured 128805)
    ['quadrant', {esbuild: 108355, Vite: 137073}], // (measured 104380/131696, ADR 0088 U4); esbuild 104384 -> 104576 (measured 104554, ADR 0088 U9 + U4/U8 merged); Vite 131712 -> 131968 (measured 131928, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 104576 -> 106344 (measured 106044); Vite 131968 -> 134120 (measured 133820); ADR 0108、要オーナー承認: Vite 134120 -> 134523 (measured 134223); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 106344 -> 107023 (measured 106723); Vite 134523 -> 135311 (measured 135011); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 135311 -> 135667 (measured 135367); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 135311 -> 135711 (measured 135411); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 135311 -> 135722 (measured 135422); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 107023 -> 107332 (measured 107032); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 107332 -> 107684 (measured 107684); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 135722 -> 136263 (measured 136263); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 107684 -> 108355 (measured 108355); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 136263 -> 137073 (measured 137073)
    ['raci', {esbuild: 104426, Vite: 128883}], // (measured 96527/118529, ADR 0088 U4); esbuild 96576 -> 96768 (measured 96709, ADR 0088 U9 + U4/U8 merged); Vite 118592 -> 118848 (measured 118787, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96768 -> 98505 (measured 98205); Vite 118848 -> 120998 (measured 120698); ADR 0108、要オーナー承認: esbuild 98505 -> 98808 (measured 98508); ADR 0108、要オーナー承認: Vite 120998 -> 121447 (measured 121147); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 98808 -> 99341 (measured 99041); Vite 121447 -> 122483 (measured 122183); ADR 0114、要オーナー承認: esbuild 99341 -> 102876 (measured 102576); ADR 0114、要オーナー承認: Vite 122483 -> 126792 (measured 126492); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 126792 -> 127115 (measured 126815); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 102876 -> 103240 (measured 102940); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 102876 -> 103209 (measured 102909); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 127115 -> 127533 (measured 127233); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 103240 -> 103755 (measured 103755); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 127533 -> 128073 (measured 128073); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103755 -> 104426 (measured 104426); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 128073 -> 128883 (measured 128883)
    ['radar', {esbuild: 78711, Vite: 105788}], // (measured 74618/100157, ADR 0088 U4); esbuild 74624 -> 74816 (measured 74790, ADR 0088 U9 + U4/U8 merged); Vite 100160 -> 100480 (measured 100421, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 74816 -> 76673 (measured 76373); Vite 100480 -> 102737 (measured 102437); ADR 0108、要オーナー承認: Vite 102737 -> 103139 (measured 102839); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 76673 -> 77396 (measured 77096); Vite 103139 -> 104059 (measured 103759); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 104059 -> 104384 (measured 104084); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104059 -> 104427 (measured 104127); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104059 -> 104438 (measured 104138); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 77396 -> 78040 (measured 78040); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 104438 -> 104978 (measured 104978); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 78040 -> 78711 (measured 78711); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 104978 -> 105788 (measured 105788)
    ['range-bars', {esbuild: 95349, Vite: 124684}],  // (measured 85559/111474, ADR 0088 U2); (measured 85820/111827, ADR 0088 U4); esbuild 85824 -> 86016 (measured 85994, ADR 0088 U9 + U4/U8 merged); Vite 111872 -> 112128 (measured 112088, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 86016 -> 87805 (measured 87505); Vite 112128 -> 114298 (measured 113998); ADR 0104、要オーナー承認: esbuild 87805 -> 90276 (measured 89976); ADR 0104、要オーナー承認: Vite 114298 -> 117459 (measured 117159); ADR 0108、要オーナー承認: Vite 117459 -> 117781 (measured 117481); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 90276 -> 90936 (measured 90636); Vite 117781 -> 118704 (measured 118404); ADR 0113、要オーナー承認: esbuild 90936 -> 94133 (measured 93833); ADR 0113、要オーナー承認: Vite 118704 -> 123067 (measured 122767); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 94133 -> 94678 (measured 94678); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 123067 -> 123874 (measured 123874); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 94678 -> 95349 (measured 95349); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 123874 -> 124684 (measured 124684)
    ['relation-diagram', {esbuild: 192000, Vite: 255000}],
    ['sankey', {esbuild: 87947, Vite: 115442}],  // (measured 109394, ADR 0088 U2); (measured 83838/109747, ADR 0088 U4); esbuild 83840 -> 84032 (measured 84021, ADR 0088 U9 + U4/U8 merged); Vite 109760 -> 110016 (measured 110009, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 84032 -> 85883 (measured 85583); Vite 110016 -> 112343 (measured 112043); ADR 0108、要オーナー承認: esbuild 85883 -> 86186 (measured 85886); ADR 0108、要オーナー承認: Vite 112343 -> 112793 (measured 112493); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 86186 -> 86639 (measured 86339); Vite 112793 -> 113712 (measured 113412); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 113712 -> 114037 (measured 113737); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113712 -> 114080 (measured 113780); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113712 -> 114091 (measured 113791); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 86639 -> 87276 (measured 87276); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 114091 -> 114632 (measured 114632); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 87276 -> 87947 (measured 87947); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 114632 -> 115442 (measured 115442)
    ['scatter', {esbuild: 85005, Vite: 110904}], // (measured 81042/105468, ADR 0088 U4); esbuild 81088 -> 81216 (measured 81212, ADR 0088 U9 + U4/U8 merged); Vite 105472 -> 105728 (measured 105722, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 81216 -> 82970 (measured 82670); Vite 105728 -> 107855 (measured 107555); ADR 0108、要オーナー承認: Vite 107855 -> 108252 (measured 107952); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 82970 -> 83696 (measured 83396); Vite 108252 -> 109175 (measured 108875); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 109175 -> 109494 (measured 109194); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 109175 -> 109537 (measured 109237); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 109175 -> 109548 (measured 109248); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 83696 -> 84334 (measured 84334); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 109548 -> 110088 (measured 110088); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 84334 -> 85005 (measured 85005); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 110088 -> 110904 (measured 110904)
    ['sequence', {esbuild: 87537, Vite: 112050}], // (measured 72906/93489, ADR 0088 U4); esbuild 72960 -> 73088 (measured 73087, ADR 0088 U9 + U4/U8 merged); Vite 93504 -> 93760 (measured 93750, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 73088 -> 74883 (measured 74583); Vite 93760 -> 95960 (measured 95660); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 74883 -> 77050 (measured 76750); Vite 95960 -> 98341 (measured 98041); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 77050 -> 80195 (measured 79895); Vite 98341 -> 102399 (measured 102099); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 80195 -> 80625 (measured 80325); Vite 102399 -> 102961 (measured 102661); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 80625 -> 81195 (measured 80895); Vite 102961 -> 103971 (measured 103671); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 81195 -> 81770 (measured 81470); Vite 103971 -> 104789 (measured 104489); ADR 0113、要オーナー承認: esbuild 81770 -> 82087 (measured 81787); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 82087 -> 86206 (measured 85906); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 104789 -> 110282 (measured 109982); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 110282 -> 110646 (measured 110346); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 110282 -> 110689 (measured 110389); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 110282 -> 110700 (measured 110400); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 86206 -> 86513 (measured 86213); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 86513 -> 86863 (measured 86863); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 110700 -> 111240 (measured 111240); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 86863 -> 87537 (measured 87537); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 111240 -> 112050 (measured 112050)
    ['stacked-bars', {esbuild: 82863, Vite: 110334}], // (measured 78197/103908, ADR 0088 U4); esbuild 78208 -> 78400 (measured 78375, ADR 0088 U9 + U4/U8 merged); Vite 103936 -> 104192 (measured 104177, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 78400 -> 80830 (measured 80530); Vite 104192 -> 107278 (measured 106978); ADR 0108、要オーナー承認: Vite 107278 -> 107681 (measured 107381); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 80830 -> 81547 (measured 81247); Vite 107681 -> 108604 (measured 108304); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 108604 -> 108929 (measured 108629); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 108604 -> 108972 (measured 108672); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 108604 -> 108983 (measured 108683); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 81547 -> 82192 (measured 82192); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 108983 -> 109524 (measured 109524); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 82192 -> 82863 (measured 82863); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 109524 -> 110334 (measured 110334)
    ['state-diagram', {esbuild: 173378, Vite: 234940}], // (measured 168005/226895, ADR 0088 U4); esbuild 168064 -> 168192 (measured 168188, ADR 0088 U9 + U4/U8 merged); Vite 226944 -> 227200 (measured 227187, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 168192 -> 169167 (measured 168867); Vite 227200 -> 228790 (measured 228490); ADR 0108、要オーナー承認: esbuild 169167 -> 169488 (measured 169188); ADR 0108、要オーナー承認: Vite 228790 -> 229256 (measured 228956); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 169488 -> 169835 (measured 169535); Vite 229256 -> 229972 (measured 229672); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 169835 -> 171535 (measured 171235); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 229972 -> 232453 (measured 232153); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 232453 -> 232821 (measured 232521); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 171535 -> 172201 (measured 171901); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 232453 -> 233372 (measured 233072); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 171535 -> 172278 (measured 171978); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 232453 -> 233519 (measured 233219); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 171535 -> 172287 (measured 171987); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 232453 -> 233530 (measured 233230); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 172287 -> 172707 (measured 172707); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 233530 -> 234133 (measured 234133); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 172707 -> 173378 (measured 173378); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 234133 -> 234940 (measured 234940)
    ['steps', {esbuild: 167034, Vite: 213648}], // (measured 143284/182072, ADR 0088 U4); esbuild 143296 -> 143488 (measured 143463, ADR 0088 U9 + U4/U8 merged); Vite 182080 -> 182336 (measured 182329, ADR 0088 U9 + U4/U8 merged); esbuild 143488 -> 144384 (measured 143979, ADR 0089 U1); Vite 182336 -> 183296 (measured 183081, ADR 0089 U1); Vite 183296 -> 183808 (measured 183329, main 183081, ADR 0089 U2 review round 1, owner OK 2026-11-30) ; limits raised to (measured 146424/186577, ADR 0088 U5, owner OK 2026-12-01); ADR 0092 U1 (measured 146467/186930, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 146767 -> 148359 (measured 148059); Vite 187230 -> 189200 (measured 188900); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 148359 -> 150645 (measured 150345); Vite 189200 -> 191749 (measured 191449); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 150645 -> 154018 (measured 153718); Vite 191749 -> 196298 (measured 195998); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 154018 -> 154448 (measured 154148); Vite 196298 -> 196860 (measured 196560); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 154448 -> 154968 (measured 154668); Vite 196860 -> 197579 (measured 197279); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 154968 -> 160337 (measured 160037); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 197579 -> 204449 (measured 204149); ADR 0112、要オーナー承認: esbuild 160337 -> 161976 (measured 161676); ADR 0112、要オーナー承認: Vite 204449 -> 206651 (measured 206351); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 161976 -> 163174 (measured 162874); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 206651 -> 208297 (measured 207997); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 208297 -> 208819 (measured 208519); ADR 0118、要オーナー承認: esbuild 163174 -> 163540 (measured 163240); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 163540 -> 164585 (measured 164285); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 208819 -> 210296 (measured 209996); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 208819 -> 209238 (measured 208938); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 164585 -> 165746 (measured 165446); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 210296 -> 211955 (measured 211655); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 210296 -> 210660 (measured 210360); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 164585 -> 164887 (measured 164587); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 210296 -> 210732 (measured 210432); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 164585 -> 164925 (measured 164625); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 210296 -> 210775 (measured 210475); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 211955 -> 212324 (measured 212024); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 165746 -> 166363 (measured 166363); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 212324 -> 212838 (measured 212838); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 166363 -> 167034 (measured 167034); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 212838 -> 213648 (measured 213648)
    ['strategy-canvas', {esbuild: 86741, Vite: 114735}], // (measured 82049/108147, ADR 0088 U4); esbuild 82112 -> 82240 (measured 82217, ADR 0088 U9 + U4/U8 merged); Vite 108160 -> 108416 (measured 108411, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 82240 -> 83972 (measured 83672); Vite 108416 -> 110526 (measured 110226); ADR 0108、要オーナー承認: esbuild 83972 -> 84961 (measured 84661); ADR 0108、要オーナー承認: Vite 110526 -> 112080 (measured 111780); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 84961 -> 85431 (measured 85131); Vite 112080 -> 113005 (measured 112705); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 113005 -> 113330 (measured 113030); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113005 -> 113373 (measured 113073); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113005 -> 113384 (measured 113084); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 85431 -> 86070 (measured 86070); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 113384 -> 113925 (measured 113925); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 86070 -> 86741 (measured 86741); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 113925 -> 114735 (measured 114735)
    ['swimlane', {esbuild: 244126, Vite: 318460}], // ADR 0089 U3: esbuild 224000 -> 224768 (measured 224508), Vite 291000 -> 292864 (measured 292481) with the spec's kind checks; a later change dropped one check, so the limits are looser than the size now. 152000/192000 -> 224000/291000 (measured 203463/265202): the auto engine moves into the swimlane part (ADR 0086) ; limits raised to (measured 226358/295198, ADR 0088 U5, owner OK 2026-12-01); ADR 0092 U1 (measured 295747, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 226816 -> 228435 (measured 228135); Vite 296047 -> 298030 (measured 297730); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 228435 -> 230890 (measured 230590); Vite 298030 -> 300770 (measured 300470); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 230890 -> 234232 (measured 233932); Vite 300770 -> 305135 (measured 304835); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 234232 -> 234667 (measured 234367); Vite 305135 -> 305712 (measured 305412); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 234667 -> 235144 (measured 234844); Vite 305712 -> 306659 (measured 306359); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 306659 -> 306964 (measured 306664); ADR 0112、要オーナー承認: esbuild 235144 -> 235500 (measured 235200); ADR 0113、要オーナー承認: Vite 306964 -> 307308 (measured 307008); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 235500 -> 240400 (measured 240100); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 307308 -> 313451 (measured 313151); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 240400 -> 241617 (measured 241317); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 313451 -> 315033 (measured 314733); 斜めの線の重なりを線そのもので判定（要オーナー承認）: esbuild 240400 -> 240777 (measured 240477); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 313451 -> 313973 (measured 313673); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 241617 -> 242788 (measured 242488); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 315033 -> 316695 (measured 316395); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: esbuild 241617 -> 241931 (measured 241631); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 315033 -> 315429 (measured 315129); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 315033 -> 315443 (measured 315143); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 241617 -> 241922 (measured 241622); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 241617 -> 241933 (measured 241633); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 315033 -> 315488 (measured 315188); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 242788 -> 243105 (measured 242805); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 316695 -> 317136 (measured 316836); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 243105 -> 243455 (measured 243455); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 317136 -> 317650 (measured 317650); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 243455 -> 244126 (measured 244126); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 317650 -> 318460 (measured 318460)
    ['table', {esbuild: 86364, Vite: 109544}], // (measured 77912/98652, ADR 0088 U4); esbuild 77952 -> 78144 (measured 78094, ADR 0088 U9 + U4/U8 merged); Vite 98688 -> 98944 (measured 98908, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 78144 -> 79890 (measured 79590); Vite 98944 -> 101112 (measured 100812); ADR 0108、要オーナー承認: esbuild 79890 -> 80193 (measured 79893); ADR 0108、要オーナー承認: Vite 101112 -> 101562 (measured 101262); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 80193 -> 80787 (measured 80487); Vite 101562 -> 102588 (measured 102288); ADR 0114、要オーナー承認: esbuild 80787 -> 84814 (measured 84514); ADR 0114、要オーナー承認: Vite 102588 -> 107453 (measured 107153); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 107453 -> 107776 (measured 107476); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 84814 -> 85178 (measured 84878); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 84814 -> 85147 (measured 84847); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 107776 -> 108194 (measured 107894); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 85178 -> 85693 (measured 85693); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 108194 -> 108734 (measured 108734); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 85693 -> 86364 (measured 86364); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 108734 -> 109544 (measured 109544)
    ['timeline', {esbuild: 83829, Vite: 109822}],  // 79450/103730 -> 79500/103800 (measured 79457/103747): the shared rule catalog grows (ADR 0086's bpmn-deprecated); (measured 79573/103980, ADR 0088 U2); (measured 79831/104335, ADR 0088 U4); esbuild 79872 -> 80064 (measured 80011, ADR 0088 U9 + U4/U8 merged); Vite 104384 -> 104640 (measured 104593, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 80064 -> 81803 (measured 81503); Vite 104640 -> 106774 (measured 106474); ADR 0108、要オーナー承認: Vite 106774 -> 107173 (measured 106873); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 81803 -> 82519 (measured 82219); Vite 107173 -> 108093 (measured 107793); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 108093 -> 108418 (measured 108118); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 108093 -> 108461 (measured 108161); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 108093 -> 108472 (measured 108172); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 82519 -> 83158 (measured 83158); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 108472 -> 109012 (measured 109012); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 83158 -> 83829 (measured 83829); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 109012 -> 109822 (measured 109822)
    ['forest', {esbuild: 88000, Vite: 116500}],
    ['tornado', {esbuild: 79944, Vite: 106470}], // (measured 75875/100828, ADR 0088 U4); esbuild 75904 -> 76096 (measured 76053, ADR 0088 U9 + U4/U8 merged); Vite 100864 -> 101120 (measured 101095, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 76096 -> 77923 (measured 77623); Vite 101120 -> 103422 (measured 103122); ADR 0108、要オーナー承認: Vite 103422 -> 103824 (measured 103524); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 77923 -> 78634 (measured 78334); Vite 103824 -> 104740 (measured 104440); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 104740 -> 105065 (measured 104765); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104740 -> 105108 (measured 104808); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104740 -> 105119 (measured 104819); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 78634 -> 79273 (measured 79273); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 105119 -> 105660 (measured 105660); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 79273 -> 79944 (measured 79944); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 105660 -> 106470 (measured 106470)
    ['tree', {esbuild: 100754, Vite: 131580}],  // (measured 96194/125418, ADR 0088 U2); (measured 96452/125768, ADR 0088 U4); esbuild 96512 -> 96640 (measured 96639, ADR 0088 U9 + U4/U8 merged); Vite 125824 -> 126080 (measured 126020, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96640 -> 98434 (measured 98134); Vite 126080 -> 128230 (measured 127930); ADR 0108、要オーナー承認: Vite 128230 -> 128637 (measured 128337); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 98434 -> 99068 (measured 98768); Vite 128637 -> 129367 (measured 129067); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 99068 -> 99605 (measured 99305); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 129367 -> 130075 (measured 129775); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 99068 -> 99704 (measured 99404); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 129367 -> 130219 (measured 129919); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 99068 -> 99713 (measured 99413); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 129367 -> 130230 (measured 129930); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 99713 -> 100083 (measured 100083); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 130230 -> 130770 (measured 130770); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 100083 -> 100754 (measured 100754); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 130770 -> 131580 (measured 131580)
    ['treemap', {esbuild: 78296, Vite: 105808}], // (measured 73626/99378, ADR 0088 U4); esbuild 73664 -> 73856 (measured 73803, ADR 0088 U9 + U4/U8 merged); Vite 99392 -> 99648 (measured 99634, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 73856 -> 76264 (measured 75964); Vite 99648 -> 102757 (measured 102457); ADR 0108、要オーナー承認: Vite 102757 -> 103159 (measured 102859); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 76264 -> 76986 (measured 76686); Vite 103159 -> 104079 (measured 103779); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 104079 -> 104404 (measured 104104); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104079 -> 104447 (measured 104147); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 104079 -> 104458 (measured 104158); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 76986 -> 77625 (measured 77625); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 104458 -> 104998 (measured 104998); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 77625 -> 78296 (measured 78296); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 104998 -> 105808 (measured 105808)
    ['value-chain', {esbuild: 68889, Vite: 91027}], // (measured 64921/85656, ADR 0088 U4); esbuild 64960 -> 65152 (measured 65100, ADR 0088 U9 + U4/U8 merged); Vite 85696 -> 85952 (measured 85916, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 65152 -> 66901 (measured 66601); Vite 85952 -> 88116 (measured 87816); ADR 0108、要オーナー承認: Vite 88116 -> 88519 (measured 88219); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 66901 -> 67565 (measured 67265); Vite 88519 -> 89279 (measured 88979); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 89279 -> 89623 (measured 89323); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 89279 -> 89666 (measured 89366); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 89279 -> 89677 (measured 89377); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 67565 -> 67868 (measured 67568); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 67868 -> 68218 (measured 68218); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 89677 -> 90217 (measured 90217); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 68218 -> 68889 (measured 68889); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 90217 -> 91027 (measured 91027)
    ['venn', {esbuild: 68590, Vite: 91023}], // (measured 64505/85385, ADR 0088 U4); esbuild 64512 -> 64704 (measured 64686, ADR 0088 U9 + U4/U8 merged); Vite 85440 -> 85696 (measured 85650, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 64704 -> 66481 (measured 66181); Vite 85696 -> 87871 (measured 87571); ADR 0108、要オーナー承認: Vite 87871 -> 88273 (measured 87973); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 66481 -> 67246 (measured 66946); Vite 88273 -> 89253 (measured 88953); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 89253 -> 89619 (measured 89319); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 89253 -> 89662 (measured 89362); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 67246 -> 67549 (measured 67249); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 89253 -> 89673 (measured 89373); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 67549 -> 67919 (measured 67919); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 89673 -> 90213 (measured 90213); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 67919 -> 68590 (measured 68590); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 90213 -> 91023 (measured 91023)
    ['versus', {esbuild: 172084, Vite: 220154}],  // (measured 191947, ADR 0088 U2); (measured 155284/196832, ADR 0088 U4); esbuild 155328 -> 157952 (measured 157951, ADR 0088 U9 + U4/U8 merged); Vite 196864 -> 200128 (measured 200071, ADR 0088 U9 + U4/U8 merged); esbuild 157952 -> 158720 (measured 158467, ADR 0089 U1); Vite 200128 -> 201216 (measured 200823, ADR 0089 U1) ; limits raised to (measured 160912/204319, ADR 0088 U5, owner OK 2026-12-01); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 161280 -> 162866 (measured 162566); Vite 204800 -> 206969 (measured 206669); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 206969 -> 207283 (measured 206983); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 162866 -> 163169 (measured 162869); ADR 0108、要オーナー承認: Vite 207283 -> 207605 (measured 207305); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 163169 -> 163717 (measured 163417); Vite 207605 -> 208409 (measured 208109); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 163717 -> 166272 (measured 165972); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 208409 -> 211931 (measured 211631); ADR 0112、要オーナー承認: esbuild 166272 -> 167307 (measured 167007); ADR 0112、要オーナー承認: Vite 211931 -> 213450 (measured 213150); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 167307 -> 168223 (measured 167923); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 213450 -> 214794 (measured 214494); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 214794 -> 215325 (measured 215025); ADR 0118、要オーナー承認: esbuild 168223 -> 168591 (measured 168291); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 168591 -> 169636 (measured 169336); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 215325 -> 216802 (measured 216502); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 215325 -> 215744 (measured 215444); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 169636 -> 170796 (measured 170496); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 216802 -> 218461 (measured 218161); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 216802 -> 217166 (measured 216866); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 169636 -> 169937 (measured 169637); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 216802 -> 217238 (measured 216938); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 169636 -> 169975 (measured 169675); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 216802 -> 217281 (measured 216981); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 218461 -> 218830 (measured 218530); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 170796 -> 171413 (measured 171413); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 218830 -> 219344 (measured 219344); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 171413 -> 172084 (measured 172084); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 219344 -> 220154 (measured 220154)
    ['waterfall', {esbuild: 83055, Vite: 110353}], // (measured 78964/104699, ADR 0088 U4); esbuild 78976 -> 79168 (measured 79145, ADR 0088 U9 + U4/U8 merged); Vite 104704 -> 105024 (measured 104966, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 79168 -> 81019 (measured 80719); Vite 105024 -> 107302 (measured 107002); ADR 0108、要オーナー承認: Vite 107302 -> 107704 (measured 107404); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 81019 -> 81741 (measured 81441); Vite 107704 -> 108624 (measured 108324); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 108624 -> 108949 (measured 108649); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 108624 -> 108992 (measured 108692); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 108624 -> 109003 (measured 108703); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 81741 -> 82384 (measured 82384); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 109003 -> 109543 (measured 109543); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 82384 -> 83055 (measured 83055); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 109543 -> 110353 (measured 110353)
    ['why-why-table', {esbuild: 103920, Vite: 127768}], // (measured 96021/117417, ADR 0088 U4); esbuild 96064 -> 96256 (measured 96203, ADR 0088 U9 + U4/U8 merged); Vite 117440 -> 117696 (measured 117675, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 96256 -> 97999 (measured 97699); Vite 117696 -> 119886 (measured 119586); ADR 0108、要オーナー承認: esbuild 97999 -> 98302 (measured 98002); ADR 0108、要オーナー承認: Vite 119886 -> 120335 (measured 120035); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 98302 -> 98835 (measured 98535); Vite 120335 -> 121368 (measured 121068); ADR 0114、要オーナー承認: esbuild 98835 -> 102370 (measured 102070); ADR 0114、要オーナー承認: Vite 121368 -> 125677 (measured 125377); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 125677 -> 126000 (measured 125700); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 102370 -> 102734 (measured 102434); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 102370 -> 102703 (measured 102403); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 126000 -> 126418 (measured 126118); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 102734 -> 103249 (measured 103249); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 126418 -> 126958 (measured 126958); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 103249 -> 103920 (measured 103920); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 126958 -> 127768 (measured 127768)
    ['why-why-tree', {esbuild: 206000, Vite: 272000}],
  ]);
  assert.deepEqual([...specBudgets.keys()].sort(), specBandEntries.map(({part}) => part).sort(),
    '公開 spec 部品ごとのバンドルサイズ上限');
  const specCases = specBandEntries.map(({part, bands}) => {
    const binding = part.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()) + 'Part';
    return {
      name: 'Spec catalog: ' + part,
      source: `
        import {renderSpec} from 'svg-diagram/spec/selective';
        import {${binding}} from 'svg-diagram/spec/parts/${part}';
        export const draw = () => renderSpec({version: 1, title: 'Catalog example', legend: false, parts: [${binding}.example]}, {
          measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [${binding}],
        });
      `,
      include: 'spec-parts/selective/' + part + '.js',
      budget: specBudgets.get(part),
      exclude: [...legacy, 'lib/spec.js', 'dsl-pure.js', 'legend-notation.js',
        ...Array.from({length: 7}, (_, n) => 'spec-parts/r' + (n + 1) + '.js'),
        ...(!bands.includes('cause.js') ? ['toc-rules.js'] : []),
        ...(!bands.includes('connect.js') ? ['verify-connection-graph.js'] : []),
        ...(!bands.some(band => /^(?:cause|states|classes|tree|fta|bowtie)\.js$/.test(band)) ? ['verify-layout-fit.js'] : []),
        ...(!bands.includes('fta.js') ? ['fta-rules.js'] : []),
        ...(!bands.includes('forest.js') ? ['forest-rules.js'] : []),
        ...(!bands.includes('table.js') ? ['table-rules.js', 'table-number-rules.js'] : []),
        ...(!bands.includes('swimlane.js') ? ['swimlane-rules.js'] : []),
        ...(!bands.some(band => ['box.js', 'group.js', 'grid.js', 'row.js', 'quadrant.js'].includes(band)) ? ['layout-metrics.js'] : [])],
      bands, draw: true, catalog: true,
    };
  });
  const measure = '({text, size}) => ({w: [...text].length * size * 0.6, h: size})';
  const edgeTable = "{version: 1, title: 'Plan', parts: [{type: 'table', columns: [{label: 'Review'}], rows: [['Done']]}]}";
  const edgeEngine = `const engine = {
    measure: ${measure},
    textBox: (text, _font, size) => ({w: [...text].length * size * 0.6, ascent: size, descent: 0}),
    font: {
      covers: () => true,
      shape: text => ({upem: 1000, glyphs: [...text].map(char => ({id: char.codePointAt(0), xAdvance: 600, xOffset: 0, yOffset: 0}))}),
      path: () => 'M0 0 L100 0 L100 100 Z',
    },
  };`;
  const edgePptxOptions = "{rasterize() { throw new Error('a native table does not need rasterization'); }}";
  const tinySvg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>';
  // Measuring real text on a browser canvas needs a browser Canvas implementation.
  const browserMeasureCase = {name: '文字測定', source: "export {canvasMeasurer} from 'svg-diagram/measure/browser';",
    include: 'web-measure.js', exclude: ['web.js', 'emit-html.js', 'pipeline.js', 'layout-handlers.js', 'spotlight.js', 'emit-spotlight.js'],
    budget: {esbuild: 4000, Vite: 4000}};
  const comicDrawCases = [false, true].map(browserMeasure => ({
    name: browserMeasure ? 'Comic + browser measurer' : 'Comic',
    source: `
      import {renderBands} from 'svg-diagram/core';
      import {comic} from 'svg-diagram/bands/comic';
      ${browserMeasure ? "export {svgMeasurer} from 'svg-diagram/measure/browser';" : ''}
      const sheet = {
        version: 1, title: 'Review', layout: '1x2', cast: {}, panels: [
          {id: 'first', stage: [], dialogue: [{id: 'note', kind: 'narration', tpl: 'Review'}]},
          {id: 'second', stage: [], dialogue: []},
        ],
      };
      export const draw = (measure = ${measure}) => renderBands([comic(sheet)], {width: 492, measure});
    `,
    include: 'bands/comic.js', draw: true,
    exclude: [...legacy, 'full-definitions.js', 'dsl-pure.js', 'layout-measure.js', 'layout-connect.js',
      'reveal-handlers.js', 'band-ids.js', 'comic/render.js', 'emit-html.js', 'emit-figures.js',
      'lib/spec.js', 'lib/pptx.js', 'lib/measure.js', 'font-metrics.js', 'icon-registry.js', 'icon-builtins.js',
      ...(!browserMeasure ? ['web-measure.js'] : [])],
    budget: browserMeasure ? {esbuild: 101054, Vite: 123295} : {esbuild: 99842, Vite: 121918}, // (measured 110095/108718, ADR 0088 U2); (measurer 91371/110465, base 90159/109088, ADR 0088 U4); Comic esbuild 90176 -> 90368 (measured 90352, ADR 0088 U9 + U4/U8 merged); Comic Vite 109120 -> 109376 (measured 109373, ADR 0088 U9 + U4/U8 merged); Comic + browser measurer esbuild 91392 -> 91584 (measured 91564, ADR 0088 U9 + U4/U8 merged); Comic + browser measurer Vite 110528 -> 110784 (measured 110741, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 91584 -> 93387 (measured 93087); Vite 110784 -> 113007 (measured 112707); esbuild 90368 -> 92175 (measured 91875); Vite 109376 -> 111639 (measured 111339); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 92175 -> 92836 (measured 92536); Vite 111639 -> 112600 (measured 112300); esbuild 93387 -> 94048 (measured 93748); Vite 113007 -> 113968 (measured 113668); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 92836 -> 99842 (measured 99542); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 112600 -> 121591 (measured 121291); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 94048 -> 101054 (measured 100754); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 113968 -> 122968 (measured 122668); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 121591 -> 121894 (measured 121594); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 122968 -> 123271 (measured 122971); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 121591 -> 121907 (measured 121607); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 122968 -> 123284 (measured 122984); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 121591 -> 121918 (measured 121618); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 122968 -> 123295 (measured 122995)
  }));
  const chatDrawCases = [false, true].map(browserMeasure => ({
    name: browserMeasure ? 'Chat + browser measurer' : 'Chat',
    source: `
      import {renderBands} from 'svg-diagram/core';
      import {chat} from 'svg-diagram/bands/chat';
      ${browserMeasure ? "export {svgMeasurer} from 'svg-diagram/measure/browser';" : ''}
      const sheet = {version: 1, title: 'Review', cast: {}, dialogue: [{id: 'note', kind: 'narration', tpl: 'Review'}]};
      export const draw = (measure = ${measure}) => renderBands([chat(sheet)], {width: 480, measure});
    `,
    include: 'bands/chat.js', draw: true,
    exclude: [...legacy, 'full-definitions.js', 'dsl-pure.js', 'layout-measure.js', 'layout-connect.js',
      'reveal-handlers.js', 'band-ids.js', 'comic/render.js', 'chat/render.js', 'bands/comic.js', 'comic/layout.js', 'comic/emit.js', 'emit-html.js', 'emit-figures.js',
      'lib/spec.js', 'lib/pptx.js', 'lib/measure.js', 'font-metrics.js', 'icon-registry.js', 'icon-builtins.js',
      ...(!browserMeasure ? ['web-measure.js'] : [])],
    budget: browserMeasure ? {esbuild: 91070, Vite: 113851} : {esbuild: 89858, Vite: 112483}, // (measurer 81392/100893, base 80180/99525, ADR 0088 U4); Chat esbuild 80192 -> 80384 (measured 80365, ADR 0088 U9 + U4/U8 merged); Chat Vite 99584 -> 99840 (measured 99803, ADR 0088 U9 + U4/U8 merged); Chat + browser measurer esbuild 81408 -> 81600 (measured 81577, ADR 0088 U9 + U4/U8 merged); Chat + browser measurer Vite 100928 -> 101184 (measured 101171, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 81600 -> 83399 (measured 83099); Vite 101184 -> 103410 (measured 103110); esbuild 80384 -> 82187 (measured 81887); Vite 99840 -> 102042 (measured 101742); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 82187 -> 82833 (measured 82533); Vite 102042 -> 103001 (measured 102701); esbuild 83399 -> 84045 (measured 83745); Vite 103410 -> 104369 (measured 104069); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 82833 -> 89856 (measured 89556); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 103001 -> 112093 (measured 111793); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 84045 -> 91068 (measured 90768); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 104369 -> 113461 (measured 113161); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 112093 -> 112429 (measured 112129); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 113461 -> 113797 (measured 113497); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112093 -> 112472 (measured 112172); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113461 -> 113840 (measured 113540); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 112093 -> 112483 (measured 112183); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 113461 -> 113851 (measured 113551); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 89856 -> 89858 (measured 89858); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 91068 -> 91070 (measured 91070)
  }));
  // New budgets are measured minified sizes with about 10% headroom per bundler.
  const browserDrawCases = [
    {name: './browser', source: `
      import {box, diagram, renderInBrowser} from 'svg-diagram/browser';
      export const draw = () => renderInBrowser(diagram({theme: 'blue'}).add(box({title: 'Review'})), {measure: ${measure}});
    `, include: 'web.js', alsoInclude: ['brand-palette.js'], exclude: ['emit-html.js', 'math-tex.js'],
    budget: {esbuild: 1196684, Vite: 1530325}, check: reviewDrawing}, // ADR 0091 A1、オーナー承認 2026-12-10: Vite 1448000 -> 1450233 (measured 1449933); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: Vite 1450233 -> 1451133 (measured 1450833); ADR 0108、要オーナー承認: Vite 1451133 -> 1454596 (measured 1454296); ADR 0107、要オーナー承認: Vite 1454596 -> 1470717 (measured 1470417); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: Vite 1470717 -> 1471281 (measured 1470981); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: Vite 1471281 -> 1472121 (measured 1471821); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: Vite 1472121 -> 1472703 (measured 1472403); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1148000 -> 1150894 (measured 1150594); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1472703 -> 1478553 (measured 1478253); ADR 0115、要オーナー承認: esbuild 1150894 -> 1153326 (measured 1153026); ADR 0115、要オーナー承認: Vite 1478553 -> 1481858 (measured 1481558); ADR 0112、要オーナー承認: esbuild 1153326 -> 1154911 (measured 1154611); ADR 0112、要オーナー承認: Vite 1481858 -> 1483673 (measured 1483373); ADR 0113、要オーナー承認: esbuild 1154911 -> 1157886 (measured 1157586); ADR 0113、要オーナー承認: Vite 1483673 -> 1487832 (measured 1487532); ADR 0114、要オーナー承認: esbuild 1157886 -> 1160982 (measured 1160682); ADR 0114、要オーナー承認: Vite 1487832 -> 1491670 (measured 1491370); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1160982 -> 1161898 (measured 1161598); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 1491670 -> 1493014 (measured 1492714); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1161898 -> 1165728 (measured 1165428); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1493014 -> 1498689 (measured 1498389); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1165728 -> 1172939 (measured 1172639); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 1498689 -> 1507822 (measured 1507522); ADR 0118、要オーナー承認: esbuild 1172939 -> 1173254 (measured 1172954); ADR 0118、要オーナー承認: Vite 1507822 -> 1508295 (measured 1507995); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1173254 -> 1174300 (measured 1174000); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 1508295 -> 1509619 (measured 1509319); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 1174300 -> 1174606 (measured 1174306); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 1509619 -> 1510044 (measured 1509744); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1174606 -> 1175826 (measured 1175526); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 1510044 -> 1511805 (measured 1511505); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1174300 -> 1174936 (measured 1174636); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 1509619 -> 1510469 (measured 1510169); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1174606 -> 1175109 (measured 1174809); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1510044 -> 1510791 (measured 1510491); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1175826 -> 1176456 (measured 1176156); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1511805 -> 1512747 (measured 1512447); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1176456 -> 1192523 (measured 1192523); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 1512747 -> 1526183 (measured 1526183); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1192523 -> 1196684 (measured 1196684); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 1526183 -> 1530325 (measured 1530325)
    {name: './spec', source: `
      import {specToDiagram} from 'svg-diagram/spec';
      import {renderInBrowser} from 'svg-diagram/browser';
      export const draw = () => renderInBrowser(specToDiagram(${edgeTable}), {measure: ${measure}});
    `, include: 'lib/spec.js', alsoInclude: ['brand-palette.js'], exclude: ['emit-html.js', 'math-tex.js'],
    budget: {esbuild: 1398192, Vite: 1769695}, check: reviewDrawing}, // ADR 0092 U1 (measured 1667822, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: Vite 1668122 -> 1675071 (measured 1674771); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: Vite 1675071 -> 1681387 (measured 1681087); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: Vite 1681387 -> 1682308 (measured 1682008); ADR 0108、要オーナー承認: esbuild 1326000 -> 1328084 (measured 1327784); ADR 0108、要オーナー承認: Vite 1682308 -> 1687517 (measured 1687217); ADR 0107、要オーナー承認: esbuild 1328084 -> 1340950 (measured 1340650); ADR 0107、要オーナー承認: Vite 1687517 -> 1703638 (measured 1703338); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 1340950 -> 1341536 (measured 1341236); Vite 1703638 -> 1704838 (measured 1704538); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 1341536 -> 1342116 (measured 1341816); Vite 1704838 -> 1705420 (measured 1705120); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1342116 -> 1347452 (measured 1347152); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1705420 -> 1712240 (measured 1711940); ADR 0115、要オーナー承認: esbuild 1347452 -> 1349884 (measured 1349584); ADR 0115、要オーナー承認: Vite 1712240 -> 1715545 (measured 1715245); ADR 0112、要オーナー承認: esbuild 1349884 -> 1351710 (measured 1351410); ADR 0112、要オーナー承認: Vite 1715545 -> 1717613 (measured 1717313); ADR 0113、要オーナー承認: esbuild 1351710 -> 1356658 (measured 1356358); ADR 0113、要オーナー承認: Vite 1717613 -> 1724006 (measured 1723706); ADR 0114、要オーナー承認: esbuild 1356658 -> 1360264 (measured 1359964); ADR 0114、要オーナー承認: Vite 1724006 -> 1728417 (measured 1728117); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1360264 -> 1361203 (measured 1360903); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 1728417 -> 1729784 (measured 1729484); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1361203 -> 1366563 (measured 1366263); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1729784 -> 1737246 (measured 1736946); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1366563 -> 1373774 (measured 1373474); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 1737246 -> 1746379 (measured 1746079); ADR 0118、要オーナー承認: esbuild 1373774 -> 1374089 (measured 1373789); ADR 0118、要オーナー承認: Vite 1746379 -> 1746852 (measured 1746552); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1374089 -> 1375135 (measured 1374835); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 1746852 -> 1748176 (measured 1747876); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 1375135 -> 1375445 (measured 1375145); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 1748176 -> 1748604 (measured 1748304); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1375445 -> 1376675 (measured 1376375); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 1748604 -> 1750371 (measured 1750071); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1375135 -> 1375775 (measured 1375475); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 1748176 -> 1749029 (measured 1748729); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1375445 -> 1375948 (measured 1375648); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1748604 -> 1749351 (measured 1749051); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1376675 -> 1377305 (measured 1377005); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1750371 -> 1751313 (measured 1751013); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1377305 -> 1393423 (measured 1393423); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 1751313 -> 1764824 (measured 1764824); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1393423 -> 1398192 (measured 1398192); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 1764824 -> 1769695 (measured 1769695)
    {name: './spec/edge', source: `
      import {renderSpecEdge} from 'svg-diagram/spec/edge';
      ${edgeEngine}
      export const draw = () => renderSpecEdge(${edgeTable}, engine);
    `, include: 'spec-edge.js', alsoInclude: ['brand-palette.js'], exclude: ['emit-html.js', 'math-tex.js'],
    budget: {esbuild: 1433485, Vite: 1818365}, // ADR 0092 U1 (measured 1711958, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: Vite 1712258 -> 1719207 (measured 1718907); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 1719207 -> 1721926 (measured 1721626); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: Vite 1721926 -> 1728823 (measured 1728523); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 1358000 -> 1358932 (measured 1358632); Vite 1728823 -> 1729744 (measured 1729444); ADR 0108、要オーナー承認: esbuild 1358932 -> 1362461 (measured 1362161); ADR 0108、要オーナー承認: Vite 1729744 -> 1734968 (measured 1734668); ADR 0107、要オーナー承認: esbuild 1362461 -> 1375327 (measured 1375027); ADR 0107、要オーナー承認: Vite 1734968 -> 1751086 (measured 1750786); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 1375327 -> 1375916 (measured 1375616); Vite 1751086 -> 1752289 (measured 1751989); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 1375916 -> 1376496 (measured 1376196); Vite 1752289 -> 1752871 (measured 1752571); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1376496 -> 1381832 (measured 1381532); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1752871 -> 1759691 (measured 1759391); ADR 0115、要オーナー承認: esbuild 1381832 -> 1384253 (measured 1383953); ADR 0115、要オーナー承認: Vite 1759691 -> 1762996 (measured 1762696); ADR 0112、要オーナー承認: esbuild 1384253 -> 1386079 (measured 1385779); ADR 0112、要オーナー承認: Vite 1762996 -> 1765064 (measured 1764764); ADR 0113、要オーナー承認: esbuild 1386079 -> 1391027 (measured 1390727); ADR 0113、要オーナー承認: Vite 1765064 -> 1771457 (measured 1771157); ADR 0114、要オーナー承認: esbuild 1391027 -> 1394632 (measured 1394332); ADR 0114、要オーナー承認: Vite 1771457 -> 1775865 (measured 1775565); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1394632 -> 1395571 (measured 1395271); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 1775865 -> 1777235 (measured 1776935); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1395571 -> 1400930 (measured 1400630); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1777235 -> 1784703 (measured 1784403); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1400930 -> 1408141 (measured 1407841); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 1784703 -> 1793835 (measured 1793535); ADR 0118、要オーナー承認: esbuild 1408141 -> 1408492 (measured 1408192); ADR 0118、要オーナー承認: Vite 1793835 -> 1794355 (measured 1794055); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1408492 -> 1409538 (measured 1409238); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 1794355 -> 1795679 (measured 1795379); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 1409538 -> 1409848 (measured 1409548); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 1795679 -> 1796107 (measured 1795807); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1409848 -> 1411076 (measured 1410776); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 1796107 -> 1797870 (measured 1797570); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 1796107 -> 1796463 (measured 1796163); 文字の大きさに合わせたチップとレビュー修正（PR #631、#630 を取り込んだあと）、オーナー承認 2026-12-20: esbuild 1411076 -> 1411573 (measured 1411273); 文字の大きさに合わせたチップとレビュー修正（PR #631、#630 を取り込んだあと）、オーナー承認 2026-12-20: Vite 1797870 -> 1798538 (measured 1798238); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1409538 -> 1410178 (measured 1409878); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 1795679 -> 1796532 (measured 1796232); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1409848 -> 1410894 (measured 1410594); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1796107 -> 1797482 (measured 1797182); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1411076 -> 1412251 (measured 1411951); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1797870 -> 1799437 (measured 1799137); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1412251 -> 1412748 (measured 1412448); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1799437 -> 1800105 (measured 1799805); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1412748 -> 1428668 (measured 1428668); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 1800105 -> 1813382 (measured 1813382); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1428668 -> 1433485 (measured 1433485); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 1813382 -> 1818365 (measured 1818365)
    check: (result: {ok: boolean; svg: string}, label: string) => {
      assert.equal(result.ok, true, label);
      assert.match(result.svg, /<svg\b[\s\S]*aria-label="Review"[\s\S]*<use href="#sd-glyph-/, label);
      assert.doesNotMatch(result.svg, /<text\b/, label);
    }},
    {name: './pptx/edge', source: `
      import {renderPptxEdge} from 'svg-diagram/pptx/edge';
      ${edgeEngine}
      export const draw = () => renderPptxEdge(${edgeTable}, engine, ${edgePptxOptions});
    `, include: 'pptx-edge.js', alsoInclude: ['brand-palette.js'], exclude: ['pptx/zip-node.js', 'math-tex.js'],
    budget: {esbuild: 1543663, Vite: 1946932}, // Vite 1820000 -> 1823232 (measured 1822812, ADR 0090, owner-approved 2026-12-01); ADR 0092 U1 (measured 1831652, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: Vite 1831952 -> 1839000 (measured 1838700); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 1458000 -> 1459537 (measured 1459237); Vite 1839000 -> 1845838 (measured 1845538); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 1459537 -> 1460442 (measured 1460142); Vite 1845838 -> 1847031 (measured 1846731); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 1460442 -> 1465562 (measured 1465262); Vite 1847031 -> 1853904 (measured 1853604); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 1465562 -> 1466268 (measured 1465968); Vite 1853904 -> 1854834 (measured 1854534); ADR 0108、要オーナー承認: esbuild 1466268 -> 1469803 (measured 1469503); ADR 0108、要オーナー承認: Vite 1854834 -> 1860062 (measured 1859762); ADR 0107、要オーナー承認: esbuild 1469803 -> 1482721 (measured 1482421); ADR 0107、要オーナー承認: Vite 1860062 -> 1876183 (measured 1875883); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 1482721 -> 1483452 (measured 1483152); Vite 1876183 -> 1877526 (measured 1877226); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 1483452 -> 1484034 (measured 1483734); Vite 1877526 -> 1878110 (measured 1877810); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1484034 -> 1490430 (measured 1490130); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1878110 -> 1886222 (measured 1885922); ADR 0115、要オーナー承認: esbuild 1490430 -> 1492880 (measured 1492580); ADR 0115、要オーナー承認: Vite 1886222 -> 1889541 (measured 1889241); ADR 0112、要オーナー承認: esbuild 1492880 -> 1494712 (measured 1494412); ADR 0112、要オーナー承認: Vite 1889541 -> 1891615 (measured 1891315); ADR 0113、要オーナー承認: esbuild 1494712 -> 1499674 (measured 1499374); ADR 0113、要オーナー承認: Vite 1891615 -> 1898022 (measured 1897722); ADR 0114、要オーナー承認: esbuild 1499674 -> 1503827 (measured 1503527); ADR 0114、要オーナー承認: Vite 1898022 -> 1903138 (measured 1902838); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1503827 -> 1504768 (measured 1504468); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 1903138 -> 1904507 (measured 1904207); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1504768 -> 1510467 (measured 1510167); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1904507 -> 1912512 (measured 1912212); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1510467 -> 1517742 (measured 1517442); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 1912512 -> 1921713 (measured 1921413); ADR 0118、要オーナー承認: esbuild 1517742 -> 1518153 (measured 1517853); ADR 0118、要オーナー承認: Vite 1921713 -> 1922276 (measured 1921976); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1518153 -> 1519207 (measured 1518907); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 1922276 -> 1923608 (measured 1923308); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1520208 -> 1521567 (measured 1521267); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 1924980 -> 1926935 (measured 1926635); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1520208 -> 1520671 (measured 1520371); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 1924980 -> 1925604 (measured 1925304); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1520208 -> 1521395 (measured 1521095); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1924980 -> 1926562 (measured 1926262); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1521567 -> 1522754 (measured 1522454); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1926935 -> 1928517 (measured 1928217); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1522754 -> 1538886 (measured 1538886); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 1928517 -> 1942053 (measured 1942053); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1538886 -> 1543663 (measured 1543663); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 1942053 -> 1946932 (measured 1946932)
    check: (result: {issues: unknown[]; native: number; pictures: number; pptx: Uint8Array}, label: string) => {
      assert.deepEqual(result.issues, [], label);
      assert.equal(result.native, 1, label);
      assert.equal(result.pictures, 0, label);
      zipHeader(result.pptx, label);
    }},
    {name: './pptx/deck/edge', source: `
      import {renderDeckPptxEdge} from 'svg-diagram/pptx/deck/edge';
      ${edgeEngine}
      export const draw = () => renderDeckPptxEdge({slides: [{title: 'Plan', figure: ${edgeTable}}]}, engine, ${edgePptxOptions});
    `, include: 'pptx-deck-edge.js', alsoInclude: ['brand-palette.js'], exclude: ['pptx/zip-node.js', 'math-tex.js'],
    budget: {esbuild: 1622381, Vite: 2049592}, // スライドの areas（ADR 0096 D1）、オーナー承認 2026-12-11: esbuild 1499917 -> 1509421 (measured 1509121); Vite 1901321 -> 1913203 (measured 1912903); Vite 1861632 -> 1871360 (measured 1871023, ADR 0090, owner-approved 2026-12-01); ADR 0092 U1 (measured 1879937, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 1488000 -> 1489042 (measured 1488742); Vite 1880237 -> 1887318 (measured 1887018); ADR 0098、要オーナー承認: esbuild 1489042 -> 1492214 (measured 1491914); ADR 0098、要オーナー承認: Vite 1887318 -> 1891307 (measured 1891007); ADR 0099、要オーナー承認: esbuild 1492214 -> 1494086 (measured 1493786); ADR 0099、要オーナー承認: Vite 1891307 -> 1893634 (measured 1893334); ADR 0102、要オーナー承認: esbuild 1494086 -> 1495311 (measured 1495011); ADR 0102、要オーナー承認: Vite 1893634 -> 1895174 (measured 1894874); ADR 0104、要オーナー承認: esbuild 1495311 -> 1498240 (measured 1497940); ADR 0104、要オーナー承認: Vite 1895174 -> 1898853 (measured 1898553); ADR 0105、要オーナー承認: esbuild 1498240 -> 1499917 (measured 1499617); ADR 0105、要オーナー承認: Vite 1898853 -> 1901321 (measured 1901021); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 1509421 -> 1516180 (measured 1515880); Vite 1913203 -> 1921386 (measured 1921086); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 1516180 -> 1517093 (measured 1516793); Vite 1921386 -> 1922590 (measured 1922290); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 1517093 -> 1522231 (measured 1521931); Vite 1922590 -> 1929481 (measured 1929181); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 1522231 -> 1522939 (measured 1522639); Vite 1929481 -> 1930404 (measured 1930104); ADR 0108、要オーナー承認: esbuild 1522939 -> 1526471 (measured 1526171); ADR 0108、要オーナー承認: Vite 1930404 -> 1935632 (measured 1935332); デッキの fill で .ts の図と広い幅を探す（ADR 0106 U1、main を取り込んで測り直し）、オーナー承認 2026-12-11: esbuild 1526471 -> 1527022 (measured 1526722); Vite 1935632 -> 1936515 (measured 1936215); ADR 0107、要オーナー承認: esbuild 1527022 -> 1539885 (measured 1539585); ADR 0107、要オーナー承認: Vite 1936515 -> 1952592 (measured 1952292); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 1539885 -> 1540615 (measured 1540315); Vite 1952592 -> 1953966 (measured 1953666); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 1540615 -> 1541197 (measured 1540897); Vite 1953966 -> 1954550 (measured 1954250); ADR 0110、要オーナー承認: esbuild 1541197 -> 1551313 (measured 1551013); ADR 0110、要オーナー承認: Vite 1954550 -> 1967002 (measured 1966702); ADR 0111、要オーナー承認: esbuild 1551313 -> 1555345 (measured 1555045); ADR 0111、要オーナー承認: Vite 1967002 -> 1972049 (measured 1971749); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1555345 -> 1561655 (measured 1561355); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1972049 -> 1980140 (measured 1979840); ADR 0115、要オーナー承認: esbuild 1561655 -> 1564103 (measured 1563803); ADR 0115、要オーナー承認: Vite 1980140 -> 1983459 (measured 1983159); ADR 0112、要オーナー承認: esbuild 1564103 -> 1565935 (measured 1565635); ADR 0112、要オーナー承認: Vite 1983459 -> 1985533 (measured 1985233); ADR 0113、要オーナー承認: esbuild 1565935 -> 1570899 (measured 1570599); ADR 0113、要オーナー承認: Vite 1985533 -> 1991940 (measured 1991640); ADR 0114、要オーナー承認: esbuild 1570899 -> 1575056 (measured 1574756); ADR 0114、要オーナー承認: Vite 1991940 -> 1997056 (measured 1996756); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1575056 -> 1575997 (measured 1575697); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 1997056 -> 1998425 (measured 1998125); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1575997 -> 1581676 (measured 1581376); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1998425 -> 2006424 (measured 2006124); ADR 0116、要オーナー承認: esbuild 1581676 -> 1585147 (measured 1584847); ADR 0116、要オーナー承認: Vite 2006424 -> 2010743 (measured 2010443); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1585147 -> 1592422 (measured 1592122); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 2010743 -> 2019944 (measured 2019644); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: esbuild 1592422 -> 1593963 (measured 1593663); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: Vite 2019944 -> 2021819 (measured 2021519); ADR 0118、要オーナー承認: esbuild 1593963 -> 1594403 (measured 1594103); ADR 0118、要オーナー承認: Vite 2021819 -> 2022286 (measured 2021986); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1594403 -> 1595457 (measured 1595157); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 2022286 -> 2023618 (measured 2023318); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1596497 -> 1597858 (measured 1597558); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 2025049 -> 2026984 (measured 2026684); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1596497 -> 1596960 (measured 1596660); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 2025049 -> 2025673 (measured 2025373); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1596497 -> 1597716 (measured 1597416); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 2025049 -> 2026692 (measured 2026392); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1597858 -> 1599077 (measured 1598777); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 2026984 -> 2028627 (measured 2028327); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1599077 -> 1615223 (measured 1615223); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 2028627 -> 2042166 (measured 2042166); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1615223 -> 1622381 (measured 1622381); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 2042166 -> 2049592 (measured 2049592)
    check: (result: {issues: unknown[]; slides: {native: number; pictures: number}[]; pptx: Uint8Array}, label: string) => {
      assert.deepEqual(result.issues, [], label);
      assert.deepEqual(result.slides.map(({native, pictures}) => [native, pictures]), [[1, 0]], label);
      zipHeader(result.pptx, label);
    }},
    {name: './html', source: `
      import {emitHtml} from 'svg-diagram/html';
      import {prepareBands} from 'svg-diagram/core';
      import {box} from 'svg-diagram/bands/box';
      export const draw = async () => {
        const {placed} = await prepareBands([box({title: 'Review'})], {measure: ${measure}});
        return emitHtml(placed, {fontBox: size => ({ascent: size, descent: 0})});
      };
    `, include: 'emit-html.js', exclude: ['web.js', 'web-measure.js'],
    budget: {esbuild: 239000, Vite: 233000}, check: reviewHtml},
    {name: './html/bands', source: `
      import {boxHtml} from 'svg-diagram/html/bands';
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {box} from 'svg-diagram/bands/box';
      export const draw = () => renderBandsHtml([box({title: 'Review'})], {
        measure: ${measure}, fontBox: size => ({ascent: size, descent: 0}),
        adapters: {box: boxHtml}, strict: true,
      });
    `, include: 'html-box-band.js', exclude: [...legacy, 'brand-palette.js', 'html-table.js', 'emit-html.js'],
    budget: {esbuild: 83241, Vite: 105511}, // (measured 79786/101145, ADR 0088 U2); (measured 80049/101500, ADR 0088 U4); esbuild 80064 -> 80256 (measured 80227, ADR 0088 U9 + U4/U8 merged); Vite 101504 -> 101760 (measured 101760, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 80256 -> 82097 (measured 81797); Vite 101760 -> 104034 (measured 103734); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 104034 -> 104347 (measured 104047); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 82097 -> 82876 (measured 82576); Vite 104347 -> 105199 (measured 104899); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 105199 -> 105511 (measured 105211); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 82876 -> 83194 (measured 82894); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 82876 -> 83232 (measured 82932); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 82876 -> 83241 (measured 82941)
    check: (result: {html: string; verdict: {ok: boolean}}, label: string) => {
      assert.equal(result.verdict.ok, true, label);
      reviewHtml(result.html, label);
    }},
    {name: './zip', source: `
      import {zipEntries} from 'svg-diagram/zip';
      export const draw = () => zipEntries([{name: 'figure.svg', data: new TextEncoder().encode(${JSON.stringify(tinySvg)})}]);
    `, include: 'pptx/zip.js', exclude: [...legacy, 'pptx/selective.js', 'pptx/zip-node.js', 'lib/core.js', 'lib/png.js'],
    budget: {esbuild: 1800, Vite: 2300},
    check: (zip: Uint8Array, label: string) => {
      zipHeader(zip, label);
      assert.ok(new TextDecoder().decode(zip).includes('figure.svg' + tinySvg), label);
    }},
  ];
  const cases = [
    ...browserDrawCases,
    ...comicDrawCases,
    ...chatDrawCases,
    ...specCases,
    {name: 'HTML box adapter', source: "export {boxHtml} from 'svg-diagram/html/bands/box';",
      include: 'box-style.js', budget: {esbuild: 5500, Vite: 6500},
      exclude: [...legacy, 'emit-common.js', 'emit-box.js', 'html-banner.js', 'html-grid.js', 'html-row.js', 'html-table.js', 'html-document.js', 'sha1.js']},
    {name: 'HTML row adapter', source: "export {rowHtml} from 'svg-diagram/html/bands/row';",
      include: 'html-row.js', budget: {esbuild: 5743, Vite: 6983}, // 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 5000 -> 5743 (measured 5443); Vite 6200 -> 6983 (measured 6683)
      exclude: [...legacy, 'html-grid.js', 'html-group.js', 'html-table.js', 'html-overlay.js', 'html-document.js', 'sha1.js']},
    {name: 'HTML grid adapter', source: "export {gridHtml} from 'svg-diagram/html/bands/grid';",
      include: 'html-grid.js', budget: {esbuild: 5724, Vite: 6960}, // 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 5000 -> 5724 (measured 5424); Vite 6200 -> 6960 (measured 6660)
      exclude: [...legacy, 'html-row.js', 'html-group.js', 'html-table.js', 'html-overlay.js', 'html-document.js', 'sha1.js']},
    {name: 'Selective HTML', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {boxHtml} from 'svg-diagram/html/bands/box';
      import {box} from 'svg-diagram/bands/box';
      export const draw = () => renderBandsHtml([box({title: 'Review'})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        adapters: {box: boxHtml}, strict: true,
      });
    `, include: 'html-selective.js', budget: {esbuild: 87000, Vite: 111000}, bands: ['box.js'], exclude: [...legacy, 'brand-palette.js', 'html-box.js', 'html-row.js', 'html-grid.js', 'html-group.js', 'emit-html.js', 'lib/emit.js', 'svg-to-css.js', 'html-overlay.js', 'html-native.js', 'html-table.js', 'image-file.js'], draw: true},
    {name: 'Selective HTML caption', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {captionHtml} from 'svg-diagram/html/bands/caption';
      import {caption} from 'svg-diagram/bands/caption';
      export const draw = () => renderBandsHtml([caption('Review')], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        adapters: {caption: captionHtml}, strict: true,
      });
    `, include: 'html-caption.js', budget: {esbuild: 58700, Vite: 75924}, bands: ['caption.js'], // (measured 55692/72019, ADR 0088 U2); (measured 55955/72374, ADR 0088 U4); esbuild 56000 -> 56192 (measured 56132, ADR 0088 U9 + U4/U8 merged); Vite 72384 -> 72640 (measured 72634, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 56192 -> 58005 (measured 57705); Vite 72640 -> 74907 (measured 74607); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 58005 -> 58700 (measured 58400); Vite 74907 -> 75924 (measured 75624)
      exclude: [...legacy, 'brand-palette.js', 'html-box.js', 'html-table.js', 'html-native.js', 'html-overlay.js', 'layout-connect.js'], draw: true},
    {name: 'Selective HTML banner', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {bannerHtml} from 'svg-diagram/html/bands/banner';
      import {banner} from 'svg-diagram/bands/banner';
      export const draw = () => renderBandsHtml([banner({headline: 'Review'})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        adapters: {banner: bannerHtml}, strict: true,
      });
    `, include: 'html-banner.js', budget: {esbuild: 61215, Vite: 81333}, bands: ['banner.js'], // (measured 58289/77176, ADR 0088 U2); (measured 58552/77531, ADR 0088 U4); esbuild 58560 -> 58752 (measured 58728, ADR 0088 U9 + U4/U8 merged); Vite 77568 -> 77824 (measured 77791, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 58752 -> 60602 (measured 60302); Vite 77824 -> 80064 (measured 79764); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 60602 -> 61215 (measured 60915); Vite 80064 -> 80996 (measured 80696); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 80996 -> 81309 (measured 81009); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 80996 -> 81322 (measured 81022); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 80996 -> 81333 (measured 81033)
      exclude: [...legacy, 'brand-palette.js', 'html-box.js', 'html-table.js', 'html-native.js', 'html-overlay.js', 'layout-connect.js'], draw: true},
    {name: 'Selective HTML image', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {image} from 'svg-diagram/bands/image';
      export const draw = () => renderBandsHtml([image('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', {
        id: 'picture', alt: 'Review', width: 240,
      })], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
      });
    `, include: 'emit-image.js', budget: {esbuild: 81088, Vite: 107356}, bands: ['image.js'], // 画面写真の注記（PR #583）、オーナー承認 2026-12-11: esbuild 70000 -> 80600 (measured 80300); Vite 92500 -> 106228 (measured 105928); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 80600 -> 81088 (measured 80788); Vite 106228 -> 107021 (measured 106721); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 107021 -> 107332 (measured 107032); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 107021 -> 107345 (measured 107045); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 107021 -> 107356 (measured 107056)
      exclude: [...legacy, 'brand-palette.js', 'image-file.js', 'html-native.js', 'html-overlay.js', 'html-box-band.js', 'html-table.js'], draw: true},
    {name: 'Selective HTML grid', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {gridHtml} from 'svg-diagram/html/bands/grid';
      import {box} from 'svg-diagram/bands/box';
      import {grid} from 'svg-diagram/bands/grid';
      export const draw = () => renderBandsHtml([grid([box({title: 'Review'})], {cols: 2})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        adapters: {grid: gridHtml}, strict: true,
      });
    `, include: 'html-grid.js', budget: {esbuild: 92000, Vite: 119000}, bands: ['box.js', 'grid.js'],
      exclude: [...legacy, 'brand-palette.js', 'html-box.js', 'html-row.js', 'html-group.js', 'html-table.js', 'layout-connect.js'], draw: true},
    {name: 'Selective HTML row', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {rowHtml} from 'svg-diagram/html/bands/row';
      import {box} from 'svg-diagram/bands/box';
      import {row} from 'svg-diagram/bands/row';
      export const draw = () => renderBandsHtml([row([box({title: 'Review'}), box({title: 'Done'})])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        adapters: {row: rowHtml}, strict: true,
      });
    `, include: 'html-row.js', budget: {esbuild: 98167, Vite: 125559}, bands: ['box.js', 'row.js'], // (measured 90755/115308, ADR 0088 U4); esbuild 90816 -> 90944 (measured 90934, ADR 0088 U9 + U4/U8 merged); Vite 115328 -> 115584 (measured 115568, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 90944 -> 92804 (measured 92504); Vite 115584 -> 117841 (measured 117541); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 117841 -> 118154 (measured 117854); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 92804 -> 93578 (measured 93278); Vite 118154 -> 119006 (measured 118706); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 93578 -> 95897 (measured 95597); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 119006 -> 122252 (measured 121952); ADR 0112、要オーナー承認: esbuild 95897 -> 96938 (measured 96638); ADR 0112、要オーナー承認: Vite 122252 -> 123774 (measured 123474); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 96938 -> 97854 (measured 97554); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 123774 -> 125118 (measured 124818); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 125118 -> 125505 (measured 125205); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 125118 -> 125548 (measured 125248); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 125118 -> 125559 (measured 125259); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 97854 -> 98167 (measured 97867)
      exclude: [...legacy, 'brand-palette.js', 'html-box.js', 'html-grid.js', 'html-group.js', 'html-table.js'], draw: true},
    {name: 'Selective HTML group', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {groupHtml} from 'svg-diagram/html/bands/group';
      import {boxHtml} from 'svg-diagram/html/bands/box';
      import {box} from 'svg-diagram/bands/box';
      import {group} from 'svg-diagram/bands/group';
      export const draw = () => renderBandsHtml([group(box({title: 'Review'}))], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        adapters: {group: groupHtml, box: boxHtml}, strict: true,
      });
    `, include: 'html-group.js', budget: {esbuild: 95165, Vite: 119812}, bands: ['box.js', 'caption.js', 'group.js'], // (measured 89480/112637, ADR 0088 U4); esbuild 89536 -> 92160 (measured 92148, ADR 0088 U9 + U4/U8 merged); Vite 112640 -> 115904 (measured 115869, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 92160 -> 94036 (measured 93736); Vite 115904 -> 118182 (measured 117882); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 118182 -> 118495 (measured 118195); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 94036 -> 94816 (measured 94516); Vite 118495 -> 119347 (measured 119047); ADR 0118、要オーナー承認: esbuild 94816 -> 95165 (measured 94865); ADR 0118、要オーナー承認: Vite 119347 -> 119811 (measured 119511); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 119811 -> 119812 (measured 119812)
      exclude: [...legacy, 'brand-palette.js', 'html-box.js', 'html-grid.js', 'html-row.js', 'html-table.js', 'layout-connect.js'], draw: true},
    {name: 'Selective HTML table', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {tableHtml} from 'svg-diagram/html/bands/table';
      import {table} from 'svg-diagram/bands/table';
      export const draw = () => renderBandsHtml([table([{label: 'Review'}], [['Done']])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        adapters: {table: tableHtml}, strict: true,
      });
    `, include: 'html-table.js', budget: {esbuild: 81500, Vite: 104500}, bands: ['table.js'],
      exclude: [...legacy, 'brand-palette.js', 'html-box.js', 'html-native.js', 'emit-html.js', 'layout-connect.js'], draw: true},
    {name: 'Selective HTML overlay', source: `
      import {renderBandsHtml} from 'svg-diagram/html/selective';
      import {renderHtmlOverlay} from 'svg-diagram/html/overlay';
      import {curve} from 'svg-diagram/bands/curve';
      export const draw = () => renderBandsHtml([curve([{y: 0.3}, {y: 0.8}], {xLabel: 'Review'})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        fontBox: size => ({ascent: size, descent: 0}),
        overlay: renderHtmlOverlay,
      });
    `, include: 'html-overlay.js', budget: {esbuild: 71000, Vite: 95500}, bands: ['curve.js'],
      exclude: [...legacy, 'brand-palette.js', 'html-native.js', 'html-box.js', 'html-table.js', 'emit-html.js', 'layout-connect.js'], draw: true},
    {name: 'Selective PPTX', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {rowPptx} from 'svg-diagram/pptx/bands/row';
      import {row} from 'svg-diagram/bands/row';
      import {box} from 'svg-diagram/bands/box';
      export const draw = () => renderBandsPptx([row([box({title: 'Review'}), box({title: 'Done'})], {arrows: 'between'})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {row: rowPptx}, strict: true,
      });
    `, include: 'pptx/selective.js', budget: {esbuild: 164343, Vite: 198688}, bands: ['box.js', 'row.js'], // (measured 149202/178022, ADR 0088 U4); esbuild 149248 -> 149440 (measured 149377, ADR 0088 U9 + U4/U8 merged); Vite 178048 -> 178304 (measured 178283, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 149504 -> 151345 (measured 151045); Vite 178688 -> 180758 (measured 180458); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 151345 -> 155757 (measured 155457); Vite 180758 -> 186773 (measured 186473); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 155757 -> 156570 (measured 156270); Vite 186773 -> 187837 (measured 187537); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 156570 -> 157111 (measured 156811); Vite 187837 -> 188686 (measured 188386); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 157111 -> 161162 (measured 160862); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 188686 -> 194079 (measured 193779); ADR 0112、要オーナー承認: esbuild 161162 -> 162201 (measured 161901); ADR 0112、要オーナー承認: Vite 194079 -> 195601 (measured 195301); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 162201 -> 163117 (measured 162817); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 195601 -> 196945 (measured 196645); ADR 0118、要オーナー承認: Vite 196945 -> 197411 (measured 197111); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 163117 -> 163452 (measured 163152)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/box-bands.js', 'pptx/grid-band.js', 'pptx/group-band.js', 'pptx/slide.js', 'pptx/image-band.js', 'pptx/table.js', 'pptx/group-span.js', 'pptx/swimlane-span.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js', 'svg-outline.js', 'lib/emit.js'], draw: true},
    {name: 'PPTX flow adapter', source: "export {flowPptx} from 'svg-diagram/pptx/bands/flow';",
      include: 'pptx/line-shapes.js', budget: {esbuild: 30000, Vite: 38000},
      exclude: [...legacy, 'pptx/connectors.js', 'pptx/row-arrow.js', 'pptx/pyramid-band.js', 'pptx/timeline-band.js', 'pptx/svg-shapes.js']},
    {name: 'PPTX quadrant adapter', source: "export {quadrantPptx} from 'svg-diagram/pptx/bands/quadrant';",
      include: 'pptx/quadrant.js', budget: {esbuild: 23540, Vite: 30505},
      exclude: [...legacy, 'lib/quadrant.js', 'bands/quadrant.js', 'pptx/svg-shapes.js', 'pptx/cause.js']},
    {name: 'PPTX swimlane span', source: "export {swimlaneSpan} from 'svg-diagram/pptx/bands/swimlane';",
      include: 'pptx/swimlane-span.js', budget: {esbuild: 1000, Vite: 1200},
      exclude: [...legacy, 'bands/swimlane.js', 'pptx/group-span.js', 'pptx/bands.js', 'pptx/svg-shapes.js']},
    {name: 'PPTX row adapter', source: "export {rowPptx} from 'svg-diagram/pptx/bands/row';",
      include: 'pptx/row-arrow.js', budget: {esbuild: 25359, Vite: 31752}, // 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 19500 -> 21148 (measured 20848); Vite 24000 -> 26144 (measured 25844); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 21148 -> 21936 (measured 21636); Vite 26144 -> 27175 (measured 26875); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 21936 -> 22477 (measured 22177); Vite 27175 -> 28007 (measured 27707); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 22477 -> 24406 (measured 24106); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 28007 -> 30428 (measured 30128)
      exclude: [...legacy, 'pptx/connectors.js', 'pptx/grid-band.js', 'pptx/group-band.js', 'pptx/svg-shapes.js', 'emit-common.js']},
    {name: 'PPTX box adapter', source: "export {boxPptx} from 'svg-diagram/pptx/bands/box';",
      include: 'box-step-geometry.js', budget: {esbuild: 19638, Vite: 24421}, // 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 18000 -> 18694 (measured 18394)
      exclude: [...legacy, 'pptx/banner-band.js', 'pptx/grid-band.js', 'pptx/row-band.js', 'pptx/svg-shapes.js', 'emit-common.js', 'emit-box.js', 'emit-boxes.js', 'icon-svg.js']},
    {name: 'Selective PPTX image', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {image} from 'svg-diagram/bands/image';
      const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==';
      export const draw = () => renderBandsPptx([image('data:image/png;base64,' + png, {id: 'picture', alt: 'Review', width: 240})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        rasterize: () => Uint8Array.from(atob(png), char => char.charCodeAt(0)),
      });
    `, include: 'emit-image.js', budget: {esbuild: 145916, Vite: 179033}, bands: ['image.js'], // 画面写真の注記（PR #583）、オーナー承認 2026-12-11: esbuild 111018 -> 135675 (measured 135375); Vite 132542 -> 165240 (measured 164940); (measured 108868/129815, ADR 0088 U4); esbuild 108928 -> 109056 (measured 109046, ADR 0088 U9 + U4/U8 merged); Vite 129856 -> 130112 (measured 130074, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 109568 -> 111018 (measured 110718); Vite 130560 -> 132542 (measured 132242); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 135675 -> 136178 (measured 135878); Vite 165240 -> 166056 (measured 165756); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 136178 -> 144958 (measured 144658); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 166056 -> 177708 (measured 177408)
      exclude: [...legacy, 'brand-palette.js', 'image-file.js', 'pptx/bands.js', 'pptx/image-band.js', 'pptx/box-band.js', 'pptx/table-band.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js'], draw: true},
    {name: 'Selective PPTX Caption', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {captionPptx} from 'svg-diagram/pptx/bands/caption';
      import {caption} from 'svg-diagram/bands/caption';
      export const draw = () => renderBandsPptx([caption('Review')], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {caption: captionPptx}, strict: true,
      });
    `, include: 'pptx/caption-band.js', budget: {esbuild: 122228, Vite: 146483}, bands: ['caption.js'], // (measured 109626/129711, ADR 0088 U4); esbuild 109632 -> 109824 (measured 109805, ADR 0088 U9 + U4/U8 merged); Vite 129728 -> 129984 (measured 129970, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 110080 -> 111780 (measured 111480); Vite 130560 -> 132442 (measured 132142); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 111780 -> 112523 (measured 112223); Vite 132442 -> 133530 (measured 133230); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 112523 -> 121277 (measured 120977); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 133530 -> 145170 (measured 144870)
      exclude: [...legacy, 'brand-palette.js', 'pptx/box-bands.js', 'pptx/bands.js', 'pptx/table-band.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js'], draw: true},
    {name: 'Selective PPTX Legend', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {legendPptx} from 'svg-diagram/pptx/bands/legend';
      import {legend} from 'svg-diagram/bands/legend';
      export const draw = () => renderBandsPptx([legend([{label: 'Review', edge: 'and'}, {label: 'Blocked', edge: 'blocks'}])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {legend: legendPptx}, strict: true,
      });
    `, include: 'pptx/legend-band.js', budget: {esbuild: 120975, Vite: 145324}, bands: ['legend.js'], // (measured 107954/127887, ADR 0088 U4); esbuild 107968 -> 109568 (measured 109542, ADR 0088 U4 + U6 merged); Vite 127936 -> 129728 (measured 129706, ADR 0088 U4 + U6 merged); esbuild 109568 -> 109760 (measured 109716, ADR 0088 U9 + U4/U8 merged); Vite 129728 -> 129984 (measured 129965, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 110080 -> 111699 (measured 111399); Vite 130560 -> 132450 (measured 132150); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 111699 -> 112419 (measured 112119); Vite 132450 -> 133513 (measured 133213); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 112419 -> 120007 (measured 119707); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 133513 -> 143986 (measured 143686)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/cause-band.js', 'pptx/box-band.js', 'pptx/table-band.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js', 'legend-notation.js', 'layout-connect.js'], draw: true},
    {name: 'Selective PPTX Banner', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {bannerPptx} from 'svg-diagram/pptx/bands/banner';
      import {banner} from 'svg-diagram/bands/banner';
      export const draw = () => renderBandsPptx([banner({headline: 'Review'})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {banner: bannerPptx}, strict: true,
      });
    `, include: 'pptx/banner-band.js', budget: {esbuild: 124588, Vite: 151260}, bands: ['banner.js'], // (measured 111789 esbuild, ADR 0088 U2); (measured 112052/134560, ADR 0088 U4); esbuild 112064 -> 112256 (measured 112231, ADR 0088 U9 + U4/U8 merged); Vite 134592 -> 134848 (measured 134818, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 112640 -> 114207 (measured 113907); Vite 135168 -> 137290 (measured 136990); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 114207 -> 114868 (measured 114568); Vite 137290 -> 138292 (measured 137992); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 114868 -> 123625 (measured 123325); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 138292 -> 149932 (measured 149632)
      exclude: [...legacy, 'brand-palette.js', 'pptx/box-band.js', 'emit-box.js', 'pptx/box-bands.js', 'pptx/bands.js', 'pptx/table-band.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js'], draw: true},
    {name: 'Selective PPTX Grid', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {gridPptx} from 'svg-diagram/pptx/bands/grid';
      import {box} from 'svg-diagram/bands/box';
      import {grid} from 'svg-diagram/bands/grid';
      export const draw = () => renderBandsPptx([grid([box({title: 'Review'})], {cols: 2})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {grid: gridPptx}, strict: true,
      });
    `, include: 'pptx/grid-band.js', budget: {esbuild: 155229, Vite: 186554}, bands: ['box.js', 'grid.js'], // (measured 144339/172008, ADR 0088 U4); esbuild 144384 -> 144576 (measured 144514, ADR 0088 U9 + U4/U8 merged); Vite 172032 -> 172288 (measured 172269, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 144896 -> 146482 (measured 146182); Vite 172544 -> 174739 (measured 174439); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 146482 -> 150892 (measured 150592); Vite 174739 -> 180748 (measured 180448); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 150892 -> 151707 (measured 151407); Vite 180748 -> 181809 (measured 181509); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 151707 -> 152248 (measured 151948); Vite 181809 -> 182658 (measured 182358); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 152248 -> 154181 (measured 153881); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 182658 -> 185087 (measured 184787)
      exclude: [...legacy, 'brand-palette.js', 'pptx/row-band.js', 'pptx/group-band.js', 'pptx/box-bands.js', 'pptx/bands.js', 'pptx/svg-shapes.js'], draw: true},
    {name: 'Selective PPTX SVG shapes', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {svgShapesXml} from 'svg-diagram/pptx/svg-shapes';
      import {box} from 'svg-diagram/bands/box';
      export const draw = () => renderBandsPptx([box({title: 'Review'})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        svgShapes: svgShapesXml, strict: true,
      });
    `, include: 'pptx/svg-shapes.js', budget: {esbuild: 165470, Vite: 201635}, bands: ['box.js'], // 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 162500 -> 164507 (measured 164207); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 198500 -> 200279 (measured 199979)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/slide.js', 'pptx/box-bands.js', 'pptx/table.js', 'pptx/zip-node.js', 'lib/emit.js'], draw: true},
    {name: 'Selective PPTX Table', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {tablePptx} from 'svg-diagram/pptx/bands/table';
      import {table} from 'svg-diagram/bands/table';
      export const draw = () => renderBandsPptx([table([{label: 'Review'}], [['Done']])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {table: tablePptx}, strict: true,
      });
    `, include: 'pptx/table-band.js', budget: {esbuild: 142088, Vite: 169545}, bands: ['table.js'], // 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 140000 -> 140922 (measured 140622); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 166000 -> 167536 (measured 167236); ADR 0118、要オーナー承認: Vite 167536 -> 167850 (measured 167550); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 169124 -> 169545 (measured 169245); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 142082 -> 142088 (measured 142088)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/slide.js', 'pptx/box-bands.js', 'pptx/tree-band.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js', 'lib/emit.js'], draw: true},
    {name: 'Selective PPTX Group', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {boxPptx} from 'svg-diagram/pptx/bands/box';
      import {groupPptx, groupSpan} from 'svg-diagram/pptx/bands/group';
      import {box} from 'svg-diagram/bands/box';
      import {group} from 'svg-diagram/bands/group';
      export const draw = () => renderBandsPptx([group(box({title: 'Review'}))], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {box: boxPptx, group: groupPptx}, spans: {group: groupSpan}, strict: true,
      });
    `, include: 'pptx/group-span.js', budget: {esbuild: 162001, Vite: 193675}, bands: ['box.js', 'caption.js', 'group.js'], // (measured 148486/175978, ADR 0088 U4); esbuild 148544 -> 151168 (measured 151155, ADR 0088 U9 + U4/U8 merged); Vite 176000 -> 179264 (measured 179220, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 151552 -> 153145 (measured 152845); Vite 179712 -> 181722 (measured 181422); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 153145 -> 157554 (measured 157254); Vite 181722 -> 187739 (measured 187439); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 157554 -> 158328 (measured 158028); Vite 187739 -> 188740 (measured 188440); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 158328 -> 158864 (measured 158564); Vite 188740 -> 189589 (measured 189289); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 158864 -> 160951 (measured 160651); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 189589 -> 192211 (measured 191911)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/swimlane-span.js', 'pptx/svg-shapes.js'], draw: true},
    {name: 'Selective PPTX Flow', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {flowPptx} from 'svg-diagram/pptx/bands/flow';
      import {chevron} from 'svg-diagram/bands/chevron';
      export const draw = () => renderBandsPptx([chevron([{label: 'Review'}, {label: 'Next'}])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {chevron: flowPptx}, strict: true,
      });
    `, include: 'pptx/flow.js', budget: {esbuild: 143000, Vite: 173000}, bands: ['chevron.js'],
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/pyramid.js', 'pptx/timeline.js'], draw: true},
    {name: 'Selective PPTX Pyramid', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {pyramidPptx} from 'svg-diagram/pptx/bands/pyramid';
      import {pyramid} from 'svg-diagram/bands/pyramid';
      export const draw = () => renderBandsPptx([pyramid(['Review', 'Base'])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {pyramid: pyramidPptx}, strict: true,
      });
    `, include: 'pptx/pyramid.js', budget: {esbuild: 123000, Vite: 148000}, bands: ['pyramid.js'],
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/flow.js', 'pptx/timeline.js'], draw: true},
    {name: 'Selective PPTX Quadrant', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {quadrantPptx} from 'svg-diagram/pptx/bands/quadrant';
      import {quadrant} from 'svg-diagram/bands/quadrant';
      export const draw = () => renderBandsPptx([quadrant.preset('bcg', {items: [{label: 'Review', cell: [0, 0]}]})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {quadrant: quadrantPptx}, strict: true,
      });
    `, include: 'pptx/quadrant-band.js', budget: {esbuild: 167304, Vite: 202906}, bands: ['quadrant.js'], // 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 199000 -> 201667 (measured 201367)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/cause.js', 'pptx/states.js', 'pptx/svg-shapes.js'], draw: true},
    {name: 'Selective PPTX Swimlane', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {swimlaneSpan} from 'svg-diagram/pptx/bands/swimlane';
      import {boxPptx} from 'svg-diagram/pptx/bands/box';
      import {svgShapesXml} from 'svg-diagram/pptx/svg-shapes';
      import {swimlane} from 'svg-diagram/bands/swimlane';
      export const draw = () => renderBandsPptx(swimlane([{id: 'work', label: 'Work'}], [{id: 'a', lane: 'work', title: 'Review'}]), {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {box: boxPptx}, spans: {swimlane: swimlaneSpan}, svgShapes: svgShapesXml, strict: true,
      });
    `, include: 'pptx/swimlane-span.js', budget: {esbuild: 257742, Vite: 326732}, bands: ['box.js', 'swimlane.js'], // 185000/224000 -> 256000/322000 (measured 232562/292748): the auto engine moves into bands/swimlane (ADR 0086); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 256000 -> 256719 (measured 256419); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 322000 -> 324976 (measured 324676); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 324976 -> 325311 (measured 325011); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 326405 -> 326732 (measured 326432)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/group-span.js', 'pptx/cause.js', 'pptx/states.js'], draw: true},
    {name: 'Selective PPTX Cause', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {causePptx} from 'svg-diagram/pptx/bands/cause';
      import {causeTree} from 'svg-diagram/bands/cause';
      export const draw = () => renderBandsPptx([causeTree([{id: 'a', label: 'Review'}, {id: 'b', label: 'Next'}], [{from: 'a', to: 'b'}])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {cause: causePptx}, strict: true,
      });
    `, include: 'pptx/cause.js', budget: {esbuild: 245000, Vite: 310000}, bands: ['cause.js'],
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/states.js', 'pptx/tree.js', 'pptx/svg-shapes.js'], draw: true},
    {name: 'Selective PPTX States', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {statesPptx} from 'svg-diagram/pptx/bands/states';
      import {flowchart} from 'svg-diagram/bands/states';
      export const draw = () => renderBandsPptx([flowchart([{id: 'a', label: 'Review'}, {id: 'b', label: 'Next'}], [{from: 'a', to: 'b'}])], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {states: statesPptx}, strict: true,
      });
    `, include: 'pptx/states.js', budget: {esbuild: 233263, Vite: 300591}, bands: ['states.js'], // 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 287000 -> 288642 (measured 288342); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 288642 -> 289410 (measured 289110); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 225000 -> 226593 (measured 226293); Vite 289410 -> 291330 (measured 291030); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: Vite 291330 -> 291709 (measured 291409); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 226593 -> 227278 (measured 226978); Vite 291709 -> 292445 (measured 292145); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 227278 -> 231621 (measured 231321); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 292445 -> 298288 (measured 297988); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 232714 -> 233177 (measured 232877); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 299799 -> 300431 (measured 300131); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 232714 -> 233254 (measured 232954); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 299799 -> 300580 (measured 300280); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 232714 -> 233263 (measured 232963); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 299799 -> 300591 (measured 300291)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/cause.js', 'pptx/tree.js', 'pptx/svg-shapes.js'], draw: true},
    {name: 'Selective PPTX Tree', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {treePptx} from 'svg-diagram/pptx/bands/tree';
      import {tree} from 'svg-diagram/bands/tree';
      export const draw = () => renderBandsPptx([tree({label: 'Review', children: [{label: 'Next'}]})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {tree: treePptx}, strict: true,
      });
    `, include: 'pptx/tree.js', budget: {esbuild: 160131, Vite: 197684}, bands: ['tree.js'], // (measured 146979/180149, ADR 0088 U2); (measured 147239/180499, ADR 0088 U4); esbuild 147264 -> 147456 (measured 147428, ADR 0088 U9 + U4/U8 merged); Vite 180544 -> 180800 (measured 180756, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 147968 -> 149403 (measured 149103); Vite 181248 -> 183222 (measured 182922); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 149403 -> 150043 (measured 149743); Vite 183222 -> 184190 (measured 183890); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 150043 -> 158640 (measured 158340); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 184190 -> 195694 (measured 195394); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 159572 -> 160023 (measured 159723); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 196936 -> 197526 (measured 197226); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 159572 -> 160122 (measured 159822); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 196936 -> 197673 (measured 197373); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 159572 -> 160131 (measured 159831); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 196936 -> 197684 (measured 197384)
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/cause.js', 'pptx/states.js', 'pptx/svg-shapes.js'], draw: true},
    {name: 'Selective PPTX Timeline', source: `
      import {renderBandsPptx} from 'svg-diagram/pptx';
      import {timelinePptx} from 'svg-diagram/pptx/bands/timeline';
      import {timeline} from 'svg-diagram/bands/timeline';
      export const draw = () => renderBandsPptx([timeline({unit: 'ms', from: 0, to: 100, events: [{at: 25, label: 'Review'}]})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        bands: {timeline: timelinePptx}, strict: true,
      });
    `, include: 'pptx/timeline.js', budget: {esbuild: 145000, Vite: 178000}, bands: ['timeline.js'],
      exclude: [...legacy, 'brand-palette.js', 'pptx/bands.js', 'pptx/flow.js', 'pptx/pyramid.js'], draw: true},
    {name: 'RACI table', source: composedSource([], "raci(['Review'], ['Owner', 'Writer'], [['A', 'R']])",
      "import {raci} from 'svg-diagram/bands/table';"), include: 'bands/table.js',
      budget: {esbuild: 96000, Vite: 120000}, bands: ['table.js'],
      exclude: [...legacy, 'bands/cause.js', 'bands/screens.js', 'bands/sequence.js', 'bands/gantt.js'], draw: true},
    {name: 'Composer Why-why tree', source: composedSource([], "...whyWhyTree('Review', [{why: 'Missing tests', trueCause: true}])",
      "import {whyWhyTree} from 'svg-diagram/compose/why-why-tree';"),
      include: 'compose/selective/why-why-tree.js', budget: {esbuild: 187000, Vite: 249500}, bands: ['caption.js', 'cause.js'],
      exclude: [...legacy, 'bands/states.js', 'bands/table.js', 'bands/box.js', 'bands/gantt.js', 'qc.js'], draw: true},
    {name: 'Composer Arrow diagram', source: composedSource([], "...arrowDiagram([{from: 1, to: 2, name: 'Review', days: 3}])",
      "import {arrowDiagram} from 'svg-diagram/compose/arrow-diagram';"),
      include: 'compose/selective/arrow-diagram.js', budget: {esbuild: 173301, Vite: 234992}, bands: ['caption.js', 'states.js'], // (measured 168858/228233, ADR 0088 U2); (measured 169127/228653, ADR 0088 U4); esbuild 169152 -> 169344 (measured 169310, ADR 0088 U9 + U4/U8 merged); Vite 228672 -> 228992 (measured 228948, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 169344 -> 170292 (measured 169992); Vite 228992 -> 230554 (measured 230254); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 170292 -> 170924 (measured 170624); Vite 230554 -> 231508 (measured 231208); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 170924 -> 172550 (measured 172250); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 231508 -> 233921 (measured 233621); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 233921 -> 234289 (measured 233989); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 172550 -> 173215 (measured 172915); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 233921 -> 234828 (measured 234528); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 172550 -> 173292 (measured 172992); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 233921 -> 234981 (measured 234681); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 172550 -> 173301 (measured 173001); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 233921 -> 234992 (measured 234692)
      exclude: [...legacy, 'bands/cause.js', 'bands/group.js', 'bands/row.js', 'layout-connect.js', 'rca-rules.js'], draw: true},
    {name: 'State matrix', layout: 'layoutStateMatrix', source: composedSource([], "stateMatrix(['Review'], [{label: 'Page', cells: [wf.text('Ready')]}])",
      "import {stateMatrix, wf} from 'svg-diagram/bands/screens';"),
      include: 'state-matrix-rules.js', budget: {esbuild: 102500, Vite: 139000}, bands: ['screens.js'],
      exclude: [...legacy, 'dsl/wireframe.js', 'bands/wireframe.js', 'bands/table.js', 'layout-connect.js'], draw: true},
    {name: 'Composer Affinity', source: composedSource([], "...affinity([{title: 'Review', cards: ['First', 'Second']}, {title: 'Plan', groups: [{title: 'Prepare', cards: ['Third']}]}], {cardCols: 2})",
      "import {affinity} from 'svg-diagram/compose/affinity';"),
      include: 'compose/selective/affinity.js', budget: {esbuild: 111576, Vite: 142458}, bands: ['box.js', 'caption.js', 'grid.js', 'group-row.js', 'group.js'], // (measured 132977 Vite, ADR 0088 U2); (measured 104597/133416, ADR 0088 U4); esbuild 104640 -> 107328 (measured 107266, ADR 0088 U9 + U4/U8 merged); Vite 133440 -> 136704 (measured 136657, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 107328 -> 109081 (measured 108781); Vite 136704 -> 138883 (measured 138583); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 138883 -> 139196 (measured 138896); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 109081 -> 109846 (measured 109546); Vite 139196 -> 140033 (measured 139733); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 109846 -> 111230 (measured 110930); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 140033 -> 141948 (measured 141648); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 141948 -> 142259 (measured 141959); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 141948 -> 142404 (measured 142104); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 111230 -> 111556 (measured 111256); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 111230 -> 111567 (measured 111267); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 141948 -> 142447 (measured 142147); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 111230 -> 111576 (measured 111276); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 141948 -> 142458 (measured 142158)
      exclude: [...legacy, 'bands/row.js', 'dsl/diagrams.js', 'layout-connect.js', 'bands/areas.js', 'bands/cause.js', 'spec-selective.js'], draw: true},
    {name: 'Composer Canvas', source: composedSource([], "canvas('swot', {strengths: 'Plan'}, {requireAll: true, titles: {strengths: 'Review'}})", "import {canvas} from 'svg-diagram/compose/canvas'; "),
      include: 'compose/selective/canvas.js', budget: {esbuild: 89000, Vite: 113500}, bands: ['box.js', 'grid.js'], exclude: [...legacy, 'layout-connect.js', 'bands/banner.js', 'bands/row.js'], draw: true},
    {name: 'Composer Hero', source: composedSource([], "...hero({banner: {headline: 'Review'}, flow: [box({title: 'Step'})], stat: {value: 3, label: 'Done'}})", "import {hero} from 'svg-diagram/compose/hero'; import {box} from 'svg-diagram/bands/box';"),
      include: 'compose/selective/hero.js', budget: {esbuild: 107178, Vite: 136279}, bands: ['banner.js', 'box.js', 'caption.js', 'row.js'], exclude: [...legacy, 'layout-connect.js', 'bands/grid.js', 'bands/group.js'], draw: true}, // (measured 99255/125426, ADR 0088 U4); esbuild 99264 -> 99840 (measured 99801, ADR 0088 U9 + U4/U8 merged); Vite 125440 -> 126144 (measured 126106, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 99840 -> 101608 (measured 101308); Vite 126144 -> 128308 (measured 128008); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 128308 -> 128621 (measured 128321); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 101608 -> 102373 (measured 102073); Vite 128621 -> 129457 (measured 129157); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 102373 -> 104912 (measured 104612); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 129457 -> 132975 (measured 132675); ADR 0112、要オーナー承認: esbuild 104912 -> 105949 (measured 105649); ADR 0112、要オーナー承認: Vite 132975 -> 134491 (measured 134191); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 105949 -> 106867 (measured 106567); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 134491 -> 135835 (measured 135535); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 135835 -> 136225 (measured 135925); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 135835 -> 136268 (measured 135968); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 135835 -> 136279 (measured 135979); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 106867 -> 107178 (measured 106878)
    {name: 'Composer Icon row', source: composedSource([], "iconRow([{icon: 'check', label: 'Review'}])", "import {iconRow} from 'svg-diagram/compose/icon-row'; import {icon} from 'svg-diagram/bands/box'; icon.has('check'); icon.use({version: 1, icons: {check: {d: 'M2 2h20v20H2z', vb: [0, 0, 24], from: 'file:check.svg', license: 'local'}}});"),
      include: 'compose/selective/icon-row.js', budget: {esbuild: 99466, Vite: 129731}, bands: ['box.js', 'row.js'], exclude: [...legacy, 'layout-connect.js', 'bands/grid.js', 'bands/banner.js'], draw: true}, // (measured 91607/118759, ADR 0088 U4); esbuild 91648 -> 92160 (measured 92153, ADR 0088 U9 + U4/U8 merged); Vite 118784 -> 119488 (measured 119440, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 92160 -> 93957 (measured 93657); Vite 119488 -> 121642 (measured 121342); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 121642 -> 122117 (measured 121817); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 93957 -> 94721 (measured 94421); Vite 122117 -> 122985 (measured 122685); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 94721 -> 97202 (measured 96902); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 122985 -> 126427 (measured 126127); ADR 0112、要オーナー承認: esbuild 97202 -> 98237 (measured 97937); ADR 0112、要オーナー承認: Vite 126427 -> 127943 (measured 127643); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 98237 -> 99155 (measured 98855); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 127943 -> 129287 (measured 128987); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 129287 -> 129677 (measured 129377); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 129287 -> 129720 (measured 129420); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 129287 -> 129731 (measured 129431); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 99155 -> 99466 (measured 99166)
    {name: 'Composer Versus', source: composedSource([], "...versus({children: box({title: 'Review'})}, {children: box({title: 'Next'})})", "import {versus} from 'svg-diagram/compose/versus'; import {box} from 'svg-diagram/bands/box';"),
      include: 'compose/selective/versus.js', budget: {esbuild: 156492, Vite: 200840}, bands: ['box.js', 'caption.js', 'connect.js', 'group-row.js', 'group.js', 'row.js', 'spacer.js'], exclude: [...legacy, 'bands/banner.js', 'bands/grid.js', 'gantt.js'], draw: true}, // (measured 141121/179219, ADR 0088 U4); esbuild 141184 -> 143808 (measured 143784, ADR 0088 U9 + U4/U8 merged); Vite 179264 -> 182464 (measured 182458, ADR 0088 U9 + U4/U8 merged); esbuild 143808 -> 144384 (measured 144304, ADR 0089 U1); Vite 182464 -> 183296 (measured 183207, ADR 0089 U1); Vite 183296 -> 183808 (measured 183298, ADR 0089 U2, owner OK 2026-11-30); esbuild 144384 -> 144896 (measured 144495, main 144304, ADR 0089 U2 review round 1, owner OK 2026-11-30) ; limits raised to (measured 146749/186706, ADR 0088 U5, owner OK 2026-12-01); ADR 0092 U1 (measured 187055, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 146944 -> 148708 (measured 148408); Vite 187355 -> 189352 (measured 189052); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 189352 -> 189666 (measured 189366); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 148708 -> 149487 (measured 149187); Vite 189666 -> 190505 (measured 190205); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 149487 -> 151968 (measured 151668); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 190505 -> 193941 (measured 193641); ADR 0112、要オーナー承認: esbuild 151968 -> 153003 (measured 152703); ADR 0112、要オーナー承認: Vite 193941 -> 195457 (measured 195157); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 153003 -> 153919 (measured 153619); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 195457 -> 196801 (measured 196501); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 196801 -> 197335 (measured 197035); ADR 0118、要オーナー承認: esbuild 153919 -> 154287 (measured 153987); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 154287 -> 155332 (measured 155032); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 197335 -> 198809 (measured 198509); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 197335 -> 197751 (measured 197451); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 155332 -> 156492 (measured 156192); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 198809 -> 200471 (measured 200171); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 198809 -> 199173 (measured 198873); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 155332 -> 155633 (measured 155333); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 198809 -> 199245 (measured 198945); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 155332 -> 155671 (measured 155371); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 198809 -> 199288 (measured 198988); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 200471 -> 200840 (measured 200540)
    {name: 'Selected pyramid spec', source: `
      import {renderSpec} from 'svg-diagram/spec/selective';
      import {pyramidPart} from 'svg-diagram/spec/parts/pyramid';
      export const draw = () => renderSpec({version: 1, title: 'Plan', parts: [{type: 'pyramid', layers: ['Review', 'Next']}]}, {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [pyramidPart],
      });
    `, include: 'spec-selective.js', budget: {esbuild: 70000, Vite: 93000}, bands: ['pyramid.js'], exclude: [...legacy, 'lib/spec.js', 'spec-parts/flowchart.js', 'spec-parts/funnel.js', 'spec-parts/r1.js', 'dsl-pure.js', 'layout-connect.js', 'legend-notation.js', 'bands/legend.js'], draw: true},
    {name: 'Selected fault tree spec with legend', source: `
      import {renderSpec} from 'svg-diagram/spec/selective';
      import {faultTreePart} from 'svg-diagram/spec/parts/fault-tree';
      import {autoLegend} from 'svg-diagram/bands/legend';
      export const draw = () => renderSpec({version: 1, title: 'Plan', lang: 'en', legend: 'auto',
        parts: [{type: 'faultTree', top: {label: 'Review', gate: 'or', children: [{label: 'Power', kind: 'basic'}, {label: 'Network', kind: 'basic'}]}}]}, {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [faultTreePart], autoLegend,
      });
    `, include: 'legend-notation.js', budget: {esbuild: 120500, Vite: 154000}, bands: ['fta.js', 'legend.js'],
      exclude: [...legacy, 'bands/cause.js', 'bands/table.js', 'dsl-pure.js'], draw: true},
    {name: 'Selected Edge PPTX table', source: `
      import {renderPptxEdge} from 'svg-diagram/pptx/selective/edge';
      import {tablePart} from 'svg-diagram/spec/parts/table';
      import {tablePptx} from 'svg-diagram/pptx/bands/table';
      const engine = {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        textBox: (text, _font, size) => ({w: [...text].length * size * 0.6, ascent: size, descent: 0}),
        font: {covers: () => true, shape: () => ({upem: 1000, glyphs: []}), path: () => ''},
      };
      export const draw = () => renderPptxEdge({version: 1, title: 'Plan', parts: [
        {type: 'table', columns: [{label: 'Review'}], rows: [['Done']]},
      ]}, engine, {
        parts: [tablePart], bands: {table: tablePptx},
        rasterize() { throw new Error('a native table does not need rasterization'); },
      });
    `, include: 'pptx-selective-edge.js', budget: {esbuild: 209754, Vite: 246884}, bands: ['table.js'], // ADR 0114、要オーナー承認: esbuild 179500 -> 184979 (measured 184679); ADR 0114、要オーナー承認: Vite 216500 -> 221825 (measured 221525); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 184979 -> 191295 (measured 190995); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 221825 -> 230264 (measured 229964); ADR 0118、要オーナー承認: Vite 230264 -> 230611 (measured 230311); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 192480 -> 193160 (measured 192860); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 231888 -> 232731 (measured 232431); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 192480 -> 193298 (measured 192998); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 231888 -> 232937 (measured 232637); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 193298 -> 209055 (measured 209055); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 232937 -> 246039 (measured 246039); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 209055 -> 209754 (measured 209754); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 246039 -> 246884 (measured 246884)
      exclude: [...legacy, 'brand-palette.js', 'lib/spec.js', 'lib/pptx-edge.js', 'pptx/bands.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js', 'bands/box.js'], draw: true},
    {name: 'Selected Edge PPTX deck', source: `
      import {renderDeckPptxEdge} from 'svg-diagram/pptx/deck/selective/edge';
      import {tablePart} from 'svg-diagram/spec/parts/table';
      import {tablePptx} from 'svg-diagram/pptx/bands/table';
      const engine = {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        textBox: (text, _font, size) => ({w: [...text].length * size * 0.6, ascent: size, descent: 0}),
        font: {covers: () => true, shape: () => ({upem: 1000, glyphs: []}), path: () => ''},
      };
      const figure = {version: 1, title: 'Plan', parts: [
        {type: 'table', columns: [{label: 'Review'}], rows: [['Done']]},
      ]};
      export const draw = () => renderDeckPptxEdge({slides: [{title: 'Part', figure}, {title: 'Compare', columns: [{text: 'Context'}, {figure}]}]},
        engine, {parts: [tablePart], bands: {table: tablePptx}, rasterize() { throw new Error('a native table does not need rasterization'); }});
    `, include: 'pptx-deck-selective-edge.js', budget: {esbuild: 291567, Vite: 349793}, bands: ['table.js'], // スライドの areas（ADR 0096 D1: 入力の検査・スキーマの説明・areas の読み取り・配置）、オーナー承認 2026-12-11: esbuild 223048 -> 235031 (measured 234731); Vite 271554 -> 286658 (measured 286358); (measured 206735/250684, ADR 0088 U4); Vite 250688 -> 250752 (measured 250711, ADR 0088 U4 + U6 merged); esbuild 206784 -> 206976 (measured 206942, ADR 0088 U9 + U4/U8 merged); Vite 250752 -> 251008 (measured 250970, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 207360 -> 209053 (measured 208753); Vite 251392 -> 253630 (measured 253330); ADR 0097、要オーナー承認: esbuild 209053 -> 213375 (measured 213075); ADR 0097、要オーナー承認: Vite 253630 -> 259131 (measured 258831); ADR 0098、要オーナー承認: esbuild 213375 -> 218258 (measured 217958); ADR 0098、要オーナー承認: Vite 259131 -> 265214 (measured 264914); ADR 0099、要オーナー承認: esbuild 218258 -> 220120 (measured 219820); ADR 0099、要オーナー承認: Vite 265214 -> 267530 (measured 267230); ADR 0102、要オーナー承認: esbuild 220120 -> 221348 (measured 221048); ADR 0102、要オーナー承認: Vite 267530 -> 269065 (measured 268765); ADR 0105、要オーナー承認: esbuild 221348 -> 223048 (measured 222748); ADR 0105、要オーナー承認: Vite 269065 -> 271554 (measured 271254); ADR 0108、要オーナー承認: Vite 286658 -> 287027 (measured 286727); デッキの fill で .ts の図と広い幅を探す（ADR 0106 U1、main を取り込んで測り直し）、オーナー承認 2026-12-11: esbuild 235031 -> 235745 (measured 235445); Vite 287027 -> 287803 (measured 287503); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 235745 -> 236323 (measured 236023); Vite 287803 -> 288803 (measured 288503); ADR 0110、要オーナー承認: esbuild 236323 -> 246427 (measured 246127); ADR 0110、要オーナー承認: Vite 288803 -> 301259 (measured 300959); ADR 0111、要オーナー承認: esbuild 246427 -> 250413 (measured 250113); ADR 0111、要オーナー承認: Vite 301259 -> 306271 (measured 305971); ADR 0112、要オーナー承認: esbuild 250413 -> 250898 (measured 250598); ADR 0114、要オーナー承認: esbuild 250898 -> 258484 (measured 258184); ADR 0114、要オーナー承認: Vite 306271 -> 315519 (measured 315219); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 258484 -> 264793 (measured 264493); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 315519 -> 323954 (measured 323654); ADR 0116、要オーナー承認: esbuild 264793 -> 268249 (measured 267949); ADR 0116、要オーナー承認: Vite 323954 -> 328238 (measured 327938); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: esbuild 268249 -> 269619 (measured 269319); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: Vite 328238 -> 329916 (measured 329616); ADR 0118、要オーナー承認: esbuild 269619 -> 270074 (measured 269774); ADR 0118、要オーナー承認: Vite 329916 -> 330371 (measured 330071); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 271042 -> 271757 (measured 271457); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 331701 -> 332615 (measured 332315); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 271042 -> 271895 (measured 271595); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 331701 -> 332821 (measured 332521); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 271895 -> 287652 (measured 287652); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 332821 -> 345923 (measured 345923); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 287652 -> 291567 (measured 291567); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 345923 -> 349793 (measured 349793)
      exclude: [...legacy, 'brand-palette.js', 'lib/spec.js', 'lib/deck-spec.js', 'lib/pptx-deck-edge.js', 'lib/pptx-edge.js', 'pptx/bands.js', 'pptx/svg-shapes.js', 'pptx/zip-node.js'], draw: true},
    {name: 'Selected table spec on Edge', source: `
      import {renderSpecEdge} from 'svg-diagram/spec/selective/edge';
      import {tablePart} from 'svg-diagram/spec/parts/table';
      const engine = {
        measure: ({text, size}) => ({w: [...text].length * size, h: size}),
        textBox: (text, _font, size) => ({w: [...text].length * size, ascent: size, descent: 0}),
        font: {
          covers: () => true,
          shape: text => ({upem: 1000, glyphs: [...text].map(char => ({id: char.codePointAt(0), xAdvance: 1000, xOffset: 0, yOffset: 0}))}),
          path: () => 'M0 0 L100 0 L100 100 Z',
        },
      };
      export const draw = () => renderSpecEdge({version: 1, title: 'Plan', parts: [
        {type: 'table', columns: [{label: 'Review'}], rows: [['Done']]},
      ]}, engine, {parts: [tablePart]});
    `, include: 'spec-selective-edge.js', budget: {esbuild: 151848, Vite: 186888}, bands: ['table.js'], // 画面写真の注記（PR #583）、オーナー承認 2026-12-11: esbuild 126357 -> 126956 (measured 126656); Vite 161106 -> 162017 (measured 161717); 122040 -> 122100 esbuild (measured 122057): the shared rule catalog grows (ADR 0086's bpmn-deprecated); 122100 -> 123100 (measured 123047): text-narrow-wrap (narrow-wrap-findings.ts) joins the spec findings; (measured 123163, ADR 0088 U2); (measured 123426/157401, ADR 0088 U4); esbuild 123456 -> 123648 (measured 123622, ADR 0088 U9 + U4/U8 merged); Vite 157440 -> 157696 (measured 157683, ADR 0088 U9 + U4/U8 merged); esbuild 123648 -> 124544 (measured 124531), Vite 157696 -> 158912 (measured 158889): check both color schemes after rendering auto specs (ADR 0023 D4, PR #539 M1, owner-approved 2026-12-03); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 124544 -> 126357 (measured 126057); Vite 158912 -> 161106 (measured 160806); ADR 0105、要オーナー承認: esbuild 126956 -> 128652 (measured 128352); ADR 0105、要オーナー承認: Vite 162017 -> 164503 (measured 164203); ADR 0108、要オーナー承認: Vite 164503 -> 164872 (measured 164572); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 128652 -> 129487 (measured 129187); Vite 164872 -> 165899 (measured 165599); ADR 0112、要オーナー承認: esbuild 129487 -> 130042 (measured 129742); ADR 0112、要オーナー承認: Vite 165899 -> 166276 (measured 165976); ADR 0114、要オーナー承認: esbuild 130042 -> 133991 (measured 133691); ADR 0114、要オーナー承認: Vite 166276 -> 171063 (measured 170763); ADR 0118、要オーナー承認: Vite 171063 -> 171375 (measured 171075); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 133991 -> 134380 (measured 134080); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 171375 -> 171831 (measured 171531); 文字の大きさに合わせたチップとレビュー修正（PR #631、#630 を取り込んだあと）、オーナー承認 2026-12-20: esbuild 134380 -> 134708 (measured 134408); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 133991 -> 134351 (measured 134051); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 134380 -> 134932 (measured 134632); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 171375 -> 172262 (measured 171962); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 134380 -> 135070 (measured 134770); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 171375 -> 172468 (measured 172168); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 135070 -> 135389 (measured 135089); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 172468 -> 172930 (measured 172630); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 135389 -> 151129 (measured 151129); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 172930 -> 185966 (measured 185966); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 151129 -> 151848 (measured 151848); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 185966 -> 186888 (measured 186888)
      exclude: [...legacy, 'lib/spec.js', 'spec-edge.js', 'dsl-pure.js', 'bands/gantt.js', 'bands/box.js'], draw: true},
    {name: 'Selected table spec', source: `
      import {renderSpec} from 'svg-diagram/spec/selective';
      import {tablePart} from 'svg-diagram/spec/parts/table';
      export const draw = () => renderSpec({version: 1, title: 'Plan', parts: [{type: 'table', columns: [{label: 'Review'}], rows: [['Done']]}]}, {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [tablePart],
      });
    `, include: 'spec-parts/selective/table.js', budget: {esbuild: 91500, Vite: 117500}, bands: ['table.js'], exclude: [...legacy, 'lib/spec.js', 'spec-parts/swimlane.js', 'spec-parts/gantt.js', 'dsl-pure.js', 'layout-connect.js', 'document-findings.js', 'term-rules.js'], draw: true},
    {name: 'Prepared table spec with description', source: `
      import {prepareSpecLayout} from 'svg-diagram/spec/selective';
      import {tablePart} from 'svg-diagram/spec/parts/table';
      export const draw = async () => {
        const spec = {version: 1, title: 'Plan', parts: [{type: 'table', columns: [{label: 'Review'}], rows: [['Done']]}]};
        const {placed, emit, verdict} = await prepareSpecLayout(spec, {parts: [tablePart]})(
          ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        );
        return {svg: emit(placed), verdict};
      };
    `, include: 'diagram-description.js', budget: {esbuild: 113870, Vite: 134589}, bands: ['table.js'], // (measured 89498/110774, ADR 0088 U4); Vite 110784 -> 110848 (measured 110801, ADR 0088 U4 + U6 merged); esbuild 89536 -> 89728 (measured 89706, ADR 0088 U9 + U4/U8 merged); Vite 110848 -> 111104 (measured 111057, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 89728 -> 91501 (measured 91201); Vite 111104 -> 113267 (measured 112967); ADR 0108、要オーナー承認: esbuild 91501 -> 91804 (measured 91504); ADR 0108、要オーナー承認: Vite 113267 -> 113717 (measured 113417); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 91804 -> 92398 (measured 92098); Vite 113717 -> 114743 (measured 114443); ADR 0112、要オーナー承認: esbuild 92398 -> 92953 (measured 92653); ADR 0112、要オーナー承認: Vite 114743 -> 115120 (measured 114820); ADR 0114、要オーナー承認: esbuild 92953 -> 96905 (measured 96605); ADR 0114、要オーナー承認: Vite 115120 -> 119901 (measured 119601); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 119901 -> 120224 (measured 119924); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 96905 -> 97269 (measured 96969); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 96905 -> 97238 (measured 96938); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 120224 -> 120642 (measured 120342); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 97269 -> 113171 (measured 113171); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 120642 -> 133744 (measured 133744); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 113171 -> 113870 (measured 113870); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 133744 -> 134589 (measured 134589)
      exclude: [...legacy, 'emit-connect.js', 'verify-connect-geometry.js', 'layout-box-like.js', 'layout-cause-fit.js', 'layout-caption-lines.js', 'layout-decoration.js', 'status.js', 'layout-connect-gaps.js', 'layout-areas-gaps.js', 'lib/spec.js', 'lib/bars.js', 'band-children.js', 'inventory-boxes.js', 'inventory-lines.js', 'layout-connect.js'], draw: true},
    {name: 'Selected heatmap spec', source: `
      import {renderSpec} from 'svg-diagram/spec/selective';
      import {heatmapPart} from 'svg-diagram/spec/parts/heatmap';
      export const draw = () => renderSpec({version: 1, title: 'Plan', parts: [{type: 'heatmap', rows: ['Review'], cols: ['Done'], values: [[1]]}]}, {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [heatmapPart],
      });
    `, include: 'spec-parts/selective/heatmap.js', budget: {esbuild: 107500, Vite: 133000}, bands: ['heatmap.js'], exclude: [...legacy, 'lib/spec.js', 'spec-parts/r2.js', 'spec-parts/treemap.js', 'charts-treemap.js', 'charts-sankey.js', 'charts-tornado.js', 'dsl-pure.js'], draw: true},
    {name: 'Selected boxplot spec', source: `
      import {renderSpec} from 'svg-diagram/spec/selective';
      import {boxplotPart} from 'svg-diagram/spec/parts/boxplot';
      export const draw = () => renderSpec({version: 1, title: 'Plan', parts: [{type: 'boxplot', groups: [{label: 'Review', values: [1, 2, 3, 4, 5]}]}]}, {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [boxplotPart],
      });
    `, include: 'spec-parts/selective/boxplot.js', budget: {esbuild: 100000, Vite: 127000}, bands: ['catplot.js'], exclude: [...legacy, 'lib/spec.js', 'spec-parts/r6.js', 'spec-parts/control-chart.js', 'charts-dist.js', 'charts-reg.js', 'charts-multi.js', 'dsl-pure.js'], draw: true},
    {name: 'Selected fault tree spec', source: `
      import {renderSpec} from 'svg-diagram/spec/selective';
      import {faultTreePart} from 'svg-diagram/spec/parts/fault-tree';
      export const draw = () => renderSpec({version: 1, title: 'Plan', parts: [{type: 'faultTree', top: {label: 'Review', gate: 'or', children: [{label: 'Power', kind: 'basic'}, {label: 'Network', kind: 'basic'}]}}]}, {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [faultTreePart],
      });
    `, include: 'spec-parts/selective/fault-tree.js', budget: {esbuild: 107000, Vite: 137500}, bands: ['fta.js'], exclude: [...legacy, 'lib/spec.js', 'spec-parts/r4.js', 'spec-parts/matrix.js', 'spec-parts/bowtie.js', 'semnet-causal.js', 'dsl-pure.js'], draw: true},
    {name: 'Selected steps spec', source: `
      import {renderSpec} from 'svg-diagram/spec/selective';
      import {stepsPart} from 'svg-diagram/spec/parts/steps';
      export const draw = () => renderSpec({version: 1, title: 'Plan', parts: [{type: 'steps', items: [{title: 'Review'}, {title: 'Next'}], loopBack: [{from: 2, to: 1, label: 'Retry'}]}]}, {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}), parts: [stepsPart],
      });
    `, include: 'spec-parts/selective/steps.js', budget: {esbuild: 167096, Vite: 213729}, bands: ['box.js', 'connect.js', 'row.js'], exclude: [...legacy, 'lib/spec.js', 'spec-parts/r5.js', 'spec-parts/board.js', 'spec-parts/versus.js', 'dsl-pure.js'], draw: true}, // limits raised (measured Vite 186658, ADR 0088 U5, owner OK 2026-12-01); ADR 0092 U1 (measured 187011, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 146900 -> 148421 (measured 148121); Vite 187311 -> 189281 (measured 188981); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 148421 -> 150707 (measured 150407); Vite 189281 -> 191830 (measured 191530); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 150707 -> 154080 (measured 153780); Vite 191830 -> 196379 (measured 196079); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 154080 -> 154510 (measured 154210); Vite 196379 -> 196941 (measured 196641); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 154510 -> 155030 (measured 154730); Vite 196941 -> 197660 (measured 197360); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 155030 -> 160399 (measured 160099); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 197660 -> 204530 (measured 204230); ADR 0112、要オーナー承認: esbuild 160399 -> 162038 (measured 161738); ADR 0112、要オーナー承認: Vite 204530 -> 206732 (measured 206432); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 162038 -> 163236 (measured 162936); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 206732 -> 208378 (measured 208078); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 208378 -> 208900 (measured 208600); ADR 0118、要オーナー承認: esbuild 163236 -> 163602 (measured 163302); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 163602 -> 164647 (measured 164347); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 208900 -> 210377 (measured 210077); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 208900 -> 209319 (measured 209019); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 164647 -> 165808 (measured 165508); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 210377 -> 212036 (measured 211736); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 210377 -> 210741 (measured 210441); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 164647 -> 164949 (measured 164649); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 210377 -> 210813 (measured 210513); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 164647 -> 164987 (measured 164687); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 210377 -> 210856 (measured 210556); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 212036 -> 212405 (measured 212105); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 165808 -> 166425 (measured 166425); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 212405 -> 212919 (measured 212919); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 166425 -> 167096 (measured 167096); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 212919 -> 213729 (measured 213729)
    {name: 'Selected screen widgets', layout: 'layoutScreenGridWith', source: composedSource([], "screens([{id: 'review', title: 'Review', root: text('Details')}], {cols: 1})",
      "import {createScreenGrid, textRenderer} from 'svg-diagram/wireframe/renderers'; import {text} from 'svg-diagram/wireframe/parts'; const screens = createScreenGrid([textRenderer]);"),
      include: 'screens-definition.js', bands: [], budget: {esbuild: 59862, Vite: 80727}, // (measured 56826/76930, ADR 0088 U4); esbuild 56832 -> 57024 (measured 57003, ADR 0088 U9 + U4/U8 merged); Vite 76992 -> 77248 (measured 77189, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 57024 -> 58841 (measured 58541); Vite 77248 -> 79409 (measured 79109); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 58841 -> 59510 (measured 59210); Vite 79409 -> 80405 (measured 80105); PR #623 と #624（斜めの線の判定）を合わせた分、オーナー承認 2026-12-20: Vite 80405 -> 80727 (measured 80427); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 59510 -> 59815 (measured 59515); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 59510 -> 59853 (measured 59553); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 59510 -> 59862 (measured 59562)
      exclude: [...legacy, 'dsl/state-matrix.js', 'state-matrix-rules.js', 'lib/wireframe.js', 'lib/wireframe-parts.js', 'bands/screens.js', 'bands/wireframe-basic.js', 'layout-wireframes.js'], draw: true},
    {name: 'Selected matrix widgets', layout: 'layoutStateMatrixWith', source: composedSource([], "stateMatrix(['Review'], [{label: 'Page', cells: [text('Ready')]}])",
      "import {createStateMatrix, textRenderer} from 'svg-diagram/wireframe/renderers'; import {text} from 'svg-diagram/wireframe/parts'; const stateMatrix = createStateMatrix([textRenderer]);"),
      include: 'state-matrix-rules.js', bands: [], budget: {esbuild: 61469, Vite: 82522}, // (measured 58435/78723, ADR 0088 U4); esbuild 58496 -> 58624 (measured 58612, ADR 0088 U9 + U4/U8 merged); Vite 78784 -> 79040 (measured 78982, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 58624 -> 60448 (measured 60148); Vite 79040 -> 81201 (measured 80901); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 60448 -> 61117 (measured 60817); Vite 81201 -> 82191 (measured 81891); PR #623 と #624（斜めの線の判定）を合わせた分、オーナー承認 2026-12-20: Vite 82191 -> 82522 (measured 82222); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 61117 -> 61422 (measured 61122); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 61117 -> 61460 (measured 61160); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 61117 -> 61469 (measured 61169)
      exclude: [...legacy, 'dsl/wireframe.js', 'lib/wireframe.js', 'lib/wireframe-parts.js', 'bands/screens.js', 'layout-wireframes.js'], draw: true},
    {name: 'Selected wireframe dialog', source: composedSource([], "wireframe(text('Overview'), {overlays: [dialog('Review', {buttons: [btn('Send')]})]})",
      "import {createWireframe, textRenderer, btnRenderer, dialogRenderer} from 'svg-diagram/wireframe/renderers'; import {text, btn, dialog} from 'svg-diagram/wireframe/parts'; const wireframe = createWireframe([textRenderer, btnRenderer], {dialog: dialogRenderer});"),
      include: 'wireframe-renderers.js', bands: ['wireframe-basic.js'], budget: {esbuild: 77000, Vite: 104000},
      exclude: [...legacy, 'lib/wireframe.js', 'lib/wireframe-parts.js', 'bands/screens.js'], draw: true},
    {name: 'Selected wireframe toast', source: composedSource([], "wireframe(text('Overview'), {overlays: [toast('Review')]})",
      "import {createWireframe, textRenderer, toastRenderer} from 'svg-diagram/wireframe/renderers'; import {text, toast} from 'svg-diagram/wireframe/parts'; const wireframe = createWireframe([textRenderer], {toast: toastRenderer});"),
      include: 'wireframe-renderers.js', bands: ['wireframe-basic.js'], budget: {esbuild: 76000, Vite: 102500},
      exclude: [...legacy, 'lib/wireframe.js', 'lib/wireframe-parts.js', 'bands/screens.js'], draw: true},
    {name: 'Selected wireframe states', source: composedSource([], "wireframe(region('Review', {state: 'stale'}))",
      "import {createWireframe, regionRenderer, widgetStates} from 'svg-diagram/wireframe/renderers'; import {region} from 'svg-diagram/wireframe/parts'; const wireframe = createWireframe([regionRenderer], {states: widgetStates});"),
      include: 'wireframe-parts.js', bands: ['wireframe-basic.js'], budget: {esbuild: 79000, Vite: 106500},
      exclude: [...legacy, 'lib/wireframe.js', 'wireframe-insight.js', 'bands/screens.js'], draw: true},
    {name: 'Selected robot markers', source: composedSource([], "wireframe(map({markers: [{id: 'A', x: 0.5, y: 0.5, heading: 90, fov: 60, label: 'Review'}]}))",
      "import {createWireframe, mapRenderer, robotMarkers} from 'svg-diagram/wireframe/renderers'; import {map} from 'svg-diagram/wireframe/parts'; const wireframe = createWireframe([mapRenderer], {robotMarkers});"),
      include: 'wireframe-parts.js', bands: ['wireframe-basic.js'], budget: {esbuild: 79000, Vite: 106500},
      exclude: [...legacy, 'lib/wireframe.js', 'wireframe-insight.js', 'bands/screens.js'], draw: true},
    {name: 'Selected monitoring widget', source: composedSource([], "wireframe(col([text('Review'), battery(0.15)]))",
      "import {createWireframe, colRenderer, textRenderer, batteryRenderer} from 'svg-diagram/wireframe/renderers'; import {col, text, battery} from 'svg-diagram/wireframe/parts'; const wireframe = createWireframe([colRenderer, textRenderer, batteryRenderer]);"),
      include: 'wireframe-parts.js', bands: ['wireframe-basic.js'], budget: {esbuild: 76500, Vite: 103500},
      exclude: [...legacy, 'lib/wireframe.js', 'wireframe-insight.js', 'bands/screens.js'], draw: true},
    {name: 'Selected wireframe widgets', source: composedSource([], "wireframe(col([text('Review'), btn('Next')]))",
      "import {createWireframe, colRenderer, textRenderer, btnRenderer} from 'svg-diagram/wireframe/renderers'; import {col, text, btn} from 'svg-diagram/wireframe/parts'; const wireframe = createWireframe([colRenderer, textRenderer, btnRenderer]);"),
      include: 'wireframe-renderers.js', bands: ['wireframe-basic.js'], budget: {esbuild: 76500, Vite: 103000},
      exclude: [...legacy, 'lib/wireframe.js', 'lib/wireframe-parts.js', 'bands/screens.js'], draw: true},
    {name: 'Basic wireframe', source: composedSource([], "wireframe(col([text('Review'), btn('Next', {n: 2})]))",
      "import {wireframe} from 'svg-diagram/bands/wireframe/basic'; import {col, text, btn} from 'svg-diagram/wireframe/parts';"),
      include: 'bands/wireframe-basic.js', bands: ['wireframe-basic.js'], budget: {esbuild: 86000, Vite: 116500},
      exclude: [...legacy, 'lib/wireframe.js', 'lib/wireframe-parts.js', 'bands/wireframe.js', 'bands/screens.js'], draw: true},
    {name: 'Wireframe button builder', source: "export {btn} from 'svg-diagram/wireframe/parts';",
      include: 'wireframe-builders.js', exclude: [...legacy, 'wireframe-insight.js', 'wireframe.js', 'wireframe-parts.js', 'lib/core.js', 'emit-spotlight.js'],
      budget: {esbuild: 500, Vite: 500}},
    browserMeasureCase,
    {name: 'Spotlight', source: `
      import {renderBands} from 'svg-diagram/core';
      import {box} from 'svg-diagram/bands/box';
      import {spotlighter} from 'svg-diagram/spotlight';
      export const draw = () => renderBands([box({id: 'review', title: 'Review'}), box({id: 'next', title: 'Next'})],
        {spotlight: 'review', spotlighter, measure: ${measure}});
    `, include: 'spotlight-core.js', bands: ['box.js'], exclude: [...fullRenderer, ...otherSpotlightBands, 'spotlight-legend.js', 'slide-fill.js'],
      budget: {esbuild: 82094, Vite: 104542}, draw: true}, // (measured 78983/100612, ADR 0088 U4); esbuild 79040 -> 79168 (measured 79154, ADR 0088 U9 + U4/U8 merged); Vite 100672 -> 100928 (measured 100871, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 79168 -> 80965 (measured 80665); Vite 100928 -> 103070 (measured 102770); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 103070 -> 103383 (measured 103083); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 80965 -> 81729 (measured 81429); Vite 103383 -> 104218 (measured 103918); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 104218 -> 104542 (measured 104242); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 81729 -> 82047 (measured 81747); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 81729 -> 82094 (measured 81794)
    {name: 'Slide fill', source: `
      import {renderBands} from 'svg-diagram/core';
      import {box} from 'svg-diagram/bands/box';
      import {slideFitter} from 'svg-diagram/slide-fill';
      export const draw = () => renderBands([box({title: 'Review'})],
        {slide: {maxHeight: 200, contentWidth: 640}, fill: true, fitter: slideFitter, measure: ${measure}});
    `, include: 'slide-fill.js', bands: ['box.js'], exclude: [...fullRenderer, 'spotlight-core.js', 'emit-spotlight.js', 'slide-budget.js', 'slide-budget-live.js'],
      budget: {esbuild: 81387, Vite: 103508}, draw: true}, // (measured 78227/99569, ADR 0088 U4); esbuild 78272 -> 78464 (measured 78405, ADR 0088 U9 + U4/U8 merged); Vite 99584 -> 99840 (measured 99828, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 78464 -> 80209 (measured 79909); Vite 99840 -> 102030 (measured 101730); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 102030 -> 102343 (measured 102043); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 80209 -> 80973 (measured 80673); Vite 102343 -> 103175 (measured 102875); ADR 0118、要オーナー承認: Vite 103175 -> 103501 (measured 103201); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 80973 -> 81340 (measured 81040); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 80973 -> 81387 (measured 81087); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 103501 -> 103508 (measured 103508)
    {name: 'Palette', source: `
      import {renderBands} from 'svg-diagram/core';
      import {box} from 'svg-diagram/bands/box';
      import {paletteMaker} from 'svg-diagram/palette';
      export const draw = () => renderBands([box({title: 'Review', tone: 'accent'})],
        {palette: {main: '#0f766e'}, paletteMaker, measure: ${measure}});
    `, include: 'brand-palette.js', bands: ['box.js'], exclude: legacy,
      budget: {esbuild: 83673, Vite: 106033}, draw: true}, // (measured 82242/104261, ADR 0091 A1); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 104561 -> 104874 (measured 104574); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 82542 -> 83306 (measured 83006); Vite 104874 -> 105712 (measured 105412); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 105712 -> 106033 (measured 105733); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 83306 -> 83626 (measured 83326); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 83306 -> 83673 (measured 83373)
    {name: 'Core', source: "export {renderBands} from 'svg-diagram/core';", include: 'core.js',
      exclude: [...legacy, 'brand-palette.js', ...otherSpotlightBands, 'emit-connect.js', 'verify-connect-geometry.js', 'layout-box-like.js', 'layout-cause-fit.js', 'layout-caption-lines.js', 'layout-decoration.js', 'status.js', 'layout-connect-gaps.js', 'layout-areas-gaps.js', 'document-findings.js', 'term-rules.js', 'toc-rules.js', 'verify-bars.js', 'axis-comparison.js', 'axis-selected.js', 'verify-image.js', 'verify-box-like.js', 'verify-shrink.js', 'verify-density.js', 'verify-cause-spacing.js', 'verify-edge-bends.js', 'verify-connect-label.js', 'verify-connect-crossings.js', 'verify-connection-graph.js', 'verify-layout-fit.js', 'verify-wireframe-callouts.js', 'verify-caption.js', 'verify-grid.js', 'table-number-rules.js', 'verify-flowchart.js', 'verify-concentric.js', 'box.js', 'gantt.js', 'emit-boxes.js', 'emit-gantt.js', 'layout-metrics.js'], budget: {esbuild: 40898, Vite: 54552}}, // (measured 38270/51134, ADR 0088 U4); esbuild 38272 -> 38464 (measured 38445, ADR 0088 U9 + U4/U8 merged); Vite 51136 -> 51456 (measured 51395, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 38464 -> 40249 (measured 39949); Vite 51456 -> 53587 (measured 53287); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 40249 -> 40898 (measured 40598); Vite 53587 -> 54545 (measured 54245); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 54545 -> 54552 (measured 54552)
    {name: 'Document findings', source: `
      import {renderBands} from 'svg-diagram/core';
      import {box} from 'svg-diagram/bands/box';
      import {documentAcceptHint, documentFindings} from 'svg-diagram/verify/document';
      export const draw = () => renderBands([box({title: 'Review', body: '確認 ✅'})], {
        measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size}),
        width: 720, maxWidth: 500, diagramFindings: documentFindings, diagramAcceptHint: documentAcceptHint,
      });
    `, include: 'document-findings.js', bands: ['box.js'], exclude: [...legacy, 'term-rules.js', 'layout-connect.js'],
      budget: {esbuild: 89000, Vite: 113000}, draw: true},
    {name: 'Box', source: bandSource('box'), include: 'bands/box.js',
      exclude: [...legacy, 'brand-palette.js', ...otherSpotlightBands, 'document-findings.js', 'legend-notation.js', 'verify-gray-tones.js', 'emit-boxes.js', 'emit-grid.js', 'emit-row.js', 'dsl/node.js', 'dsl/stat.js', 'emit-connect.js', 'reveal-warnings.js', 'reveal-handlers.js', 'reveal-row.js', 'verify-connect-geometry.js', 'verify-connect-label.js', 'verify-connect-crossings.js', 'verify-connection-graph.js', 'verify-layout-fit.js', 'verify-wireframe-callouts.js', 'gantt.js', 'emit-gantt.js', 'timeline.js', 'people.js', 'emit-fta.js'], budget: {esbuild: 80081, Vite: 101861}, draw: true}, // (measured 76707/97579, ADR 0088 U2); (measured 76970/97934, ADR 0088 U4); esbuild 76992 -> 77184 (measured 77148, ADR 0088 U9 + U4/U8 merged); Vite 97984 -> 98240 (measured 98193, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 77184 -> 78952 (measured 78652); Vite 98240 -> 100389 (measured 100089); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 100389 -> 100702 (measured 100402); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 78952 -> 79716 (measured 79416); Vite 100702 -> 101537 (measured 101237); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 101537 -> 101861 (measured 101561); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 79716 -> 80034 (measured 79734); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 79716 -> 80081 (measured 79781)
    {name: 'Node and stat', source: composedSource([], "node({icon: 'check', label: 'Review'}), stat(12, 'Count', {source: 'Report'})",
      "import {icon, node, stat} from 'svg-diagram/bands/box'; icon.use({version: 1, icons: {check: {d: 'M2 2h20v20H2z', vb: [0, 0, 24], from: 'file:check.svg', license: 'local'}}});"),
      include: 'dsl/stat.js', budget: {esbuild: 82847, Vite: 107670}, bands: ['box.js'], // (measured 79676/103509, ADR 0088 U4); esbuild 79680 -> 79872 (measured 79854, ADR 0088 U9 + U4/U8 merged); Vite 103552 -> 103808 (measured 103768, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 79872 -> 81658 (measured 81358); Vite 103808 -> 105964 (measured 105664); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 105964 -> 106439 (measured 106139); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 81658 -> 82422 (measured 82122); Vite 106439 -> 107313 (measured 107013); ADR 0118、要オーナー承認: Vite 107313 -> 107663 (measured 107363); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: esbuild 82422 -> 82724 (measured 82424); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 82422 -> 82800 (measured 82500); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 82422 -> 82847 (measured 82547); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 107663 -> 107670 (measured 107670)
      exclude: [...legacy, 'layout-row.js', 'layout-grid.js', 'layout-connect.js', 'layout-areas.js'], draw: true},
    {name: 'Gantt', source: bandSource('gantt'), include: 'bands/gantt.js',
      exclude: [...legacy, 'emit-connect.js', 'verify-connect-geometry.js', 'layout-box-like.js', 'layout-cause-fit.js', 'box.js', 'emit-boxes.js', 'layout-connect.js', 'timeline.js', 'emit-timeline.js', 'emit-figures.js', 'charts.js'], budget: {esbuild: 60243, Vite: 79912}, draw: true}, // (measured 52584/69896, ADR 0088 U4); esbuild 52608 -> 52800 (measured 52762, ADR 0088 U9 + U4/U8 merged); Vite 69952 -> 70208 (measured 70166, ADR 0088 U9 + U4/U8 merged) // esbuild 52800 -> 57856 (measured 57805), Vite 70208 -> 76800 (measured 76718): plan and actual rows, ADR 0090 (owner-approved 2026-12-01); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 57856 -> 59611 (measured 59311); Vite 76800 -> 78938 (measured 78638); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 59611 -> 60243 (measured 59943); Vite 78938 -> 79905 (measured 79605); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 79905 -> 79912 (measured 79912)
    {name: 'Row', source: composedSource(['box', 'row'], "row([box({title: 'Review'}), box({title: 'Next'})], {arrows: 'between'})"),
      include: 'bands/row.js', budget: {esbuild: 94838, Vite: 121717}, bands: ['box.js', 'row.js'], exclude: [...legacy, 'dsl/row.js', 'dsl/group.js', 'dsl/container-children.js', 'loop-back.js', 'loop-back-connectors.js', 'dsl/containers.js', 'dsl/areas.js', 'dsl/grid.js', 'emit-boxes.js', 'emit-grid.js', 'steps.js', 'emit-connect.js', 'verify-connect-geometry.js', 'layout-cause-fit.js', 'layout-caption-lines.js', 'layout-decoration.js', 'status.js', 'layout-connect-gaps.js', 'layout-areas-gaps.js', 'layout-grid.js', 'layout-connect.js', 'layout-group.js', 'layout-group-row.js', 'layout-areas.js', 'gantt.js'], draw: true}, // (measured 87508/111545, ADR 0088 U4); esbuild 87552 -> 87744 (measured 87685, ADR 0088 U9 + U4/U8 merged); Vite 111552 -> 111808 (measured 111805, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 87744 -> 89489 (measured 89189); Vite 111808 -> 114013 (measured 113713); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 114013 -> 114326 (measured 114026); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 89489 -> 90253 (measured 89953); Vite 114326 -> 115155 (measured 114855); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 90253 -> 92574 (measured 92274); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 115155 -> 118410 (measured 118110); ADR 0112、要オーナー承認: esbuild 92574 -> 93609 (measured 93309); ADR 0112、要オーナー承認: Vite 118410 -> 119923 (measured 119623); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 93609 -> 94527 (measured 94227); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 119923 -> 121273 (measured 120973); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 121273 -> 121663 (measured 121363); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 121273 -> 121706 (measured 121406); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 121273 -> 121717 (measured 121417); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 94527 -> 94838 (measured 94538)
    {name: 'Steps', source: composedSource([], "steps([{title: 'Review'}, {title: 'Approve'}], {numbered: true, focus: 2})",
      "import {steps} from 'svg-diagram/bands/row';"),
      include: 'steps.js', budget: {esbuild: 102150, Vite: 130740}, bands: ['box.js', 'row.js'], // (measured 90468/115097, ADR 0088 U4); esbuild 90496 -> 90688 (measured 90647, ADR 0088 U9 + U4/U8 merged); Vite 115136 -> 115392 (measured 115357, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 90688 -> 92451 (measured 92151); Vite 115392 -> 117559 (measured 117259); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 117559 -> 117889 (measured 117589); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 92451 -> 94315 (measured 94015); Vite 117889 -> 120025 (measured 119725); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: Vite 120025 -> 120401 (measured 120101); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 94315 -> 95072 (measured 94772); Vite 120401 -> 121211 (measured 120911); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 95072 -> 99521 (measured 99221); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 121211 -> 127006 (measured 126706); ADR 0112、要オーナー承認: esbuild 99521 -> 100921 (measured 100621); ADR 0112、要オーナー承認: Vite 127006 -> 128958 (measured 128658); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 100921 -> 101837 (measured 101537); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 128958 -> 130299 (measured 129999); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 130299 -> 130686 (measured 130386); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 130299 -> 130729 (measured 130429); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 130299 -> 130740 (measured 130440); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 101837 -> 102150 (measured 101850)
      exclude: [...legacy, 'dsl/row.js', 'dsl/group.js', 'dsl/container-children.js', 'loop-back.js', 'loop-back-connectors.js', 'layout-connect.js', 'bands/connect.js', 'layout-grid.js', 'layout-group-row.js', 'layout-areas.js'], draw: true},
    {name: 'Grid', source: composedSource(['box', 'grid'], "grid([box({title: 'Review'}), box({title: 'Next'})], {cols: 2})"),
      include: 'bands/grid.js', budget: {esbuild: 86374, Vite: 110244}, bands: ['box.js', 'grid.js'], exclude: [...legacy, 'dsl/containers.js', 'dsl/row.js', 'dsl/areas.js', 'dsl/group.js', 'dsl/container-children.js', 'emit-boxes.js', 'emit-row.js', 'emit-connect.js', 'verify-connect-geometry.js', 'layout-cause-fit.js', 'layout-caption-lines.js', 'layout-decoration.js', 'status.js', 'layout-connect-gaps.js', 'layout-areas-gaps.js', 'layout-row.js', 'layout-connect.js', 'gantt.js'], draw: true}, // (measured 105964 Vite, ADR 0088 U2); (measured 83265/106319, ADR 0088 U4); esbuild 83328 -> 83456 (measured 83444, ADR 0088 U9 + U4/U8 merged); Vite 106368 -> 106624 (measured 106579, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 83456 -> 85245 (measured 84945); Vite 106624 -> 108778 (measured 108478); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 108778 -> 109091 (measured 108791); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 85245 -> 86009 (measured 85709); Vite 109091 -> 109926 (measured 109626); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 109926 -> 110244 (measured 109944); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 86009 -> 86327 (measured 86027); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 86009 -> 86365 (measured 86065); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 86009 -> 86374 (measured 86074)
    {name: 'Connect', source: composedSource(['box', 'connect'], "connect('a:bottom', 'b:top'), connect('b:bottom', 'c:top'), connect('d:bottom', 'e:top'), box({id: 'a', title: 'Review'}), ...['b', 'c', 'd', 'e', 'f'].map(id => box({id, title: id}))"),
      include: 'layout-connect-gaps.js', budget: {esbuild: 127679, Vite: 164693}, bands: ['box.js', 'connect.js'], exclude: [...legacy, 'dsl/bracket.js', 'dsl/callout.js', 'dsl/branch.js', 'loop-back.js', 'loop-back-options.js', 'loop-back-source.js', 'layout-areas-gaps.js', 'layout-row.js', 'layout-grid.js', 'gantt.js'], draw: true}, // (measured 118468/151420, ADR 0088 U4); esbuild 118528 -> 118656 (measured 118647, ADR 0088 U9 + U4/U8 merged); Vite 151424 -> 151680 (measured 151677, ADR 0088 U9 + U4/U8 merged); esbuild 118656 -> 119296 (measured 119163, ADR 0089 U1); Vite 151680 -> 152576 (measured 152426, ADR 0089 U1); Connect esbuild 119296 -> 119808 (measured 119354, main 119163), Vite 152576 -> 153088 (measured 152674, main 152426), ADR 0089 U2 review round 1, owner OK 2026-11-30 ; limits raised to (measured 121608/155925, ADR 0088 U5, owner OK 2026-12-01); ADR 0092 U1 (measured 156274, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 121856 -> 123544 (measured 123244); Vite 156574 -> 158538 (measured 158238); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 158538 -> 158852 (measured 158552); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 123544 -> 124323 (measured 124023); Vite 158852 -> 159691 (measured 159391); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 124323 -> 125381 (measured 125081); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 159691 -> 161182 (measured 160882); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 125381 -> 126518 (measured 126218); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 161182 -> 162665 (measured 162365); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 161182 -> 161607 (measured 161307); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 126518 -> 127679 (measured 127379); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 162665 -> 164324 (measured 164024); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 162665 -> 163029 (measured 162729); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 126518 -> 126820 (measured 126520); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 162665 -> 163101 (measured 162801); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 126518 -> 126858 (measured 126558); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 162665 -> 163144 (measured 162844); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 164324 -> 164693 (measured 164393)
    ...([
      ['bracket', "bracket('a:left', 'b:right', {label: '範囲'})", {esbuild: 128018, Vite: 165081}], // ADR 0091 A1、オーナー承認 2026-12-10: esbuild 122368 -> 123883 (measured 123583); Vite 156672 -> 158926 (measured 158626); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 158926 -> 159240 (measured 158940); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 123883 -> 124662 (measured 124362); Vite 159240 -> 160079 (measured 159779); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 124662 -> 125720 (measured 125420); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 160079 -> 161570 (measured 161270); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 125720 -> 126857 (measured 126557); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 161570 -> 163053 (measured 162753); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 161570 -> 161995 (measured 161695); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 126857 -> 128018 (measured 127718); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 163053 -> 164712 (measured 164412); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 163053 -> 163417 (measured 163117); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 126857 -> 127159 (measured 126859); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 163053 -> 163489 (measured 163189); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 126857 -> 127197 (measured 126897); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 163053 -> 163532 (measured 163232); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 164712 -> 165081 (measured 164781)
      ['callout', "callout('a', {text: '注意', side: 'above'})", {esbuild: 128431, Vite: 165290}], // ADR 0092 U1 (measured 122408/156871, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 122708 -> 124296 (measured 123996); Vite 157171 -> 159135 (measured 158835); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 159135 -> 159449 (measured 159149); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 124296 -> 125075 (measured 124775); Vite 159449 -> 160288 (measured 159988); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 125075 -> 126133 (measured 125833); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 160288 -> 161779 (measured 161479); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 126133 -> 127270 (measured 126970); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 161779 -> 163262 (measured 162962); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 161779 -> 162204 (measured 161904); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 127270 -> 128431 (measured 128131); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 163262 -> 164921 (measured 164621); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 163262 -> 163626 (measured 163326); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 127270 -> 127572 (measured 127272); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 163262 -> 163698 (measured 163398); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 127270 -> 127610 (measured 127310); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 163262 -> 163741 (measured 163441); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 164921 -> 165290 (measured 164990)
      ['branch', "...branch('a:bottom', [{to: 'b:top', label: '次へ'}])", {esbuild: 128359, Vite: 165197}], // ADR 0092 U1 (measured Vite 156778, owner approved 2026-12-10); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 122368 -> 124224 (measured 123924); Vite 157078 -> 159042 (measured 158742); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 159042 -> 159356 (measured 159056); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 124224 -> 125003 (measured 124703); Vite 159356 -> 160195 (measured 159895); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 125003 -> 126061 (measured 125761); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 160195 -> 161686 (measured 161386); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 126061 -> 127198 (measured 126898); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 161686 -> 163169 (measured 162869); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 161686 -> 162111 (measured 161811); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 127198 -> 128359 (measured 128059); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 163169 -> 164828 (measured 164528); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 163169 -> 163533 (measured 163233); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 127198 -> 127500 (measured 127200); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 163169 -> 163605 (measured 163305); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 127198 -> 127538 (measured 127238); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 163169 -> 163648 (measured 163348); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 164828 -> 165197 (measured 164897)
    ] as const).map(([name, sample, budget]) => ({
      name, source: composedSource(name === 'bracket' ? ['box'] : ['box', 'spacer'], `${name === 'callout' ? 'spacer(64), ' : ''}box({id: 'a', title: 'Review'}), ${name === 'branch' ? 'spacer(64), ' : ''}box({id: 'b', title: 'Done'}), ${sample}`,
        `import {${name}} from 'svg-diagram/bands/connect';`),
      include: `dsl/${name}.js`, budget, // 145800 -> 146944 Vite (measured 146698 / 146907 / 146814 for bracket / callout / branch): longer check messages in verify-connect-geometry (ADR 0088 U1; round 3 adds x-separation and the loop-under fallback); U1+U2 merged (measured 147003/147212/147119, ADR 0088 U2); (measured esbuild 118807/119220/119148, Vite 151808/152017/151924, ADR 0088 U4); esbuild 119232 -> 119424, Vite 152064 -> 152320 (measured esbuild 119327/119399 branch/callout, Vite 152065/152274/152181 bracket/callout/branch, ADR 0088 U9 + U4/U8 merged); esbuild 119424 -> 120320 (measured 119502/119915/119843, ADR 0089 U1); Vite 152320 -> 153088 (measured 152814/153023/152930, ADR 0089 U1); callout Vite 153088 -> 153600 (measured 153114, ADR 0089 U2, owner OK 2026-11-30) ; limits raised to (measured esbuild max 122360, Vite max 156522 over bracket/callout/branch, ADR 0088 U5, owner OK 2026-12-01)
      bands: name === 'bracket' ? ['box.js', 'connect.js'] : ['box.js', 'connect.js', 'spacer.js'],
      exclude: [...legacy, 'dsl/connect.js', ...['bracket', 'callout', 'branch'].filter(other => other !== name).map(other => `dsl/${other}.js`)],
      draw: true,
    })),
    {name: 'Row loop-back', source: `
      import {renderBands} from 'svg-diagram/core';
      import {box} from 'svg-diagram/bands/box';
      import {row} from 'svg-diagram/bands/row';
      import {connectDefinition} from 'svg-diagram/bands/connect';
      export const draw = () => renderBands([
        row([box({title: 'Review'}), box({title: 'Next'})], {loopBack: {from: 2, to: 1, label: 'Retry'}})
      ], {connectors: connectDefinition, measure: ({text, size}) => ({w: [...text].length * size * 0.6, h: size})});
    `, include: 'bands/row.js', budget: {esbuild: 138927, Vite: 179436}, bands: ['box.js', 'connect.js', 'row.js'], exclude: [...legacy, 'dsl/row.js', 'dsl/group.js', 'dsl/container-children.js', 'loop-back.js', 'layout-grid.js', 'gantt.js'], draw: true}, // limits raised (measured 129360/165522, ADR 0088 U5, owner OK 2026-12-01); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 129536 -> 131298 (measured 130998); Vite 165888 -> 168141 (measured 167841); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 168141 -> 168455 (measured 168155); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 131298 -> 132077 (measured 131777); Vite 168455 -> 169294 (measured 168994); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 132077 -> 134398 (measured 134098); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 169294 -> 172543 (measured 172243); ADR 0112、要オーナー承認: esbuild 134398 -> 135437 (measured 135137); ADR 0112、要オーナー承認: Vite 172543 -> 174062 (measured 173762); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 135437 -> 136353 (measured 136053); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 174062 -> 175406 (measured 175106); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 175406 -> 175931 (measured 175631); ADR 0118、要オーナー承認: esbuild 136353 -> 136721 (measured 136421); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 136721 -> 137766 (measured 137466); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 175931 -> 177408 (measured 177108); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 175931 -> 176347 (measured 176047); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 137766 -> 138927 (measured 138627); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 177408 -> 179067 (measured 178767); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 177408 -> 177772 (measured 177472); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 137766 -> 138068 (measured 137768); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 177408 -> 177844 (measured 177544); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 137766 -> 138106 (measured 137806); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 177408 -> 177887 (measured 177587); 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 179067 -> 179436 (measured 179136)
    {name: 'Image', source: composedSource(['image'], "image('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', {alt: 'Picture', width: 240, labels: [{text: 'Review', at: [0.3, 0.5]}]})"),
      include: 'bands/image.js', budget: {esbuild: 79622, Vite: 105845}, // 画面写真の注記（PR #583）、オーナー承認 2026-12-11: esbuild 68000 -> 79132 (measured 78832); Vite 91000 -> 104720 (measured 104420); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 79132 -> 79622 (measured 79322); Vite 104720 -> 105510 (measured 105210); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 105510 -> 105821 (measured 105521); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 105510 -> 105834 (measured 105534); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 105510 -> 105845 (measured 105545)
      exclude: [...legacy, 'verify-bars.js', 'dsl/io.js', 'image-file.js', 'charts.js', 'layout-connect.js'], draw: true},
    {name: 'Spacer', source: composedSource(['spacer'], 'spacer(24)'),
      include: 'bands/spacer.js', budget: {esbuild: 41405, Vite: 54862}, bands: ['spacer.js'], // (measured 38777/51444, ADR 0088 U4); esbuild 38784 -> 38976 (measured 38952, ADR 0088 U9 + U4/U8 merged); Vite 51456 -> 51712 (measured 51705, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 38976 -> 40756 (measured 40456); Vite 51712 -> 53897 (measured 53597); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 40756 -> 41405 (measured 41105); Vite 53897 -> 54855 (measured 54555); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 54855 -> 54862 (measured 54862)
      exclude: [...legacy, 'dsl/containers.js', 'dsl/row.js', 'dsl/grid.js', 'dsl/areas.js', 'bands/caption.js', 'bands/box.js', 'layout-box-like.js', 'emit-boxes.js', 'layout-connect.js'], draw: true},
    {name: 'Caption and spacer', source: composedSource(['caption', 'spacer'], "caption('Review', {mono: true}), spacer(24), caption('Next')"),
      include: 'bands/caption.js', budget: {esbuild: 62000, Vite: 82000}, bands: ['caption.js', 'spacer.js'], exclude: [...legacy, 'emit-boxes.js', 'emit-grid.js', 'emit-row.js', 'layout-row.js', 'layout-grid.js', 'layout-connect.js', 'gantt.js'], draw: true},
    {name: 'Group', source: composedSource(['box', 'group'], "group(box({title: 'Review'}), {title: 'Plan'})"),
      include: 'bands/group.js', budget: {esbuild: 91869, Vite: 115989}, bands: ['box.js', 'caption.js', 'group.js'], exclude: [...legacy, 'emit-boxes.js', 'emit-grid.js', 'emit-row.js', 'layout-row.js', 'layout-grid.js', 'layout-connect.js', 'gantt.js'], draw: true}, // (measured 86265/108902, ADR 0088 U4); esbuild 86272 -> 88960 (measured 88933, ADR 0088 U9 + U4/U8 merged); Vite 108928 -> 112192 (measured 112137, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 88960 -> 90755 (measured 90455); Vite 112192 -> 114367 (measured 114067); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 114367 -> 114680 (measured 114380); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 90755 -> 91520 (measured 91220); Vite 114680 -> 115515 (measured 115215); ADR 0118、要オーナー承認: esbuild 91520 -> 91869 (measured 91569); ADR 0118、要オーナー承認: Vite 115515 -> 115982 (measured 115682); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 115982 -> 115989 (measured 115989)
    {name: 'Group row', source: composedSource(['box', 'group', 'groupRow'], "groupRow([group(box({title: 'Review'})), box({title: 'Next'})])"),
      include: 'bands/group-row.js', budget: {esbuild: 103954, Vite: 132617}, bands: ['box.js', 'caption.js', 'group-row.js', 'group.js'], exclude: [...legacy, 'dsl/row.js', 'dsl/box-row.js', 'loop-back-options.js', 'loop-back-connectors.js', 'layout-grid.js', 'layout-connect.js', 'gantt.js'], draw: true}, // (measured 96975/123578, ADR 0088 U4); esbuild 97024 -> 99648 (measured 99644, ADR 0088 U9 + U4/U8 merged); Vite 123584 -> 126848 (measured 126819, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 99648 -> 101464 (measured 101164); Vite 126848 -> 129048 (measured 128748); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 129048 -> 129361 (measured 129061); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 101464 -> 102227 (measured 101927); Vite 129361 -> 130198 (measured 129898); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 102227 -> 103609 (measured 103309); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 130198 -> 132107 (measured 131807); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 132107 -> 132418 (measured 132118); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 132107 -> 132563 (measured 132263); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 103609 -> 103934 (measured 103634); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 103609 -> 103945 (measured 103645); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 132107 -> 132606 (measured 132306); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 103609 -> 103954 (measured 103654); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 132107 -> 132617 (measured 132317)
    {name: 'Areas', source: composedSource(['areas', 'box'], "areas(['wide wide', 'left right'], {wide: box({title: 'Review'}), left: box({title: 'Left'}), right: box({title: 'Right'})})"),
      include: 'layout-areas-gaps.js', budget: {esbuild: 109122, Vite: 139015}, bands: ['areas.js', 'box.js', 'caption.js', 'group.js'], exclude: [...legacy, 'dsl/containers.js', 'dsl/row.js', 'dsl/grid.js', 'layout-connect-gaps.js', 'layout-group-row.js', 'layout-grid.js', 'layout-connect.js', 'gantt.js'], draw: true}, // (measured 101578/129385, ADR 0088 U4); esbuild 101632 -> 104256 (measured 104241, ADR 0088 U9 + U4/U8 merged); Vite 129408 -> 132672 (measured 132627, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 104256 -> 106073 (measured 105773); Vite 132672 -> 134852 (measured 134552); 同梱アイコンのレビュー修正（ADR 0096 D2）、オーナー承認 2026-12-11: Vite 134852 -> 135164 (measured 134864); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 106073 -> 106840 (measured 106540); Vite 135164 -> 136003 (measured 135703); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 106840 -> 108222 (measured 107922); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 136003 -> 137912 (measured 137612); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 108222 -> 109122 (measured 108822); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 137912 -> 139006 (measured 138706); 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20: Vite 137912 -> 138280 (measured 137980); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 137912 -> 138371 (measured 138071); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 108222 -> 108548 (measured 108248); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 108222 -> 108559 (measured 108259); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 137912 -> 138414 (measured 138114); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 139006 -> 139015 (measured 139015)
    {name: 'Banner', source: composedSource(['banner'], "banner({headline: 'Review', stamp: 'Draft'})"),
      include: 'emit-banner.js', budget: {esbuild: 58073, Vite: 77700}, bands: ['banner.js'], // (measured 55495/73992, ADR 0088 U4); esbuild 55552 -> 55680 (measured 55671, ADR 0088 U9 + U4/U8 merged); Vite 74048 -> 74304 (measured 74252, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 55680 -> 57477 (measured 57177); Vite 74304 -> 76448 (measured 76148); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 57477 -> 58073 (measured 57773); Vite 76448 -> 77363 (measured 77063); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 77363 -> 77676 (measured 77376); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 77363 -> 77689 (measured 77389); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 77363 -> 77700 (measured 77400)
      exclude: [...legacy, 'emit-box.js', 'emit-boxes.js', 'emit-caption.js', 'emit-raw.js', 'layout-connect.js'], draw: true},
    {name: 'Raw', source: composedSource(['raw'], `raw({h: 40, draw: ({x, y, color}) =>
      '<text x="' + x + '" y="' + (y + 20) + '" fill="' + color('accent') + '">Review</text>'})`),
      include: 'dsl/raw.js', budget: {esbuild: 41949, Vite: 55919}, bands: ['raw.js'], // (measured 39321/52501, ADR 0088 U4); esbuild 39360 -> 39552 (measured 39496, ADR 0088 U9 + U4/U8 merged); Vite 52544 -> 52800 (measured 52762, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 39552 -> 41300 (measured 41000); Vite 52800 -> 54954 (measured 54654); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 41300 -> 41949 (measured 41649); Vite 54954 -> 55912 (measured 55612); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 55912 -> 55919 (measured 55919)
      exclude: [...legacy, 'dsl/text-bands.js', 'dsl/banner.js', 'emit-boxes.js', 'emit-banner.js', 'emit-box.js', 'layout-box-like.js'], draw: true},
    {name: 'Banner and raw', source: composedSource(['banner', 'raw'], `banner({headline: 'Review'}), raw({h: 32, draw: ({x, y}) => '<rect x="' + x + '" y="' + y + '" width="24" height="24"/>'})`),
      include: 'bands/banner.js', budget: {esbuild: 63500, Vite: 85500}, bands: ['banner.js', 'raw.js'], exclude: [...legacy, 'emit-boxes.js', 'emit-status.js', 'layout-areas.js', 'layout-group.js', 'layout-connect.js', 'gantt.js'], draw: true},
    {name: 'Curve', source: composedSource(['curve'], "curve([{y: 0.3, dropLine: true}, {y: 0.8}], {xLabel: 'Review'})"),
      include: 'bands/curve.js', budget: {esbuild: 57500, Vite: 77000}, exclude: [...legacy, 'emit-boxes.js', 'emit-pyramid.js', 'layout-pyramid.js', 'layout-connect.js', 'flow-shapes.js', 'gantt.js'], draw: true},
    {name: 'Pyramid', source: composedSource(['pyramid'], "pyramid(['Review', 'Plan'])"),
      include: 'bands/pyramid.js', budget: {esbuild: 57500, Vite: 77500}, exclude: [...legacy, 'emit-boxes.js', 'emit-curve.js', 'layout-curve.js', 'layout-connect.js', 'flow-shapes.js', 'gantt.js'], draw: true},
    ...flowSamples.map(([name, layout, sample]) => ({
      name, layout, source: composedSource([name], sample),
      budget: name === 'concentric' ? {esbuild: 84000, Vite: 115000} : {esbuild: 83000, Vite: 114000},
      include: `bands/${name === 'valueChain' ? 'value-chain' : name}.js`,
      exclude: [...legacy, 'flow-shapes.js', 'dsl/flow.js', 'loop-back.js', 'loop-back-connectors.js',
        ...flowSamples.filter(([other]) => other !== name).map(([other]) => `flow-${other === 'valueChain' ? 'value-chain' : other}.js`), 'emit-figures.js', 'layout-connect.js', 'layout-pyramid.js', 'gantt.js', 'quadrant.js', 'verify-quadrant.js', 'verify-flowchart.js', 'verify-gantt.js', 'verify-comic-rects.js', 'verify-caption.js', 'wordart.js',
        ...(name === 'funnel' ? [] : ['verify-funnel.js']), ...(name === 'concentric' ? [] : ['verify-concentric.js'])], draw: true,
    })),
    ...quantitySamples.map(([name, layout, sample]) => ({
      name, layout, source: composedSource([name], sample),
      budget: {esbuild: name === 'dots' ? 64000 : 63500, Vite: name === 'dots' ? 87500 : 86000},
      include: `bands/${name}.js`, exclude: [...legacy, 'timeline.js', 'emit-boxes.js', 'dsl/people-dots.js', ...(name === 'dots' ? ['emit-people.js', 'lib/people.js', 'dsl/people.js'] : ['emit-dots.js', 'layout-dots.js', 'dsl/dots.js']), 'layout-connect.js', 'gantt.js'], draw: true,
    })),
    {name: 'Timeline', source: composedSource(['timeline'], "timeline({unit: 'ms', from: 0, to: 100, events: [{at: 25, label: 'Review'}]})"),
      include: 'bands/timeline.js', budget: {esbuild: 72000, Vite: 96500}, exclude: [...legacy, 'emit-figures.js', 'people.js', 'gantt.js', 'emit-gantt.js', 'layout-connect.js'], draw: true},
    {name: 'Status', source: composedSource(['status'], "status('draft', 'Review')"),
      include: 'bands/status.js', budget: {esbuild: 56500, Vite: 76000}, exclude: [...legacy, 'emit-boxes.js', 'emit-raw.js', 'wordart.js', 'flow-shapes.js', 'gantt.js', 'layout-connect.js'], draw: true},
    {name: 'Wordart', source: composedSource(['wordart'], "wordart('Review', {style: 'outline', size: 40})"),
      include: 'bands/wordart.js', budget: {esbuild: 75500, Vite: 100500}, exclude: [...legacy, 'flow-shapes.js', 'gantt.js', 'layout-connect.js'], draw: true},
    {name: 'Legend', source: composedSource(['legend'], "legend([{label: 'Review', role: 'root'}, {label: 'Gate', ftaGate: 'and'}, {label: 'Link', weight: 'strong'}])"),
      include: 'bands/legend.js', budget: {esbuild: 63500, Vite: 84500}, exclude: [...legacy, 'emit-boxes.js', 'emit-swimlane.js', 'toc.js', 'fta.js', 'emit-fta.js', 'gantt.js', 'layout-connect.js'], draw: true},
    {name: 'Quadrant', source: composedSource(['quadrant'], "quadrant.preset('bcg', {items: [{label: 'Review', cell: [0, 0]}]})"),
      include: 'bands/quadrant.js', budget: {esbuild: 101000, Vite: 129000}, exclude: [...legacy, 'emit-figures.js', 'flow-shapes.js', 'plane.js', 'gantt.js', 'layout-connect.js', 'dsl/figures.js'], draw: true},
    {name: 'Plane', source: composedSource(['plane'], "plane({x: {max: 20, step: 10}, y: {max: 10, step: 5}, points: [{at: [10, 5], label: 'Review', reveal: 2}]})"),
      include: 'bands/plane.js', budget: {esbuild: 78000, Vite: 104000}, exclude: [...legacy, 'emit-figures.js', 'quadrant.js', 'flow-shapes.js', 'gantt.js', 'reveal-handlers.js', 'layout-connect.js'], draw: true},
    {name: 'Bars', source: composedSource(['bars'], "bars([{id: 'old', label: 'Draft', value: 4}, {label: 'Review', value: 6, reveal: 2, replaces: 'old'}])"),
      include: 'bands/bars.js', budget: {esbuild: 85500, Vite: 113500}, exclude: [...legacy, 'emit-figures.js', 'axis-rules.js', 'charts-waterfall.js', 'charts-stacked.js', 'charts-tornado.js', 'verify-image.js', 'plane.js', 'qc-plane.js', 'qc.js', 'gantt.js', 'reveal-handlers.js'], draw: true},
    ...tableSamples.map(([name, layout, sample]) => ({
      name, layout, source: composedSource([name], sample), include: `bands/${name}.js`,
      budget: {esbuild: name === 'table' ? 82500 : 77000, Vite: name === 'table' ? 107500 : 102000},
      exclude: [...legacy, 'layout-connect.js', 'gantt.js', 'wireframe.js', 'lane-order.js', 'emit-tables.js', 'emit-wireframe.js', 'seq-table.js', 'dsl/sequence-table-swimlane.js', 'dsl/swimlane.js', ...(name === 'table' ? ['dsl/sequence.js', 'emit-sequence.js', 'layout-sequence.js'] : ['dsl/table.js', 'emit-table.js', 'layout-table.js'])], draw: true,
    })),
    ...screenSamples.map(([name, layout, sample]) => ({
      name, layout, source: composedSource([name], sample, `import {wf} from 'svg-diagram/bands/${name}';`), include: `bands/${name}.js`,
      budget: {esbuild: 110500, Vite: 152000},
      exclude: [...legacy, 'layout-connect.js', 'gantt.js', 'seq-table.js', 'flow-shapes.js', 'emit-tables.js', 'emit-table.js', 'emit-sequence.js'], draw: true,
    })),
    {name: 'Fault tree', source: composedSource([], "faultTree({label: 'Review', gate: 'or', children: [{label: 'Power', kind: 'basic'}, {label: 'Network', kind: 'basic'}]})", "import {faultTree} from 'svg-diagram/bands/fta';"),
      include: 'bands/fta.js', budget: {esbuild: 88500, Vite: 115500}, exclude: [...legacy, 'bowtie.js', 'emit-bowtie.js', 'layout-connect.js', 'dsl/diagrams.js'], draw: true},
    {name: 'Bowtie', source: composedSource(['bowtie'], "bowtie({top: 'Review', threats: [{label: 'Failure'}], consequences: [{label: 'Delay'}]})"),
      include: 'bands/bowtie.js', budget: {esbuild: 76500, Vite: 100000}, exclude: [...legacy, 'fta.js', 'emit-fta.js', 'layout-connect.js', 'dsl/diagrams.js'], draw: true},
    {name: 'Cloud', source: composedSource(['cloud'], "cloud({a: 'Goal', b: 'Quality', c: 'Time', d: 'Test', d2: 'Ship'}, {assumptions: [{on: 'bd', text: 'Review'}]})"),
      include: 'bands/cloud.js', budget: {esbuild: 67500, Vite: 89500}, exclude: [...legacy, 'emit-figures.js', 'toc.js', 'layered-route.js', 'cause-hop.js', 'layout-connect.js', 'dsl/diagrams.js', 'emit-tree.js', 'dsl/tree.js'], draw: true},
    {name: 'Classes', source: composedSource([], "classDiagram([{id: 'a', name: 'Review'}, {id: 'b'}], [{from: 'b', to: 'a', kind: 'inherit'}])", "import {classDiagram} from 'svg-diagram/bands/classes';"),
      include: 'bands/classes.js', budget: {esbuild: 142000, Vite: 200000}, exclude: [...legacy, 'emit-figures.js', ...swimlaneAutoEngine, 'toc.js', 'dsl/diagrams.js', 'layout-connect.js'], draw: true},
    {name: 'BPMN', source: composedSource(['bpmn'], "bpmn([{id: 'work', label: 'Work'}], [{id: 'a', lane: 'work', label: 'Review'}], [])"),
      include: 'bands/bpmn.js', budget: {esbuild: 153000, Vite: 200000}, bands: ['box.js', 'bpmn.js', 'swimlane.js'], exclude: [...legacy, 'emit-figures.js', 'classes.js', 'verify-density.js', 'toc.js', 'dsl/diagrams.js', 'layout-connect.js'], draw: true}, // 121000/165000 -> 153000/200000 (measured 138284/182382): the alias draws through bands/swimlane (ADR 0086)
    {name: 'States', source: composedSource([], "stateDiagram([{id: 'a', label: 'Review'}, {id: 'b', label: 'Done'}], [{from: 'a', to: 'b'}])", "import {stateDiagram} from 'svg-diagram/bands/states';"),
      include: 'bands/states.js', budget: {esbuild: 160000, Vite: 222000}, exclude: [...legacy, 'emit-figures.js', 'classes.js', ...swimlaneAutoEngine, 'verify-cause-spacing.js', 'verify-shrink.js', 'toc.js', 'dsl/diagrams.js', 'layout-connect.js'], draw: true},
    {name: 'Tree', source: composedSource(['tree'], "tree({label: 'Review', children: [{label: 'Plan'}, {label: 'Decide'}]})"),
      include: 'bands/tree.js', budget: {esbuild: 90000, Vite: 120000}, exclude: [...legacy, 'emit-figures.js', 'states.js', 'toc.js', 'layout-connect.js', 'dsl/diagrams.js', 'layout-row.js', 'layout-grid.js'], draw: true},
    {name: 'Cause', source: composedSource([], "causeTree([{id: 'a', label: 'Review'}, {id: 'b', label: 'Done'}], [{from: 'a', to: 'b'}], {tree: 'crt'})", "import {causeTree} from 'svg-diagram/bands/cause';"),
      include: 'layout-cause-fit.js', bands: ['cause.js'], budget: {esbuild: 177000, Vite: 238000}, exclude: [...legacy, 'emit-figures.js', 'cloud.js', 'states.js', 'classes.js', 'dsl/diagrams.js', 'layout-connect.js', 'rca-rules.js'], draw: true},
    {name: 'Swimlane', source: composedSource(['swimlane'], "...swimlane([{id: 'work', label: 'Work'}], [{id: 'a', lane: 'work', title: 'Review'}])"),
      include: 'bands/swimlane.js', budget: {esbuild: 170332, Vite: 224002}, exclude: [...legacy, 'dsl/sequence-table-swimlane.js', 'dsl/sequence.js', 'dsl/table.js', 'emit-boxes.js', 'emit-legend.js', 'layout-connect.js', 'bands/connect.js', 'seq-table.js', 'wireframe.js', 'layout-row.js'], draw: true, // 101500/130000 -> 167000/218000 (measured 151427/198748): the auto engine moves into bands/swimlane (ADR 0086); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: Vite 218000 -> 219042 (measured 218742); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 219042 -> 223666 (measured 223366); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 167000 -> 169977 (measured 169677); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 223666 -> 223998 (measured 223698); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 169977 -> 170285 (measured 169985); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 169977 -> 170323 (measured 170023); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 169977 -> 170332 (measured 170032); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 223998 -> 224002 (measured 224002)
      bands: ['box.js', 'swimlane.js']},
    {name: 'Radar', source: composedSource(['radar'], "radar(['A', 'B', 'C'], [{label: 'Review', values: [3, 4, 5]}], {max: 5})"),
      include: 'bands/radar.js', budget: {esbuild: 97000, Vite: 120000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-waterfall.js', 'charts-sankey.js', 'semnet.js', 'layout-connect.js'], draw: true},
    {name: 'Waterfall', source: composedSource(['waterfall'], "waterfall([{label: 'Review', value: 100}, {label: 'Gain', value: 25}])"),
      include: 'bands/waterfall.js', budget: {esbuild: 100000, Vite: 123000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'axis-rules.js', 'charts-stacked.js', 'charts-tornado.js', 'verify-edge-bends.js', 'lib/charts.js', 'charts-radar.js', 'charts-sankey.js', 'semnet.js', 'layout-connect.js'], draw: true},
    {name: 'Sankey', source: composedSource(['sankey'], "sankey(['Review', 'Done'], [{from: 'Review', to: 'Done', value: 5}])"),
      include: 'bands/sankey.js', budget: {esbuild: 105000, Vite: 127000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-heatmap.js', 'charts-radar.js', 'charts-waterfall.js'], draw: true},
    {name: 'Heatmap', source: composedSource(['heatmap'], "heatmap(['Review', 'Done'], ['A', 'B'], [[1, null], [2, 5]])"),
      include: 'bands/heatmap.js', budget: {esbuild: 96000, Vite: 117000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-sankey.js', 'charts-radar.js', 'charts-waterfall.js'], draw: true},
    {name: 'Stacked', source: composedSource([], "stackedBars([{label: 'Review', parts: [{label: 'Plan', value: 4}]}])", "import {stackedBars} from 'svg-diagram/bands/stacked';"),
      include: 'bands/stacked.js', budget: {esbuild: 98000, Vite: 121000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-treemap.js', 'charts-sankey.js', 'charts-heatmap.js'], draw: true},
    {name: 'Treemap', source: composedSource(['treemap'], "treemap({label: 'Review', value: 5})"),
      include: 'bands/treemap.js', budget: {esbuild: 96000, Vite: 118000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-stacked.js', 'charts-sankey.js', 'charts-heatmap.js'], draw: true},
    {name: 'Harvey', source: composedSource(['harvey'], "harvey(['Review'], ['Plan'], [[4]])"),
      include: 'bands/harvey.js', budget: {esbuild: 96000, Vite: 118000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-tornado.js', 'charts-butterfly.js', 'charts-bubble.js', 'charts-heatmap.js'], draw: true},
    {name: 'Bubble', source: composedSource(['bubble'], "bubble([{label: 'Review', x: 2, y: 3, size: 5}], {x: {min: 0, max: 4}, y: {min: 0, max: 6}})"),
      include: 'bands/bubble.js', budget: {esbuild: 98000, Vite: 121000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-tornado.js', 'charts-butterfly.js', 'charts-harvey.js', 'charts-heatmap.js'], draw: true},
    {name: 'Butterfly', source: composedSource(['butterfly'], "butterfly([{label: 'Review', left: 4, right: 5}], {leftLabel: 'Left', rightLabel: 'Right'})"),
      include: 'bands/butterfly.js', budget: {esbuild: 93000, Vite: 114000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-tornado.js', 'charts-bubble.js', 'charts-harvey.js', 'charts-heatmap.js'], draw: true},
    {name: 'Forest', source: composedSource(['forest'], "forest([{label: 'Review', estimate: 1.5, low: 1.1, high: 2}])"),
      include: 'bands/forest.js', budget: {esbuild: 97000, Vite: 118500}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-tornado.js', 'charts-butterfly.js', 'charts-bubble.js', 'charts-harvey.js', 'charts-heatmap.js'], draw: true},
    {name: 'Tornado', source: composedSource(['tornado'], "tornado([{label: 'Review', low: 3, high: 9}], {base: 5})"),
      include: 'bands/tornado.js', budget: {esbuild: 97000, Vite: 118500}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'charts-butterfly.js', 'charts-bubble.js', 'charts-harvey.js', 'charts-heatmap.js'], draw: true},
    {name: 'clustermap', source: composedSource([], "clustermap(['Review', 'Next'], ['A', 'B'], [[1, 3], [4, 2]])", "import {clustermap} from 'svg-diagram/bands/clustermap';"),
      include: 'bands/clustermap.js', budget: {esbuild: 78000, Vite: 98000}, exclude: [...legacy, 'dsl/charts-stats.js', 'charts-dsl.js', 'dsl/facet.js', 'lib/charts.js', 'charts-cat.js', 'charts-dist.js', 'charts-multi.js', 'charts-reg.js'], draw: true},
    {name: 'regplot', source: composedSource([], "regplot({x: [1, 2, 3, 4, 5], y: [2, 5, 5, 7, 9]}, {xLabel: 'Review'})", "import {regplot} from 'svg-diagram/bands/regplot';"),
      include: 'bands/regplot.js', budget: {esbuild: 82000, Vite: 105000}, exclude: [...legacy, 'dsl/charts-stats.js', 'charts-dsl.js', 'dsl/facet.js', 'lib/charts.js', 'charts-cat.js', 'charts-dist.js', 'charts-multi.js', 'charts-cluster.js'], draw: true},
    {name: 'multiplot', source: composedSource([], "hist2d({x: [1, 2, 3, 4], y: [1, 3, 4, 2]}, {xLabel: 'Review'})", "import {hist2d} from 'svg-diagram/bands/multiplot';"),
      include: 'bands/multiplot.js', budget: {esbuild: 88000, Vite: 113000}, exclude: [...legacy, 'dsl/charts-stats.js', 'charts-dsl.js', 'dsl/facet.js', 'lib/charts.js', 'charts-cat.js', 'charts-dist.js', 'charts-reg.js', 'charts-cluster.js'], draw: true},
    {name: 'distplot', source: composedSource([], "histplot([1, 2, 3, 4, 5], {label: 'Review'})", "import {histplot} from 'svg-diagram/bands/distplot';"),
      include: 'bands/distplot.js', budget: {esbuild: 83000, Vite: 104000}, exclude: [...legacy, 'dsl/charts-stats.js', 'charts-dsl.js', 'dsl/facet.js', 'lib/charts.js', 'charts-cat.js', 'charts-multi.js', 'charts-reg.js', 'charts-cluster.js'], draw: true},
    {name: 'catplot', source: composedSource([], "catplot({Review: [1, 2, 3, 4, 5]})", "import {catplot} from 'svg-diagram/bands/catplot';"),
      include: 'bands/catplot.js', budget: {esbuild: 87000, Vite: 111000}, exclude: [...legacy, 'dsl/charts-stats.js', 'charts-dsl.js', 'dsl/facet.js', 'lib/charts.js', 'charts-dist.js', 'charts-multi.js', 'charts-reg.js', 'charts-cluster.js'], draw: true},
    {name: 'dependency', source: composedSource([], "dependencyNetwork([{id: 'a', label: 'Review'}, {id: 'b', label: 'Next'}], [{from: 'a', to: 'b', type: 'uses'}])", "import {dependencyNetwork} from 'svg-diagram/bands/dependency';"),
      include: 'bands/dependency.js', budget: {esbuild: 161000, Vite: 215000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'semnet.js', 'semnet-analysis.js', 'semnet-dsl.js', 'semnet-causal-loops.js', 'semnet-critical-path.js', 'charts-combo.js', 'charts-compare.js', 'semnet-pert.js', 'semnet-causal.js'], draw: true},
    {name: 'causal', source: composedSource([], "causalLoop([{id: 'a', label: 'Review'}, {id: 'b', label: 'Next'}], [{from: 'a', to: 'b', polarity: '+'}])", "import {causalLoop} from 'svg-diagram/bands/causal';"),
      include: 'bands/causal.js', budget: {esbuild: 172000, Vite: 231000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'semnet.js', 'semnet-analysis.js', 'semnet-dsl.js', 'semnet-critical-path.js', 'charts-combo.js', 'charts-compare.js', 'semnet-pert.js', 'semnet-dependency.js'], draw: true},
    {name: 'pert', source: composedSource([], "pert([{id: 'a', label: 'Review', duration: 2}])", "import {pert} from 'svg-diagram/bands/pert';"),
      include: 'bands/pert.js', budget: {esbuild: 161000, Vite: 215000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'semnet.js', 'semnet-analysis.js', 'semnet-dsl.js', 'semnet-causal-loops.js', 'charts-combo.js', 'charts-compare.js', 'semnet-causal.js', 'semnet-dependency.js'], draw: true},
    {name: 'compare', source: composedSource([], "compare(['Review'], ['Plan'], [[['○', 'Ready']]])", "import {compare} from 'svg-diagram/bands/compare';"),
      include: 'bands/compare.js', budget: {esbuild: 94000, Vite: 115000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'semnet.js', 'charts-combo.js', 'semnet-pert.js', 'semnet-causal.js', 'semnet-dependency.js'], draw: true},
    {name: 'combo', source: composedSource([], "combo(['Review', 'Next'], [{label: 'Plan', type: 'bar', values: [4, 5]}])", "import {combo} from 'svg-diagram/bands/combo';"),
      include: 'bands/combo.js', budget: {esbuild: 102000, Vite: 125000}, exclude: [...legacy, 'dsl/charts.js', 'charts-dsl.js', 'lib/charts.js', 'semnet.js', 'charts-compare.js', 'semnet-pert.js', 'semnet-causal.js', 'semnet-dependency.js'], draw: true},
  ];
  const pictureFile = path.join(consumer, 'picture.gif');
  const imageSource = composedSource([], `imageFile(${JSON.stringify(pictureFile)}, {alt: 'Picture', width: 240})`,
    "import {imageFile} from 'svg-diagram/bands/image/node';");
  const mathSource = composedSource(['math'], "math('x^2', {alt: 'Square'})");
  const nodeSpecSource = `
    import {renderSpec} from 'svg-diagram/spec/selective/node';
    import {tablePart} from 'svg-diagram/spec/parts/table';
    export const draw = () => renderSpec(${edgeTable}, {parts: [tablePart]});
  `;
  const diagramFile = path.join(consumer, 'plan.diagram.ts');
  const pageFile = path.join(consumer, 'plan.md');
  const markdown = JSON.stringify('![Plan](./plan.diagram.ts)\n');
  const markdownOptions = `{root: ${JSON.stringify(consumer)}, baseDir: ${JSON.stringify(consumer)}}`;
  const nodeDrawCases = [
    {name: '.', source: `
      import {box, diagram, renderDiagram} from 'svg-diagram';
      export const draw = () => renderDiagram(diagram({theme: 'blue'}).add(box({title: 'Review'})), {name: 'plan.svg', budget: 'cacheOnly'});
    `, budget: {esbuild: 1314693, Vite: 1249522}, check: reviewDrawing}, // esbuild 1215000 -> 1217344 (measured 1217313, ADR 0088 U9 + U4/U8 merged); Vite 1158000 -> 1160256 (measured 1160215, ADR 0088 U9 + U4/U8 merged); esbuild 1217344 -> 1218048 (measured 1217829, ADR 0089 U1); Vite 1160256 -> 1161216 (measured 1160713, ADR 0089 U1); esbuild 1218048 -> 1223680 (measured 1223521), Vite 1161216 -> 1166848 (measured 1166358), ADR 0089 U2, owner OK 2026-11-30; esbuild 1223680 -> 1224704 (measured 1224629), Vite 1166848 -> 1167360 (measured 1167240), ADR 0089 U2 review round 2, owner OK 2026-11-30 // ADR 0089 U3: esbuild 1224704 -> 1225216 (measured 1224732 with the SIDE_JA message; the limit stays as raised) ; limits raised to (measured 1226993/1169629, ADR 0088 U5, owner OK 2026-12-01); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 1232896 -> 1238462 (measured 1238162); Vite 1175552 -> 1180564 (measured 1180264); ADR 0104、要オーナー承認: esbuild 1238462 -> 1239204 (measured 1238904); 同梱アイコン（ADR 0096 D2）、オーナー承認 2026-12-11: esbuild 1239204 -> 1241191 (measured 1240891); Vite 1180564 -> 1182479 (measured 1182179); 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 1241191 -> 1244320 (measured 1244020); Vite 1182479 -> 1185593 (measured 1185293); 担い手のレビュー修正（ADR 0096 D4）、オーナー承認 2026-12-11: esbuild 1244320 -> 1244859 (measured 1244559); Vite 1185593 -> 1186101 (measured 1185801); ADR 0108、要オーナー承認: esbuild 1244859 -> 1247088 (measured 1246788); ADR 0108、要オーナー承認: Vite 1186101 -> 1188367 (measured 1188067); ADR 0107、要オーナー承認: esbuild 1247088 -> 1259984 (measured 1259684); ADR 0107、要オーナー承認: Vite 1188367 -> 1201019 (measured 1200719); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 1259984 -> 1260286 (measured 1259986); Vite 1201019 -> 1201369 (measured 1201069); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 1260286 -> 1260896 (measured 1260596); Vite 1201369 -> 1201978 (measured 1201678); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 1260896 -> 1261803 (measured 1261503); Vite 1201978 -> 1202653 (measured 1202353); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1261803 -> 1266314 (measured 1266014); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1202653 -> 1207000 (measured 1206700); ADR 0115、要オーナー承認: esbuild 1266314 -> 1268733 (measured 1268433); ADR 0115、要オーナー承認: Vite 1207000 -> 1209464 (measured 1209164); ADR 0112、要オーナー承認: esbuild 1268733 -> 1270745 (measured 1270445); ADR 0112、要オーナー承認: Vite 1209464 -> 1211141 (measured 1210841); ADR 0113、要オーナー承認: esbuild 1270745 -> 1273739 (measured 1273439); ADR 0113、要オーナー承認: Vite 1211141 -> 1214145 (measured 1213845); ADR 0114、要オーナー承認: esbuild 1273739 -> 1277543 (measured 1277243); ADR 0114、要オーナー承認: Vite 1214145 -> 1217919 (measured 1217619); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1277543 -> 1278459 (measured 1278159); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 1217919 -> 1218857 (measured 1218557); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1278459 -> 1282343 (measured 1282043); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 1218857 -> 1222707 (measured 1222407); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1282343 -> 1289669 (measured 1289369); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 1222707 -> 1230063 (measured 1229763); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: esbuild 1289669 -> 1290175 (measured 1289875); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: Vite 1230063 -> 1230395 (measured 1230095); ADR 0118、要オーナー承認: esbuild 1290175 -> 1290485 (measured 1290185); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1290485 -> 1291531 (measured 1291231); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 1230395 -> 1231748 (measured 1231448); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 1230395 -> 1230898 (measured 1230598); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 1291531 -> 1291838 (measured 1291538); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 1231748 -> 1232060 (measured 1231760); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1291838 -> 1293078 (measured 1292778); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 1232060 -> 1233298 (measured 1232998); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1291531 -> 1292170 (measured 1291870); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 1231748 -> 1232389 (measured 1232089); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1291838 -> 1292346 (measured 1292046); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1232060 -> 1232564 (measured 1232264); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1293078 -> 1293713 (measured 1293413); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 1233298 -> 1233933 (measured 1233633); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1293713 -> 1310112 (measured 1310112); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 1233933 -> 1245651 (measured 1245651); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1310112 -> 1314693 (measured 1314693); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 1245651 -> 1249522 (measured 1249522)
    {name: './render', source: `
      import {renderSource} from 'svg-diagram/render';
      export const draw = () => renderSource(${JSON.stringify(diagramFile)});
    `, budget: {esbuild: 1027563, Vite: 969547}, // Vite 892000 -> 892160 (measured 892142, ADR 0088 U4 + U6 merged); Vite 892160 -> 892736 (measured 892708, ADR 0088 U4 + U7 merged); esbuild 949000 -> 952896 (measured 952835, ADR 0088 U9 + U4/U8 merged); Vite 892736 -> 902656 (measured 902599, ADR 0088 U9 + U4/U8 merged); esbuild 952896 -> 953856 (measured 953351, ADR 0089 U1); Vite 902656 -> 903168 (measured 903109, ADR 0089 U1); esbuild 953856 -> 955904 (measured 955600), Vite 903168 -> 905728 (measured 905355), ADR 0089 U2, owner OK 2026-11-30; esbuild 955904 -> 956928 (measured 956631), Vite 905728 -> 906240 (measured 906072), ADR 0089 U2 review round 2, owner OK 2026-11-30 ; limits raised to (measured 958995/908455, ADR 0088 U5, owner OK 2026-12-01); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 964608 -> 966495 (measured 966195); Vite 913920 -> 915864 (measured 915564); ADR 0108、要オーナー承認: esbuild 966495 -> 968180 (measured 967880); ADR 0108、要オーナー承認: Vite 915864 -> 916645 (measured 916345); ADR 0107、要オーナー承認: esbuild 968180 -> 980293 (measured 979993); ADR 0107、要オーナー承認: Vite 916645 -> 928505 (measured 928205); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 980293 -> 981154 (measured 980854); Vite 928505 -> 929396 (measured 929096); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 981154 -> 981771 (measured 981471); Vite 929396 -> 930022 (measured 929722); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 981771 -> 982613 (measured 982313); Vite 930022 -> 930637 (measured 930337); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 982613 -> 985083 (measured 984783); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 930637 -> 933008 (measured 932708); ADR 0115、要オーナー承認: esbuild 985083 -> 987463 (measured 987163); ADR 0115、要オーナー承認: Vite 933008 -> 935415 (measured 935115); ADR 0112、要オーナー承認: esbuild 987463 -> 989103 (measured 988803); ADR 0112、要オーナー承認: Vite 935415 -> 936729 (measured 936429); ADR 0113、要オーナー承認: esbuild 989103 -> 990232 (measured 989932); ADR 0113、要オーナー承認: Vite 936729 -> 937850 (measured 937550); ADR 0114、要オーナー承認: esbuild 990232 -> 993782 (measured 993482); ADR 0114、要オーナー承認: Vite 937850 -> 941354 (measured 941054); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 993782 -> 994698 (measured 994398); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 941354 -> 942292 (measured 941992); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 994698 -> 996531 (measured 996231); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 942292 -> 944093 (measured 943793); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 996531 -> 1002865 (measured 1002565); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 944093 -> 950360 (measured 950060); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: esbuild 1002865 -> 1003367 (measured 1003067); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: Vite 950360 -> 950694 (measured 950394); ADR 0118、要オーナー承認: esbuild 1003367 -> 1003679 (measured 1003379); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1003679 -> 1004736 (measured 1004436); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 950694 -> 952051 (measured 951751); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 950694 -> 951203 (measured 950903); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 1004736 -> 1005045 (measured 1004745); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 952051 -> 952361 (measured 952061); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1005045 -> 1006279 (measured 1005979); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 952361 -> 953607 (measured 953307); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1004736 -> 1005377 (measured 1005077); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 952051 -> 952690 (measured 952390); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1005045 -> 1005553 (measured 1005253); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 952361 -> 952865 (measured 952565); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1006279 -> 1006916 (measured 1006616); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 953607 -> 954242 (measured 953942); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1006916 -> 1022978 (measured 1022978); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 954242 -> 965676 (measured 965676); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1022978 -> 1027563 (measured 1027563); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 965676 -> 969547 (measured 969547)
    check: (result: {ok: boolean; svg: string; problems: string[]}, label: string) => {
      assert.deepEqual(result.problems, [], label);
      assert.equal(result.ok, true, label);
      reviewSvg(result.svg, label);
    }},
    {name: './measure/node', source: `
      import {fontMeasurer} from 'svg-diagram/measure/node';
      import {renderBands} from 'svg-diagram/core';
      import {box} from 'svg-diagram/bands/box';
      export const draw = () => renderBands([box({title: 'Review'})], {measure: fontMeasurer()});
    `, budget: {esbuild: 83080, Vite: 79341}, check: reviewDrawing}, // (measured 79706/76112, ADR 0088 U2); (measured 79969/76379, ADR 0088 U4); esbuild 80000 -> 80192 (measured 80147, ADR 0088 U9 + U4/U8 merged); Vite 76416 -> 76608 (measured 76561, ADR 0088 U9 + U4/U8 merged); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 80192 -> 81951 (measured 81651); Vite 76608 -> 78222 (measured 77922); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 81951 -> 82715 (measured 82415); Vite 78222 -> 78966 (measured 78666); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 82715 -> 83033 (measured 82733); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 78966 -> 79294 (measured 78994); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 82715 -> 83071 (measured 82771); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 78966 -> 79332 (measured 79032); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 82715 -> 83080 (measured 82780); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 78966 -> 79341 (measured 79041)
    {name: './png', source: `
      import {svgToPng} from 'svg-diagram/png';
      export const draw = () => svgToPng(${JSON.stringify(tinySvg)});
    `, budget: {esbuild: 24000, Vite: 24000},
    check: (result: {png: Uint8Array; width: number; height: number}, label: string) => {
      assert.deepEqual([...result.png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10], label);
      assert.deepEqual([result.width, result.height], [8, 8], label);
    }},
    {name: './markdown', source: `
      import {expandMarkdown} from 'svg-diagram/markdown';
      export const draw = () => expandMarkdown(${markdown}, {
        file: ${JSON.stringify(pageFile)}, root: ${JSON.stringify(consumer)}, mode: 'inline',
      });
    `, exclude: ['brand-palette.js'], budget: {esbuild: 1033787, Vite: 975728}, // (measured 955387/905091, ADR 0088 U9); esbuild 956000 -> 959104 (measured 959054, ADR 0088 U9 + U4/U8 merged); Vite 905152 -> 908800 (measured 908754, ADR 0088 U9 + U4/U8 merged); esbuild 959104 -> 960000 (measured 959570, ADR 0089 U1); Vite 908800 -> 909312 (measured 909272, ADR 0089 U1); esbuild 960000 -> 962048 (measured 961819), Vite 909312 -> 911872 (measured 911518), ADR 0089 U2, owner OK 2026-11-30; esbuild 962048 -> 963072 (measured 962850), Vite 911872 -> 912384 (measured 912235), ADR 0089 U2 review round 2, owner OK 2026-11-30 ; limits raised to (measured 965214/914623, ADR 0088 U5, owner OK 2026-12-01); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 970752 -> 972737 (measured 972437); Vite 920064 -> 922049 (measured 921749); ADR 0108、要オーナー承認: esbuild 972737 -> 974399 (measured 974099); ADR 0108、要オーナー承認: Vite 922049 -> 922802 (measured 922502); ADR 0107、要オーナー承認: esbuild 974399 -> 986514 (measured 986214); ADR 0107、要オーナー承認: Vite 922802 -> 934662 (measured 934362); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 986514 -> 987377 (measured 987077); Vite 934662 -> 935559 (measured 935259); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 987377 -> 987994 (measured 987694); Vite 935559 -> 936185 (measured 935885); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 987994 -> 988836 (measured 988536); Vite 936185 -> 936805 (measured 936505); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 988836 -> 991304 (measured 991004); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 936805 -> 939176 (measured 938876); ADR 0115、要オーナー承認: esbuild 991304 -> 993688 (measured 993388); ADR 0115、要オーナー承認: Vite 939176 -> 941583 (measured 941283); ADR 0112、要オーナー承認: esbuild 993688 -> 995324 (measured 995024); ADR 0112、要オーナー承認: Vite 941583 -> 942897 (measured 942597); ADR 0113、要オーナー承認: esbuild 995324 -> 996453 (measured 996153); ADR 0113、要オーナー承認: Vite 942897 -> 944013 (measured 943713); ADR 0114、要オーナー承認: esbuild 996453 -> 1000003 (measured 999703); ADR 0114、要オーナー承認: Vite 944013 -> 947524 (measured 947224); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1000003 -> 1000919 (measured 1000619); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 947524 -> 948457 (measured 948157); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1000919 -> 1002752 (measured 1002452); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 948457 -> 950258 (measured 949958); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1002752 -> 1009086 (measured 1008786); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 950258 -> 956523 (measured 956223); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: esbuild 1009086 -> 1009588 (measured 1009288); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: Vite 956523 -> 956857 (measured 956557); ADR 0118、要オーナー承認: esbuild 1009588 -> 1009902 (measured 1009602); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1009902 -> 1010968 (measured 1010668); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 956857 -> 958232 (measured 957932); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 956857 -> 957384 (measured 957084); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 1010968 -> 1011277 (measured 1010977); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 958232 -> 958542 (measured 958242); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1011277 -> 1012503 (measured 1012203); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 958542 -> 959788 (measured 959488); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1010968 -> 1011609 (measured 1011309); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 958232 -> 958871 (measured 958571); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1011277 -> 1011785 (measured 1011485); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 958542 -> 959046 (measured 958746); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1012503 -> 1013138 (measured 1012838); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 959788 -> 960423 (measured 960123); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1013138 -> 1029204 (measured 1029204); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 960423 -> 971855 (measured 971855); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1029204 -> 1033787 (measured 1033787); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 971855 -> 975728 (measured 975728)
    check: (result: {markdown: string; problems: string[]}, label: string) => {
      assert.deepEqual(result.problems, [], label);
      reviewSvg(result.markdown, label);
    }},
    {name: './markdown-it', source: `
      import MarkdownIt from 'markdown-it';
      import svgDiagram from 'svg-diagram/markdown-it';
      export const draw = () => new MarkdownIt().use(svgDiagram, ${markdownOptions}).render(${markdown});
    `, budget: {esbuild: 6400, Vite: 6400}, check: reviewSvg},
    {name: './remark', source: `
      import {unified} from 'unified';
      import remarkParse from 'remark-parse';
      import remarkRehype from 'remark-rehype';
      import rehypeStringify from 'rehype-stringify';
      import svgDiagram from 'svg-diagram/remark';
      export const draw = async () => String(await unified()
        .use(remarkParse).use(svgDiagram, ${markdownOptions}).use(remarkRehype).use(rehypeStringify).process(${markdown}));
    `, exclude: ['brand-palette.js'], budget: {esbuild: 1034241, Vite: 976426}, check: reviewSvg}, // (measured 955835/905793, ADR 0088 U9); esbuild 957000 -> 959552 (measured 959502, ADR 0088 U9 + U4/U8 merged); Vite 905856 -> 909504 (measured 909461, ADR 0088 U9 + U4/U8 merged); esbuild 959552 -> 960512 (measured 960018, ADR 0089 U1); Vite 909504 -> 910336 (measured 909979, ADR 0089 U1); esbuild 960512 -> 962560 (measured 962267), Vite 910336 -> 912384 (measured 912225), ADR 0089 U2, owner OK 2026-11-30; esbuild 962560 -> 963584 (measured 963298), Vite 912384 -> 913408 (measured 912942), ADR 0089 U2 review round 2, owner OK 2026-11-30 ; limits raised to (measured 965662/915325, ADR 0088 U5, owner OK 2026-12-01); ADR 0091 A1、オーナー承認 2026-12-10: esbuild 971264 -> 973185 (measured 972885); Vite 921088 -> 922756 (measured 922456); ADR 0108、要オーナー承認: esbuild 973185 -> 974848 (measured 974548); ADR 0108、要オーナー承認: Vite 922756 -> 923510 (measured 923210); ADR 0107、要オーナー承認: esbuild 974848 -> 986958 (measured 986658); ADR 0107、要オーナー承認: Vite 923510 -> 935370 (measured 935070); 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11: esbuild 986958 -> 987821 (measured 987521); Vite 935370 -> 936261 (measured 935961); 色分けのトーンのレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11: esbuild 987821 -> 988438 (measured 988138); Vite 936261 -> 936887 (measured 936587); stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11: esbuild 988438 -> 989280 (measured 988980); Vite 936887 -> 937507 (measured 937207); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 989280 -> 991752 (measured 991452); 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 937507 -> 939878 (measured 939578); ADR 0115、要オーナー承認: esbuild 991752 -> 994132 (measured 993832); ADR 0115、要オーナー承認: Vite 939878 -> 942285 (measured 941985); ADR 0112、要オーナー承認: esbuild 994132 -> 995770 (measured 995470); ADR 0112、要オーナー承認: Vite 942285 -> 943599 (measured 943299); ADR 0113、要オーナー承認: esbuild 995770 -> 996899 (measured 996599); ADR 0113、要オーナー承認: Vite 943599 -> 944720 (measured 944420); ADR 0114、要オーナー承認: esbuild 996899 -> 1000451 (measured 1000151); ADR 0114、要オーナー承認: Vite 944720 -> 948224 (measured 947924); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: esbuild 1000451 -> 1001365 (measured 1001065); 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認: Vite 948224 -> 949162 (measured 948862); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: esbuild 1001365 -> 1003198 (measured 1002898); 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認: Vite 949162 -> 950963 (measured 950663); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: esbuild 1003198 -> 1009532 (measured 1009232); 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11: Vite 950963 -> 957230 (measured 956930); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: esbuild 1009532 -> 1010034 (measured 1009734); deck-fill-width の警告（ADR 0106 D5）、オーナー承認 2026-12-12: Vite 957230 -> 957564 (measured 957264); ADR 0118、要オーナー承認: esbuild 1010034 -> 1010346 (measured 1010046); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: esbuild 1010346 -> 1011414 (measured 1011114); 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする（PR #623）、要オーナー承認: Vite 957564 -> 958932 (measured 958632); 斜めの線の重なりを線そのもので判定（要オーナー承認）: Vite 957564 -> 958089 (measured 957789); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 1011414 -> 1011723 (measured 1011423); 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 958932 -> 959242 (measured 958942); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: esbuild 1011723 -> 1012955 (measured 1012655); 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20: Vite 959242 -> 960488 (measured 960188); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 1011414 -> 1012055 (measured 1011755); 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 958932 -> 959571 (measured 959271); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1011723 -> 1012231 (measured 1011931); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 959242 -> 959746 (measured 959446); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 1012955 -> 1013592 (measured 1013292); 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 960488 -> 961123 (measured 960823); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 1013592 -> 1029656 (measured 1029656); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 961123 -> 972555 (measured 972555); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 1029656 -> 1034241 (measured 1034241); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 972555 -> 976426 (measured 976426)
    {name: './vitepress', source: `
      import MarkdownIt from 'markdown-it';
      import svgDiagram from 'svg-diagram/vitepress';
      export const draw = () => {
        const md = new MarkdownIt();
        svgDiagram(${markdownOptions})(md);
        return md.render(${markdown}, {path: ${JSON.stringify(pageFile)}, includes: []});
      };
    `, budget: {esbuild: 6500, Vite: 6500},
    check: (html: string, label: string) => {
      const encoded = /class="svg-diagram-vue" v-html="([^"]+)"/.exec(html)?.[1];
      assert.ok(encoded, label);
      reviewSvg(JSON.parse(encoded.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&amp;', '&')), label);
    }},
  ];

  // Read the keys from the fixtures independently of package.json. Shared entries are classified
  // under browser drawing when they also appear as dependencies in Node drawing fixtures.
  const browserEntries = new Set(cases.filter(fixture => fixture.draw || 'check' in fixture)
    .flatMap(fixture => importedEntries(fixture.source)));
  const coverage = {
    'ブラウザ描画': browserEntries,
    'Node.js 描画': [...nodeDrawCases.map(fixture => fixture.source), nodeSpecSource, imageSource, mathSource].flatMap(importedEntries)
      .filter(key => !browserEntries.has(key)),
    'バンドルと予算': importedEntries(browserMeasureCase.source).filter(key => !browserEntries.has(key)),
    '型のみ': ['./plugin'],
    'JSON': ['./schema/*.json'],
  };
  const classified = new Map<string, string>();
  for (const [category, keys] of Object.entries(coverage)) {
    for (const key of new Set(keys)) {
      if (classified.has(key)) {
        throw new ExportClassificationError(`${key} の検査分類が重複しています（${classified.get(key)}、${category}）。分類を一つにしてください`);
      }
      classified.set(key, category);
    }
  }
  const missing = Object.keys(published).filter(key => !classified.has(key));
  const stale = [...classified.keys()].filter(key => !Object.hasOwn(published, key));
  const classificationProblems = [];
  if (missing.length) classificationProblems.push(`package.json の exports に検査分類がありません。分類を追加してください: ${missing.join(', ')}`);
  if (stale.length) classificationProblems.push(`package.json の exports に存在しない検査分類があります。分類を見直してください: ${stale.join(', ')}`);
  if (classificationProblems.length) throw new ExportClassificationError(classificationProblems.join('。'));

  const publicEntries = Object.entries(published).flatMap(([name, target]) =>
    typeof target === 'string' ? [] : [[name, target] as const]);
  const outputAdapters = publicEntries.filter(([name]) => /^\.\/(?:html|pptx)\/bands\//.test(name));
  const testedOutputAdapters = {esbuild: new Set<string>(), Vite: new Set<string>()};
  const testedBandModules = {esbuild: new Set<string>(), Vite: new Set<string>()};
  function bandModules(files: readonly string[]) {
    return files.flatMap(file => /(?:^|\/)bands\/([^/]+\.js)$/.exec(file.replaceAll('\\', '/'))?.[1] ?? []).sort();
  }

  function recordBandModules(bundler: keyof typeof testedBandModules, files: readonly string[]) {
    for (const file of bandModules(files)) testedBandModules[bundler].add(file);
  }

  for (const testCase of cases) {
    const {name, source, include, exclude, budget, draw, bands} = testCase;
    if (draw || 'check' in testCase) assert.ok(budget, `${name}: バンドルサイズ上限が必要です`);
    const catalog = 'catalog' in testCase && testCase.catalog;
    const selectedLayout = 'layout' in testCase ? testCase.layout : undefined;
    const overlaySelection = name === 'Selected wireframe dialog' || name === 'Selected wireframe toast';
    const decorationSelection = name === 'Selected wireframe states' || name === 'Selected robot markers';
    const widgetSelection = name === 'Selected wireframe widgets' || name === 'Selected monitoring widget' || name === 'Selected screen widgets';
    writeFileSync(entry, source);
    const es = await esbuild({absWorkingDir: consumer, entryPoints: [entry], bundle: true, minify: true, keepNames: !!selectedLayout || widgetSelection || decorationSelection || overlaySelection,
      platform: 'browser', format: 'esm', write: false, metafile: true});
    const esOutput = Object.values(es.metafile.outputs)[0];
    assert.ok(esOutput);
    const [viteOutput] = await viteBuild({root: consumer, configFile: false, logLevel: 'silent',
      resolve: {preserveSymlinks: true},
      esbuild: {keepNames: !!selectedLayout || widgetSelection || decorationSelection || overlaySelection},
      build: {write: false, minify: 'esbuild', lib: {entry, formats: ['es']}}});
    const [chunk] = viteOutput.output;
    assert.equal(chunk.type, 'chunk');
    const esModules = Object.entries(esOutput.inputs).filter(([, info]) => info.bytesInOutput > 0).map(([file]) => file);
    const viteModules = Object.entries(chunk.modules).filter(([, info]) => info.renderedLength > 0).map(([file]) => file);
    for (const [bundler, bytes, files, code] of [
      ['esbuild', esOutput.bytes, esModules, es.outputFiles[0]?.text],
      ['Vite', Buffer.byteLength(chunk.code), viteModules, chunk.code],
    ] as const) {
      const label = `${bundler}: ${name}`;
      const has = (filename: string) => files.some(file => ('/' + file.replaceAll('\\', '/')).endsWith('/' + filename));
      for (const filename of [include, ...('alsoInclude' in testCase ? testCase.alsoInclude ?? [] : [])]) {
        assert.ok(has(filename), `${label} に ${filename} が必要です`);
      }
      if (name === 'Comic + browser measurer' || name === 'Chat + browser measurer') assert.ok(has('web-measure.js'), label);
      if (name === 'Core' || name === 'Box') {
        for (const file of ['emit-spotlight.js', 'slide-budget.js', 'slide-budget-live.js', 'layout-measured.js', 'measure.js', 'dsl/render.js']) {
          assert.ok(!has(file), `${label}: unexpected ${file}`);
        }
        assert.ok(!files.some(file => file.includes('__vite-browser-external')), label);
        assert.doesNotMatch(code ?? '', /(?:from\s*|import\s*\(\s*)['"]node:/, label);
      }
      if (catalog) {
        const entries = specBandEntries.filter(({part}) => has('spec-parts/selective/' + part + '.js'));
        assert.deepEqual(entries.map(({part}) => 'spec-parts/selective/' + part + '.js'), [include], label);
      }
      if (name === 'Connect') {
        assert.ok(has('verify-connect-crossings.js') && has('verify-connection-graph.js'), label);
        assert.ok(code);
        assert.doesNotMatch(code, /bracket\(\): label must not be empty|callout\(\): text is required/, label);
      }
      if (name === 'Node and stat') assert.ok(has('dsl/node.js'), label);
      if (name === 'screens') {
        assert.ok(!has('dsl/state-matrix.js') && !has('state-matrix-rules.js'), label);
        assert.ok(!code?.includes('"layoutStateMatrixWith"'), label);
      }
      if (name === 'Selected screen widgets' || name === 'Selected matrix widgets') {
        assert.equal(code?.includes('"layoutScreenGridWith"'), name === 'Selected screen widgets', label);
        assert.equal(code?.includes('"layoutStateMatrixWith"'), name === 'Selected matrix widgets', label);
        assert.equal(code?.includes('"collectScreenGridTextRequestsWith"'), name === 'Selected screen widgets', label);
        assert.equal(code?.includes('"collectStateMatrixTextRequestsWith"'), name === 'Selected matrix widgets', label);
      }
      if (name === 'State matrix') {
        assert.ok(has('dsl/state-matrix.js'), label);
        assert.ok(code?.includes('"layoutStateMatrixWith"') && !code.includes('"layoutScreenGridWith"'), label);
      }
      if (name === 'Selected table spec') assert.ok(has('table-number-rules.js'), label);
      if (name === 'PPTX flow adapter') {
        assert.ok(code);
        assert.doesNotMatch(code, /\(["'](?:legend|axes|axis)["'],\s*0,\s*["']["']\)/, label);
      }
      if (name === 'Core') assert.ok(!code?.includes('許容するなら diagram'), label);
      if (name === 'Core' || draw) {
        assert.deepEqual(bandModules(files), bands ?? (draw ? [path.basename(include)] : []), `${label} の帯`);
      }
      for (const filename of exclude) assert.ok(!has(filename), `${label} に ${filename} が残っています`);
      if (name === 'Wireframe button builder') {
        assert.ok(code);
        assert.doesNotMatch(code, /['"](?:text|region|fusion|insight)['"]/, label);
      }
      const limit = budget?.[bundler];
      if (limit !== undefined) assert.ok(bytes <= limit, `${label} が ${limit} バイトを超えています (${bytes})`);
      if ('check' in testCase) {
        assert.ok(code);
        const {draw: render} = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
        testCase.check(await render(), label);
      }
      if (draw) {
        recordBandModules(bundler, files);
        assert.ok(code);
        if (overlaySelection) {
          assert.equal(code.includes('"drawDialog"'), name === 'Selected wireframe dialog', label);
          assert.equal(code.includes('"drawToast"'), name === 'Selected wireframe toast', label);
        }
        if (decorationSelection) {
          assert.equal(code.includes('"drawStateIcon"'), name === 'Selected wireframe states', label);
          assert.equal(code.includes('"fovSector"'), name === 'Selected robot markers', label);
          assert.ok(!code.includes('"batteryText"'), label);
        }
        if (widgetSelection) {
          assert.ok(code.includes('"textLines"'), label);
          assert.equal(code.includes('"batteryText"'), name === 'Selected monitoring widget', label);
          for (const widget of ['drawMapLegend', 'listRows', 'tableData', 'rng', 'drawThermal', 'insightData', 'compactRobot', 'drawState', 'signalText']) {
            assert.ok(!code.includes(JSON.stringify(widget)), `${label}: ${widget}`);
          }
        }
        if (selectedLayout) {
          // These functions share a source module. Keep their names so the test can detect unused implementations inside it.
          for (const [shape, layout] of [...flowSamples, ...quantitySamples, ...tableSamples]) {
            assert.equal(code.includes(JSON.stringify(layout)), layout === selectedLayout, `${label}: ${layout}`);
            assert.equal(code.includes(JSON.stringify(shape + 'Texts')), layout === selectedLayout, `${label}: ${shape}Texts`);
          }
          if (screenSamples.some(([, layout]) => layout === selectedLayout)) {
            for (const [, layout] of screenSamples) assert.equal(code.includes(JSON.stringify(layout)), layout === selectedLayout, label);
          }
          if (tableSamples.some(([, layout]) => layout === selectedLayout)) {
            assert.equal(code.includes('"renderSequence"'), name === 'sequence', label);
            assert.equal(code.includes('"renderTable"'), name === 'table', label);
          }
        }
        const {draw: render} = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
        const result = await render();
        for (const [name, target] of outputAdapters) {
          if (!source.includes(`'svg-diagram${name.slice(1)}'`)) continue;
          // This public entry re-exports the implementation used by the fixture.
          const module = name === './pptx/bands/box' ? 'lib/pptx/box-band.js' : target.default?.replace(/^\.\/dist\//, '');
          assert.ok(module && has(module), `${label}: ${name} のアダプターが出力されていません`);
          testedOutputAdapters[bundler].add(name);
        }

        if (name === 'Selected Edge PPTX deck') {
          assert.deepEqual(result.issues, [], label);
          assert.deepEqual(result.slides.map((slide: {native: number; pictures: number}) => [slide.native, slide.pictures]), [[1, 0], [1, 0]], label);
          assert.equal(result.slides[1].columns.length, 2, label);
          assert.deepEqual([...result.pptx.subarray(0, 4)], [0x50, 0x4b, 3, 4], label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selected Edge PPTX table') {
          assert.deepEqual(result.issues, [], label);
          assert.equal(result.native, 1, label);
          assert.equal(result.pictures, 0, label);
          assert.deepEqual([...result.pptx.subarray(0, 4)], [0x50, 0x4b, 3, 4], label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selective PPTX image') {
          assert.deepEqual(result.fallbacks, [{type: 'image', id: 'picture'}], label);
          assert.equal(result.verdict.ok, true, label);
          const pptx = new TextDecoder().decode(result.pptx);
          assert.match(pptx, /<p:pic>/, label);
          assert.match(pptx, /name="anchor-picture"/, label);
          assert.match(pptx, /data:image\/png;base64,/i, label);
          assert.doesNotMatch(code, /@resvg|HarfBuzz/, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name.startsWith('Selective PPTX')) {
          assert.deepEqual(result.fallbacks, [], label);
          assert.equal(result.verdict.ok, true, label);
          const expected = name === 'Selective PPTX Table' ? /<a:tbl>[\s\S]*>Done<\/a:t>/
            : (name === 'Selective PPTX Caption' || name === 'Selective PPTX Banner') ? /<p:sp>[\s\S]*>Review<\/a:t>/ : /<p:grpSp>[\s\S]*>Review<\/a:t>/;
          const slide = new TextDecoder().decode(result.pptx);
          assert.match(slide, expected, label);
          if (/^Selective PPTX (Cause|States|Tree)$/.test(name)) {
            assert.match(slide, /<p:cxnSp>[\s\S]*?<a:stCxn id="\d+" idx="\d+"\/>[\s\S]*?<a:endCxn id="\d+" idx="\d+"\/>/, label);
          }
          if (name === 'Selective PPTX Swimlane') assert.match(slide, /name="swimlane[^"]*"[\s\S]*name="lanes"/, label);
          if (name === 'Selective PPTX Legend') assert.match(slide, /name="legend-and-arc"/, label);
          if (name === 'Selective PPTX') assert.match(slide, /<p:cxnSp>[\s\S]*?name="row-arrow-0"/, label);
          assert.doesNotMatch(code, /@resvg|HarfBuzz/, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selective HTML image') {
          assert.deepEqual(result.fallbacks, [{type: 'image', id: 'picture'}], label);
          assert.equal(result.verdict.ok, true, label);
          assert.match(result.html, /<svg[\s\S]*<image\b[^>]*href="data:image\/gif;base64,/i, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (['Selective HTML', 'Selective HTML grid', 'Selective HTML row', 'Selective HTML group'].includes(name)) {
          assert.match(result.html, /class="sd-b"[\s\S]*>Review<\/div>/, label);
          assert.doesNotMatch(result.html, /<svg|<table/, label);
          assert.doesNotMatch(code, /<table style=/, label);
          assert.deepEqual(result.fallbacks, [], label);
          assert.equal(result.verdict.ok, true, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selective HTML caption') {
          assert.match(result.html, /class="sd-t"[^>]*>Review<\/div>/, label);
          assert.doesNotMatch(result.html, /class="sd-b"|<svg\b/, label);
          assert.deepEqual(result.fallbacks, [], label);
          assert.equal(result.verdict.ok, true, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selective HTML banner') {
          assert.match(result.html, /class="sd-t"[^>]*>Review<\/div>/, label);
          assert.match(result.html, /class="sd-b"/, label);
          assert.doesNotMatch(result.html, /<svg\b/, label);
          assert.deepEqual(result.fallbacks, [], label);
          assert.equal(result.verdict.ok, true, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selective HTML table') {
          assert.match(result.html, /<table style=[\s\S]*<th scope="col"[\s\S]*>Review<\/div>/, label);
          assert.doesNotMatch(result.html, /<svg/, label);
          assert.deepEqual(result.fallbacks, [], label);
          assert.equal(result.verdict.ok, true, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selective HTML overlay') {
          assert.match(result.html, /class="sd-t[^"]*"[^>]*>Review<\/div>/, label);
          assert.doesNotMatch(result.html, /<text\b/, label);
          assert.deepEqual(result.fallbacks, [{type: 'curve'}], label);
          assert.equal(result.verdict.ok, true, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Selected table spec on Edge') {
          assert.equal(result.ok, true, label);
          assert.doesNotMatch(result.svg, /<text\b/, label);
          assert.match(result.svg, /aria-label="Review"/, label);
          assert.match(result.svg, /<use href="#sd-glyph-/, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (catalog) {
          if (name === 'Spec catalog: table') assert.ok(result.verdict.warnings.some((warning: string) =>
            warning.startsWith('[rowheader-tone-collides]') && warning.includes('check --explain rowheader-tone-collides')), label);
          assert.match(result.svg, /<svg\b/, label);
          assert.match(result.svg, /<text\b/, label);
          assert.deepEqual(result.xml, [], label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        if (name === 'Spacer') {
          assert.match(result.svg, /viewBox="0 0 940 48"/, label);
          assert.doesNotMatch(result.svg, /<text\b/, label);
          assert.deepEqual(result.xml, [], label);
          assert.equal(result.verdict.ok, true, label);
          console.log(`${label}: ${bytes} bytes`);
          continue;
        }
        assert.match(result.svg, name === 'Sankey' ? /<text[^>]*>Review 5<\/text>/ : name === 'funnel' ? /<text[^>]*>Review +1<\/text>/ : name === 'Composer Arrow diagram' ? /<text[^>]*>Review 3<\/text>/ : /<text[^>]*>Review<\/text>/, label);
        if (name === 'Comic' || name === 'Comic + browser measurer') assert.match(result.svg, /data-comic="1x2"/, label);
        if (name === 'Chat' || name === 'Chat + browser measurer') assert.match(result.svg, /data-chat="screen"/, label);
        if (name === 'Image') {
          assert.match(result.svg, /<image [^>]*href="data:image\/gif;base64,/);
          assert.doesNotMatch(code, /\bBuffer\b/, label);
        }
        if (name === 'Selected wireframe states') assert.match(result.svg, /古い情報/, label);
        if (name === 'Selected robot markers') assert.match(result.svg, /ロボット A/, label);
        if (name === 'RACI table') assert.ok(!/fmea\(\)|qfd\(\)|whyWhyTree\(/.test(code), label);
        if (name === 'Selected fault tree spec with legend') assert.match(result.svg, /OR gate/, label);
        if (name === 'Basic wireframe') assert.ok(result.verdict.warnings.some((warning: string) => warning.includes('check --explain wf-callout-no-note')), label);
        if (name === 'bracket') assert.match(result.svg, />範囲<\/text>/, label);
        if (name === 'callout') assert.match(result.svg, />注意<\/text>/, label);
        if (name === 'branch') assert.match(result.svg, />次へ<\/text>/, label);
        if (name === 'Connect') assert.deepEqual(result.verdict.findings.filter((finding: {rule: string}) => finding.rule.startsWith('graph-')).map((finding: {rule: string}) => finding.rule), ['graph-orphan-node', 'graph-disconnected'], label);
        if (name === 'Cause') assert.equal(result.verdict.findings.filter((finding: {rule: string}) => finding.rule === 'toc-legend-suggested').length, 1, label);
        if (name === 'Caption and spacer') assert.match(result.svg, /<title id="svg-title">Review<\/title>/, label);
        if (name === 'Document findings') {
          assert.ok(result.verdict.warnings.some((warning: string) => warning.includes('check --explain doc-width')), label);
          assert.ok(result.verdict.warnings.some((warning: string) => warning.includes('check --explain glyph-missing')), label);
        }
        if (name === 'Gantt') {
          assert.match(result.svg, />第一段階<\/text>/, label);
          assert.match(result.svg, />基準日<\/text>/, label);
          assert.match(result.svg, />公開<\/text>/, label);
          assert.match(result.svg, /<path d="M[\d,]+ L[\d,]+ L[\d,]+ L[\d,]+ z"[^>]*stroke-width="2"/, label);
          assert.match(result.svg, /<path d="M[\d,]+ L[\d,]+ L[\d,]+ L[\d,]+"[^>]*stroke-width="1.5"/, label);
        }
        if (name === 'Box') assert.ok(result.verdict.findings.some((finding: {rule: string}) => finding.rule === 'box-size-ignored'), label);
        if (name === 'Spotlight') assert.deepEqual(result.laidOut.laidOut.map((band: {dim?: boolean}) => band.dim), [false, true], label);
        if (name === 'Palette') assert.match(result.svg, /<rect\b[^>]*fill="#d6eeea"/, label);
        if (name === 'Slide fill') {
          assert.equal(result.width, 640, label);
          assert.ok(result.fontScale > 1 && result.height <= 200, label);
        }
        if (name === 'Node and stat') assert.match(result.svg, /出典: Report/, label);
        if (name === 'Composer Canvas') assert.ok(result.verdict.findings.some((finding: {rule: string}) => finding.rule === 'canvas-region-empty'), label);
        if (name === 'funnel') assert.ok(result.verdict.findings.some((finding: {rule: string}) => finding.rule === 'funnel-values-rise'), label);
        if (name === 'Row loop-back' || name === 'Selected steps spec') assert.match(result.svg, /Retry/, label);
        if (name === 'Selected table spec') assert.match(result.svg, /<desc id="svg-desc">表: 列 Review<\/desc>/, label);
        if (name === 'Prepared table spec with description') assert.match(result.svg, /<desc id="svg-desc">表: 列 Review<\/desc>/, label);
        else assert.deepEqual(result.xml, [], label);
        assert.equal(result.verdict.ok, true, label);
      }
      console.log(`${label}: ${bytes} bytes`);
    }
  }
  async function buildNode(source: string, external: string[] = [], keepNames = false) {
    writeFileSync(entry, source);
    const es = await esbuild({absWorkingDir: consumer, entryPoints: [entry], bundle: true, minify: true,
      platform: 'node', format: 'esm', keepNames, write: false, metafile: true, external});
    const ssr = await viteBuild({root: consumer, configFile: false, logLevel: 'silent',
      esbuild: {keepNames}, resolve: {preserveSymlinks: true}, ssr: {noExternal: ['svg-diagram'], external},
      build: {ssr: entry, target: 'node22', write: false, minify: 'esbuild'}});
    const [nodeBundle] = es.outputFiles;
    const [esOutput] = Object.values(es.metafile.outputs);
    const [ssrChunk] = ssr.output;
    assert.ok(nodeBundle && esOutput);
    assert.equal(ssrChunk.type, 'chunk');
    const esChunks: [JsChunk] = [{fileName: 'entry.mjs', code: nodeBundle.text}];
    const ssrChunks: [JsChunk, ...JsChunk[]] = [ssrChunk, ...ssr.output.slice(1).filter((output: {type: string}) => output.type === 'chunk')];
    return [
      ['esbuild', Object.entries(esOutput.inputs).filter(([, info]) => info.bytesInOutput > 0).map(([file]) => file), esChunks],
      ['Vite', Object.entries(ssrChunk.modules).filter(([, info]) => info.renderedLength > 0).map(([file]) => file), ssrChunks],
    ] as const;
  }

  // The bundled source loader has moved away from its sibling modules. Resolve the
  // published DSL here so the on-disk diagram can also be loaded by that bundle.
  writeFileSync(diagramFile, `
    import {diagram, box} from ${JSON.stringify(pathToFileURL(require.resolve('svg-diagram')).href)};
    export default () => diagram({theme: 'blue'}).add(box({title: 'Review'}));
  `);
  writeFileSync(path.join(consumer, '.svg-diagram.json'), '{"measure":"font"}');
  const backends = ['harfbuzzjs', 'playwright', 'playwright-chromium', '@resvg/resvg-js'];
  const markdownDeps = ['markdown-it', 'unified', 'remark-parse', 'remark-rehype', 'rehype-stringify'];
  for (const dependency of ['harfbuzzjs', '@resvg/resvg-js', ...markdownDeps]) {
    const link = path.join(consumer, 'node_modules', dependency);
    mkdirSync(path.dirname(link), {recursive: true});
    symlinkSync(path.join(root, 'node_modules', dependency), link, 'junction');
  }
  for (const {name, source, budget, check, exclude = []} of nodeDrawCases) {
    for (const [bundler, files, chunks] of await buildNode(source, [...backends, ...markdownDeps])) {
      const label = `${bundler} (Node): ${name}`;
      const bytes = chunks.reduce((total, chunk) => total + Buffer.byteLength(chunk.code), 0);
      assert.ok(bytes <= budget[bundler], `${label} が ${budget[bundler]} バイトを超えています (${bytes})`);
      const has = (filename: string) => files.some(file => ('/' + file.replaceAll('\\', '/')).endsWith('/' + filename));
      for (const filename of exclude) assert.ok(!has(filename), `${label} に ${filename} が残っています`);
      if (name === './markdown') checkMarkdownBundle(bundler, files, label);
      const output = mkdtempSync(path.join(consumer, 'node-bundle-'));
      // Markdown-it and VitePress start the published worker as a separate Node process.
      symlinkSync(path.join(root, 'dist/lib/render-sync-worker.js'), path.join(output, 'render-sync-worker.js'), 'file');
      for (const chunk of chunks) {
        const file = path.join(output, chunk.fileName);
        mkdirSync(path.dirname(file), {recursive: true});
        writeFileSync(file, chunk.code);
      }
      const [main] = chunks;
      const {draw} = await import(pathToFileURL(path.join(output, main.fileName)).href);
      check(await draw(), label);
      console.log(`${label}: ${bytes} bytes`);
    }
  }

  // Source files resolve their palette in their own DSL import. The full spec renderer in ./render bundles the DSL itself.
  for (const [bundler, files] of await buildNode("export {renderSpec} from 'svg-diagram/render';", backends)) {
    assert.ok(files.some(file => file.replaceAll('\\', '/').endsWith('/brand-palette.js')), `${bundler} (Node): ./render の renderSpec に brand-palette.js が必要です`);
  }

  function checkMarkdownBundle(bundler: string, files: string[], label: string): void {
    assert.ok(files.some(file => file.replaceAll('\\', '/').endsWith('/render-source-file.js')), label);
    assert.ok(!files.some(file => /\/lib\/(?:(?:spec(?:-render)?|raster)\.js$|spec-parts\/)/.test(file.replaceAll('\\', '/'))), label);
    if (bundler === 'Vite') {
      assert.ok(!files.some(file => /[/\\](?:(?:cdp-)?browser|slide-budget(?:-live)?)\.js$/.test(file)), `${label}: optional browser or Slidev code is in the initial chunk`);
    }
  }

  const nodeSpecCases = await buildNode(nodeSpecSource, ['harfbuzzjs']);
  for (const [bundler, files, [{code}]] of nodeSpecCases) {
    const label = `${bundler} (Node): Selected table spec`;
    assert.deepEqual(bandModules(files), ['table.js'], label);
    const has = (name: string) => files.some(file => file.replaceAll('\\', '/').endsWith('/' + name));
    for (const file of ['spec-selective-node.js', 'node-measure.js', 'font-metrics.js', 'bands/table.js']) assert.ok(has(file), `${label}: missing ${file}`);
    for (const file of [...legacy, 'lib/spec.js', 'spec-render.js', 'measure.js', 'png.js', 'raster.js', 'bands/gantt.js', 'bands/box.js']) {
      assert.ok(!has(file), `${label}: unexpected ${file}`);
    }
    assert.ok(!files.some(file => /[/\\](?:playwright[^/\\]*|@resvg)[/\\]/.test(file)), label);
    assert.ok(!/(?:from\s*|import\(\s*)["'](?:playwright|@resvg\/)/.test(code), label);
    const output = path.join(consumer, `table-${bundler}.mjs`);
    writeFileSync(output, code);
    const {draw} = await import(pathToFileURL(output).href);
    const result = await draw();
    assert.equal(result.ok, true, label);
    assert.match(result.svg, /<text[^>]*>Review<\/text>/, label);
    const bytes = Buffer.byteLength(code);
    // 119500 -> 119700: the Node selective renderSpec takes idPrefix / inline (ADR 0012 D2), which brings the id rewriter (lib/svg-ids.ts) into this bundle
    // 119700 -> 119800 (measured 119706): the shared rule catalog grows (ADR 0086's bpmn-deprecated)
    // 119800 -> 120700 (measured 120696): text-narrow-wrap (narrow-wrap-findings.ts) joins the spec findings; its Japanese message is escaped in the bundle
    // (measured 120812, ADR 0088 U2)
    // 120832 -> 120896 (measured 120838): the legend identical-swatch check (verify-legend-swatch.ts) joins the spec findings (ADR 0088 U6)
    // (measured 121075/115886, ADR 0088 U4)
    // 121088 -> 121152 (measured 121101): U4 and U6 together
    // 121152 -> 121280 (measured 121271): ADR 0088 U9 + U4/U8 merged
    // 121280 -> 122176 (measured 122130): check both color schemes after rendering auto specs (ADR 0023 D4, PR #539 M1, owner-approved 2026-12-03)
    // esbuild 122176 -> 123966 (measured 123666, ADR 0091 A1、オーナー承認 2026-12-10).
    // esbuild 123966 -> 124565 (measured 124265, 画面写真の注記（PR #583）、オーナー承認 2026-12-11).
    // esbuild 124565 -> 125398 (measured 125098, 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11).
    // ADR 0112、要オーナー承認: esbuild 125398 -> 125953 (measured 125653)
    // ADR 0114、要オーナー承認: esbuild 125953 -> 129906 (measured 129606)
    // ADR 0114、要オーナー承認: Vite 122176 -> 124543 (measured 124243)
    // 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: esbuild 129906 -> 130270 (measured 129970)
    // 英字の札の語の断片を測る（PR #626）、オーナー承認 2026-12-20: Vite 124543 -> 124915 (measured 124615)
    // 文字の大きさに合わせたチップとレビュー修正（PR #631、#630 を取り込んだあと）、オーナー承認 2026-12-20: esbuild 130270 -> 130596 (measured 130296)
    // 文字の大きさに合わせたチップとレビュー修正（PR #631、#630 を取り込んだあと）、オーナー承認 2026-12-20: Vite 124915 -> 125243 (measured 124943)
    // 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: esbuild 129906 -> 130239 (measured 129939)
    // 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20: Vite 124543 -> 124884 (measured 124584)
    // 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 130270 -> 130820 (measured 130520)
    // 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 124915 -> 125469 (measured 125169)
    // 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 130270 -> 130958 (measured 130658)
    // 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 124915 -> 125609 (measured 125309)
    // 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: esbuild 130958 -> 131276 (measured 130976)
    // 幅の文を spec の width で言う・main（#631）の取り込み（PR #634）、オーナー承認 2026-12-20: Vite 125609 -> 125929 (measured 125629)
    const budget = bundler === 'esbuild' ? 147735 : 137910; // ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: esbuild 131276 -> 147016 (measured 147016); ADR 0095 D8(main を取り込んだ後。2026-12-10 にオーナーが承認した増分と同じ大きさ)、要オーナー確認: Vite 125929 -> 137192 (measured 137192); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: esbuild 147016 -> 147735 (measured 147735); ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: Vite 137192 -> 137910 (measured 137910)
    assert.ok(bytes <= budget, `${label}: ${bytes} bytes exceeds ${budget}`);
    console.log(`${label}: ${bytes} bytes`);
  }

  writeFileSync(pictureFile, Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64'));
  const imageCases = await buildNode(imageSource, [], true);
  for (const [bundler, files, [{code}]] of imageCases) {
    const label = `${bundler} (Node): Image`;
    assert.deepEqual(bandModules(files), ['image-node.js', 'image.js'], label);
    const has = (name: string) => files.some(file => file.replaceAll('\\', '/').endsWith('/' + name));
    for (const file of ['bands/image-node.js', 'image-file.js', 'emit-image.js']) assert.ok(has(file), `${label}: missing ${file}`);
    for (const file of [...legacy, 'dsl/io.js', 'layout-connect.js', 'bands/box.js']) assert.ok(!has(file), `${label}: unexpected ${file}`);
    assert.ok(code.includes('"resolveImageBand"'), label);
    assert.ok(!code.includes('"resolveImages"'), label);
    const {draw} = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
    const result = await draw();
    assert.match(result.svg, /<image [^>]*href="data:image\/gif;base64,/);
    assert.deepEqual(result.xml, []);
    assert.equal(result.verdict.ok, true);
    recordBandModules(bundler, files);
    const bytes = Buffer.byteLength(code);
    // 70000 -> 85728 (measured esbuild 85428 / Vite 84476, 画面写真の注記（PR #583）、オーナー承認 2026-12-11)
    // esbuild 85728 -> 86235 (measured 85935, 色分けのトーン c1〜c6（ADR 0109 U1、削ったあと）、オーナー承認 2026-12-11).
    assert.ok(bytes <= 86239, `${label}: ${bytes} bytes exceeds 86239`); // ADR 0095 C5・C6(デッキ全体の検査と accept)、要オーナー承認: 86235 -> 86239
    console.log(`${label}: ${bytes} bytes`);
  }

  const mathCases = await buildNode(mathSource);
  for (const [bundler, inputs, [{code}]] of mathCases) {
    const label = `${bundler} (Node): Math`;
    assert.deepEqual(bandModules(inputs), ['math.js'], label);
    const files = inputs.map(file => file.replaceAll('\\', '/'));
    assert.ok(files.some(file => file.endsWith('/bands/math.js')), `${label}: missing selective math entry`);
    assert.ok(files.some(file => file.endsWith('/math-tex.js')), `${label}: missing TeX conversion`);
    for (const file of ['dsl/io.js', 'layout-handlers.js', 'verify-handlers.js', 'emit-handlers.js', 'emit-figures.js', 'image-file.js', 'bands/image-node.js', 'layout-connect.js', 'gantt.js']) {
      assert.ok(!files.some(input => input.endsWith('/' + file)), `${label}: unexpected ${file}`);
    }
    assert.ok(!files.some(file => file.includes('/mathjax-full/')), `${label}: MathJax must be loaded at runtime`);
    const bytes = Buffer.byteLength(code);
    const budget = bundler === 'esbuild' ? 62000 : 85000;
    assert.ok(bytes <= budget, `${label}: ${bytes} bytes exceeds ${budget}`);
    const output = path.join(consumer, `formula-${bundler}.mjs`);
    writeFileSync(output, code);
    const {draw} = await import(pathToFileURL(output).href);
    // Even the first bundle can be imported before MathJax is installed in the consumer.
    const mathjaxPath = path.join(consumer, 'node_modules/mathjax-full');
    if (bundler === 'esbuild') symlinkSync(path.dirname(require.resolve('mathjax-full/package.json')), mathjaxPath, 'junction');
    const drawn = await draw();
    assert.match(drawn.svg, /<g data-math=""[^>]*aria-label="Square"[^>]*>[\s\S]*?<path /);
    assert.deepEqual(drawn.xml, []);
    assert.equal(drawn.verdict.ok, true);
    recordBandModules(bundler, files);
    console.log(`${label}: ${bytes} bytes`);
  }

  const bandEntries = publicEntries
    .filter(([name]) => name.startsWith('./bands/'));
  for (const [bundler, seen] of Object.entries(testedBandModules)) {
    const missing = bandEntries.filter(([, conditions]) =>
      !seen.has(path.basename(conditions.default ?? conditions.node ?? ''))).map(([name]) => name);
    assert.deepEqual(missing, [], `${bundler}: 未描画の帯の公開入口`);
  }

  for (const [bundler, seen] of Object.entries(testedOutputAdapters)) {
    const missing = outputAdapters.map(([name]) => name).filter(name => !seen.has(name));
    assert.deepEqual(missing, [], `${bundler}: 未描画の HTML・PPTX アダプターの公開入口`);
  }

  const deck = await esbuild({absWorkingDir: root, entryPoints: ['dist/lib/deck-load.js'], bundle: true,
    packages: 'external', platform: 'node', format: 'esm', write: false, metafile: true});
  assert.ok(Object.keys(deck.metafile.inputs).every(file => !file.replaceAll('\\', '/').includes('/pptx/')),
    'デッキの読み込みに PPTX のコードが含まれています');
} catch (error) {
  if (!(error instanceof ExportClassificationError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(consumer, {recursive: true, force: true});
}
