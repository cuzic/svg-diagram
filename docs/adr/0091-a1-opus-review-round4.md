# ADR 0091 追補 A1 レビュー(Opus、round 4)

対象: `docs/adr/0091-brand-palette.md` の「追補 A1」。ブランチ `docs/adr-0091-a1` @ a2977fae
照合したコード: `origin/feat/palette-u2a` @ d307158e(PR #546)

## 結論

収束した。ファイルの形は正しく、本文の D1〜D5 で変わったのは D1 の 1 行(追補を指す注)だけ。round 3 の B1、m1、m2 と nit 6 件はどれも直った。新しい Blocker と Major は無い。残りは nit 3 件で、直さなくても実装者が迷うことはない。

## ファイルの形(実行)

- `grep -n '^## \|^### ' docs/adr/0091-brand-palette.md` の見出しの並び:

  ```
  ## 背景 / ## コードで確かめたこと / ## spike の結果
  ## 決定(案)  ### D1 … ### D5
  ## 代替案
  ## 追補 A1  ### 背景 / ### A1-1 / ### A1-2 / ### A1-3 / ### 代替案
  ## オーナーの決定
  ```

  - `## 追補 A1` は 1 つ。
  - `## 代替案` は本文に 1 つ、`### 代替案` は追補に 1 つで、それぞれの階層に 1 つずつ。
  - 追補の中に、本文の D3〜D5 の写しは残っていない。
- `git diff origin/main -- docs/adr/0091-brand-palette.md` の hunk は 3 つで、消えた行は 2 行だけ。
  - `@@ -1,6 +1,6 @@`: 状態の行。追補が提案であることを足し、「実装は未着手」を消した(n3)。
  - `@@ -50,7 +50,7 @@`: D1 の優先順位の項の末尾に「(作る関数は呼び出し側が渡す。追補 A1-1)」を足した。
  - `@@ -157,8 +157,83 @@`: 追補の追加だけ。
  - D2〜D5、D4 のしきい値、本文の代替案は、1 文字も変わっていない。

## round 3 の指摘

| 指摘 | 状態 | 確かめたこと |
|---|---|---|
| B1(追補が 2 つ) | 直った | 上の「ファイルの形」。A1-2 の規則は 2 つの測り方の両方を満たすもの(205 行)だけになり、丸めた色だけの古い規則は無くなった。PPTX の「記録した値を使う」、知らせ方、`auto`、A1-3、追補の代替案もそろっている |
| m1(`assemble()` の段) | 直った | 「段ごとにその場で返す」と書き、作る関数が無いことと `theme` との併用を「schema の検査と同じ段」で出すとした。`paletteMaker` は `PartOptions`(`lib/spec-selective.ts:25`)に置く。`PrepareOptions`(`:113`)と `SelectedFigureOptions`(`lib/pptx-selective-edge.ts:12`。`prepareSpecLayout` の引数の型から作る)はどちらもこれを含むので、`validateSpec` も作る関数を見られる |
| m2(設定から来た `palette`) | 直った | `prepareSpecLayout` が `SpecError` ではない誤りを投げ、U2b で `SpecProject` に `palette` を足す。作る関数に `theme` を渡さない(A1-1 の 1 項目目)ので、D1 の「設定は図の `theme` より優先」とも合う |
| n1(`renderBandsHtml`) | 直った | 「`./html/selective`。`./html/bands` の adapter と合わせて使う」 |
| n2(`lintSvg`) | 直った | `geometryChecks` になった(置き場所の書き方は n2 の新しい指摘) |
| n3(`levels` 2〜9) | 直った | 「`shadeOps(1)`〜`shadeOps(6)` の値すべて」 |
| n4(`pyramid` の 0 件) | 直った(数字に新しい nit) | 「`pyramid` を調べる検査(`svg-lint`、丸めない)では 0 件」 |
| n5(WCAG の比の測り方) | 直った | 「丸めた色で測る。同じなら `bg`」 |
| n6(受け取らない入口、`exclude` の外し方) | 直った | 表に `./html`、`./html/overlay`、`./png`、`./zip`、`./markdown-it`、`./vitepress` の行。A1-3 に「U2b で外す」 |

## A1 の全体を読み直して確かめたこと

- **A1-1 の入口の表と `package.json`**: 描く入口はすべて表のどれかの行に入っている。round 1〜3 の metafile の結果とも合う。表に無い export は、帯や部品を作るだけで描かないので、`palette` を受け取らない。該当するのは `./bands/*`、`./compose/*`、`./spec/parts/*`、`./measure/*`、`./spotlight`、`./slide-fill`、`./verify/document`、`./wireframe/*`、`./plugin`、`./schema/*.json`。
- **誤りの流れ**: 帯を直接渡す入口は「最初に作る関数」、spec は「schema と同じ段」、設定は `prepareSpecLayout` と、3 つの経路で別々に決めてあり、どれも実物の流れに置ける。
- **A1-2 の規則**: round 3 の総当たり(696,320 通り)の結果は変わらない。候補が無い組は 0 件、両方の測り方での違反も 0 件。候補が無いときの選び方と、同じ値のときの扱いも決まった。
- **受け入れ条件**: 合格が 2 つに決まり、不透明度の集合はコードから組み立てられる。`#06c755`、`#33bb00`(`levels: 5`)、`#00dd66`(0.6)の 3 つの例も具体的。

## 指摘

### n1(nit): `pyramid` の「14 件」は、グラフも含めた数

- 根拠: A1-2 の「揃えると、丸めた色で 70 に届かなかった 14 件だけ選ぶトークンが変わる」は `pyramid` の文脈にある。しかし 14 件は、グラフの不透明度も含めた全体の数(round 3)。`pyramid` の 6 段(`SHADES`)に限ると、4096 色 × `base` 5 × 明暗では 1 件。
- 直し方: 「`pyramid` の不透明度では 1 件(グラフの不透明度を含めると 14 件)」にする。

### n2(nit): `geometryChecks` の置き場所と、spec に無い `day`

- 根拠:
  - A1-2 の「`lib/svg-lint.ts` の `geometryChecks`」は、置き場所が違う。`geometryChecks` は `lib/geometry-checks.ts:8` にあり、`lib/svg-lint.ts:29` の `lintGeometry` を包む。
  - A1-1 の spec の項には「図の `palette` と `theme` / `day` の併用」とあるが、spec の schema には `theme` しか無い(`lib/spec-schema.ts:17`)。
- 直し方: 「`lib/geometry-checks.ts` の `geometryChecks`(`svg-lint.ts` の `lintGeometry`)」にする。spec の項は「`theme`」だけにする。

### n3(nit): 状態の行から「実装は未着手」が消えた理由を書く

- 根拠: diff の 1 つ目の hunk。U1(`lib/brand-palette.ts`)は `origin/main` に入っているので、消したこと自体は正しい。ただ、本文の変更は D1 の注だけという約束の外にある。
- 直し方: 追補の状態の行か、コミットの説明に「U1 は実装済み、U2a は PR #546」と 1 文残す。直さなくてもよい。

## 判定

converged: yes (Blocker 0 / Major 0 / Minor 0 / nit 3)
