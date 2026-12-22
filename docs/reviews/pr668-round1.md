# PR #668 レビュー（1 回目）: PowerPoint で空白で折り返した行の行末に空白を残す

対象: `fix/pptx-wrap-space`（8d71e7ee, f5d8deb1）、base `origin/main`（d61d14f6）
見た範囲: `lib/pptx/text.ts`（`breakSpaces`・`paragraphsOf`）、`lib/pptx/table.ts`（`tableXml`）、テスト 1 件、golden。
折り返しの側は `lib/wrap.ts`（`wrapStyledAtoms`・`wrapAtoms`・`wrapBalanced`）、`lib/layout-text.ts`（`styledAtoms`・`lineSpans`）、`lib/seq-table-text.ts`。
ほかの出力（`lib/pptx/*`）で、元の文字列を持っていて同じように空白を落としているものも探した。

## 結果

| 区分 | 件数 |
|---|---|
| Blocker | 0 |
| Major | 0 |
| Minor | 4 |
| nit | 3 |

**収束（Blocker 0・Major 0）。**

## 確かめたこと

- `node_modules/.bin/biome lint .`: エラー 0（warning 28・info 16。どれもこの PR の前からある）。
- `node_modules/.bin/tsc --noEmit -p .`: 通る。
- `node --test test/pptx*.test.ts`: 118 件中 pass 114、fail 0、skip 4。
- ファズ（スクラッチ `fuzz.ts`）: 3 万通りの文字列 × モード 3 つ（char / phrase / bunsetsu）× 折り返し 3 種（箱の `wrapStyledAtoms`、セルの `wrapAtoms`、`wrapBalanced`）。
  - 文字の材料: 英単語、空白（1〜2 個）、U+3000、NBSP、タブ、`\n`、、。「」ー、長い語、`a-b-c-d-e`、カタカナ。
  - `hang` は 0 と 14 の両方。
  - 次の 4 つの不変条件が破れた例は 0 件だった。
    - 変わるのは行末に `' '` を 1 つ足すことだけ。
    - 最後の行には足さない。
    - 元から空白で終わる行には足さない。
    - 次の行が空白で始まることはない。
  - 3 つの折り返しは、どれも元の文字列の順に行を出していた。
    - ぶら下げ（ADR 0120）、禁則で送る処理（`pushOut`・`dropped`）、孤立した 1 文字の修正（`between`）、長い語の分割を含む。
    - 空白以外の字を落としたり入れ替えたりする出力はなかった。
    - そのため「順に並んでいるのに位置がずれる」誤検出は起きない。
- 実際の流れ（スクラッチ `pipe.ts`、`renderDiagram` → `planSlide`）:
  - `lineSpans` の行で、足した空白が最後の span に 1 回だけ入ることを確かめた（`[Run ][git revert][ then ][push][ to undo ]⏎[the merge commit]`）。
  - `lineSpans[k]` をつなぐと `lines[k]` になる。どちらも `wrapStyledAtoms` が行末の空白を取った後の同じ atom から作られる。そのため二重には数えない。
  - 長い語の途中で折った行（`Comma` / `nd`）には足さない。
  - ノードの行（`node-runs.ts`）は `text` が行をそのままつないだもの（`last.text += t.text`）。空白は見つからないので何も足さず、誤って足すこともない。
  - 省略（`…`）や `fit` の行、`nowrap` の 1 行は、今まで通り変わらない。
- 新しいテストの結合部分は、main で落ちることを確かめた。`texts.join('')` が `...the mergecommit safely` になる。

## Blocker

なし。

## Major

なし。

## Minor

### m1. 中央寄せ・右寄せの行で、行末の空白が PowerPoint の行の位置を変えるおそれ（未確認）

- 再現する入力:
  - `box({body: ['Undo with ', em.b('git'), ' revert now please ok'], align: 'right'})`（`diagram({theme: 'blue', width: 300})`）は `[Undo with ][git][ revert now please ]⏎[ok]` になる。
  - 中央寄せの箱、スタンプ（`plainBox` は `align: 'center'`・`wrap="none"`）、表の `align: 'center' | 'right'` のセルでも、同じように行末に空白が付く。
  - スタンプも `paragraphsOf` を通るので、この PR の対象に入っている。PR の説明には書かれていない。
- 何が起きるか（私の理解。確度は 5〜6 割）:
  - Word は、中央寄せ・右寄せの行末の空白をぶら下げて、位置の計算に入れない。
  - PowerPoint は、行末に空白を打つと中央寄せの字が左へ動く。そう振る舞うと記憶している。
  - `<a:br/>` の前の空白は、その行の中身なので数えられるおそれが高い。
  - 数えられた場合のずれ: 中央寄せの行は空白の半分（14px の字で約 2px）、右寄せの行は空白 1 つぶん（約 4px）。右寄せの行は、右端がほかの行と揃わなくなる。
- 起きないと考えていること（確度 8 割）:
  - `wrap="square"` の箱で、行末の空白のせいで PowerPoint がもう 1 回折り返すことはない。行末の空白は右の余白の外へはみ出してよい扱いで、`WRAP_SLACK_PX` の余裕もある。
  - `<a:noAutofit/>` なので、縮小にも効かない。
- 提案: S2 と同じように実機で 1 回確かめる。確かめるまでは、`algn="l"` の段落だけに足すのが安全。

### m2. 全角空白（U+3000）で折った行に、半角の空白を足している

- 再現する入力:
  - `box({body: '東京都　大阪府　名古屋市　福岡市　札幌市　仙台市'})`（`width: 240`）は `[東京都　大阪府 ]⏎[名古屋市　福岡市 ]⏎[札幌市　仙台市]` になる。
  - 行をつなぎ直すと `大阪府 名古屋市` になり、元の `大阪府　名古屋市` と違う。全角と半角が混ざる。
- 提案: 元の文字（`text[at]`）を足す。少なくとも U+3000 は U+3000 のまま残す。
  - 和文の組版では、全角空白の行末をどう扱うかは m1 と同じ問題になる。そのため、残さない判断もありうる。
  - その場合は、`/^[^\S\n]/` から U+3000 を外して足さない方が、元の文字列に忠実。

### m3. 表のバッジ（ADR 0114）は、元の文字列を持っているのに直していない

- 場所: `lib/pptx/table-band.ts` の `badgesXml`。`b.lines` から行を作っている。`c.text` があるのに `breakSpaces` を通していない。
- 再現する入力: 幅の狭い列にある 2 語のバッジ、たとえば `{badge: 'In review', tone: 'accent'}`（12 字以内）。`badgeBox` の `wrap` で `In` / `review` に分かれ、PowerPoint では `Inreview` になる。
- PR の説明で「元の文字列を持たないので対象外」とした出力（グラフの表、デッキ、ノード）には当たらない。
- ただし、バッジの字は中央寄せなので m1 の影響を受ける。直すなら m1 を決めてからにする。

### m4. テストが `lineSpans` の道（最後の span に空白を足す）を通っていない

- 新しいテストの箱は span のない題名だけ。
- たとえば `tail` を最初の span に付ける、あるいは付け忘れる誤りがあっても、テストは通ってしまう。
- 提案: `em.b('git')` などで span の境目の直後に折れる本文を 1 つ足す。そのうえで `<a:t>` の並び（`'git '` が太字の run にあること）を確かめる。

## nit

- n1. 書いた改行の前に空白がある文字列（`'a \nb'`）では、`a ` と空白が残る。害はないが、PR の説明の「書いた改行には足さない」とは少し違う。`/^[^\S\n]/` は改行の直前の空白にも当たる。`'a\t\nb'` も同じ。
- n2. タブや NBSP で折った行には `' '` を足すので、元の字と変わる。
  - NBSP で折り返すのは、この PR の前からの `splitAtoms` の問題。NBSP を `/\s/` の atom として切っている。
  - 再現する入力: `'git revert'` が狭い箱で 2 行になる。
- n3. `breakSpaces` の JSDoc は「text broken in order」と書いているが、実際には行どうしの間の空白（`\n` を含む）を飛ばして探している。「行の間に空白以外の字がない」と書いた方が正確。

## ほかの PowerPoint 出力の確認（直す対象がないもの）

- ノードの行（tree / cause / states の `nodeRunsOf`）、シーケンス（`LaidOutSeqMsg` など）、ピラミッド（`LaidOutPyramidLayer`）、comic / chat、表の見出し帯（`titleBar`）は、元の文字列を持っていない。直すには layout 側で文字列を渡す必要があり、この PR の外。
- 見出し帯も `band.title` は layout にしかなく、`LaidOutTable` には残っていない。
- スタンプ（`stampBadge` → `plainBox(rect, stamp, …, stampLines)`）は、`paragraphsOf` を通るので直っている（m1 を参照）。
