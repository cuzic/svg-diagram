# ADR 0091: メインの色から、図の配色を作る(`palette: {main, base?}`)

- 状態: 決定(Accepted、2026-12-03。オーナーの決定 3 点は末尾。レビューは round 4 で収束)。追補 A1(2026-12-10、配色を作る部分の置き場所と、グラフの文字色)は提案(Proposed)
- 日付: 2026-12-03
- 基点: `origin/main`(c315257c。PR #539 を含む。spike は d5b0df59 で実行)
- レビュー: `0091-opus-review-round1.md`、`0091-opus-review-round2.md`、`0091-opus-review-round3.md`、`0091-opus-review-round4.md`(どれの指摘も下の D1〜D5 に反映)
- 関連: ADR 0023(`appearance: 'auto'`。D2 で CSS 変数を却下)、ADR 0008 #1(`appearance: {dark}`)、ADR 0012 D2(`idPrefix`)、ADR 0027 D6(PPTX の色は `srgbClr`)、ADR 0045(ブラウザの入口)、Issue #538 と PR #539(spec の `appearance: 'auto'`。マージ済み)
- spike: `spikes/brand-palette/`
- 範囲外: CSS 変数、2 色目以降のメインの色(`sub`)、漫画の部品の色

## 背景

図を Web ページに貼るとき、サイトの配色に合わせたい。最初の要望は「ページの CSS 変数で塗る」だったが、ADR 0023 D2 が却下した方式で、ページの色が分からないとコントラストも保証できない。

そこで、書き手がメインの色を `#rrggbb` で渡し、描くときに図の配色一式を作る。出力の色はすべて `#rrggbb` に決まるので、今の検査がそのまま使える。

## コードで確かめたこと(d5b0df59)

- 図の色のトークンは `bg` `text` `muted` `border` `code` `danger` と、テーマごとの `accent` `soft`(lib/tokens.ts の `PALETTE`)。トーン(`TONES`)はトークンの名前を指す。
- ダークモードは、明るいトークンで描き、最後に `recolor()` が `#rrggbb` を 1 対 1 で置き換える。対応表は `mapOf()` が返す。
- 暗い側の一式は `appearance: {dark: {...}}` で差し替えられる。明るい側を一式差し替える手段はない。`tones` の上書きは、グラフやガントなど、テーマの色をそのまま使う所には効かない(README「トーンの色を上書きする」)。
- `mapOf()` は、対応表があれば必ず `env.pairs`(`tones` と `group({stroke})` の暗い色)を混ぜる。明るい側に対応表を作ると、明るい図に暗い色が出る(round 1 の M1)。
- `diagram()` は `theme` か `day` を必須にし、`theme` が無いと `medium` が `slide` になる。spec の入口は `theme: 'blue'` を必ず足す。`applyConfig` の時点では、書き手が `theme` を書いたかは分からない(M2)。
- 「対応表がある = 暗い図」とみなす所がある: lib/emit-svg-core.ts:94(`data-appearance="dark"`)、lib/pptx/slide-core.ts:85(`dark`)。ルートの `data-appearance="dark"` は lib/deck-html.ts:81・lib/present/slide-svg.ts:59・lint-svg.ts:164 が読む。
- `auto` の規則のセレクタは `svg[data-appearance="auto"] [fill="#ffffff" i]`(lib/appearance-auto.ts)。SVG の `<style>` はページ全体に効く。`tones` の暗い色が違う `auto` の図を同じページに置くと、今でも後の規則が前の図に効く(round 1 の m1)。

## spike の結果

`appearance: {dark: 一式}` に生成した一式を渡し、明・暗それぞれで spec の全 67 部品の例を描いて、`verdict` と `lintGeometry` を組み込みの配色と比べた。18 通り(メインの色 16 色 + 背景つき 2 通り)。

| 確かめたこと | 結果 |
|---|---|
| 組み込みの配色に無かった指摘 | 各配色で `combo` の暗い側の 1 件だけ。中身は、指摘が消えた差(空の結果)か、組み込みの暗い配色にも出る「8%」「10%」のコントラスト(数字だけ違う) |
| 検査が効いているかの対照 | 調整しない `#5eead4` を白地の `accent` にすると、67 部品中 38 部品に指摘が出る。調整後は 2 部品 |
| 生成の失敗(4096 色、`base` は白) | 0 件 |
| 同じ側で 2 つのトークンが同じ色になる | 4096 色 × 明暗のうち 6 件。すべて無彩色で、明るい側(`#222222`、`#888888`、`#999999`、`#aaaaaa`、`#bbbbbb`、`#dddddd`) |
| 濃い `base` | `#d1d5db` までは作れる。`#9ca3af`、`#4b5563`、`#111111` は読める文字色が作れずに失敗 |

明るい色は白地で大きく暗くなる: `#5eead4 → #047769`、`#facc15 → #7f6604`、`#f97316 → #ac4b01`。暗い側では、この 3 色はそのまま使える。

`accent` と `danger` の OKLab の距離(明 / 暗): 赤 `#dc2626` 0.04 / 0.01、`#9f1239` 0.07 / 0.04、橙 `#f97316` 0.08 / 0.08、桃 `#ec4899` 0.12 / 0.10、茶 `#78350f` 0.13 / 0.10、黄 0.17 / 0.25、青緑 0.27 / 0.26。

**確かめていないこと**: 明るい側の `recolor`(spike は暗い側の仕組みを借りた)、`auto`、PPTX、HTML 形式、lint-svg のコマンド、バンドルサイズ、`tones` や `raw()` との組み合わせ。D3 の 2 段の表は、round 2 のレビュアーが未コミットの試作で全 67 部品を描き、`pyramid` 以外で `auto` の暗い側と `dark` が一致した。`data-dark-fill` も round 3 の試作で確かめ、全 67 部品が一致した。文字を図形にした図と、側ごとの属性を使った lint-svg、D4 の「使っている色」の判定は、まだ書いて試していない。見た目は `flowchart` と棒グラフの一覧だけを見た。

## 決定(案)

### D1: 入力と優先順位

- `diagram({palette: {main: '#0f766e', base: '#faf6ee'}})` と、spec の `palette`(同じ形)、`.svg-diagram.json` の `palette`。`main` は必須、`base`(明るい側のページの背景)は任意で、既定は白。値は `#rrggbb` だけ。
- **`palette` は `theme` の代わりになる**。`diagram({palette})` だけで書け、内部の `day` は `'blue'`、`medium` の既定は `'doc'`(`<title>`・`role="img"`・文書の検査は `theme` を書いた図と同じ)。`layoutCheck: 'strict'` も `theme` があるときと同じに扱う。
- **同じ図に `palette` と、`theme` か `day` を書いたら誤り**。spec の入口は、`palette` が色の指定のとき(`false` でないとき)は `theme: 'blue'` を足さない。これで、書き手が書いた `theme` だけを断れる。
- **設定ファイルの `palette` は、図の `theme` や `day` より優先する**。サイトの図をまとめて揃えるのが目的で、ほぼすべての図に `theme` があるため。誤りにも警告にもしない。`medium` は図のまま。
- 優先順位は、図の `palette` > 設定の `palette` > 図の `theme` / `day`。図で `palette: false` と書けば、設定の `palette` を使わない。`renderBands()` など、帯を直接渡す入口も、`tones` を受け取るものは同じ形で `palette` を受け取る(作る関数は呼び出し側が渡す。追補 A1-1)。
- `appearance: {dark: {...}}` との併用は誤り。`palette` が設定から来た場合も誤りにし、`palette: false` を案内する(黙ってどちらかを捨てない)。
- `tones`・`group({stroke})`・`raw()` の色の扱いは D3。

### D2: 生成は純粋な関数

- OKLCH で、`main` の色相と彩度から `accent` と `soft`、`base` の色相から `bg` `text` `muted` `border` `code` を、明暗の両方で作る。同じ入力から必ず同じ値が出る。
- `bg` `code` `soft` のすべての上で、`text` は 7:1、`muted` `accent` `danger` は 4.5:1 以上。足りなければ、色相を保って明度を最小限動かす(sRGB に収まらないときは彩度を下げる)。
- `danger` は `main` に合わせて変えない。色相を保ち、コントラストが足りないときだけ明度を動かす(`base` が `#d1d5db` なら `#a1000b`)。
- `base` が濃くて作れないときは誤りにし、「`base` を外して `appearance: 'dark'` を使う。ページの背景に重ねるなら `transparent: true` も使う」と案内する。`base` を残したまま `appearance: 'dark'` を足しても直らないことも言う。
- 同じ側のトークンは必ず互いに違う色にする。同じになったら、`bg` 以外の片方の明度を 1 段ずらし、コントラストを確かめ直す(`bg` は `base` そのもの)。これは対応表を 1 対 1 に保つためで、見分けやすさは D4 で扱う。

### D3: 塗り方は、2 段の置き換え

置き換えを 2 つの表に分ける。

- **L**: 組み込みの明るいトークン → 生成した明るい色。`env.pairs` は混ぜない。
- **T**: 生成した明るい色 → 生成した暗い色。`env.pairs` はここにだけ加わる。

| `appearance` | 塗る色 |
|---|---|
| `light` | `L(色)` |
| `dark` | `T(L(色))` |
| `auto` | `L(色)` を書き、`@media` の規則は T から作る |

- `dark` と `auto` の暗い側は同じ L と T を通るので、トークンの色はずれない。配置のときに色を**選ぶ**部品は別で、下の「配置のときに選ぶ色」で扱う。`dark` は `T(L(色))` を 1 つの表にまとめ、1 回だけ置き換える(2 回の文字列置換はしない)。`palette` の無い図は今の表のままで、出力は 1 バイトも変えない。
- **書き手の色**:
  - 組み込みの明るいトークンと同じ値は、明るい側でもトークンとして置き換わる(今も `dark` ではそうなる)。`raw()` と固定色のアイコンも同じ。README に書く。
  - 生成した明るい色と同じ値は、`dark` でも `auto` でもそのトークンとして扱う。
  - `tones` と `group({stroke})` で暗い色を別に書けるのは、組み込みの明るい色でも、生成した明るい色でもない値だけ。重なったら「この色は `palette` の `accent` と同じで、暗い色は決まっている。`dark` を外す」と誤りにする。生成した色との照合は、設定と図の `tones` と `palette` がそろった後(`toneEnv()` を作る所)で行う。
- **運び方**: 解決した `{light, dark}` を `ToneEnv` に載せる。`mapOf` `paintOf` `recolor` は `env` を受け取っているので、引数は増やさない。`appearance` の型は変えない。
- **呼び出し側の直し**:
  - lib/emit-svg-core.ts:94 は、対応表の有無ではなく `appearance` で `data-appearance="dark"` を決める。
  - lib/pptx/slide-core.ts:85-88 は、対応表があれば明るい図でも図形を塗り替え、`<p:bg>` を書く(明るくて透明な図には書かない)。
  - lib/bands/wordart.ts:26 は `appearance` に `undefined` を渡し、明るい側を見ている。`env` から L が効くことをテストで確かめる。
  - `env` を受け取らない `darkOf` と、`mapOf(NO_TONES, …)` の 2 か所(lib/appearance-auto.ts:72 と lib/dsl/diagram.ts:37)は、`palette` の図で組み込みの色に戻らないかを 1 つずつ確かめる。
- **配置のときに選ぶ色**: `pyramid` は、段の色に合わせて文字のトークン(`bg` か `text`)を配置のときに選ぶ(`bestTextColor()`。呼ぶのは `pyramid` だけ)。
  - **選び方(U2)**: `palette` の図では、輝度の差(BT.601。描画後の検査と同じ尺度)が 70 以上のトークンのうち、WCAG の比が大きいほうを選ぶ。`light`・`dark`・`auto` で同じ規則にする。該当が無ければ、比が大きいほうを選ぶ。選んだ比が 3:1 未満か、該当が無ければ、`palette-pyramid-label`(D4)で警告する。`palette` の無い図は `bestTextColor()` のままで、出力は変えない。
  - **側ごとに選ぶ(U3)**: `auto` では明暗それぞれで選ぶ。2 つの側の選択が違う文字だけに、`data-dark-fill="<暗い側の色>"` を付け、`svg[data-appearance="auto"][data-colors="<ハッシュ>"] [data-dark-fill="<色>" i] { fill: <色> }` を、`fill` の規則より後に置く(同じルートの指定を付けるので、詳細度が同じになる)。
  - `autoSides` は、この属性がある要素の暗い側の `fill` をその値にする。`lightSideOf` は属性を外す。`outlineText()`(lib/svg-outline.ts)は決まった属性だけを `<g>` に写すので、`data-dark-fill` も写す。写さないと、MCP のように文字を図形にした図で、暗い側が読めなくなる。
  - 測定(`spikes/brand-palette/pyramid.ts`。`main` 216 × `base` 3、6 段階の不透明度、明暗):

    | 選び方 | 最悪の比 | 3:1 未満の段がある組 |
    |---|---|---|
    | 今の `bestTextColor()` を側ごとに | 1.63 | 232 / 648 |
    | 両側で同じトークン(WCAG の比) | 2.63 | 166 / 648 |
    | **この ADR の規則(側ごと)** | 3.30 | 0 / 648 |

    上の表は 216 色の標本で、4096 色で測ると、まれに 3:1 を少し下回る(`base` ごとに 49152 通り中 2〜4 件、最悪 2.90:1。round 4 の測定)。4.5:1 に届かない段も残る(半透明の `accent` の上に、2 つのトークンのどちらかを置くため)。組み込みの配色は、同じ例で最悪 3.29:1(round 3 の測定)。
  - U2 で、緑(`#06c755`、`#00cc33`)と水色(`#38bdf8`)を含む `main` で、`pyramid` の全段の比が 3:1 以上であることをテストする。U3 では、文字を図形にした図でも `auto` の暗い側を確かめる。
- **表が黙って失われる所**(U2 で直し、テストする):
  - `toneEnv()` は `tones` のオブジェクトごとに結果を使い回し、`tones` が無ければ共有の `NO_TONES` を返す。使い回しの鍵に `palette` を入れる。設定の同じ `tones` を使う 2 つの図で、`palette` が混ざらないことを確かめる。
  - `toneEnvWithStrokes()`(lib/group-strokes.ts)は決まった項目だけを写す。`palette` も写す。`group({stroke})` のある図で確かめる。
  - `toneEnv(d.tones)` の呼び出しと `strokeEnv(tones, bands)` には `palette` を渡す: lib/core.ts、lib/layout-core.ts、lib/verify-core.ts、lib/legacy-core.ts、lib/emit-svg-core.ts、lib/html-selective.ts、lib/pptx/slide-core.ts、lib/emit-html.ts。
  - 選択描画(lib/spec-selective.ts の `prepareSpec` と `SpecProject`)とデッキ(lib/deck-render-spec.ts。設定が検査の後に当たる)でも効くようにし、spec と設定の `palette` それぞれで、デッキの図を確かめる。
- **透明な図**: 明るい `palette` の図が透明なら、PPTX の `<p:bg>` も、スライドの画像の背景の板も付けない(今の明るい透明な図と同じ)。暗い図は今どおり板を付ける。
- **HTML 形式の既定の id**: ハッシュの元に、`palette` があるときだけ加える(`palette` の無い図の id は変えない)。
- **SVG に書く属性**: 側ごとに分け、8 色を決まった順(`bg text muted border code danger accent soft`)で並べる。
  - `light` と `auto` は `data-palette-light`、`dark` と `auto` は `data-palette-dark`。今の `data-palette` は `appearance: {dark}` のものとして残す。
  - lint-svg は、それぞれの側で、その側の色だけを許す。
  - `autoSides` は、`data-assumed-bg` の暗い側を `data-palette-dark` の `bg` から取る(無ければ今の組み込みの色)。spec の描画後の検査(lib/spec-render-checks.ts)も `autoSides` を通るので、同じになる。
  - `lightSideOf` は `data-palette-dark` と下のハッシュの属性も外す。結果は `light` の図の属性と同じ形になる。
- **セレクタ**: `svg[data-appearance="auto"]` は残し、`[data-colors="<ハッシュ>"]` を足す。ハッシュは、`palette` だけでなく、最終的な明 → 暗の表(T と `env.pairs`)から作る。`palette` の無い図の規則は `palette` の図にも当たるが、属性が 1 つ多いほうが勝つ。`palette` の無い `auto` の図どうしの衝突(m1)は今もある問題で、出力を変えないため、この ADR では直さない。

### D4: 書き手に知らせる

どれも規則の id を持ち、`accept`(設定ファイルのものも)で受け入れられる。

| id | 重さ | 条件 |
|---|---|---|
| `palette-main-adjusted` | info | その図で塗る側の `accent` が `main` と違い、その図が `accent` を使っている |
| `palette-accent-danger` | 警告 | `accent` と `danger` の両方を使う図で、塗る側の OKLab の距離がしきい値未満 |
| `palette-pyramid-label` | 警告 | `pyramid` の文字の比が、塗る側(`auto` は両側)のどれかの段で 3:1 未満、または輝度の差が 70 以上のトークンが無い |
| `palette-accent-neutral` | 警告 | `accent` と、`muted` か `text` の両方を使う図で、塗る側の距離がしきい値未満。`text` は、`accent` がほぼ黒のとき(下の 2 つ目の条件)も |

- `palette-accent-neutral` は、灰色や黒に近い `main` で強調が見えなくなるのを防ぐ(`#6b7280` は `muted` との距離が 0.024 / 0.025、組み込みの青は 0.160)。色を勝手に離すことはしない。灰色の `main` を離すと、`text` か背景に近づくため。案内は相手で分ける。`muted` に近いときは「彩度のある色を `main` にする」、`text` に近いときは「もっと明るい色(暗い側ではもっと濃い色)を `main` にする」(紺の `#0b2545` のように、彩度があっても `text` に近い色が多い)。どちらにも「強調を使わない図なら `accept` に入れる」を添える。
- `accent` と `text` の距離は、両方を線か塗りに使う図と、`accent` を文字の強調(`em.accent()` や文字の色)に使う図で比べる。`text` が本文にしか無く、`accent` を文字に使わない図では比べない。
- 4 つの id は、スライドの図(`medium: 'slide'`)でも残す規則(lib/verify-core.ts の一覧)に加える。設定の `palette` は `day` の図にも当たるため。
- **しきい値**(2026-12-03、`spikes/brand-palette/thresholds.ts` の見本を明・暗で見比べて決めた): `danger` は **0.10**、`muted` は **0.06**、`text` は **0.10** 未満で警告する。`text` はさらに、**`accent` と `#000000` の WCAG の比が 1.15 未満**(ほぼ黒)のときも警告する。

  | 相手 | 見えたこと | 組み込みの配色の距離(明 / 暗) | 警告になる `main`(1728 色中、明 / 暗) |
  |---|---|---|---|
  | `danger` | 0.08 までは赤どうし・橙と赤に見える。0.10 で茶や桃として分かれ始める | 最小は amber の 0.123 / 0.163 | 174 / 216 |
  | `muted` | 0.05 は灰色どうしに近い。0.08 では色みが分かる | 最小は teal の明 0.091、amber の暗 0.099 | 84 / 72 |
  | `text` | 明るい側は 0.08 でも文字がほぼ黒に見える。0.10 で差が出始める | 最小は teal の明 0.262、amber の暗 0.194 | 40 / 56(距離だけなら 32 / 56) |

  - `text` に 2 つ目の条件が要るのは、ほぼ黒の色のため。`#000000` は `text`(`#222222`)から 0.252、`#020617` は 0.1 より離れているが、14px の太字では同じ黒に見える(round 1・2 の M1。`0091-opus-review-thresholds-round1.md`、`-round2.md`、`-round3.md`)。距離のしきい値を上げると、組み込みの teal(0.262)に近い `#1f6e73`(0.253)まで警告になる。
  - 1.15 は、比が 1.02〜1.2 の色を並べて決めた。見本(各成分 0〜55)では、1.12 まではほぼ黒、1.15 でも文字では見分けにくく、`#000080`(1.31)は青と分かる。見本に無い彩度の高い紺では、`#000046`(1.088)と `#00005a`(1.148)が、見分けられるのに警告になる(round 3 の m1)。余分に知らせる側の誤りなので受け入れ、U2 で実際の図に当てて見直す。黒に近い 1728 色(各成分 0〜55)では、警告にならない色が 25 になる。暗い側の `accent` は黒に近くならないので、この条件は明るい側にだけ効く。
  - 組み込みの 3 配色はどれも警告にならない(`#000000` との比は、明るい側で 3.25 以上)。`text` を出発点の 0.05 から上げたのは、小さい文字では 0.05〜0.08 の差が見えないため。
  - 見たのは 1 人(AI)で、見本は塗りの小片と 14px の太字だけ。細い線や色覚の違いは見ていない。U2 で実際の図に当てて、警告が多すぎる・少なすぎるときは見直す。

### D5: 段階

1. U1: 生成の関数と性質のテスト、しきい値の決定。4096 色の `main` × `base`(白、白に近い色、クリーム、淡くて彩度の高い色、作れる限界の `#d1d5db`)で、コントラスト・トークンの相違・決定性を確かめる。濃い `base` の誤りも見る。
2. U2: DSL・spec・`.svg-diagram.json` の `palette`、`light` / `dark`、検査、lint-svg、PPTX、HTML 形式の明暗、`schema`、README。**`palette` と `auto` の併用は、U3 まで誤りにする**。
3. U3: `auto`、セレクタ、`autoSides` と `lightSideOf`。**spec の全部品**と、`tones`・`group({stroke})`・`raw()` を含む図で、`auto` の暗い側と `appearance: 'dark'` の色が一致するテストを置く。`main` に紺(`#0b2545`)と黒に近い色(`#111111`)を含め、透明な図も見る。
4. U4: MCP(別リポジトリ)。ベンダーを上げ、説明に 1 文足す。

各段階の受け入れ条件に、バンドルの大きさ(`scripts/check-package-bundles.ts`)を入れる。超えたら上限を変えずに止め、実測をオーナーに見せる。PR #539 では、もっと小さい変更で `table` の選択描画の 3 件が超えた。

## 代替案

- **CSS 変数で塗る**: ADR 0023 D2 のとおり却下。
- **8 トークンを全部書かせる**: 一式の調整とコントラストの確保が書き手の仕事になる。必要になれば、生成した一式への上書きとして後で足せる。
- **`theme` の値を増やす**: サイトの色に合わない。
- **`main` をそのまま塗りに使い、文字だけ濃くする**: `accent` を塗り用と文字用に分けることになり、全部の帯とトーンに触れる。「オーナーの決定」の 1。

## 追補 A1(2026-12-10): 配色を作る部分を、帯を直接渡す入口では別に読み込む。グラフの文字色も選ぶ

- 状態: 提案(Proposed。A1-1 の方向はオーナーの決定 4。レビューの収束後に「決定」にする)
- 基点: `origin/main`(0e067213)と PR #546(U2a、`feat/palette-u2a`)
- レビュー: `0091-a1-opus-review-round1.md`、`0091-a1-opus-review-round2.md`
- 根拠の測定: PR #546 のブランチの `docs/reviews/pr546-round1.md`「Bundle facts」と `pr546-round2.md`。下の数字は、断りが無ければ round 2 の head(367e97f9)のもの

### 背景

U2a(PR #546)は、配色を作る関数(`lib/brand-palette.ts`、minify 後 3,571 バイト)を `lib/core.ts` から値として読み込んだ。帯を直接渡す入口(`renderBands` など)が `palette: {main}` を受け取るためで、**配色を使わない人のバンドルも約 5KB 増える**(Core 38,060 → 43,138 バイト。13%)。

値として読むのは `lib/core.ts` と `lib/dsl/diagram.ts` だけで、ほかは型だけ(round 1 のレビューで確認)。`core.ts` が読まない形を U2a に当てて測ると、Core は基点から +1,507 バイトになった(A1 の round 1 のレビュー。`./html/bands`・`html-selective`・PPTX の選択描画・`spec-selective`・`./markdown`・`./remark` からも外れる)。`await import()` で後から読む形は、1 つのファイルにまとめる人には逆に増えた(round 1 の head で Core +5,989)。`./browser` は `diagram()` が同期で配色を確かめるので、どの形でも約 5.5KB 増える。

### A1-1: 作る関数を、どの入口が持ち、どの入口が受け取るか

**`svg-diagram/palette`**(新しい入口)が出すもの:

- `paletteMaker`: `(input: unknown, appearance: Appearance | undefined, theme: Theme | undefined) => ResolvedPalette`。U2a の `resolvePalette` の、`false` と `undefined` を除いた形。入力の検査(`main` / `base` の形、未知のキー、`theme`・`appearance` との併用)はこの中で行い、文は U2a と同じ。`theme` は、`palette` が**図に**書かれたときだけ渡す。設定ファイルの `palette` は図の `theme` より優先する(D1)ので、そのときは `undefined` を渡す。
- 型の `BrandPaletteInput` と `PaletteMaker`。`generatePalette` は出さない(要望が出てから)。

**入口の分け方**:

| 入口 | 作る関数 |
|---|---|
| `diagram()`(DSL)、`./browser`、`./render` | 中に持つ。`diagram()` が自分で解決し、`prepareBands` には解決済みの配色(`diagramData.palette`)を渡す |
| `./markdown`、`./remark` など `legacy-core` を通る経路 | **U2a では持たない**。`diagram()` が解決済みの配色を渡すので要らない。`legacy-core.ts` の `fullServices` に `paletteMaker` を入れない。ただし U2b で `.svg-diagram.json` の `palette` を `applyConfig`(lib/load-source.ts:30。この経路の中で動く)が解決するようになると、作る関数が入る。U2b でその増え方を表にしてオーナーに見せる |
| spec の全部入り(`./spec`、`./spec/edge`)、PPTX の全部入り(`./pptx/edge`、`./pptx/deck/edge`)、CLI | 中に持つ |
| 帯を直接受け取る入口: `renderBands`(Core ほか)、`renderBandsHtml`(`./html/bands`、`./html/selective`)、`renderBandsPptx`(**`./pptx`**。`lib/pptx/selective.ts`) | 選択肢 `paletteMaker` で受け取る |
| spec の選択描画(`./spec/selective`、`./spec/selective/node`、`./spec/selective/edge`、`./pptx/selective/edge`、`./pptx/deck/selective/edge`。`specBudgets` の 67 部品を含む) | 選択肢 `paletteMaker` で受け取る(`PrepareOptions` / `SelectedFigureOptions`)。JSON の spec は関数を持てないため |
| MCP(別リポジトリ、U4) | 使う入口に合わせて、MCP が `paletteMaker` を渡す |

**誤りの条件と順序**:

- **帯を直接渡す入口**: `palette !== undefined && palette !== false` なら、値の形にかかわらず、**最初に** `paletteMaker` が要る。無ければ誤りにし、形・`theme` との併用などの検査はその後(作る関数の中)で行う。文は `spotlighter` と `fitter` に合わせ、「renderBands: palette には svg-diagram/palette の paletteMaker を paletteMaker に指定してください」(入口の名前はそれぞれ)。
- **spec の選択描画**: spec の検査は問題を 1 つの一覧に集める(`assemble()`)ので、先に止めない。`paletteMaker` が無いことを、`/palette` を指す 1 件(「この入口では、svg-diagram/palette の paletteMaker を選択肢に渡す」)として**ほかの問題と並べて**出す。図の `palette` と `theme` / `day` の併用(D1)は、作る関数を使わずに判定できるので、spec の検査そのものが行い、`paletteMaker` の有無に関わらず出す。形の検査(`#rrggbb`、未知のキー)はスキーマが行う。設定ファイルの `palette`(U2b)で `paletteMaker` が無いときも、同じ 1 件を出す。
- 型では強制しない(`spotlighter` と同じく、実行時の誤りで知らせる)。`palette` を変数で渡すと、型の分け方が効かないことが多いため。
- `lib/core.ts` と `lib/spec-selective.ts` は `lib/brand-palette.ts` を値として読み込まない(型だけはよい)。
- 公開の形は「帯を直接渡す入口と spec の選択描画で `palette` を使う人は、読み込みが 1 行増える」だけ変わる。U2a はまだ公開していないので、利用者の書き換えは無い。README の `renderBands` の節(`spotlighter`・`fitter` の段落)と、選択描画の節に 1 段落ずつ足す。D1 の「帯を直接渡す入口」の項から、この追補を指す。

### A1-2: グラフの文字色も、配色の図では選ぶ

- `inkOnShade(op)`(lib/charts-base.ts:257。`op >= 0.6 ? 'bg' : 'text'`)は、配色に関わらず文字のトークンを決める。`heatmap` は、白の `base`・`appearance: 'dark'` で、`main` 216 色中 19 色(`#06c755` など)のとき、文字が薄いとして断られる(`delta=62, want >= 70`。PR #546 レビュー round 1 の m1)。白の `base` の明るい側は 0 色だが、`base: '#d1d5db'` では明るい側でも 216 色中 3 色(4096 色中 19 色)で断られる。
- **対象**: `inkOnShade` を呼ぶ所(`heatmap`、`treemap`、積み上げ、`charts-multi`、`charts-cluster`、PPTX のグラフの表)。`treemap` のトーンで塗ったタイルは対象外で、今のまま `bg`。
- **規則**: `palette` の図では、塗りの色(その側の `accent` を `op` で `bg` に重ねた色)に対し、`bg` / `text` のうち、**丸める前の色と、`#rrggbb` に丸めた色の両方で** BT.601 の輝度の差が 70 以上のものを候補にし、WCAG の比が大きいほうを選ぶ。候補が無ければ、2 つの測り方の小さいほうの差が大きいトークンを選ぶ(検査で断られる。下の受け入れで 0 件を確かめる)。`palette` の無い図は `inkOnShade` のままで、出力は 1 バイトも変えない。
  - 両方で測るのは、検査が 2 つあるため。グラフの検査(`charts-verify`)は丸めた色で、描いた SVG の検査(`lib/svg-lint.ts`。`svg-diagram lint` と spec の検査)は丸める前の色で測る。片方だけで選ぶと、もう片方で断られる(丸める前だけ: 368,640 通り中 11 件。例は `#33bb00`・白の `base`・`levels: 5` の `heatmap` の暗い側、不透明度 0.7 で `bg` が 69.78。丸めた色だけ: 52 件。例は `#00dd66`・白・暗い側・0.6 で 70.02 / 69.81。A1 の round 1・2 のレビュー)。両方で 70 以上になるトークンが無い組は、総当たりで 0 件だった。
  - **D3 の `pyramid` の選び方も、同じ関数に揃える**(今の `pyramid` は丸める前だけで測り、両方の検査で 0 件。揃えても、選ぶトークンが変わるのは両方を満たさなかった組だけ)。

- **運び方**: 解決した `{light, dark}` を `ToneEnv` に載せる。`mapOf` `paintOf` `recolor` は `env` を受け取っているので、引数は増やさない。`appearance` の型は変えない。
- **呼び出し側の直し**:
  - lib/emit-svg-core.ts:94 は、対応表の有無ではなく `appearance` で `data-appearance="dark"` を決める。
  - lib/pptx/slide-core.ts:85-88 は、対応表があれば明るい図でも図形を塗り替え、`<p:bg>` を書く(明るくて透明な図には書かない)。
  - lib/bands/wordart.ts:26 は `appearance` に `undefined` を渡し、明るい側を見ている。`env` から L が効くことをテストで確かめる。
  - `env` を受け取らない `darkOf` と、`mapOf(NO_TONES, …)` の 2 か所(lib/appearance-auto.ts:72 と lib/dsl/diagram.ts:37)は、`palette` の図で組み込みの色に戻らないかを 1 つずつ確かめる。
- **配置のときに選ぶ色**: `pyramid` は、段の色に合わせて文字のトークン(`bg` か `text`)を配置のときに選ぶ(`bestTextColor()`。呼ぶのは `pyramid` だけ)。
  - **選び方(U2)**: `palette` の図では、輝度の差(BT.601。描画後の検査と同じ尺度)が 70 以上のトークンのうち、WCAG の比が大きいほうを選ぶ。`light`・`dark`・`auto` で同じ規則にする。該当が無ければ、比が大きいほうを選ぶ。選んだ比が 3:1 未満か、該当が無ければ、`palette-pyramid-label`(D4)で警告する。`palette` の無い図は `bestTextColor()` のままで、出力は変えない。
  - **側ごとに選ぶ(U3)**: `auto` では明暗それぞれで選ぶ。2 つの側の選択が違う文字だけに、`data-dark-fill="<暗い側の色>"` を付け、`svg[data-appearance="auto"][data-colors="<ハッシュ>"] [data-dark-fill="<色>" i] { fill: <色> }` を、`fill` の規則より後に置く(同じルートの指定を付けるので、詳細度が同じになる)。
  - `autoSides` は、この属性がある要素の暗い側の `fill` をその値にする。`lightSideOf` は属性を外す。`outlineText()`(lib/svg-outline.ts)は決まった属性だけを `<g>` に写すので、`data-dark-fill` も写す。写さないと、MCP のように文字を図形にした図で、暗い側が読めなくなる。
  - 測定(`spikes/brand-palette/pyramid.ts`。`main` 216 × `base` 3、6 段階の不透明度、明暗):

    | 選び方 | 最悪の比 | 3:1 未満の段がある組 |
    |---|---|---|
    | 今の `bestTextColor()` を側ごとに | 1.63 | 232 / 648 |
    | 両側で同じトークン(WCAG の比) | 2.63 | 166 / 648 |
    | **この ADR の規則(側ごと)** | 3.30 | 0 / 648 |

    上の表は 216 色の標本で、4096 色で測ると、まれに 3:1 を少し下回る(`base` ごとに 49152 通り中 2〜4 件、最悪 2.90:1。round 4 の測定)。4.5:1 に届かない段も残る(半透明の `accent` の上に、2 つのトークンのどちらかを置くため)。組み込みの配色は、同じ例で最悪 3.29:1(round 3 の測定)。
  - U2 で、緑(`#06c755`、`#00cc33`)と水色(`#38bdf8`)を含む `main` で、`pyramid` の全段の比が 3:1 以上であることをテストする。U3 では、文字を図形にした図でも `auto` の暗い側を確かめる。
- **表が黙って失われる所**(U2 で直し、テストする):
  - `toneEnv()` は `tones` のオブジェクトごとに結果を使い回し、`tones` が無ければ共有の `NO_TONES` を返す。使い回しの鍵に `palette` を入れる。設定の同じ `tones` を使う 2 つの図で、`palette` が混ざらないことを確かめる。
  - `toneEnvWithStrokes()`(lib/group-strokes.ts)は決まった項目だけを写す。`palette` も写す。`group({stroke})` のある図で確かめる。
  - `toneEnv(d.tones)` の呼び出しと `strokeEnv(tones, bands)` には `palette` を渡す: lib/core.ts、lib/layout-core.ts、lib/verify-core.ts、lib/legacy-core.ts、lib/emit-svg-core.ts、lib/html-selective.ts、lib/pptx/slide-core.ts、lib/emit-html.ts。
  - 選択描画(lib/spec-selective.ts の `prepareSpec` と `SpecProject`)とデッキ(lib/deck-render-spec.ts。設定が検査の後に当たる)でも効くようにし、spec と設定の `palette` それぞれで、デッキの図を確かめる。
- **透明な図**: 明るい `palette` の図が透明なら、PPTX の `<p:bg>` も、スライドの画像の背景の板も付けない(今の明るい透明な図と同じ)。暗い図は今どおり板を付ける。
- **HTML 形式の既定の id**: ハッシュの元に、`palette` があるときだけ加える(`palette` の無い図の id は変えない)。
- **SVG に書く属性**: 側ごとに分け、8 色を決まった順(`bg text muted border code danger accent soft`)で並べる。
  - `light` と `auto` は `data-palette-light`、`dark` と `auto` は `data-palette-dark`。今の `data-palette` は `appearance: {dark}` のものとして残す。
  - lint-svg は、それぞれの側で、その側の色だけを許す。
  - `autoSides` は、`data-assumed-bg` の暗い側を `data-palette-dark` の `bg` から取る(無ければ今の組み込みの色)。spec の描画後の検査(lib/spec-render-checks.ts)も `autoSides` を通るので、同じになる。
  - `lightSideOf` は `data-palette-dark` と下のハッシュの属性も外す。結果は `light` の図の属性と同じ形になる。
- **セレクタ**: `svg[data-appearance="auto"]` は残し、`[data-colors="<ハッシュ>"]` を足す。ハッシュは、`palette` だけでなく、最終的な明 → 暗の表(T と `env.pairs`)から作る。`palette` の無い図の規則は `palette` の図にも当たるが、属性が 1 つ多いほうが勝つ。`palette` の無い `auto` の図どうしの衝突(m1)は今もある問題で、出力を変えないため、この ADR では直さない。

### D4: 書き手に知らせる

どれも規則の id を持ち、`accept`(設定ファイルのものも)で受け入れられる。

| id | 重さ | 条件 |
|---|---|---|
| `palette-main-adjusted` | info | その図で塗る側の `accent` が `main` と違い、その図が `accent` を使っている |
| `palette-accent-danger` | 警告 | `accent` と `danger` の両方を使う図で、塗る側の OKLab の距離がしきい値未満 |
| `palette-pyramid-label` | 警告 | `pyramid` の文字の比が、塗る側(`auto` は両側)のどれかの段で 3:1 未満、または輝度の差が 70 以上のトークンが無い |
| `palette-accent-neutral` | 警告 | `accent` と、`muted` か `text` の両方を使う図で、塗る側の距離がしきい値未満。`text` は、`accent` がほぼ黒のとき(下の 2 つ目の条件)も |

- `palette-accent-neutral` は、灰色や黒に近い `main` で強調が見えなくなるのを防ぐ(`#6b7280` は `muted` との距離が 0.024 / 0.025、組み込みの青は 0.160)。色を勝手に離すことはしない。灰色の `main` を離すと、`text` か背景に近づくため。案内は相手で分ける。`muted` に近いときは「彩度のある色を `main` にする」、`text` に近いときは「もっと明るい色(暗い側ではもっと濃い色)を `main` にする」(紺の `#0b2545` のように、彩度があっても `text` に近い色が多い)。どちらにも「強調を使わない図なら `accept` に入れる」を添える。
- `accent` と `text` の距離は、両方を線か塗りに使う図と、`accent` を文字の強調(`em.accent()` や文字の色)に使う図で比べる。`text` が本文にしか無く、`accent` を文字に使わない図では比べない。
- 4 つの id は、スライドの図(`medium: 'slide'`)でも残す規則(lib/verify-core.ts の一覧)に加える。設定の `palette` は `day` の図にも当たるため。
- **しきい値**(2026-12-03、`spikes/brand-palette/thresholds.ts` の見本を明・暗で見比べて決めた): `danger` は **0.10**、`muted` は **0.06**、`text` は **0.10** 未満で警告する。`text` はさらに、**`accent` と `#000000` の WCAG の比が 1.15 未満**(ほぼ黒)のときも警告する。

  | 相手 | 見えたこと | 組み込みの配色の距離(明 / 暗) | 警告になる `main`(1728 色中、明 / 暗) |
  |---|---|---|---|
  | `danger` | 0.08 までは赤どうし・橙と赤に見える。0.10 で茶や桃として分かれ始める | 最小は amber の 0.123 / 0.163 | 174 / 216 |
  | `muted` | 0.05 は灰色どうしに近い。0.08 では色みが分かる | 最小は teal の明 0.091、amber の暗 0.099 | 84 / 72 |
  | `text` | 明るい側は 0.08 でも文字がほぼ黒に見える。0.10 で差が出始める | 最小は teal の明 0.262、amber の暗 0.194 | 40 / 56(距離だけなら 32 / 56) |

  - `text` に 2 つ目の条件が要るのは、ほぼ黒の色のため。`#000000` は `text`(`#222222`)から 0.252、`#020617` は 0.1 より離れているが、14px の太字では同じ黒に見える(round 1・2 の M1。`0091-opus-review-thresholds-round1.md`、`-round2.md`、`-round3.md`)。距離のしきい値を上げると、組み込みの teal(0.262)に近い `#1f6e73`(0.253)まで警告になる。
  - 1.15 は、比が 1.02〜1.2 の色を並べて決めた。見本(各成分 0〜55)では、1.12 まではほぼ黒、1.15 でも文字では見分けにくく、`#000080`(1.31)は青と分かる。見本に無い彩度の高い紺では、`#000046`(1.088)と `#00005a`(1.148)が、見分けられるのに警告になる(round 3 の m1)。余分に知らせる側の誤りなので受け入れ、U2 で実際の図に当てて見直す。黒に近い 1728 色(各成分 0〜55)では、警告にならない色が 25 になる。暗い側の `accent` は黒に近くならないので、この条件は明るい側にだけ効く。
  - 組み込みの 3 配色はどれも警告にならない(`#000000` との比は、明るい側で 3.25 以上)。`text` を出発点の 0.05 から上げたのは、小さい文字では 0.05〜0.08 の差が見えないため。
  - 見たのは 1 人(AI)で、見本は塗りの小片と 14px の太字だけ。細い線や色覚の違いは見ていない。U2 で実際の図に当てて、警告が多すぎる・少なすぎるときは見直す。

### D5: 段階

1. U1: 生成の関数と性質のテスト、しきい値の決定。4096 色の `main` × `base`(白、白に近い色、クリーム、淡くて彩度の高い色、作れる限界の `#d1d5db`)で、コントラスト・トークンの相違・決定性を確かめる。濃い `base` の誤りも見る。
2. U2: DSL・spec・`.svg-diagram.json` の `palette`、`light` / `dark`、検査、lint-svg、PPTX、HTML 形式の明暗、`schema`、README。**`palette` と `auto` の併用は、U3 まで誤りにする**。
3. U3: `auto`、セレクタ、`autoSides` と `lightSideOf`。**spec の全部品**と、`tones`・`group({stroke})`・`raw()` を含む図で、`auto` の暗い側と `appearance: 'dark'` の色が一致するテストを置く。`main` に紺(`#0b2545`)と黒に近い色(`#111111`)を含め、透明な図も見る。
4. U4: MCP(別リポジトリ)。ベンダーを上げ、説明に 1 文足す。

各段階の受け入れ条件に、バンドルの大きさ(`scripts/check-package-bundles.ts`)を入れる。超えたら上限を変えずに止め、実測をオーナーに見せる。PR #539 では、もっと小さい変更で `table` の選択描画の 3 件が超えた。

## 代替案

- **CSS 変数で塗る**: ADR 0023 D2 のとおり却下。
- **8 トークンを全部書かせる**: 一式の調整とコントラストの確保が書き手の仕事になる。必要になれば、生成した一式への上書きとして後で足せる。
- **`theme` の値を増やす**: サイトの色に合わない。
- **`main` をそのまま塗りに使い、文字だけ濃くする**: `accent` を塗り用と文字用に分けることになり、全部の帯とトーンに触れる。「オーナーの決定」の 1。

## 追補 A1(2026-12-10): 配色を作る部分を、帯を直接渡す入口では別に読み込む。グラフの文字色も選ぶ

- 状態: 提案(Proposed。A1-1 の方向はオーナーの決定 4。レビューの収束後に「決定」にする)
- 基点: `origin/main`(0e067213)と PR #546(U2a、`feat/palette-u2a`)
- レビュー: `0091-a1-opus-review-round1.md`、`0091-a1-opus-review-round2.md`
- 根拠の測定: PR #546 のブランチの `docs/reviews/pr546-round1.md`「Bundle facts」と `pr546-round2.md`。下の数字は、断りが無ければ round 2 の head(367e97f9)のもの

### 背景

U2a(PR #546)は、配色を作る関数(`lib/brand-palette.ts`、minify 後 3,571 バイト)を `lib/core.ts` から値として読み込んだ。帯を直接渡す入口(`renderBands` など)が `palette: {main}` を受け取るためで、**配色を使わない人のバンドルも約 5KB 増える**(Core 38,060 → 43,138 バイト。13%)。

値として読むのは `lib/core.ts` と `lib/dsl/diagram.ts` だけで、ほかは型だけ(round 1 のレビューで確認)。`core.ts` が読まない形を U2a に当てて測ると、Core は基点から +1,507 バイトになった(A1 の round 1 のレビュー。`./html/bands`・`html-selective`・PPTX の選択描画・`spec-selective`・`./markdown`・`./remark` からも外れる)。`await import()` で後から読む形は、1 つのファイルにまとめる人には逆に増えた(round 1 の head で Core +5,989)。`./browser` は `diagram()` が同期で配色を確かめるので、どの形でも約 5.5KB 増える。

### A1-1: 作る関数を、どの入口が持ち、どの入口が受け取るか

**`svg-diagram/palette`**(新しい入口)が出すもの:

- `paletteMaker`: `(input: unknown, appearance: Appearance | undefined, theme: Theme | undefined) => ResolvedPalette`。U2a の `resolvePalette` の、`false` と `undefined` を除いた形。入力の検査(`main` / `base` の形、未知のキー、`theme`・`appearance` との併用)はこの中で行い、文は U2a と同じ。`theme` は、`palette` が**図に**書かれたときだけ渡す。設定ファイルの `palette` は図の `theme` より優先する(D1)ので、そのときは `undefined` を渡す。
- 型の `BrandPaletteInput` と `PaletteMaker`。`generatePalette` は出さない(要望が出てから)。

**入口の分け方**:

| 入口 | 作る関数 |
|---|---|
| `diagram()`(DSL)、`./browser`、`./render` | 中に持つ。`diagram()` が自分で解決し、`prepareBands` には解決済みの配色(`diagramData.palette`)を渡す |
| `./markdown`、`./remark` など `legacy-core` を通る経路 | **U2a では持たない**。`diagram()` が解決済みの配色を渡すので要らない。`legacy-core.ts` の `fullServices` に `paletteMaker` を入れない。ただし U2b で `.svg-diagram.json` の `palette` を `applyConfig`(lib/load-source.ts:30。この経路の中で動く)が解決するようになると、作る関数が入る。U2b でその増え方を表にしてオーナーに見せる |
| spec の全部入り(`./spec`、`./spec/edge`)、PPTX の全部入り(`./pptx/edge`、`./pptx/deck/edge`)、CLI | 中に持つ |
| 帯を直接受け取る入口: `renderBands`(Core ほか)、`renderBandsHtml`(`./html/bands`、`./html/selective`)、`renderBandsPptx`(**`./pptx`**。`lib/pptx/selective.ts`) | 選択肢 `paletteMaker` で受け取る |
| spec の選択描画(`./spec/selective`、`./spec/selective/node`、`./spec/selective/edge`、`./pptx/selective/edge`、`./pptx/deck/selective/edge`。`specBudgets` の 67 部品を含む) | 選択肢 `paletteMaker` で受け取る(`PrepareOptions` / `SelectedFigureOptions`)。JSON の spec は関数を持てないため |
| MCP(別リポジトリ、U4) | 使う入口に合わせて、MCP が `paletteMaker` を渡す |

**誤りの条件と順序**:

- **帯を直接渡す入口**: `palette !== undefined && palette !== false` なら、値の形にかかわらず、**最初に** `paletteMaker` が要る。無ければ誤りにし、形・`theme` との併用などの検査はその後(作る関数の中)で行う。文は `spotlighter` と `fitter` に合わせ、「renderBands: palette には svg-diagram/palette の paletteMaker を paletteMaker に指定してください」(入口の名前はそれぞれ)。
- **spec の選択描画**: spec の検査は問題を 1 つの一覧に集める(`assemble()`)ので、先に止めない。`paletteMaker` が無いことを、`/palette` を指す 1 件(「この入口では、svg-diagram/palette の paletteMaker を選択肢に渡す」)として**ほかの問題と並べて**出す。図の `palette` と `theme` / `day` の併用(D1)は、作る関数を使わずに判定できるので、spec の検査そのものが行い、`paletteMaker` の有無に関わらず出す。形の検査(`#rrggbb`、未知のキー)はスキーマが行う。設定ファイルの `palette`(U2b)で `paletteMaker` が無いときも、同じ 1 件を出す。
- 型では強制しない(`spotlighter` と同じく、実行時の誤りで知らせる)。`palette` を変数で渡すと、型の分け方が効かないことが多いため。
- `lib/core.ts` と `lib/spec-selective.ts` は `lib/brand-palette.ts` を値として読み込まない(型だけはよい)。
- 公開の形は「帯を直接渡す入口と spec の選択描画で `palette` を使う人は、読み込みが 1 行増える」だけ変わる。U2a はまだ公開していないので、利用者の書き換えは無い。README の `renderBands` の節(`spotlighter`・`fitter` の段落)と、選択描画の節に 1 段落ずつ足す。D1 の「帯を直接渡す入口」の項から、この追補を指す。

### A1-2: グラフの文字色も、配色の図では選ぶ

- `inkOnShade(op)`(lib/charts-base.ts:257。`op >= 0.6 ? 'bg' : 'text'`)は、配色に関わらず文字のトークンを決める。`heatmap` は、白の `base`・`appearance: 'dark'` で、`main` 216 色中 19 色(`#06c755` など)のとき、文字が薄いとして断られる(`delta=62, want >= 70`。PR #546 レビュー round 1 の m1)。白の `base` の明るい側は 0 色だが、`base: '#d1d5db'` では明るい側でも 216 色中 3 色(4096 色中 19 色)で断られる。
- **対象**: `inkOnShade` を呼ぶ所(`heatmap`、`treemap`、積み上げ、`charts-multi`、`charts-cluster`、PPTX のグラフの表)。`treemap` のトーンで塗ったタイルは対象外で、今のまま `bg`。
- **規則**: `palette` の図では、塗りの色(その側の `accent` を `op` で `bg` に重ねた色を、**`#rrggbb` に丸めたもの**。描画後の検査 `charts-verify` と同じ値)に対し、BT.601 の輝度の差が 70 以上の `bg` / `text` のうち、WCAG の比が大きいほう。該当が無ければ、輝度の差が大きいほう。`palette` の無い図は `inkOnShade` のままで、出力は 1 バイトも変えない。
  - 丸める前の値で測ると、選んだ文字が検査で断られることがある(4096 色 × `base` 3 × 明暗 × 不透明度の 368,640 通り中 11 件。例: `#33bb00` の暗い側、不透明度 0.7 で `bg` が 69.78)。**D3 の `pyramid` の選び方も、同じく丸めた色で測る**ように揃え、2 つは同じ関数を使う。
- **運び方**: `ChartGeom` と `PublicEnv` には、配色の側の情報が無い。配色の図では、配置のときに、その側の解決済みのトークン(`accent` `bg` `text`)をグラフの配置に渡し、選んだ文字のトークンを幾何に記録する。PPTX のグラフの表(`heatGrid`)は、不透明度から計算し直さず、記録した値を使う(計算し直すと、SVG と PPTX で文字色が食い違う)。
- **知らせ方**: グラフでは、輝度の差が 70 未満なら今までどおり `chart` の誤りになる。新しい警告の id は作らない。誤りの文に「`main` を変えるか、`accept` に入れる」を添えるかは今の文のままとし、変えない。
- `auto`(U3)では、`pyramid` と同じく側ごとに選び、`data-dark-fill` を付ける。U2a では `light` と `dark` だけ。

### A1-3: 段階・バンドル・受け入れ

- A1-1 と A1-2 は U2a(PR #546)に入れる。U2b の spec と設定の `palette` は、A1-1 の表のとおり、spec の選択描画では `paletteMaker` を受け取る。`./markdown`・`./remark` に作る関数が入るのは U2b から(表の注)。
- **パッケージ**:
  - `package.json` の `exports` に `./palette` を足し、`scripts/check-package-bundles.ts` の分類にも足す(無いと `ExportClassificationError`)。
  - `Spotlight` と `Slide fill` の例に倣い、`Palette` の例(`renderBands` + `box` + `paletteMaker`、`include: 'brand-palette.js'`)を足す。その予算は、実測 + 300 バイトとし、オーナーに表で見せる。
  - Core、Box、`./html/bands`、`./html/selective`、`./pptx`、PPTX の選択描画、spec の選択描画(`./spec/selective/node` を含む)の例の `exclude` に `'brand-palette.js'` を足す。これで「配色を使わない入口に作る関数が入らない」ことを metafile で確かめる(別のテストは作らない)。`./markdown` と `./remark` も、`exclude` を持つ例があれば足す。
  - `./render`、`./browser`、`./spec`、`./spec/edge`、`./pptx/edge`、`./pptx/deck/edge` には入る(`include` で確かめてよい)。`./pptx` は `renderBandsPptx` なので `exclude` の側。
- **上限は、この追補では上げない。** A1 の後で、`check-package-bundles.ts` と `pnpm bundle-size` の超過を、入口ごとに「基点 → U2a(今) → A1 の後」の表にしてオーナーに見せ、引き上げを別に伺う。`./browser` は約 5.5KB 超える見込み。
- **A1-2 の受け入れ**:
  - 選ぶ関数そのものを、`main` 4096 色(各成分 0x00〜0xff を 16 段)× `base`(D5 の U1 の 5 種)× 明暗 × 不透明度で試す。不透明度は、部品が出しうる値すべて: `shadeOps` の各段(`charts-base.ts:252-255`、`levels` 2〜9)、`r1()` で丸めた 0.1〜0.9(`charts-multi`、`charts-cluster`)、`treemap` の 0.1・0.2・0.3、積み上げの `opOf` の値、`pyramid` の 6 段。合格は 2 つ: **候補が無い組が 0 件**、かつ選んだ文字が 2 つの測り方の両方で 70 以上。
  - テストに置く例: `#06c755`・白の `base`・`dark` の `heatmap`(カタログの例)、`#33bb00`・白・`levels: 5` の `heatmap` の暗い側、`#00dd66`・白・暗い側・不透明度 0.6。それぞれ `charts-verify` と `lintSvg` の両方を通す。PPTX のグラフの表の文字色が、SVG と同じであることもテストする。
  - `palette` の無い図の SVG と PPTX の golden は変わらない。

### 代替案

- **A: 今のまま、上限を上げる**(配色を使わない人も約 5KB 増える)。オーナーの決定 4 で採らない。
- **C: `await import()` で、使うときだけ読む**: 1 つのファイルにまとめる人には、かえって増える。
- **解決済みの配色を渡す(`palette: makePalette({main})`)**: 呼び出しの形は短いが、渡された一式が作る関数の出力かを確かめる手段が要る(手で書いた一式はコントラストが保証されない)。既存の `spotlighter` / `fitter` の形に合わせる。
- **spec の選択描画にも作る関数を持たせる**: 67 部品の予算がそれぞれ約 3.6KB 増え、余りは小さいもので 30 バイトしか無い。

## オーナーの決定(2026-12-03)

1. 明るいメインの色(黄・ミントなど)が白地で暗くなることを受け入れ、`info` で知らせる。塗りと文字を分ける案は、要望が出てから。
2. `.svg-diagram.json` にも `palette` を書けるようにする(U2)。サイトの図をまとめて揃えるのが主な使い道のため。
3. 濃い `base`(常に暗いサイト)は最初は対象外。誤りにして、`appearance: 'dark'` を案内する。
4. 帯を直接渡す入口では、配色を作る部分を別に読み込む形にする(追補 A1-1。2026-12-10)。上限の引き上げは、実測の表を見てから別に決める。
