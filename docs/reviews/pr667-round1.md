# PR #667 レビュー 1 巡目(ADR 0120 U2: 枠の中の字の検査)

- 対象: `feat/text-within-u2`(head 912a4140)、基点 `main`
- 読んだもの: PR 本文、ADR 0120 の D3・D5・D7 と U2 の決定、差分 18 ファイル。箱(`renderBox` / `renderBoxRect` / `renderTextRuns` / `boxTextPlacement` / `frameGeometry`)と表(`renderTable` / `layoutTable` / `textLines`)の描き方を、目録の項目と 1 つずつ突き合わせた。
- 確かめたこと:
  - `biome lint .` はエラー 0(警告 28・info 16 は既存。変えたファイルは 0)。`tsc --noEmit -p .` は通る。
  - 指定の 5 テスト(220 件)は通る。目録を読むテスト(`inventory` / `selective-bands` / `build-locations` / `approval` / `optional-browser`、183 件)も通る。
- 結論: **Blocker 0・Major 0。収束。**

## 突き合わせて正しかった点

- 箱: 字の位置は `runLineOrigin` と `placement.originY + lineYs[i]` で、`renderTextRuns` と同じ式。枠は `frameGeometry`(4px の格子に寄せた矩形)から線の太さ 2.5 の半分 1.25 だけ内側で、描く `<rect>` と同じ。太字の区切りは `sp.bold ? 700 : run.weight` で、`spanTspans` の描き方(区切りが太字なら 700、そうでなければ行の太さ)と合う。等幅は `run.mono` で、`class="mono"` と合う。アイコン・番号の字下げは `run.indent` で入る。`frame: false` は除き、banner は常に含める。
- 表: 字の x と基線は `Math.round` まで `textLines` と同じ。左右の余白 `TBL.padX`(12)は描く側の 12 と同じ値。アイコンの字下げ、中央揃え・右揃えも同じ。線の半分の太さは外枠 1.25(2.5)、行・列の線 1(2)、行見出しの仕切り 1.5(3)で、仕切りの範囲(`firstBody` 以降の行の列 0 と列 1 の間)も描く範囲と一致する。題の帯があると 1 行目の上は 2px の線で、`ty = RULE` と合う。札だけのセル(`lines` が空)は対象外。
- 測り直し: 配置で測った鍵(すべての倍率)を `measuredOnce` に残し、新しい鍵だけを 2 回目に送る。行が 1 つの原子なら再測定はない(`spec-selective` で、2 回目の束が新しい鍵だけであることを確かめた)。`measureBatch` と `measure` の両方の経路がある。browser の経路(`renderInBrowser` に `measure` を渡す)でも働く(`check-layout-locations` の例)。
- 場所: `atOwner` は、帯・行や格子の子(`id` または `owner/k`)・表のセル(`/r,c` を外して表)を引く。source capture をつけると、row・grid・id つきの箱の warn と problem のどれにも `loc` が付いた。
- 配色が `auto` のとき problem は明暗の 2 回出るが、`mergeSides` が同じ場所・同じ文で 1 つにまとめる。

## Blocker

なし。

## Major

なし。

## Minor

### m1. 収まらない値(nowrap / stat)は、同じ不具合で problem が 2 つ出る

`nowrapProblems`(`stat: value "…" does not fit its box …`)がすでに problem を出している値を、`text-crosses-rule` がもう一度 problem にする。直し方を書いた既存の文に加え、直し方の無い 2 つ目が出るので、読む人には不具合が 2 つあるように見える。

- 失敗する入力: `diagram({theme: 'blue', width: 400}).add(row([stat('88888888888888888888888888888888', 'Row value')]))` を `checkDiagram` にかける。
  - `stat: value "8888…" does not fit its box even at the smallest size …`
  - `[text-crosses-rule] row[0]/0: 「8888…」が左の線を 47.8px 越える`
  - `test/check-layout-locations.test.ts` の期待値も、この 2 つを並べている。
- 案: `nowrapOverflow` を持つ run の行は `framed-text` に入れない。または `framedTextFindings` の側で、その箱がすでに nowrap の problem を持つなら出さない。

### m2. 箱の角の丸み(rx=8)を見ないので、角で線を越えても warn で止まる

`framedBoxText` は枠を矩形として宣言する。描く箱は `rx="8"` の角丸で、線の内側の半径は 6.75px。余白の小さい箱では、字のインクの角が丸い線のインクに入る。それでも判定は、左の辺までの距離の warn になる。

- 失敗する入力: `box({title: '箱の字', padX: 2, padY: 2})`。
  - 判定は `text-near-rule`「左の線まで 0.8px」だけで、problem は出ない。
  - 字のインクの左上は、内側の辺の角から (0.75, 2.55) の位置にある。角の円の中心 (6.75, 6.75) からの距離は約 7.32px で、半径 6.75 を超える。つまり、丸い線のインクの上にある。
- 案: D5 の「矩形でない枠は U2 では扱わない」の範囲として README に一行書く。または、角の 8px 四方に入る行だけ、円との距離で判定する。既定の余白(20px)では起きないので、優先度は低い。

## nit

- n1. 文の中の持ち主が内部の名前(`row[3]/0`、`table[0]/1,2`)になる。帯の番号は spacer なども数えるので、書いた人には分かりにくい。既存の problem は箱の題(`"First"`)で呼んでいる。`loc` は付いているので実害は小さい。題があれば題を、表は「表の 2 行 3 列」などにすると読みやすい。
- n2. 2 回目の測定の幅を `size('measured width', w, 0)` で確かめていない。1 回目は確かめている。幅が NaN だと、右の辺の比較がすべて偽になり、何も出さずに通る。
  - 例: `renderInBrowser(diagram().add(box({title: 'ab cd'})), {measure: ({text, size}) => ({w: text === 'ab cd' ? NaN : text.length * size / 2, h: size})})` は、problem も warn も 0。
  - 1 回目と同じ `size()` を通すとよい。
- n3. 表の枠は、丸めていない `c.x` と `row.y` から作っている。描く線は `Math.round(colX)` と `Math.round(row.y)` の位置。そのため、列の幅が整数でない表では、枠が最大 0.5px ずれる。
  - 例: `diagram({width: 701}).add(table([{label: 'a'}, {label: 'b'}, {label: 'c'}], …))` の列 1 の左の線は、描く位置が 240 で、目録は 240.33 + 1 を使う。
  - 判定が変わるのは、越えたかどうかが 0.5px 以内の場合だけ。
- n4. D7 のテストは、部品のソースに関数名(`boxItems` など)があるかを grep で数えている。ADR の「`inventory` が `framed-text` を返すかどうかで決まる」とは違う。D7 の 2 つ目の欄(D1 の折り返しを使わない部品)は `breakLong: false` だけを数え、ADR が例に挙げる「自前の折り返しを持つ cloud」が入っていない。また、ADR 0120 の U2 の段落の前に空行が 2 つある。
