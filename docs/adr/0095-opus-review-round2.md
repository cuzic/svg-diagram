対象: ブランチ `docs/adr-0095-slide-writing-rules` @ 57db7ba7(基点 `origin/main` d55fb852)。ADR 0095 第 2 版(資料の作法を、デッキ・図・文章・表の検査とスキルの手順に取り込む)。出どころの写しは scratchpad の `jinba/`([J])と `mc/all/`([M]、anotb/management-consulting-plugin v2.4.1)

# ADR 0095 レビュー(第 2 巡、Opus)

## 結論(先に)

第 1 巡の M2・M6 と、m1〜m8・n1〜n6 の大半は、対応表のとおり解けている。M5 は範囲の言葉が直ったが、「デッキの図だけ」を判定する仕組みが残っている(m5)。

[M] から足した D22〜D32 のコードの事実も、ほとんど正しい。具体的には次の 3 点である。
- 引用した英文は、どれも [M] のファイルにある。
- D7 の部品名 22 個は、どれも spec の `type` の名前と一致する。
- `raci.ts:24-25`・`waterfall.ts:15`・`steps.ts:7` も正しい。

ただし、新しく 4 つの Major がある。実装の前に直すべきである。

- (M1) **`accept` は警告を止めない。** 今の `accept` は「info に下げて理由を添える」だけである(`lib/finding-rules.ts:32-35`)。新しい規則の大半はもともと info なので、C1・O3 の「`accept` で止められる」は、そのままでは何も変えない。
  - `.svg-diagram.json` の `accept` は `RULE_DOCS` に無い id をエラーにする(`lib/config.ts:68`)。だから、デッキの規則(`DECK_RULE_DOCS`)の id は書けない。
  - Worker のデッキは図の検査を走らせない(呼び出し側が `renderSpecEdge` を先に呼ぶ)。デッキの `accept` を図に効かせる受け渡しが書かれていない。
- (M2) **D7 の「文になっているタイトル」の判定が緩すぎて、検査が働かない。** 「12 字以上で読点か格助詞を含む」の格助詞には「の」が入る。「2020〜2025 年の地域別売上の推移」のような、事実だけの名詞のタイトルがすべて「文」になる。
- (M3) **D2 の閾値が、書いた根拠と逆に効く。** 「3 枚続き、かつ本文の半分以上」は、5 枚の MCP のデッキ(本文 4 枚)で 3 枚続けば必ず出る。本文が 7 枚以上の長いデッキでは、3 枚の連続でも出ない。根拠の「5 枚中 3 枚は意図した比較が多い」とも、[J] の趣旨(長いデッキの単調さ)とも逆である。
- (M4) **[J] の文言が、D18 と D13 にまだ残っている。**
  - D18 の観点「表の最終行に、他の行と粒度の違う帰結の行が無いか」は、[J] rules-digest §6 の文とほぼ同じである。
  - 「同じ見せ方の繰り返しで別の論点が同じに見えないか」は §4.96 の言い換えである。
  - D13 が当てる形「前後に空白のある『—』」は、[J] lexicon の「「 — 」」の形をそのまま取っている。
  - クリーンルームの手順は「[J] の節番号を渡さない」とするが、この ADR の D18 の文そのものが雛形の作り手に渡る。

ほかに Minor が 9 つ、nit が 5 つある。D8 の `lang`、C5 の関数の引数、D23 と既存の `statusLabel` の重なり、D24 の「(仮)」の誤検知、[M] の著作権表示が bundle で消えること、などである。

## 確かめたこと(コードと測定)

### 第 1 巡の指摘の解け方

| 第 1 巡 | 第 2 版の対応 | 判定 |
|---|---|---|
| M1 デッキの規則の器 | C5(`deckFindings`)・C6(`accept`) | **一部**。`accept` の意味と、id の検証、図への受け渡しが残る(M1) |
| M2 D5 の前提 | 取り下げ(O4)。D18 の観点に入れた | 解けた。[M] executive-presentations:25「Avoid unlabeled truncated axes」も出どころにできる |
| M3 [J] の文言 | クリーンルームの手順、D8 の例を [M] に、D18 の観点を [M] に | **一部**。D18 の 2 項目と D13 に残る。D2 の「3 枚」も残る(M4) |
| M4 D7 の誤検知 | 段組みの `text`・文のタイトル・部品の一覧 | **構造は解けた。判定が緩すぎて新しい問題**(M2) |
| M5 媒体 | C2 | 言葉は解けた。「デッキの図だけ」の仕組みが無い(m5) |
| M6 描画の変化 | D15 を `na`、D6 を調べるだけ、「結果」に記載 | 解けた。ただし JSON の表のセルに `na` を置く形が無い(m6) |
| m1 D3 | 当てる形と照合 | 解けた。「5 段階評価」と「5 段階で」の見分け方は実装で決める(n2) |
| m2 D2 | 種類の並び・連続を切るもの・閾値 | **閾値が逆に効く**(M3) |
| m3 D8 | 境界・自動の見出し・利用者の文言・言語 | **`lang` が図に届かない**(m1) |
| m4 設定 | C7・D20 | 解けた |
| m5 兄弟と文 | D9・D10 | 解けた |
| m6 D14 | `corner` の部品と DSL の表 | 解けた(7 部品とも `corner` は任意。MCP のスキーマで確認) |
| m7 MCP | 節を足した | 抜けがある(m9) |
| m8 順番 | D1 を 1 番、D21・D3 の照合 | 解けた。順番の依存に 1 つ問題がある(m8) |
| n1〜n6 | 直した | 解けた |

### 新しい D のコードの事実

| ADR の記述 | 結果 | 根拠 |
|---|---|---|
| RACI の「A がちょうど 1 つ・R が 1 つ以上」`raci.ts:24-25` | 正しい | `lib/spec-parts/raci.ts:24`・`:25` |
| `waterfall` は棒ごとの `tone` だけ `:15` | 正しい | `lib/spec-parts/waterfall.ts:15` |
| `steps` は「with no dates」`:7` | 正しい | `lib/spec-parts/steps.ts:7` |
| D7 の部品名 22 個 | **すべて spec の `type` にある** | `lib/spec-parts/*.ts` の `type: {const: …}` を照合。抜けは `strategyCanvas`(値の折れ線)と、値を持つ `funnel`(n1) |
| D8「図の言語(`lang`)」 | **spec にはあるが、図には届かない** | `lib/spec.ts:99` が `lang` を取り除いてから `diagram()` を呼ぶ。`DiagramData` に `lang` は無い。DSL の図には `lang` 自体が無い(m1) |
| D22「既存の `ideal`」 | `lines` だけ | `lib/spec-parts/lines.ts:16`。`combo` の系列に `ideal` は無い(`lib/spec-parts/combo.ts`)(m3) |
| D23「DSL の `diagram({status})`(ADR 0022)と同じ帯」 | 正しい。ただし **`statusLabel` がすでにある** | `DiagramStatus = 'draft'`(`lib/types/core.ts:195`)、`statusLabel`(「仮説」「仮置き」、`:169-170`)。消し忘れの検査も `draft-status` がある(`lib/rules.ts:44`)(m4) |
| D29 の `stat` | DSL だけ | JSON の部品に `stat` は無い。MCP には効かない(ADR のとおり) |
| D30 の `termVariants` | export されている | `lib/term-rules.ts:36` |
| D15 の `table` のセルの `na` | **JSON のセルは文字列か数だけ** | `CELL`(`lib/spec-kit.ts:184`)。DSL には `TableCellSpec` がある(m6) |
| 背景の `deck-layout.ts:338` | 正しい | |

### `accept` の今の仕組み(M1)

- `applyFindingAcceptance`(`lib/finding-rules.ts:32-35`): 受け入れた指摘は `severity: 'info'` に下げ、「(許容: 理由)」を添える。指摘は消えない。
- 設定ファイルの検証(`lib/config.ts:63-71`): `RULE_DOCS` に無い id は例外になる。
- 合わせ方(`lib/config.ts:94`): `d.accept = {...cfg.accept, ...d.accept}`。図の側が勝つ。C6 の「同じ id は spec が勝つ」は、今の DSL の振る舞いと同じである。
- 設定ファイルの JSON スキーマ(`lib/schema-files.ts:138`): `keyed(Object.keys(RULE_DOCS), …)` は、規則 id ごとに `RULE_DOCS` の説明を `description` に持つ。これを図の spec にそのまま入れると、約 150 個の説明が MCP のツールの定義に入る。`render_deck` では図のスキーマが 2 回あるので、その分も増える(m9)。
- Worker のデッキ(`renderDeckPptxEdgeWith`)のコメント: 「Each figure's own checks are renderSpecEdge's: run that first」(`lib/pptx-deck-edge-core.ts:39`)。Worker の道では、図の検査はデッキの関数の外にある。

### D2 の閾値の計算(M3)

「3 枚続き、かつ本文の半分以上」を本文の枚数ごとに見ると次のとおりである(表紙は本文に数えない)。

| 本文の枚数 | 3 枚の連続 | 半分以上か | 出るか |
|---|---|---|---|
| 3〜4(MCP の 5 枚のデッキ) | 3 | 75〜100% | **出る** |
| 5〜6 | 3 | 50〜60% | 出る |
| 7 以上 | 3 | 43% 以下 | 出ない(連続が本文の半分を超えるまで出ない) |

### D7 の「文」の判定(M2)

「12 字以上で読点か格助詞を含む」で、事実だけのタイトルが「文」になる例は次のとおりである。
- 「2020〜2025 年の地域別売上の推移」(17 字、「の」)
- 「主要 5 製品の月次出荷数の比較」(14 字、「の」)
- 「顧客区分別の解約率(2025 年度)」(15 字、「の」)

「の」を除いても、「〜から〜への移動量」(「から」「へ」)のように名詞句に格助詞が入る。

### [J] の文言の残り(M4)

| 第 2 版 | [J] |
|---|---|
| D18「表の最終行に、他の行と粒度の違う帰結の行が無いか」 | rules-digest §6「表の最終行に、他の行と粒度の違う「だから〜」の帰結行を足さない」 |
| D18「同じ見せ方の繰り返しで別の論点が同じに見えないか」 | §4.96「中身の違うページに同じ見せ方を使い回さず」 |
| D13「前後に空白のある「—」」 | lexicon §2「「 — 」で繋ぐ文体」 |
| D2「3 枚続き」 | §4.96「3枚以上続けない」 |

D9「1 つの箱に 2 文」・D10・D11・D14・D21 は、考え方を自分の言葉で書いていて、文言の写しではない。

### [M] の引用とライセンス

- ADR の英文の引用 16 個は、どれも `mc/all/` のファイルにある(`grep -F` で確認)。
- 出どころの名前のずれが 2 つある。
  - 「Label generated or illustrative visuals」は client-deliverables の SKILL ではなく、`references/slide-design.md` にある。
  - 「Give RAG status a text label」は executive-presentations にだけあり、project-governance の SKILL:29 は「Show RAG status with definitions and trend」である(n3)。
- ライセンス: `gh api repos/anotb/management-consulting-plugin/license` は MIT。著作権表示は「Copyright (c) 2026 Anot…」。手元の写しには LICENSE のファイルが無いので、全文はリポジトリから取る。
- [M] writing-style:17 が挙げる決まり文句は 2 つだけ("unlock value"、"in today's rapidly evolving landscape")。D8 の英語の初期の語を [M] だけから取るには数が足りない(m7)。

## 指摘

### Major

**M1. `accept` は警告を止めない。デッキの id は設定ファイルに書けない。デッキの `accept` を図に渡す道が無い**
- 根拠(「`accept` の今の仕組み」):
  - `accept` は info に下げるだけである。D2・D3・D8・D9・D10・D11・D21・D23・D26・D31 は、もともと info である。O3 の「MCP でも警告を止められる」は、この 10 個については何も変えない。LLM は info も直す対象として読む(ADR 自身が D8 で書いている)。だから、止められない info は残り続ける。
  - `.svg-diagram.json` の `accept` は `RULE_DOCS` だけを許す(`lib/config.ts:68`)。C3 が `DECK_RULE_DOCS` を別にすると、CLI の `pptx-deck` でデッキの規則を案件全体で受け入れる手段が無い。C6 はデッキの最上位の `accept` しか書いていない。
  - Worker の道では、図の検査は `renderDeckPptxEdgeWith` の外で、MCP が図ごとに `renderSpecEdge` を呼んで走らせる。C6 の「デッキの `accept` は中の全部の図の規則に効く」には、デッキの `accept` を各図の spec の `accept` に合わせてから `renderSpecEdge` に渡す関数が要る。
- 直し:
  - C6 に、受け入れた指摘の扱いを書く。「`accept` した指摘は info に下げる(今のまま)。ただし MCP と `render_deck` の結果の本文には出さない(`findings` には残す)」か、「`accept` した info は出さない」か。
  - `checkAccept` が `RULE_DOCS ∪ DECK_RULE_DOCS` を許すようにするか、デッキの規則を設定ファイルでは受け入れないと明記する。
  - `deckAcceptFor(deck): (figure) => figure`(各図の spec の `accept` にデッキの `accept` を合わせる。図の側が勝つ)を C6 に書く。3 つの道と MCP は、図を検査する前にこれを通す。

**M2. D7 の「文になっているタイトル」の判定が緩く、事実だけのタイトルを通してしまう**
- 根拠: 「D7 の『文』の判定」。格助詞の「の」で、名詞句のタイトルの大半が満たす側に入る。D7 は warn なので、この判定がそのまま D7 の効きを決める。
- 直し:
  - 判定を「終わりが述語」だけにする。動詞・形容詞の終止形(辞書の語尾。「〜する」「〜した」「〜している」「〜できる」「〜ない」「〜い」)と、「〜だ」「〜である」「〜です」「〜ます」(D11 と合わせる)。
  - 体言止めで結論を書く書き方(「売上は 3 年で 2 倍に」「解約の 6 割が初月」)を拾うなら、「主題の『は』か『が』を含み、数か比較の語(倍・割・%・増・減・上回・下回)を含む」を加える。「の」と「から」「へ」は数えない。
  - 当てる・当てないの例(上の 3 つと、体言止めの結論の 2 つ)を ADR に書く。テストの表にする。

**M3. D2 の閾値が、短いデッキで出て長いデッキで出ない。書いた根拠と逆に効く**
- 根拠: 「D2 の閾値の計算」。ADR は「MCP のデッキは最大 5 枚で、5 枚中 3 枚の連続は意図した比較であることが多い」を閾値の根拠にしている。しかし、その場合こそ出る。
- 直し: 次のどちらかにする。
  - (a) 「本文が 6 枚以上のデッキで、同じ見せ方が 3 枚続く」にする(短いデッキは対象外)。
  - (b) 連続ではなく割合で見る。「本文 6 枚以上で、同じ見せ方が本文の 6 割以上」にする。
  - どちらも、[J] の「3 枚」をそのまま使わない根拠になる(M4)。

**M4. [J] の文言が D18 と D13 にまだ残っている。クリーンルームの手順にも穴がある**
- 根拠: 「[J] の文言の残り」。クリーンルームの手順 1 は「[J] の節番号も渡さない」とする。しかし `review.md` の作り手はこの ADR の D18 を読むので、D18 の文が [J] の文の写しなら、手順を通しても写しが入る。
- 直し:
  - D18 の 2 項目を、[M] にある言葉に替えるか、自分の言葉で書き直す。
    - 最終行の帰結の行は、[M] に該当する文が見当たらない。O5 の決定どおりに観点に入れるなら、「表の行が同じ種類のものを並べているか(集計や結論の行が混ざっていないか)」のように、行の種類の一貫性として書く。
    - 見せ方の繰り返しは、[M] slide-design の「Repeated layouts are useful for direct comparisons」の裏(「比較でないのに同じ見せ方が続いていないか」)から書ける。
  - D13 は「前後に空白のある」を外し、日本語の文で「—」「―」「――」が文をつなぐ位置(前が述語、後が文)を当てる、と書く。日本語の組版では、空白のない「――」のほうが普通である。
  - D2 は M3 の (a) か (b) にする。
  - クリーンルームの手順 1 に、「`review.md` と `stock-phrases.ts` の作り手には、この ADR の D8・D13・D18 の本文も渡さず、観点の題目だけを渡す」と足す。

### Minor

**m1. D8 の `lang` は図に届かない**
- `lib/spec.ts:99` が `lang` を取り除いてから `diagram()` を呼ぶので、検査(verify)は言語を知らない。DSL の図には `lang` が無い。
- 直し: `DiagramData` に `lang?: 'ja' | 'en'` を足し、spec から渡す。DSL の図と `lang` の無い spec は、文字の種類で判定する(かな・漢字があれば日本語の語、ラテン文字だけなら英語の語)、と書く。

**m2. C5 の `deckFindings(deck, figureKinds)` の引数では、D30 と D3 の照合ができない**
- D30 は図の文字を要する。D3 の `deck-title-count-mismatch` は、`steps`・`chevron`・`pyramid` の項目数を要する。
- `.ts` の図は、spec が無いので種類も文字も取れない。C5 は「種類で決まる規則は判定しない」としているが、D30 は種類ではなく文字で決まる。
- 直し: 引数を `figures: {kinds: string[]; texts: string[]; items?: number}[]`(スライドごと、段組みは列ごと)にする。描いた後の図(`LaidOutDiagram`)から取る関数を 1 つ用意する。描いた図から取れば、`.ts` の図でも種類と文字が分かる(帯の種類)。

**m3. D22 の `forecastFrom` の意味が決まっていない**
- 「その位置」がカテゴリの番号か名前か、が書かれていない。境の点を実績と予測のどちらの線が持つかも無い。
- `combo` の棒の系列の予測の描き方が無い(点線にできない。薄い塗りか斜線か)。
- `combo` に `ideal` は無い(「既存の `ideal`」は `lines` だけ)。
- PPTX の書き出し(線は `prstDash` で点線にできる、`lib/pptx/line-shapes.ts:22`)で、同じ見た目にするかも書かれていない。
- 直し: `forecastFrom: カテゴリの名前`(番号より書き間違いに強い)、境の点は両方の線が持つ、棒は薄い塗り + 点線の枠、PPTX も同じ、と書く。

**m4. D23 は、既存の `status: 'draft'` + `statusLabel` と `draft-status` の規則に重なる**
- 「例示」のバッジは、今の DSL でも `diagram({status: 'draft', statusLabel: '例示'})` で描ける(`lib/types/core.ts:169-170`)。消し忘れも `draft-status`(`check --forbid-draft` で warn)が見る。
- 直し:
  - JSON の spec には `status: 'draft'` と `statusLabel` を足す(今の DSL と同じ口)。
  - `'illustrative'` を足すなら、`statusLabel` の既定を「例示」にする別名として足す。
  - 新しい規則 `illustrative-status` は作らず、`draft-status` を使う。
  - `'illustrative'` の図を `--forbid-draft` で止めるかを決める。例示の図は出すことがあるので、止めない案もある。

**m5. 「デッキの図だけ」「canvas の図だけ」の規則(D9)を判定する仕組みが無い**
- C2 は言葉を決めたが、図の検査は自分がデッキの中にあるかを知らない(`doc-width` は、描いた後に `lib/deck-render-figure.ts:20-24` で落としている)。
- 直し: `renderSpecEdge`・`renderSource` に `context?: 'deck'` を渡すか、D9 をデッキの検査(C5)の側で図の文字から出すかを決めて書く。後者なら m2 の `texts` で足りる。

**m6. D15 の `na` を、JSON の表のどこに置くかが無い。空のセルの検査は DSL だけで起きる**
- JSON の表のセルは文字列か数だけで(`CELL`、`lib/spec-kit.ts:184`)、オブジェクトのセルが無い。行の途中の空のセルも、`minLength: 1` で起きない。
- 直し: JSON では、セルに `{na: true}` のオブジェクトを許すか、行に `na: [列の番号]` を足すかを決める。スキーマの増え方は m9 の予算で測る。`table-cell-empty` は DSL だけと書く。

**m7. D8 の英語の初期の語を [M] だけからは取れない。[M] の著作権表示の置き場所が bundle で消える**
- [M] writing-style:17 の決まり文句の例は 2 つだけである。15 語ほどを [M] から取るには足りない。
- `lib/stock-phrases.ts` の頭のコメントは、`dist/` と MCP の vendor の bundle で、圧縮のときに消えうる。D18 の `review.md` も [M] の観点を訳して使うので、表示が要るかを判断する必要がある。
- 直し:
  - 英語の語の出どころに、[M] 以外(例: 公開のスタイルガイド、svg-diagram の例で直した語)を足す。
  - 著作権表示を `THIRD_PARTY_NOTICES.md` に置いて `package.json` の `files` に入れる。MCP の vendor にも同じファイルを持っていく、と書く。

**m8. 実装の順番の依存**
- 順番 1 の D8 は、m1(`lang` を図に渡す)が前提である。D8 は info なので、MCP では M1 の受け入れの扱いが決まるまで止められない。
- D1 の `outline` は、C5 の 3 つの道の結果の形(Worker の `DeckEdgeResult`・present・Node の CLI)を変える。C5 と同じ PR のほうが、結果の形を 2 回変えずに済む。
- 直し: 順番 1 を「D18・D24・D8(`lang` の受け渡しを含む)」、順番 2 を「C5・C6・D1 → デッキの規則」にする。

**m9. MCP への影響の節の抜け**
- 既にある項目の外に、次がある。
  - `accept` のスキーマの形: `schema-files.ts:138` の形(規則 id ごとに説明)を図の spec に入れない。`propertyNames: {enum: [...]}` と値の `string` だけにするか、`additionalProperties: string` にして実行時に id を検証する。デッキでは図のスキーマが 2 回あるので、1 回分の定義を `$defs` で共有できるかも確かめる。
  - 保存した図の互換: MCP の `save_diagram` で保存した spec に、新しい欄(`accept`・`status`・`forecastFrom`・`na`)が入る。古い core は `additionalProperties: false` でそれを拒む。MCP の core の更新と、保存した図の読み戻し(`get_saved_diagram`)の順を書く。
  - D27 の一覧画像: Worker には PNG の書き出し(PPTX の画像の代わり、`rasterize`)があるので作れる見込みがある。CPU 時間(図の枚数 × 書き出し)を測ることを書く。
  - デッキの `accept` を各図の `renderSpecEdge` に渡すのは MCP の側の仕事である(M1)。
  - 著作権表示(m7)。

### nit

- n1. D7 の部品の一覧に `strategyCanvas`(値の折れ線)が無い。値を持つ `funnel` を入れるかも決めて書く。
- n2. D3 の「5 段階評価」と「5 段階で」の見分け方(後ろに「評価」「の尺度」が続くものは外す)を、当てない例と一緒に書く。
- n3. [M] の出どころの名前: 「Label generated or illustrative visuals」は client-deliverables の `references/slide-design.md`、「Give RAG status a text label」は executive-presentations だけにある(project-governance の SKILL:29 は「Show RAG status with definitions and trend」)。
- n4. D21 は、時刻・比(「10:30」「3:1」)を当てないと書く。`calloutOf`(`lib/deck-spec-core.ts`)は数字に挟まれた「：」を区切りにしない。同じ扱いにする。
- n5. D25 の `increase: 'good' | 'bad'` は、総計・小計の色が変わらないことを書く。名前は、意味が分かる `polarity: 'revenue' | 'cost'` のほうが読みやすい。
