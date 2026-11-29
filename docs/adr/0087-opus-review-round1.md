# ADR 0087 Opus レビュー round 1

- 対象: `docs/adr/0087-cloud-box-and-assumption-marks.md`（基点 `origin/main` d82b038f、未コミットの初版）
- 判定: 条件付きで承認（Blocker 0・Major 2・Minor 11）。反映後は round 2 を回さず、U1 の実装で設計を確かめる（設計レビューは 1 回まで。仮承認）。
- 確かめたこと: 使わなければバイト列が変わらないこと（`measureNode` は `opts.tags` が空なら今の値、`renderBoxRect` は `dashed` 未指定なら今と同じ）。`dashed` と `dim` の優先順。`lib/tree.ts` は cloud が既に読んでいるので、`emit-tree.js`・`dsl/tree.js` を bundle の `exclude` に足しても成り立つこと。`gray-tone-collision`・`a11y-text-contrast`・凡例の検査は cloud を見ていないこと。`recolor` が `tspan` の `fill` も書き換えること。

## 指摘と反映

| ID | 重さ | 指摘 | 根拠 | 反映 |
|---|---|---|---|---|
| M1 | Major | ADR 0081 の上限（3 つ × 8 文字）では、既定の幅（`colW` 218、札の行に約 190px）ですぐ収まらないエラーになる。spec は幅の上限 940 で「広いキャンバスに」と言えない | `lib/cloud.ts:49-53`、`lib/tree.ts:84-86`、`lib/spec-kit.ts:28` | D1: cloud の札は 2 つまで・1 つ 4 文字まで（150px で必ず収まる）。前提も同じ。D5・D7 の上限を合わせた。2 行の折り返しは却下した案と Q4 に |
| M2 | Major | 「箱の幅は `colW` を超えない前提」は誤り。`wrap: 'bunsetsu'` で 1.5 倍まで広がり、今でも `gap` < 110 の図が描ける。素直に投げると後方互換に反する。`fill: true` の探索でも失敗になる | `lib/tree.ts:74-77`、`lib/cloud.ts:52-53`、`lib/slide-fill.ts:20-25` | D1・D5: 札を除いた幅では `gap` ≥ 110 で、札を含めると < 110 になるときだけ投げる。名前を出す箱は札の行がいちばん広い箱 |
| m1 | Minor | `lib/cloud.ts` などの行番号が基点と合わない | 各所 | 基点に合わせて直した |
| m2 | Minor | 「札のある箱が 1 つでもあれば 4 つとも高くなる」は誤り。同じ行の箱で本文の位置がずれる | `lib/cloud.ts:52`、`lib/tree.ts:91` | D1: B〜D' のどれかに札があれば 4 つとも `tagRowH` を空けて本文の位置をそろえる |
| m3 | Minor | `checkTags` の直し方の文が木専用（「…to sub」） | `lib/dsl/tree.ts:41,44`、`lib/spec-parts/mindmap.ts:29` | D3: 直し方の文と上限も引数に |
| m4 | Minor | `treeTagColors` の他の import 元が移動の表にない | `lib/pptx/tree.ts:17,106`、`test/tree-tags.test.ts:7` | D3: `emit-tree` から同じ名前で再 export |
| m5 | Minor | 札の正規化が `treeTags(TreeItem)` にしかない | `lib/tree.ts:38-40` | D3: `normalizeTags(tags)` を足して共有 |
| m6 | Minor | 一覧の札を 1 本の配列で持つと `tagRowSvg` と合わない | `lib/emit-tree.ts:45-49` | D2: `listTags` を前提ごとの `{tone, tags}[]` に |
| m7 | Minor | 文字の色の関数は `danger` 以外を accent にする | `lib/emit-cloud.ts:15` | D2: `'muted'` → `PALETTE.muted` の分岐を明記 |
| m8 | Minor | 一覧の札のはみ出しの数値、`snap4` によるベースラインのずれ、上のはみ出しの条件が不正確 | `lib/tree.ts:44`、`lib/badge.ts:91`、`lib/emit-common.ts:13` | D2: 一覧の札はそろえない（`Math.round`）。`up`・`down` の式と、間隔 `max(6, up + 2)`・高さの規則を書いた |
| m9 | Minor | `dim` のときの `tspan` と「,」の色が未定 | `lib/emit-cloud.ts:10,22` | D2: `dim` は `mutedNumbers` を見ず `tspan` なし。「,」は札の今の色 |
| m10 | Minor | エラーの箱の呼び方が既存と合わない。AGENTS.md はエラーを日本語と定める | `lib/dsl/cloud.ts:20`、`lib/cloud.ts:12` | D5: 新しい文言は日本語、箱は A〜D' で呼ぶ。既存の英語の文言は変えない |
| m11 | Minor | spec の箱の `tone` は既存の `BOX_TONE`、`text` は `maxLength` 120 を保つ、札の `rx` は小数になりうる | `lib/spec-kit.ts:75,82`、`lib/tree.ts:44` | D7・D6 に明記 |
