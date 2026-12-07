対象: PR #560 `docs/adr-aside-search` @ 3176f702(base `main` b3351ee6)。ADR 0094(第 4 巡の反映)

# ADR 0094 レビュー(第 5 巡、Opus)

## 結論(先に)

第 4 巡の 2 つの Major は解けた。

- デッキの枚ごとの巻き戻し・確認・最初に超えた枚の記録。
- D6 の測定は、要求全体を、上限をできるだけ遅く超える形で測るものになった。

Blocker・Major は無い。残りは、実装の前に一言ずつ足せば済む Minor 4 件と nit 2 件である。

- いちばん実装に効くのは m1 である。D1 は `planFigureEdge` に合図を投げ直させる。しかし、デッキの core が枚ごとに合図を受け止める `catch` を持たないと、合図は枚のループを抜けて入口まで行ってしまう。そうなると、D3 の「描き終えた枚を残す」ができない。

## 第 4 巡の指摘の扱い

| 第 4 巡 | 状態 | 説明 |
|---|---|---|
| M1 デッキの巻き戻しと枚ごとの確認 | 解決(一部は m1) | 長さを覚えて巻き戻す、枚ごとに確認する、最初に超えた枚を記録する、`planFigureEdge`・`layoutCauseBand` の頭で確認する、変異。合図を受け止める場所は m1 |
| M2 D6 の閾値 | 解決 | 3 つの和、遅く超える場合で「簡易の描画 2 回 + 上限」、単体とデッキ、設定の一覧、spec をリポジトリに置く。デッキの「最初の枚で超える」は m4 |
| m1 単位は外す試行の中だけ | 解決 | D1 |
| m2 上限 + 試行 1 つ | 解決 | D1・D4 |
| m3 PPTX・デッキの所見 | 一部 | 警告に入れる。ただし、単体の PPTX の結果には warnings の欄が無い(m3) |
| m4 テスト 2 つ | 解決 | |
| m5 D6 の設定 | 解決 | |

## 確かめたこと

- **合図の通り道(デッキ)**: `renderDeckPptxEdgeWith` の枚のループ(`lib/pptx-deck-edge-core.ts:98-131`)にも、`fillSearch`・`chooseColumns`・`growFigure`(`lib/deck-layout.ts`、`lib/deck-grow.ts`)にも、`catch` は無い。issues への書き換えは、`planFigureEdge`(`lib/pptx-edge.ts:32`)と `planSelectedFigureEdge`(`lib/pptx-selective-edge.ts:20`)の `catch` だけが行う。D1 はこの 2 つに投げ直させるので、合図は `services.plan` → `fillSearch`/`chooseColumns` → 枚のループの外へ抜ける。
- **単体の PPTX の結果**: `PptxEdgeResult` は `pptx`・`issues`・`native`・`pictures` だけである(`lib/pptx-edge-core.ts:19-27`)。デッキの `DeckEdgeResult` には `warnings` がある。

## 指摘

### Minor

**m1. デッキの core が、枚ごとに合図を受け止める `catch` を持つことを書く**
- D1 では、`planFigureEdge`・`planSelectedFigureEdge` が合図を投げ直す。そうすると、上の「確かめたこと」のとおり、合図は枚のループを抜けて `renderDeckPptxEdge` の入口に届く。入口が「超えた」を見て全部を簡易の描画にすると、D3 の「超える前に描き終えた枚はそのまま使う」にならない(テストの変異「超える前に描き終えた枚まで描き直す」と同じ形)。
- `chooseColumns` の後の `Promise.all`(`lib/pptx-deck-edge-core.ts:119`)は、1 つの列で合図が投げられても、ほかの列の配置を止めない。それらは後ろで走り続ける(今は頭の確認で簡易の描画に進む)。その間に、その枚の簡易の描画での描き直しが始まる。
- 直し: D3 の巻き戻しの項に、次の 2 つを書く。
  - 「デッキの core は、1 枚の処理を `try` で囲み、中断の合図だけを受け止めて(ほかの例外と `TextEngineError` は投げ直す)、巻き戻しと簡易の描画に進む」。
  - 「並べて走る列の配置は、描き直しの前に全部終わるのを待つ(`Promise.allSettled`)」。

**m2. 頭の確認で「簡易の描画で進む」か「合図を投げる」かを 1 つに決める**
- D1 は、超えた時点では「中断の合図を投げて今の描画をやめる」とする。一方、`planFigureEdge`・`layoutCauseBand` の頭の確認では、「すぐに簡易の描画で進む」とする(ADR:53)。
- 進んだ結果は、単体の図では入口で、デッキでは枚の巻き戻しで、どちらも捨てられる。進むぶん、簡易の描画の作業が無駄になる(D6 の 2 の項が増える)。
- 直し: 頭の確認でも合図を投げる、に揃える。投げ直しが漏れても、入口と枚ごとの確認で拾える。
- 揃えないなら、「頭の確認で進んだ結果は、必ず捨てられる。出力には使わない」と書き、D6 の測定に含める。

**m3. 単体の PPTX の結果に warnings の欄が無い**
- D2 は「PPTX とデッキの結果は、結果の警告(warnings)に同じ文を入れる」とする。しかし `PptxEdgeResult` に `warnings` は無い(`lib/pptx-edge-core.ts:19-27`)。
- 直し: `PptxEdgeResult` に `warnings: SpecIssue[]` を足すと書く。これは `svg-diagram/pptx/edge` と `svg-diagram/pptx/selective/edge` の公開の型を変える。U1 の触るファイルと、MCP の側(U2)で読む所に書く。

**m4. 簡易の描画で D12〜D14 を外す帯と、デッキの「最初の枚で超える」測定**
- 帯: D1 は、数える帯を「原因ツリーと whyWhyTree」とし、pdpc・relationDiagram は数えないとする。しかし D2 は、簡易の描画で D12〜D14 を「しない」とだけ書く。D14(`moveApart`)は pdpc・relationDiagram の帯でも走る(`apart: !plainRoutes && straighten`、`lib/toc.ts:474`)。簡易の描画で、それらの帯からも外すのかを書く。外すなら、数えないが外れるので、超えた要求ではそれらの帯の図も変わる。D5 の表の対象にもなる。外さないなら、「数える帯からだけ外す」と書く。
- デッキ: D6 は「できるだけ遅く超える」だけを測る。最初の枚で超える場合(簡易の描画の枚が最も多い)は、重さの内訳が違う。上限 + 1 枚の無駄 + 全部の枚の簡易の描画である。どちらが重いかは、枚の重さの並びで変わる。両端を測る、と書く(第 4 巡の M2 の直しの案のとおり)。

### nit

- n1. ADR:54 の「計数器が無い呼び出し(Node・CLI)では、何もしない」が、新しく足した `planFigureEdge` の項の下の入れ子になっている。数え方の項の下に戻す。
- n2. 巻き戻す一覧の「図の一覧」は、`figures`・`columnFigures`・`shares` の 3 つと書くと、実装と変異が明確になる(`issues`・`fallbacks` と合わせて 5 つ)。

## 確かめられなかったこと

- workerd・Worker の秒数、簡易の描画そのものの秒数(第 2〜4 巡と同じ。U1 の測定に任せる)。

## 件数

- Major 0
- Minor 4(m1 デッキの core の `catch`、m2 頭の確認の動き、m3 `PptxEdgeResult` の warnings、m4 D14 を外す帯とデッキの両端)
- nit 2(n1・n2)

converged: yes (Blocker 0 / Major 0 / Minor 4 / nit 2)
