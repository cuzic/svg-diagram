# ADR 0141: gray-tone-collision で、塗りの差が小さくても枠の明度の差で見分けられるトーンの組を外す

- 状態: 決定(オーナー承認 2026-12-27: Opus 3 回目で Major 0)。U1 実装済み
- 日付: 2026-12-27
- 基点: `origin/main`
- 関連: `lib/verify-gray-tones.ts`(`gray-tone-collision`)、`lib/legacy-core.ts`(`samples` と `marks` の集め方)、`lib/tokens.ts` の `TONES` と `PALETTE`、
  `BandDef.verify.toneMarks`(`lib/band-def.ts`)
- レビュー: Opus 1 回目(`0141-opus-review-round1.md`。Blocker 0・Major 4)、2 回目(`0141-opus-review-round2.md`。Blocker 0・Major 1)。下の「レビューで直したこと」

## 背景

`gray-tone-collision` は、図が使うトーンの塗りを CIE L* にし、明度差が 10 未満の組を警告する(白黒の印刷・色覚の違いで見分けにくい)。
標準のテーマでは、`accent` の塗り(`soft`)が L* 91〜93、`plain` の塗り(白)が L* 100 なので、`box(…, {tone: 'accent'})` と
ふつうの箱を並べるだけで警告になる。

ある利用者の書籍の図 250 本のうち 124 本が、この警告を `accept` で黙らせていた。警告がほぼ毎回出るので、規則が働いていない。

ただし `accent` の箱は、塗りだけで区別しているのではない。枠の色が違う。テーマは 5 つ(`blue`・`teal`・`amber`・`1`・`2`)あり、
`1` は `amber`、`2` は `teal` と同じ色。

| テーマ | 明るい: 塗りの差 | 明るい: 枠の差 | ダーク: 塗りの差 | ダーク: 枠の差 |
| --- | --- | --- | --- | --- |
| blue | 8.2 | 27.7 | 11.7 | 20.5 |
| teal(`2`) | 7.3 | 30.0 | 13.1 | 18.8 |
| amber(`1`) | 9.1 | 36.5 | 11.1 | 20.7 |

(`plain` の枠は本文の色: 明るい `#22201b` L* 12.3、ダーク `#ece6da` L* 91.5。`accent` の枠はテーマの accent。数字は L* の差の絶対値)

白黒にすると、明るい `plain` は「白い塗りに黒い枠」、`accent` は「薄い灰色の塗りに中くらいの灰色の枠」になる。塗りの差だけでは弱いが、
枠の差と合わせると見分けられる。ダークは塗りの差がもともと 10 以上なので、今も警告しない。

オーナーの決定(2026-12-27): 標準の色は変えず、規則が枠も見るようにする。

## 決定

### D1: 塗りの差が小さくても、枠の差で見分けられる組は警告しない

2 つのトーン a・b の組について、今の条件(塗りが違う、`quiet` でない、破線の有無が同じ、塗りの差 < 10、枠の破線/実線に共通がある)を
満たしたうえで、次の 3 つを**すべて**満たすなら、見分けられるとして外す。

1. 塗りの差が `GRAY_FILL_WITH_OUTLINE_DL = 5` 以上。塗りが同じ明度で枠だけが違う組は、今までどおり警告する。
2. 両方のトーンで、枠が見える(今のコードの `visible`: 枠の色が塗りの色と違う)。`solid`・`solid-danger` は枠を塗りの色で描くので、この外し方に入らない。
3. 枠の明度差が `GRAY_OUTLINE_MIN_DL = 20` 以上。

標準テーマの明るい `plain` と `accent` / `new` は、塗りの差 7.3〜9.1(閾値 5 に対して 2.3〜4.1 の余裕)・枠の差 27.7〜36.5(閾値 20 に対して 7.7 以上の余裕)。

標準のトーンの組を 5 テーマ・明るい/ダークで総当たりすると、D1 で外れるのは**明るいテーマの `plain` と `accent` / `new` の組だけ**。
ほかの組は今までどおり警告する(テストで固定するもの):

- `changed` と `new` / `accent`: 枠が同じ色(テーマの accent)なので、枠の差は 0。差分を示す図は、今までどおり `accept` か破線などの手がかりが要る。
- 標準で D1.2 だけが外れを止める組: テーマ `teal` の明るい `solid`(塗りと枠が同じ L* 42.3)と `c6`(塗り 34.0・枠 21.9)。塗りの差 8.3・枠の差 20.3。

### D2: 枠を描く部品の塗りだけが、D1 の対象になる

`samples` は、`verify.tones`(帯のデータが鍵)と `verify.layoutTones`(配置後のものが鍵)から集める(`lib/legacy-core.ts`)。
トーンを報告する部品は 5 つで、トーンの枠を描くかどうかはコードで決まっている。

| 部品 | 報告の仕方 | トーンの枠を描くか |
| --- | --- | --- |
| `box` | `tones`・`toneMarks` | 描く(`resolveBoxStyle(...).stroke`、2.5px)。ただし枠の無い箱(`node()` の既定・`frame: false`)は枠も塗りも描かない |
| `emblem` | `tones` | 描く(どの形も `resolveBoxStyle(...).stroke`、2px) |
| `bars` | `tones`(`c1`〜`c6` だけ) | 細い棒・薄くした棒では描かない |
| `route-strip` | `tones`・`layoutTones` | 描かない(テーマの accent そのもので塗る平らな帯) |
| `table` | `layoutTones` | 描かない(行の塗りだけ) |

- 枠も塗りも描かない箱(`node()` の既定・`frame: false`)は、トーンを報告しない(`verify.tones` が空を返す)。白黒で見比べる塗りが
  無いので、この規則の対象でない(`group({frame: false})` がトーンを受け付けないのと同じ考え)。今は `plain` を報告していて、
  `node()` と `plain` の箱と `accent` の箱を並べた図が、D1 のあとも警告されてしまう。
- `BandDef.verify.toneMarks` の戻り値に `outlined?: boolean` を足す。枠を描く `box` と、`emblem` は `true` を返す
  (`emblem` は `toneMarks` を新しく持つ)。ほかの部品は返さない(= 描かない)。
- `layoutTones` から来た sample は、`marks` の鍵にならないので、常に「描かない」。
- 組の両方のトーンについて、そのトーンを使う sample が**すべて** `outlined: true` のときだけ、D1 で外す。1 つでも描かない部品
  (表の行・`route-strip`・`bars`・枠の無い箱)がそのトーンを使っていれば、今までどおり警告する。
- 箱の `dashed` の上書き(`toneMarks.dashed`)は今までどおり見る。

### D3: 文言と説明

- `RULE_DOCS['gray-tone-collision']`(`lib/rules.ts`)に「塗りの差が L* 5 以上あり、どちらも枠を描く部品で、枠の明度差が L* 20 以上なら除く」を足す。
- `lib/verify-gray-tones.ts` の先頭のコメント(「soft と plain の白を警告する」)を、D1 の外し方に合わせて書き直す。
- README の規則の一覧の `gray-tone-collision` の行と、トーンの上書きの例(plain と accent が当たる典型として書いている所)、
  `skills/svg-diagram/references/workflow.md` の同じ説明を、「`changed` と `accent` のように枠も同じ色の組」に書き換える。
- 警告の文言の直し方は変えない(枠の色はテーマで決まり、変える手段は `tones` の上書きで、今の (1) に含まれる)。

### D4: 見た目・golden・既存のテスト

色は変えない。描画に触れないので、SVG と PPTX の golden は変わらない。`examples/` の図のうち、この警告を `accept` しているものは
そのまま残す(accept が要らなくなっても失敗しない)。

ただし、`plain` と `accent` を「必ず警告が出る組」として使っている既存のテストは落ちる(レビューの A1 の一覧:
`test/gray-png.test.ts`・`test/slide-figure-warnings.test.ts`・`test/tone-override.test.ts`・`test/legacy-core.test.ts` の約 11 件と、
`test/rule-locations.test.ts` の `column-grid`)。これらは、破線の上書き・タグ・トーンの上書き・位置の報告など、ほかの仕組みを
確かめるための対照で、組そのものに意味はない。U1 で、D1 のあとも警告が出る組(`changed` と `accent`)に移す。

`test/rule-locations.test.ts` は `examples/column-grid.ts` を使って、この規則が指す位置を確かめている。D1 のあと、`examples/` に
この警告を出す図は無くなる。例の図を変えると golden が変わるので、例は変えず、テストの中に `changed` と `accent` の図を書いて
位置を確かめる形に移す(`column-grid` の期待する規則の一覧から `gray-tone-collision` を外す)。

## 実装の順

- U1: D1〜D4。テストで見ること:
  - 標準の 5 テーマ(明るい)で `plain` と `accent` の箱を並べた図は警告しない。
  - `plain` の `emblem` と `accent` の箱を並べた図は警告しない。
  - 塗りの差が 5 未満の組は警告する(`tones` で `accent` の塗りを白に近づける)。
  - 枠の差が 20 未満の組は警告する(`tones` で `accent` の枠を本文の色に近づける)。
  - `changed` と `accent` は警告する(枠が同じ色)。
  - 表の行で `accent` を使い、箱が `plain` の図は警告する。
  - `node()`(枠なし)と `plain` の箱と `accent` の箱を並べた図は警告しない。
  - テーマ `teal` で `solid` の `emblem` と `c6` の箱は警告する(D1.2 を外すと落ちる)。
  - 上の D4 の既存のテストを `changed` と `accent` に移し、通ること。

## 見送ったこと

- 標準テーマの `soft` を濃くする案: すべての図の見た目が変わり、golden と利用者の既存の図が変わる。オーナーが選ばなかった。
- 枠の太さを見る: 枠を描く部品の枠は 2〜2.5px で、テーマで変わらない。閾値を太さで変える根拠がまだ無い。

## レビューで直したこと

| 指摘 | 直したこと |
| --- | --- |
| A1 | D4 を直し、落ちる既存のテストと、`changed` と `accent` に移すことを書いた。U1 にも足した |
| A2 | D3 に README の 2 か所と `workflow.md` を足した |
| A3 | 背景の表の数字を計算し直した(plain の枠 12.3、明るい枠の差 27.7〜36.5、ダークの塗りの差 11.1〜13.1) |
| A4 | D2 に部品の一覧を書き、`box`・`emblem` だけを `outlined` にし、`layoutTones` の sample は描かない扱いと決めた |
| A5 | D1 に、外れずに残る組(`changed` と `new` / `accent`、`c1`〜`c6`)を書き、テストに足した |
| A6 | 意味の無い `solid` と `accent` のテストを、`teal` の `solid` と `c6` に替えた |
| A7 | 枠の太さ(2〜2.5px)と、`visible` の判定に直した |
| A8 | `frame: false` の箱は `outlined` にしない |
| A9 | テーマを 5 つと書いた |
| R2-1 | 枠も塗りも描かない箱はトーンを報告しない、とした(`node()` の既定で誤って警告が残っていた)。U1 のテストを直した |
| R2-2 | 「`c1`〜`c6` どうし」の文を消し、総当たりの結果(外れるのは明るい `plain` と `accent` / `new` だけ)を書いた。余裕の数字を塗りと枠に分けた |
| R2-3 | `rule-locations` は例を変えず、テストの中の図で位置を確かめる(golden は変わらない) |
