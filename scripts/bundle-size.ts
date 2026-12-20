import {readFileSync} from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {build} from 'esbuild';

const root = path.resolve(import.meta.dirname, '..');
// ./browser: 1140224 -> 1145960 (measured 1145660, ADR 0091 A1、オーナー承認 2026-12-10).
// ./browser: 1145960 -> 1146447 (measured 1146147, 担い手の色分け owners（ADR 0096 D4）、オーナー承認 2026-12-11).
// ./browser: 1148680 -> 1161494 (measured 1161194, ADR 0107、要オーナー承認).
// ./browser: 1161494 -> 1162393 (measured 1162093, 色分けのトーン c1〜c6 とレビュー修正（ADR 0109 U1）、オーナー承認 2026-12-11).
// ./browser: 1162393 -> 1162979 (measured 1162679, stat の色分けのトーン（ADR 0109 U2）、オーナー承認 2026-12-11).
// ./browser: 1162979 -> 1167465 (measured 1167165, 承認の札 approval の steps（ADR 0096 D4）、ADR 0096、要オーナー承認).
// ./browser: 1177563 -> 1178479 (measured 1178179, 承認の札は札のある間隔だけを広げる（ADR 0096 D4 の見直し）、ADR 0096、要オーナー承認).
// ./browser: 1178479 -> 1182313 (measured 1182013, 承認の札 approval の flowchart・swimlane・sequence（ADR 0096 D4）、ADR 0096、要オーナー承認).
// ./browser: 1182313 -> 1189524 (measured 1189224, 内蔵の人物とロボット（ADR 0117）、オーナー承認 2026-12-11).
// ./browser: 1189524 -> 1189839 (measured 1189539, badge のインクの中心合わせ（ADR 0118）、要オーナー承認).
// ./browser: 1189839 -> 1190739 (measured 1190585, 接続線のラベルが図の外に出たら線の反対側へ置き、入らなければ誤りにする、要オーナー承認).
// ./browser: 1190739 -> 1191062 (measured 1190762, #623 と #624（斜めの線の判定）を合わせた分、オーナー承認 2026-12-20).
// ./browser: 1191062 -> 1191389 (measured 1191089, 文字の大きさに合わせたチップとレビュー修正（PR #631）、オーナー承認 2026-12-20).
// ./browser: 1191062 -> 1192419 (measured 1192119, 下向きの branch() の扇の間隔（ADR 0069 D1 追補、PR #630）、オーナー承認 2026-12-20).
// ./browser: 1191062 -> 1191521 (measured 1191221, 幅に入らない図の文に内側の幅と通る width を書く・--strict の advisory の行、オーナー承認 2026-12-20).
// ./browser: 1191521 -> 1191823 (measured 1191523, 幅の文を spec の width で言う・main の取り込み（PR #634）、オーナー承認 2026-12-20).
// ./browser: 1192419 -> 1193051 (measured 1192751, 幅の文を spec の width で言う・main（#630）の取り込み（PR #634）、オーナー承認 2026-12-20).
// ./browser: 1193051 -> 1193512 (measured 1193212, 図の中の {ref:} の警告 ref-in-figure（PR #628）、オーナー承認 2026-12-20).
// ./browser: 1193512 -> 1194375 (measured 1194075, A5 シーケンスの参加者アイコンの拡大（PR #636）、オーナー承認 2026-12-20).
const limits: {'./browser': number} = JSON.parse(readFileSync(path.join(root, 'bundle-budget.json'), 'utf8'));
const budget = Number(process.env['SVG_DIAGRAM_BROWSER_BUDGET_BYTES'] ?? limits['./browser']);
if (!Number.isSafeInteger(budget) || budget <= 0) {
  throw new Error('./browser の予算が不正です。上限を正の整数（バイト）で指定してください');
}

const {outputFiles: [bundle]} = await build({
  absWorkingDir: root, entryPoints: ['lib/web.ts'], bundle: true, write: false,
  minify: true, format: 'esm', platform: 'browser',
});
if (!bundle) throw new Error('./browser のバンドルがありません。esbuild の設定を確認してください');
const bytes = bundle.contents.byteLength;
const gzip = gzipSync(bundle.contents).byteLength;

console.log('入口         バイト   gzip (バイト)   上限 (バイト)');
console.log(`./browser ${String(bytes).padStart(8)} ${String(gzip).padStart(14)} ${String(budget).padStart(15)}`);
if (bytes > budget) {
  console.error(`./browser が上限を ${bytes - budget} バイト超えました。追加された依存を確認してください`);
  process.exitCode = 1;
}
