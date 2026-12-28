# PR #749 レビュー round 1（#745 数字と助数詞を同じ行に置く、#746 valign: top の group に空きの指摘を出さない）

対象: `fix/counter-wrap`（5f8076bd）、base `origin/main`。
読んだもの: `lib/wrap.ts`（`runGlueOf`・`longestUnitWidth`・`wrapStyledAtoms` の長すぎる単位の戻し・`pushOut`・孤立文字の直し・
`keepDotWithWord`・`breakOverlongUnits`）、`lib/atoms.ts`（`splitAtoms`）、`lib/tree.ts:83`・`lib/deck-layout.ts:106`（`longestUnitWidth` の呼び手）、
`lib/layout-metrics.ts`（`unusedSpace`）、`lib/layout-group.ts`・`lib/layout-group-row.ts`・`lib/layout-areas.ts`（valign の扱い）、
`lib/dsl/affinity.ts`、`lib/types/containers.ts`、追加・変更されたテスト。

試したこと（worktree 内の一時 `.ts` で、1 文字 10px の `atomWidth`。main の `lib/wrap.ts` を一時ファイルに写して同じ入力を比べた。終わってから消した）:

| 入力（幅・mode） | main | この PR |
| --- | --- | --- |
| `相手と、2回目のお茶`（50・phrase） | 「2」/「回目」に分かれる | `2回目の` で 1 行。直った |
| `あいうえおかき3回す`（80・phrase） | `…3` / `回す` | `あいうえおかき` / `3回す`。よくなった |
| `合計は3回」です`（40） | `合計は3` / `回」です` | `合計は` / `3回」` / `です`。禁則も正しい |
| `v2版の説明です`（40） | `v2版の` / `説明です` | 同じ |
| **`2026年度事業計画書`（80・phrase / bunsetsu）** | `2026` / `年度事業計画書` | **`2026年度事業` / `計画書`**（M1） |
| **`ISO9001認証取得支援`（100）** | `ISO9001` / `認証取得支援` | **`ISO9001認証取` / `得支援`**（M1） |
| `期間は１２回`（40） | `期間は１` / `２回` | 同じ（m1） |
| **`期間は5ヶ月`（50・phrase / bunsetsu）** | `期間は5` / `ヶ月` | **`期間は5ヶ` / `月`**（m2） |
| `期間は3か月`（40・phrase） | `期間は3` / `か月` | 同じ（m2 の付記） |

`node --test` で `test/wrap-*.test.ts`・`tree`・`fit-tree`・`layout-metrics`・`layout-budget`・`title-balanced-wrap`・
`text-narrow-wrap`・`steps-numbered-wrap` を流した: 121 通過・0 失敗。

#746 側（`layout-metrics.ts:181` の `b.valign !== 'top'`、`layout-group.ts:36` で laid-out group に `valign` を写す、
`affinity.ts:40` の `valign: 'top'`）は正しい。`valign: 'top'` は row の中でしか効かず（`layout-group-row.ts:46`・`layout-areas.ts:48`）、
row の外の group は枠と中身の高さが同じなので、外で `valign: 'top'` を付けても見落としは生まれない。`frame: false` は元から対象外。
affinity の group が今後この検査に一切かからなくなるのは、PR 本文の「部品が決めた配置」の判断どおりで、所見にはしない。

## Blocker

なし。

## Major

### M1. 数字をつないだ結果 1 行より長くなると、文字ごとの戻しが漢字の連なりの保護まで外し、熟語の途中で切れる（main より悪くなる）

- 場所: `lib/wrap.ts:47`（数字の後の漢字・カタカナをつなぐ）→ `lib/wrap.ts:112-113`（単位が `maxWidth` を超えたら `i+1..j` の `runGlue` を全部 false にする）。
- 起きること: 戻しは「その単位のつなぎを全部外す」なので、数字のつなぎと一緒に、元からあった漢字・カタカナの連なりのつなぎも消える。
  main では「数字」と「漢字の連なり」は別の単位で、漢字の連なりが 1 行に収まればそのまま次の行へ送られていた。
  この PR では両方が 1 つの単位になり、合わせて 1 行を超えると全体が文字ごとになり、熟語の途中で切れる。
  年度・型番・規格（`2026年度…`、`ISO9001認証…`、`Windows11対応…`）は狭い箱でよく出る形。
- 再現: `wrapText('2026年度事業計画書', {maxWidth: 80, atomWidth: a => 10 * [...a].length, mode: 'phrase'})`
  → main `['2026', '年度事業計画書']`、この PR `['2026年度事業', '計画書']`（`bunsetsu` でも同じ）。
  `wrapText('ISO9001認証取得支援', {maxWidth: 100, …})` → main `['ISO9001', '認証取得支援']`、この PR `['ISO9001認証取', '得支援']`。
- 直し: 戻しを 2 段にする。まず数字のつなぎ（`endsInDigit(prev)` で付いたもの）だけを外して単位を組み直し、それでも
  `maxWidth` を超えるときだけ今の文字ごとの戻しにする。数字のつなぎかどうかは `runGlueOf` が別の配列（または `'run' | 'digit' | false`）で返せば
  `wrapStyledAtoms` で見分けられる。テストに上の 2 つを足す。
  `longestUnitWidth`（`lib/wrap.ts:53-62`）は同じつなぎで単位を測るので、`tree.ts:83` の bunsetsu の箱は `2026年度事業計画書` で
  内幅 70 → 110 に広がる（上限 `1.5 * maxW` あり）。上の直しで折り返しが数字の後で切れるなら、箱をそこまで広げる必要はない。
  直しと合わせて、`longestUnitWidth` も数字のつなぎを除いた幅で測るかどうか決めておくとよい。

## Minor

### m1. 全角の数字は 1 文字ずつ別の atom なので、2 桁以上の数字そのものが割れる（`０-９` を入れた意図が最後の 1 桁にしか届かない）

- 場所: `lib/wrap.ts:38`・`:47`。`lib/atoms.ts` の `isCJK` が `U+FF00-FFEF` を 1 文字ずつの atom にする。
- 起きること: `endsInDigit` は全角数字も見るが、つなぐのは「最後の数字 + 助数詞」だけで、数字どうしはつながない。
  `１２回` は `１` / `２回`、`１２％` は `１` / `２％` に分かれうる。助数詞は数字と同じ行に来ても、数字の方が割れる。
- 再現: `wrapText('期間は１２回', opts(40))` → `['期間は１', '２回']`。`wrapText('全体の１２％', opts(40))` → `['全体の１', '２％']`（main と同じ）。
- 直し: `runGlueOf` で、全角数字（`/^[０-９]$/`）の atom も数字で終わる atom の後ならつなぐ（1 行で足りる）。#745 の範囲外とするなら、
  `endsInDigit` から `０-９` を外すか、コメントに「全角は最後の 1 桁だけ」と書く。

### m2. `5ヶ月` が `5ヶ` / `月` に分かれ、最後の行が 1 文字になる（main は孤立文字の直しで `5` / `ヶ月` にしていた）

- 場所: `lib/wrap.ts:47`（`ヶ` はカタカナなので `5` につながる）、`lib/wrap.ts:46`（`ヶ` 'k' と `月` 'h' は別の連なり）、
  孤立文字の直し（`runGlued.has(moved)` で `ヶ` を下ろさない、`lib/wrap.ts` の `runGlued` の後）。
- 起きること: `5ヶ` が 1 単位、`月` は別の単位。`月` だけが次の行に出ると、孤立文字の直しは `ヶ` が連なりの一部なので動かさず、
  `月` が 1 文字で残る。main では `ヶ` を下ろして `5` / `ヶ月` にしていた。どちらも数字と助数詞は割れるが、この PR の方が見た目が悪い。
- 再現: `wrapText('期間は5ヶ月', opts(50))`（`bunsetsu` でも）→ main `['期間は5', 'ヶ月']`、この PR `['期間は5ヶ', '月']`。
- 直し: `ヶ`・`ヵ`（U+30F6・U+30F5）の後の漢字もつなぐ（`scriptRun` で `ヶヵ` を 'h' 扱いにする、または数字の後の `ヶ`/`ヵ` + 漢字を
  1 つにつなぐ）。付記: ひらがなの助数詞（`3か月`・`3つ`）は phrase では今もつながらない（`期間は3か月` @40 → `['期間は3', 'か月']`。
  bunsetsu では `3か月` になる）。#745 の範囲に入れるかはオーナー判断。

## Nit

### n1. `a.text === '%'` の枝は通らない

- 場所: `lib/wrap.ts:47`。
- `splitAtoms('50%')` は `['50%']` の 1 atom（半角の `%` は数字と同じ連なりに入る）。太字の境で切れた `**50**%` でも、
  `lib/layout-text.ts:78` の `styledAtoms` が `glue: true` を付けるので、もともと離れない。`'%'` を消すか、通る場面があるならテストを足す。
