対象: PR #554 `docs/adr-0070-edge-height` @ 905e1d2f(base `main` fcf5396b)。ADR 0070 D7 の U7 追記の書き直しと、ADR 0073 D1 (g) の注記

# ADR 0070 レビュー(第 4 巡、Opus。U7)

## 結論(先に)

第 3 巡の Major 2 件は、どちらも解消した。Minor 7 件のうち 6 件が解消、1 件(m4。上限の届け方)が一部解消。nit 4 件はすべて解消。

新しい規則「上限の内に収まる最初の配置し直し」をコードと突き合わせた。単調でない場合も含めて、矛盾は無い。新しく見つけたのは nit 2 件だけ。Blocker・Major は 0 なので、収束とする。

## 新しい規則の確認(コードと照合)

- **選べる図がそろっていること**: U7 が働くのは、どの配置し直しも canvas に収まらないときだけ。このとき、main のループは drop = (taller ? 0 : 1)..seen を全部作る(`lib/layout-cause-fit.ts:17-22`)。どれかが canvas に収まれば、ループはそこで返る(`:20`)ので、U7 は働かない。したがって、「ループの順で最初に上限の内」は、費用を増やさず、いつも決まる。
  - ループの中で、最初に上限の内に入った図だけを持っておけばよい。全部の図を持つ必要は無い。
- **比べる値**: 配置し直しはどれも `contentHeight > canvas.height` なので、SVG の高さは `canvasHeight = contentHeight` になる(`lib/layout-core.ts:163-165`、`lib/core.ts:437`)。入口の比べ方(`r.height > maxHeight`、`lib/spec-edge-core.ts:63`・`lib/spec-node-result.ts:26`)と同じ値を `>` で比べることになる。
  - 上限が canvas の高さより低いときも矛盾は無い。そのときは、canvas からはみ出す配置し直しに、上限の内の図はありえない。だから U7 は何も選ばず、今のままになる。spec の canvas の高さは 2160 以下(`lib/spec-schema.ts:24`、`schema/spec.schema.json:97-101`)なので、既定の上限(6,000・8,000)ではこの場合は起きない。
- **`taller` のとき**: ループの drop 0(交換なし・倍率つき)は「残す図」(`fallback`)そのもの。前提より上限を超えているので選ばれない。
  - 候補はすべて `exchange: false` なので、第 3 巡の「`exchange: true` の図を採る」変異は、もう意味が無い。U7 の表の変異から外したのは正しい。
  - 比べる相手は交換なしの図なので、ADR 0073 D1 (g) の主張は保たれる。注記(ADR 0073 の 68 行)もそう書いている。
- **単調でない場合**: Issue #553 の反例(canvas 719px で drop 1 が 719、drop 2 が 722)では、drop 1 が canvas に収まるので、ループが drop 1 を返す。U7 は関わらない。
  - 一般には、選ぶのは「作った図の中で、ループの順で最初」であって、高さの最小ではない。だから単調性に頼らない。ADR の文(「作った図の中から選ぶので決まる」)は正しい。
- **例の図**: drop 1 = 6,402 > 6,000、drop 2 = 5,812 ≤ 6,000(第 3 巡で測った値)。採るのは drop 2 で、ADR の「5,812px(帯 2 つを倍率のまま)」と合う。
- **入口**: 6 つの入口はどれも、最後は `prepareBands` に届く(`lib/core.ts:103`)。
  - edge: `renderInBrowser` → `renderLegacyDiagramWithCore`、または `prepareVerifiedSpecRender` / `prepareSpecLayout`
  - Node: `renderDiagram`(`lib/dsl/render.ts:28`・`:58`)→ `renderLegacyDiagramWithCore`(`lib/legacy-core.ts:334`、`prepareBands` は `:305`)、または `prepareVerifiedSpecRender`
  - デッキは canvas を断るので、影響を受けない(`lib/deck-spec-core.ts:168-169`)。

## 第 3 巡の指摘の確認

| # | 判定 | 根拠 |
|---|---|---|
| M1 Node の上限 | 解消 | Node の `renderSpec` 2 つが `opts.maxHeight ?? MAX_FIGURE_HEIGHT` を渡す、と決めた。上限の違う入口の間で図が変わりうることも書いた。上限の緩い側が断り、厳しい側が描く、という逆転は無くなった。MCP の check と render の整合は、この repo の外の話なので n2 に回す |
| M2 テストと変異 | 解消 | U7 の表に (a)〜(c) が入った。(a) stub の `layout` による単体テストで、次を固定する: 最初の上限の内、`taller` のとき比べる相手、境界 2 つ、全部超えるとき、例外、単調でない高さ。(b) 入口ごとのテストは、小さい canvas と測った `maxHeight` で回す。(c) 例の図は、px を直書きせず関係で書く。変異(比べる相手を `out` に、`>` を `>=` に、最後の図を採る、入口の 1 つが渡さない)は、それぞれ (a) と (b) で殺せる |
| m1 案の費用 | 解消 | 規則そのものを「最初に上限の内」に変えた。費用が増えない理由も正しく書いた |
| m2 「同じ図」 | 解消 | 「4,632px で描いていた(`b355fba9^1` と `b355fba9` を描いて確かめた)」に改めた |
| m3 高さの単位 | 解消 | 「比べる高さ」の項で、`canvasHeight = contentHeight` を根拠つきで書いた。`>` で比べることも書いた |
| m4 届け方 | 一部解消 | 内部の引数を使うこと、spec・DSL・schema の field にしないことは決まった。残りは m1(新)を見よ |
| m5 例外・単調でない | 解消 | 例外のときは今のまま(できていた図も使わない)。単調でないときも決まる |
| m6 ADR 0073 | 解消 | D1 (g) に注記を足した。古いパスの説明も入った |
| m7 単純な案 | 解消 | 採らなかった案 (2) として、理由とともに書いた |
| n1〜n4 | 解消 | 原因を PR #399 とし、#402 は直さなかったと書いた。MCP のサーバーの主張は外した。235 行のパスに今の場所を書き足した。デッキが変わらない理由も書いた |

## 指摘

### Minor

**m1(第 3 巡 m4 の残り). 届け方に、Node の `renderSpec` が通る `renderDiagram` が挙がっていない**

- 根拠: 「届け方」は「`renderInBrowser` と `prepareBands` の option から」とだけ書く。ところが Node の(selective でない)`renderSpec` は、`renderDiagram(d, {name, budget})`(`lib/spec-render.ts:48`)を通る。そこから `renderLegacyDiagramWithCore`(`lib/dsl/render.ts:58`)→ `prepareBands` へ進むので、`renderDiagram` と `LegacyOptions` にも上限を通す口が要る。
  - `renderDiagram` は DSL の公開 API(`RenderOptions`)。そこにそのまま option を足すと、「利用者が設定するものではない」「DSL の `render` は出力を変えない」と食い違う。
- 直し方:
  - 届け方に、`renderDiagram`(`lib/dsl/render.ts`)→ `renderLegacyDiagramWithCore`(`LegacyOptions`)の道を足す。
  - その option は `@internal`(公開の型・文書に出さない)とする。または、`renderSpec` が `renderLegacyDiagramWithCore` を直接呼ぶ形にする、と書く。

### nit

- n1. 「上限の内で、倍率を残す帯がいちばん多い図を採る」は、厳密には「外す帯がいちばん少ない配置し直しを採る」。帯の単位のフォールバック(`NoFit` で、その帯だけ倍率なしにする)は配置し直しごとに起こりうる。そのため、結果として倍率を持つ帯の数は、drop の順と完全には一致しない場合がある。drop の数で言い換えるとよい。
- n2. MCP サーバーの `check_diagram` と `render_diagram` が同じ上限で同じ入口を使うかは、この repo の外の話。サーバーの側で、U7 の後に確かめる事項として残す(この ADR の決定は要らない)。

## 件数

- Blocker 0
- Major 0
- Minor 1(m1: 届け方の `renderDiagram` の道)
- nit 2

converged: yes (Blocker 0 / Major 0 / Minor 1 / nit 2)
