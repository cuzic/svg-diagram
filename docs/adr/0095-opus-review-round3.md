対象: ブランチ `docs/adr-0095-slide-writing-rules` @ ff106fae(基点 `origin/main` d55fb852)。ADR 0095 第 3 版(資料の作法を、デッキ・図・文章・表の検査とスキルの手順に取り込む)。出どころの写しは scratchpad の `jinba/`([J])と `mc/all/`([M]、anotb/management-consulting-plugin v2.4.1)

# ADR 0095 レビュー(第 3 巡、Opus)

## 結論(先に)

**収束。** Major は無い。

第 2 巡の M1〜M4 は、対応表のとおり方針の水準で解けている。
- M1: O9・C1・C6 で、`accept` の意味(info に下げて理由を残す)を保ったまま、結果の本文で 3 つに分けると決めた。`checkAccept` の範囲、`deckAcceptFor`、spec の `accept` の形も書かれた。
- M2: D7 は「述語で終わる」と「は・が + 数・比較の語」になった。第 2 巡で挙げた 3 つの事実だけのタイトルは、どちらにも当たらない。
- M3: D2 は「本文 6 枚以上で、同じ見せ方が 6 割以上」になった。6 枚なら 4 枚、10 枚なら 6 枚で出る。短いデッキでは出ず、MCP(5 枚まで)でも出ない。計算は合っている。
- M4: D18 は [M] の文の表になり、帰結の行は外れた。D13 は [M] の根拠と自分の形になり、D2 の閾値も替わった。手順 1 は、この ADR を作り手に渡さないと書いた。

新しく足した文の引用 25 個は、どれも [M] のファイルにある(`grep -F` で確認)。

ただし、コードと突き合わせると、実装の前に直しておきたい Minor が 8 つある。どれも ADR の文を数行直せば済み、方針は変わらない。主なものは次の 4 つである。
- (m1) **Worker の道で、図の要約を作るための材料が MCP に無い。** `renderSpecEdge` の結果(`RenderSpecResult`)は、描いた図(`LaidOutDiagram`)を返さない。描いた図を持っているのは、デッキの core の中の `planFigureEdge` である(`lib/pptx-edge.ts:37-41`)。
- (m2) **`kinds` の語彙が合わない。** 描いた図の帯の種類は spec の部品の名前ではない(`type: 'chart'` と `kind: 'stacked'` など)。だから D2・D7 の部品の名前の一覧と、そのままでは照合できない。
- (m3) **C1 の「受け入れ済み」を見分ける印が、`Finding` に無い。** 今は、文言の「(許容:」を文字列で探している(`check-diagram.ts:452`)。
- (m6) **D23 の「例示」に、`draft-status` の文言「公開前に外す」がそのまま出る。** `--forbid-draft` では warn になる。[M] の趣旨(例示の印は残す)と逆向きである。

ほかに nit が 5 つある。

## 確かめたこと(コードと測定)

### 第 2 巡の指摘の解け方

| 第 2 巡 | 第 3 版の対応 | 判定 |
|---|---|---|
| M1 | O9・C1・C6 | 方針は解けた。受け入れ済みの印(m3)、`.ts` の図と id の検証(m4)、Worker の受け渡し(m1)が残る |
| M2 | D7 (a)(b) | 解けた。端の誤り(m5)が残る |
| M3 | D2 6 枚・6 割 | 解けた。確かめる材料のデッキが無い(m8) |
| M4 | O10・D18 の表・D13・手順 1 | 解けた。D3 に [J] のコードと重なる形が残る(m7) |
| m1 `lang` | D8 | 解けた |
| m2 `deckFindings` の引数 | C5 | 形は解けた。要約の取り方(m1・m2)が残る |
| m3 `forecastFrom` | D22 | 解けた |
| m4 D23 | `status`・`statusLabel` の持ち込み | 重なりは解けた。文言の向き(m6)が新しく出た |
| m5 | D9 を `deckFindings` で出す | 解けた |
| m6 `na` | D15 | 解けた。`CELL` の共有(n1)が残る |
| m7 | `THIRD_PARTY_NOTICES.md` | 解けた |
| m8 | 実装の順番 | 解けた。D10(第 3 段)は D9 の数え方(第 2 段)の後で、依存の向きも合う |
| m9 | MCP への影響 | 解けた |
| n1〜n5 | 各所 | 解けた。n2 の「5 段階で評価した」の誤検知は残る(m7) |

### C1・C5・C6 とコード

- `accept` の今の仕組みについて、背景の記述は正しい。
  - `applyFindingAcceptance` は severity を info にして、文言に「(許容: 理由)」を足すだけである(`lib/finding-rules.ts:32-35`)。受け入れたことを示す欄は付かない。
  - `Finding` は `{rule, severity, data?}` に `Issue` を足した形である(`lib/types/verdicts.ts:11`)。
  - MCP に返る `LocatedMessage` は `{path, message, rule?, severity?, fix?}` である(`lib/spec-result.ts:51-57`)。
  - CLI の `--forbid-draft` は、受け入れ済みかどうかを `f.message.includes('（許容:')` で見分けている(`check-diagram.ts:452`)。
  - `--baseline` も、記録済みの指摘を info に下げて「(ベースライン済み)」を足す(`check-diagram.ts:208`)。info に下がる道が 2 つある。
  - CLI の `check` は、今は `--verbose` のときだけ info を出す(`check-diagram.ts:456`)。
- C5 の Worker の道:
  - `RenderSpecResult` は `{ok, svg, width, height, issues, problems, findings}` である(`lib/spec-result.ts:159-172`)。描いた図も、帯の種類も、文字の一覧も含まない。
  - デッキの core は、図ごとに `services.plan` を呼ぶ(`lib/pptx-deck-edge-core.ts:65-72`)。その中身の `planFigureEdge` は `r.laidOut` を手元に持っている(`lib/pptx-edge.ts:37-41`)。しかし `FigurePlan` には `findings: string[]` しか出していない(`lib/pptx-edge-core.ts:7`)。
  - Node の道は `RenderResult.laidOut` を持つ(`lib/deck-render-figure.ts:15`)ので、`figureDigest(laidOut)` をそのまま使える。
- `kinds` の語彙:
  - チャートの帯は `type: 'chart'` と `kind: ChartKind` を持つ(`lib/charts.ts:49-51`)。`ChartKind` は `'stacked' | 'combo' | 'catplot' | …` で(`lib/charts-base.ts:14`)、spec の部品の名前(`stackedBars`・`controlChart`・`mekko`・`pareto`・`strategyCanvas`)とは別の語彙である。
  - spec の部品は DSL の関数を呼んで帯を作る(`lib/spec-parts/pareto.ts:27-29`、`strategy-canvas.ts:30-33`)。帯に「どの部品から来たか」の印は無い(`partType` などの名前で grep して、該当は無い)。
  - spec の部品の名前を取る既存の関数 `figurePartTypes` は、spec からしか取れない(`lib/deck-layout.ts:312`)。
- C6:
  - `checkAccept`(`lib/config.ts:63-71`)を `RULE_DOCS` と `DECK_RULE_DOCS` の和に広げることは、id の表を足すだけで済む。
  - Node の道の `.ts` の図は spec を持たない。`renderDeckFigure` は `cfg: Config` を受け取り(`lib/deck-render-figure.ts:32`)、`applyConfig` で図の `accept` と合わせる(図の側が勝つ、`lib/config.ts:94`)。だから `.ts` の図には、`deckAcceptFor` ではなく `cfg.accept` 経由で渡すことになる。
- `fill` の探索(C4):
  - 探索が比べる規則の id は、warn と problem の文言からしか取らない(`lib/spec-edge-core.ts:18-21`、`lib/deck-render-figure.ts:15`)。
  - だから、`accept` で info に下がった指摘は探索の印から消える。デッキの `accept` を `plan` に渡す前に通すかどうかで、選ばれる図の幅が変わりうる(m1)。

### D7 の判定(新しい形)

- 第 2 巡の 3 つの事実だけのタイトルは、(a) にも (b) にも当たらない。
  - 「〜の推移」「〜の比較」は漢字で終わる。「〜(2025 年度)」は括弧で終わる。
  - どれも「は」「が」を含まない。
- 満たす例の 3 つ:
  - 「売上は 3 年で 2 倍に」は (b) で満たす。
  - 「関東だけが目標を下回った」は (a)(〜た)と (b) で満たす。
  - 「解約の 6 割が初月に起きる」は (b) で満たす。(a) には、列挙した語尾(〜する・〜した・〜できる …)に「〜起きる」が無い。だから (a) を「う段のかなで終わる」として実装するのか、例の語尾に限るのかで、結果が変わる。
- 端で誤る例(m5):
  - (a)「〜い」が、連用形から来た名詞を述語と読む。「料金体系の違い」「施策の狙い」「支払い」が満たす側に入る。
  - (b) が、連体修飾の「が」を主語と読む。「当社が占めるシェアの推移(%)」は、が と % を含むので満たす。
  - 漢語の名詞で止める結論は満たさない。「人件費が上昇」「関東の伸びが鈍化」「主因は人手不足」は warn になる。比較の語の一覧に、上昇・低下・拡大・縮小・鈍化・改善・悪化が無いためである。
  - 末尾の括弧(単位・年度)で終わる結論のタイトルは (a) に当たらない。例は「解約の 6 割が初月に起きる(2025 年度)」。
  - 英語のタイトルについて、判定が書かれていない。英語のデッキは、`lead` が無ければ全部 warn になる。
- [M] 自身も「Use takeaway titles … when they aid comprehension. Keep navigational labels or prescribed headings where the template requires them」と書く(client-deliverables SKILL:21)。D7 は warn なので、端の誤りはそのまま「直すもの」として LLM に届く。

### D2 の閾値

- 計算: 6 割以上 = ⌈0.6 n⌉ 枚。本文 6 枚で 4 枚、8 枚で 5 枚、10 枚で 6 枚。連続を問わないので、第 2 巡の「長いデッキで出ない」は解けた。
- 確かめる材料: リポジトリの例のデッキは `examples/forest-deck.json` の 1 枚だけである。テストのデッキも小さな部品で、MCP は 5 枚までである。「例のデッキと MCP のテストのデッキに当てて確かめる」では、6 枚以上のデッキが 1 つも無く、閾値を測れない。D32 の「今の例のデッキで測る」も同じである(m8)。

### [J] の残り

- O10 で直した 3 か所(D2・D13・D18)に、[J] の文言・閾値は見当たらない。
- D3 は [J] にしか根拠が無く、形が [J] の `scripts_check_deck.py` と重なる(m7)。
  - 「第 2 段階」のような序数を外すのは、`:446` の注記と同じ考えである。
  - 「数字 + 段階・ステップ + で・に」は、`:448-449`(`COUNT_SOFT`)の「2段階で」と同じ形である。
  - 抽象名詞の 観点・柱・論点・段階・ステップ は、`:410`・`:484`(`COUNT_WORDS`)と重なる。
  - タイトルの数と本文の項目数を突き合わせるのは、`:479-503` と同じ考えである。
  - O1 は「閾値・コードは写さない」と決めているが、D3 は語の一覧をクリーンルームの手順に通していない。
- D24 の仮の文字の一覧は、[J] の `:251` と 5 語が重なる(XXX・○○・TBD・Lorem・◯◯)。どれも広く使われる記号なので、写しの問題は小さい。ただ、[J] 以外の出どころを記録しておくとよい(n2)。
- D13 は、[M] の文(英語の文の em dash)を根拠にしながら、英語には当てず、日本語にだけ当てる。着想は [J] §7.9 のほうである(n4)。

### 新しい D・C のコードの事実

- 背景の表の `:39`(`Each figure's own checks are renderSpecEdge's: run that first.`)・`RULE_LOCATION`・`smallTextWarning`・`spec-selective.ts:115`/`:161` は正しい。
- D14 の `corner` の一覧(matrix・compare・harvey・heatmap・raci・journeyMap・checkSheet が任意、qfd は既定の「要求品質」、`lib/spec-parts/qfd.ts:13`)は正しい。
- D15 の `CELL`(`lib/spec-kit.ts:184`)は、`table` だけでなく `journeyMap` の `cells` も使っている(`lib/spec-parts/journey-map.ts:11`)(n1)。
- D27 の「一覧画像」には、既存の `svg-diagram contact`(`contact-sheet.ts`、`lib/contact.ts`)がある。SVG を 1 枚に並べ、PNG にする(n5)。
- D22 の引用の出どころ: 「distinguish actuals and forecasts」は executive-presentations にあり、pptx-generation には無い。pptx-generation にあるのは「baseline versus forecast」(:22)と「forecast/actual status」(:24)である(n3)。
- D32 の [M] は「projected decks often need roughly 24–32pt … These are design starting points, not blanket minimums」(executive-presentations:29)で、ADR の「値は測って決める」と合う。

## 指摘

### Major

なし。

### Minor

**m1. C5・C6 の Worker の道: 図の要約と `accept` は、MCP ではなくデッキの core で扱う**
- 根拠:
  - ADR は「MCP が図ごとに呼ぶ `renderSpecEdge` の結果から要約を作って渡す」「これは MCP の側の仕事」と書く。しかし `RenderSpecResult` は描いた図も文字も返さない(`lib/spec-result.ts:159-172`)。
  - 描いた図を持っているのは、core の中の `planFigureEdge` である(`lib/pptx-edge.ts:37-41`)。
  - C5 の別の文には「Worker は `DeckEdgeResult` に `findings` を足す」とある。core の中で求めるのか MCP で求めるのかが、文の間で食い違っている。
  - `deckAcceptFor` を `renderSpecEdge` の前にだけ通すと、core の `plan` は受け入れる前の warn で `fill` の幅を探す(`lib/spec-edge-core.ts:18-21`)。
- 直し:
  - `FigurePlan` に `digest`(`figureDigest(r.laidOut)`)を足す。`renderDeckPptxEdgeWith` の中で `deckAcceptFor` を通してから図を描き、`deckFindings` を呼ぶ。
  - MCP の仕事は、受け取った `findings`・`outline` を本文に書くこと(C1)と、図ごとの `renderSpecEdge` に `deckAcceptFor` を通した spec を渡すことだけにする。

**m2. `figureDigest` の `kinds` の語彙が、D2・D7 の部品の名前と違う**
- 根拠: 「`kinds` の語彙」。描いた図の帯は `chart` + `stacked` などで、spec の部品の名前を持たない。`pareto`・`strategyCanvas`・`controlChart` は、別の帯の種類に化ける。
- 直し: 次のどちらかを C5 に書く。
  - (a) spec から描くとき、帯に元の部品の名前(`part?: string`)を残す。`figureDigest` はそれを優先し、無いとき(`.ts` の図)は帯の種類を使う。D7 の一覧も、DSL の帯の種類(`chart` の `kind` を含む)を併記する。
  - (b) spec の図は `figurePartTypes` で、`.ts` の図は帯の種類で取る。2 つの語彙の対応表を `deck-rules.ts` に置く。

**m3. C1 の 3 つの分け方に、受け入れ済みの印が要る**
- 根拠:
  - 受け入れ済みと、もともと info の指摘は、今は文言の「(許容:」でしか見分けられない(`check-diagram.ts:452`)。
  - `--baseline` も info に下げる(`check-diagram.ts:208`)。
  - CLI の `check` は、info を `--verbose` のときだけ出す(`:456`)。
- 直し:
  - `Finding` と `LocatedMessage` に `accepted?: string`(理由)を足す。`applyFindingAcceptance` がそれを付ける(文言の後ろの理由は今のまま残す)。
  - 「ベースライン済み」をどの群に入れるかを書く。CLI で 3 つの群を出すのは `--verbose` のときだけにするか、既定で件数だけ出すかも書く。

**m4. C6: `.ts` の図、図の `accept` の中のデッキの id、知らない id の扱い**
- 根拠:
  - Node の道の `.ts` の図には spec が無いので、`deckAcceptFor` で「spec の `accept` に合わせる」ことができない。`cfg.accept` 経由なら渡せる(`lib/deck-render-figure.ts:32`、`lib/config.ts:94`)。
  - デッキの `accept` には、デッキの id と図の id が混ざる。そのまま図の spec に合わせると、図の spec の実行時の検証(「知らない id は spec の誤り」)が、デッキの id で失敗する。
  - MCP で保存した spec の `accept` に、のちに名前の変わった規則の id があると、図が描けなくなる。
- 直し:
  - `deckAcceptFor` は `RULE_DOCS` の id だけを図に渡す。`.ts` の図には `cfg.accept` として渡す。
  - spec の知らない id は、誤り(issue)ではなく info の指摘にする。設定ファイルの `checkAccept` は今のまま例外にしてよい。

**m5. D7 の判定の端**
- 根拠: 「D7 の判定(新しい形)」。
  - (a) の「〜い」が、「違い」「狙い」のような名詞を通す。
  - (b) が、連体修飾の「が」を通す。例は「当社が占めるシェアの推移(%)」。
  - 漢語の名詞で止める結論(「人件費が上昇」)は満たさない。
  - 末尾の括弧で終わる結論は (a) に当たらない。
  - 英語のタイトルの判定が無い。
- 直し:
  - 判定の前に、末尾の括弧(単位・年度)を除く。
  - (a) は「〜い」を形容詞の語尾に限る。たとえば「しい」「ない」「たい」「やすい」「にくい」、または語の一覧で決める。ほかに「う段のかなで終わる」を足し、例の「起きる」を覆う。
  - (b) は、比較の語に 上昇・低下・拡大・縮小・鈍化・改善・悪化・横ばい・逆転・集中 を足す。そのうえで、「推移・比較・内訳・分布・一覧・構成・状況・割合」で終わるものは除く。
  - 英語は「動詞を含む」(lang が en、または文字の種類で英語の文字列のとき)で判定するか、最初は英語を対象外にすると書く。
  - 誤り・漏れの例をテストの表に足す。

**m6. D23 の「例示」に、`draft-status` の「公開前に外す」が出る**
- 根拠:
  - `draftStatusFinding` の文言は「この図は下書き(status: '…')。公開前に外す」である(`lib/bands/status.ts:13`)。
  - 規則の説明も「公開前に外す」である(`lib/rules.ts:44`)。
  - `--forbid-draft` では warn になる(`check-diagram.ts:452`)。
  - 例示のデータの図は、公開したあとも印を残すのが [M] の趣旨(「Label generated or illustrative visuals …」)である。ADR の「消し忘れは既存の `draft-status` が知らせる」は、例示では逆向きになる。
- 直し: 次のどちらかにする。
  - `statusLabel` があるときは、文言を「この図には『{statusLabel}』の印がある。例示なら残す。下書きなら公開前に外す」にする。
  - スキルの文書に、例示の図には `accept: {'draft-status': '例示のデータ'}` を書く、と添える。

**m7. D3 は [J] にしか根拠が無く、形が [J] の検査のコードと重なる**
- 根拠: 「[J] の残り」。
  - D3 の形は、序数を外す・「N 段階で」・語の一覧(観点・柱・論点・段階・ステップ)・タイトルの数と項目数の突き合わせ、で [J] の `scripts_check_deck.py`(`:410`・`:446-449`・`:479-503`)と重なる。
  - O1 は「語の一覧・閾値・コードは写さない」と決めている。O10 の書き直しは D2・D13・D18 だけだった。
  - n2 の誤検知(「5 段階で評価した」も「N 段階 + で」に当たる)も残る。
- 直し:
  - 根拠に [M] executive-presentations:7「Do not force … three findings into a case that turns on one」を足す。
  - 抽象名詞の一覧は、D8 と同じクリーンルームの手順で作る(ADR に一覧を書かず、題目だけを渡す)と書く。
  - 「N 段階で」は、後ろに「評価」「採点」「尺度」が続くものを外す。

**m8. D2 と D32 の値を確かめる材料のデッキが無い**
- 根拠: リポジトリの例のデッキは 1 枚の `forest-deck.json` だけで、MCP は 5 枚までである。本文 6 枚以上のデッキが 1 つも無い。
- 直し: 実装の PR で、確かめるための 8〜12 枚のデッキを 2〜3 本、`examples/` に足す(比較の繰り返しのデッキと、論点の違うデッキ)。その上で D2 の 6 割と、D32 の下限を測る、と書く。

### nit

- **n1.** D15: `CELL` は `journeyMap` の `cells` と共有している(`lib/spec-parts/journey-map.ts:11`)。「`CELL` を広げる」と `journeyMap` にも `{na: true}` が入る。表だけにするなら `TABLE_CELL` を別にする、と書く。
- **n2.** D24: 「語の境界で取る」と「『TODO リスト』は当てない」が両立しない(TODO は語として切れている)。後ろに名詞が続くものを外すなら、そう書く。仮の文字の語は [J] `:251` と 5 語重なるので、[J] 以外の出どころを記録する。
- **n3.** D22 の出どころ: 「distinguish actuals and forecasts」は executive-presentations だけにある。pptx-generation は「baseline versus forecast」「forecast/actual status」として分けて書く。
- **n4.** D13: [M] の文は英語の文の em dash についてのものなので、日本語にだけ当てる根拠としては弱い。着想として [J §7.9] を記録する(ほかの D と同じ扱い)。
- **n5.** D27: 既存の `contact`(`contact-sheet.ts`・`lib/contact.ts`、SVG を 1 枚に並べて PNG にする)を出発点にする、と書く。Worker でも、`lib/contact.ts` の SVG の組み立てと `rasterize` で作れるかを調べればよい。
