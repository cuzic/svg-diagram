# ADR 0148 レビュー(Opus、1 回目)

## 対象

`docs/adr/0148-block-arrow.md`(ブランチ `docs/adr-quotes-block-arrows`、4698cc26)。

読んだコード:

- 帯の定義: `lib/band-def.ts`(`PublicEnv`・`PublicLayout`・`InternalLayout`・`verify` と `rules` の hook)、`lib/core.ts`(公開の形の帯を配置する所: `ctx.y += h + gap`、`id` の登録)、`lib/bands/spacer.ts`、`lib/full-definitions.ts`、`lib/dsl-pure.ts`、`package.json`(`./bands/spacer`)
- 並べ方: `lib/dsl/row.ts`、`lib/dsl/mixed-row.ts`、`lib/dsl/container-children.ts`(`UNWRAPPED`)、`lib/dsl/areas.ts`(`NOT_IN_AREA`)、`test/band-type-literals.test.ts`(上限の表)
- 色と検査: `lib/emit-common.ts`(`resolveBoxStyle`)、`lib/tokens.ts`、`lib/legacy-core.ts`(`nonTextContrast`・`colorFindings`)、`lib/verify-core.ts`(`verifyWith`)、`lib/dsl/diagram.ts`(`medium` の既定)、`lib/emit-spotlight.ts`(`dimBandSvg`)、`lib/emit-group.ts`・`lib/layout-group.ts`(ADR 0143 の帯の色)、`lib/verify-gray-tones.ts`
- 描画: `lib/emit-html.ts`、`lib/pptx/bands.ts`・`band-fallback.ts`・`svg-shapes.ts`
- 近い部品: `lib/flow-chevron.ts`、`lib/dsl/raw.ts`・`lib/types/containers.ts`(`RawColorTone`)、`lib/pptx/connectors.ts`、`lib/layout-connect-gaps.ts`

試し(リポジトリの外の一時ディレクトリ。コミットしない):

1. `resolveBoxStyle(toneEnv(), tone, day).stroke` を、`EMPHASIS_TONES` の 15 個すべて、`blue`・`teal`・`amber`(明・暗)と `day: 1`・`2` で、`PALETTE.bg` に対する `wcagRatio` で測った(`paintOf` を通す)。
2. 決定 3 の (b) の式(中身の幅 / 4 を 4 の倍数に切り下げ、96〜240 に収める)を、`renderDiagram` で測った中身の幅に当てた。
3. 縦に積んだ 2 つの箱の `y`・`h` を測った。`row([box(), spacer(8)])` が何で断られるかも確かめた。

| 測ったもの | 結果 |
| --- | --- |
| 枠の色が白地で 3:1 未満のトーン | 文書のテーマ(明暗とも): **無い**。`day: 1`・`2`: `muted`(`#e0d6c5`)1.44:1 だけ |
| 既定の `plain` の枠の色 | `#22201b`(本文の色)。16.27:1(暗い配色で 14.00:1) |
| `c1`〜`c4` の枠 | 4.84・5.54・7.54・6.48(ADR と同じ) |
| (b) の既定の幅 | 中身 900 → 224、600 → 148、440(2 列)→ 108、288 → 96(ADR と同じ) |
| 縦に積んだ箱 | 1 つ目 `y` 20・`h` 80.6、2 つ目 `y` 116(`ctx.y` は 4 の倍数にならない。箱は自分で丸める) |
| `row` の中の `spacer` | `row(): child 1 is a spacer(), but row() takes box() children only …` で throw |

## 結論

帯を 1 つ足して、HTML と PPTX は今の仕組み(SVG の重ね、`<polygon>` → フリーフォーム)に任せる作りは正しい。`spacer` と同じ並びの中の帯という書き方も、`connect` を広げるより小さい。コードについての主張(`STRONG_STROKE`、`chevron` の縦の先 16px と幅 `min(360, …)`、`raw` の色、`connect` の `tone` が `TextTone`、HTML と PPTX の代わりの描き方)は確かめたとおりだった。Blocker は無い。Major は 1 つ: D4 の `a11y-nontext-contrast` は、書いた場所には置けない。そのうえ、引き金にしている唯一の場合(`day: 1` の `muted`)では、所見が捨てられる。

## 指摘

### M1(Major): D4 の `a11y-nontext-contrast` は、書いた場所に置けず、U1 の場合では出ない

- 節: D1(「`.type === 'blockArrow'` の分岐は `lib/bands/` の外に書かない」)、D4、U1
- 問題:
  1. **置き場所**: `nonTextContrast`(`lib/legacy-core.ts:180`)は、帯を `b.type === 'box'` で選んでいる。矢羽根を足すには、`lib/legacy-core.ts` に `.type === 'blockArrow'` を 1 つ増やすことになる。このファイルは上限の表で `max: 19`(`DEBT`。減らすだけ)。D1 と AGENTS.md の約束に反し、`test/band-type-literals.test.ts` が落ちる。帯の定義の `verify.contrast` は、問題(誤り)として扱われる(`lib/verify-core.ts:110`)。警告の置き場は `verify.diagramFindings` になる。
  2. **出ない**: 試し 1 のとおり、文書のテーマでは、どのトーンの枠の色も 3:1 を超える(最小は `c1` の 4.84。既定の `plain` は 16.27)。3:1 を割るのは `day: 1`・`2` の `muted` だけ。ところが `day` の図は、`medium` の既定が `'slide'`(`lib/dsl/diagram.ts:36`)で、`verifyWith` が slide の図の所見を決まった数個の規則にしぼる(`lib/verify-core.ts:113`)。`a11y-nontext-contrast` はその中に無い。U1 の「`day: 1` の `muted` で `a11y-nontext-contrast`」は、書いたとおりに作っても通らない。
  3. 明暗: 今の色の検査は、`appearance: 'auto'` なら明暗の両方で回す(`colorFindings`、`lib/legacy-core.ts:286-292`)。`diagramFindings` は 1 回しか呼ばれない。明暗それぞれで見るなら、hook の中で `paintOf(tones, 'light' / 'dark')` の両方を見る必要がある。
- なぜ大事か: 実装すると、ラチェットの検査が落ちる。かといって規則を残すと、文書の図ではどの組み込みのトーンでも出ない。出るのは、`tones` で枠の色を変えた図か、`day` に `medium: 'doc'` を書いた図だけになる。
- 直し方: 次のどちらかに決める。
  - (i) 帯の定義の `verify.diagramFindings` で、矢羽根の塗りを明暗の両方で白地と比べる(`group({stroke})` の枠の検査、`legacy-core.ts:213-` と同じ形)。U1 の場合は「`tones` で `c1` の枠の色を淡くした図」と「`day: 1, medium: 'doc'` の `muted`」に変える。
  - (ii) 規則を足さず、D4 に「組み込みのトーンは、文書のテーマで 4.8:1 以上。`day` の図の `muted` だけが 1.44:1 なので、README で `day` の図では `muted` 以外を勧める」と書く。
  
  どちらでも、D1 の「`.type` の分岐を外に書かない」とそろう。推奨は (ii)。足す規則の割に、出る場合が狭すぎる。

### m1(Minor): 既定の `tone: 'plain'` は、ほぼ黒の矢羽根になる

- 節: D1(`tone` の既定)、決定 4
- 問題: `plain` の枠の色は本文の色 `#22201b`(試し 1)。既定の幅 224 × 32 の、ほぼ黒の塗りになる。背景の試しの表には `plain` の行が無い。`group()` の既定のトーンは `muted` で、ADR 0143 の見出しの帯も既定は `muted` の枠の色(`lib/layout-group.ts:41`)。「段の色に合わせる」話の既定としては、いちばん重い色になる。
- なぜ大事か: `tone` を書き忘れた図で、矢羽根が段より目立つ。決定 3 で (c) を退けた理由(「段より重く見える」)と同じ問題が、色の方で起きる。
- 直し方: 試しの表に `plain` の行を足す。既定を `muted`(文書のテーマで 5.64:1。group の既定と同じ)にするか、`plain` のままにする理由を書く。オーナーの決定に足してもよい。

### m2(Minor): `row()` で断る方法は、`UNWRAPPED` に足すのが小さい

- 節: D1(`row`・`grid`・`areas` の子にはなれない)
- 問題: D1 は、`normalizeRowChildren` で throw すると書く。そこに `c?.type === 'blockArrow'` を書くと、`lib/dsl/mixed-row.ts` の上限(`max: 3`)を越える。`spacer` は `lib/dsl/container-children.ts` の `UNWRAPPED` の配列にあるので包まれない。その後で、`row()` の今の文で断られる(試し 3)。`areas()` の `NOT_IN_AREA` は表を引くだけなので、そのまま足せる。
- 直し方: D1 を「`UNWRAPPED` に `'blockArrow'` を足す(`row()` の今の文で断られる)、`NOT_IN_AREA` に理由を足す」と書く。`row()` の 3 つ目の多重定義の `Exclude` に足すのはそのままでよい。`grid()` の子でも同じ文で断られることを、U1 で確かめる。

### m3(Minor): 「段と段の間が 16 + 32 + 16」と「`y` は 4 の倍数」は、両方は守れない

- 節: D2、U1
- 問題: 公開の形の帯は、`y: ctx.y` を受ける(`lib/core.ts:288`)。前の箱の `h` は 4 の倍数ではない(試し 3: 80.6)。だから `ctx.y` も 4 の倍数にならない。矢羽根が自分の `y` を丸めると、上の隙間は 16 から最大 4px ずれる。次の箱も自分で `snapGrid` する。描いた枠の下端(`snap4(y + h)`)から数えた隙間は、16 にならないことがある。
- なぜ大事か: U1 の「段と段の間が 16 + 32 + 16 px」を、ぴったりで書くと揺れる。
- 直し方: D2 に、`y` の丸め方(`snapGrid(env.y)`)を書く。返す `h` は「丸めた分 + 32」にして、次の帯の位置が今の `ctx.y + 32 + gap` と同じになるようにする。U1 は「描いた枠の下端から矢羽根の上端まで 16 ± 4」のように、描いた座標で書く。

### m4(Minor): `block-arrow-alone` の「前後」の数え方と、規則の登録

- 節: D4
- 問題: (1) 図の最上位の並びには `connect` も入る(高さ 0 の帯)。`[box a, connect(...), blockArrow(), box b]` で、矢羽根の「前」は `connect` になる。`spacer`・`legend`・`reveal` で隠れた帯をどう数えるかも書かれていない。(2) `group` の最後の子の矢羽根で、group の外の次の段につなぐ書き方を許すかが決まっていない。(3) 新しい規則 id は、帯の定義の `rules`(`doc`・`scope`)に足す必要がある。(4) M1 の 2 と同じく、`day` の図(slide)ではこの規則も出ない。
- 直し方: D4 に「並び(図の最上位、`group` の子)の、高さ 0 の帯(`connect`・`spacer` …)を飛ばした前後に、箱・group・ほかの高さのある帯が無いとき」と書く。group の端は、その並びの端として数える。`rules` に説明を足すこと、`day` の図では出ないことも書く。

### m5(Minor): `canvas` と `slide` での大きさ

- 節: D2
- 問題: `canvas` では、余白と間隔が `geometryScale` で大きくなる(`PublicEnv.geometryScale`)。高さ 32・先 16・切り欠き 16 と、幅の 96〜240 を、そのままにするか、`geometryScale` を掛けるかが書かれていない。`chevron` は掛けていない。
- 直し方: D2 に一言書く(推奨: 掛ける。段の間の `gap` と釣り合いが保てる)。U1 に `canvas` の図の場合を 1 つ足す。

### n1(nit): `dim` は帯の側で書かなくてよい

`selfDimming` の無い帯は、`dimBandSvg`(`lib/emit-spotlight.ts:81`)が塗りと線を `PALETTE.muted` に置き換える。D2 の「`dim` は `PALETTE.muted`」は、帯の側で何もしなくても成り立つ。そう書けば、実装が `dim` を読む分岐を足さずに済む。

### n2(nit): 入口の追加の一覧

D1 の「`full-definitions.ts` と `dsl-pure.ts` に足す」のほかに、`Band` の union(`lib/types/index.ts`)、`lib/dsl.ts` の公開、`test/fixtures/dsl-exports.json`、帯の `docs`(部品の一覧と MCP の `list_diagram_parts`)が要る。U1 の範囲に一覧で書く。

## オーナーの決定の推奨について

- 1(書き方 (a)): 賛成。(b) の費用の説明(`TextTone`、`verticalGaps` がラベルのある直線だけを見る)はコードのとおり。
- 2(形 (a))・3(幅 (b))・4(色 (a))・5(JSON は後 (b)): 賛成。3 の数は試し 2 で確かめた。4 の「どの `c` でも 4.8:1 以上」も正しい。ただし、それは文書のテーマでの話で、`day` の `muted` は 1.44:1(M1)。
- 足すとよい問い: 既定のトーン(m1。`plain` のほぼ黒か、`muted` か)。

推奨を変えるものは無い。M1 の直し方で、規則を足さない (ii) を勧める。

## 判定

収束していない(Blocker 0 / Major 1 / Minor 5 / nit 2)
