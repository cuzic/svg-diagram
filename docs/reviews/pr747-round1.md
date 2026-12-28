# レビュー: ADR 0146 U3(例 `examples/mainline-branches.ts` と slides.md「表を図に替える」) 1 回目

- レビュアー: Opus
- 回: 1 回目
- 対象: `docs/mainline-branches-example` と `origin/main` の差分(README.md、docs/adr/0146-mainline-branches.md、examples/mainline-branches.ts、skills/svg-diagram/references/slides.md)
- 件数: **Blocker 0・Major 2・Minor 5・Nit 4**
- 方法: コードを読んで確かめた。CLI は走らせていない(node_modules が使えないため)。SVG・PNG は見ていない

## 確かめて合っていたこと

- `connect` の `route` の既定は `'straight'`(`lib/dsl/defaults.ts:38`)。
- 12px の決まり: `NEAR_VERTICAL = 12`(`lib/layout-connect.ts:38`)。上下の線は `route: 'straight'` のときだけで、elbow は対象外(56 行)。上下の線は到着側の端だけが動く(`keepFrom = band.fan || !sideways`、57 行)。`c3:top → u1:bottom` と `b3:top → c5:bottom` も `across('bottom', 'top', …)` の逆向きとして当たる。
- `box` は `col` / `span` を受ける(`lib/dsl/box.ts:15`)。`row({cols})` で空いた列(1 と 6)があっても問題ない。
- 辺のない端は箱の中心(`anchorPoint` の default、`lib/layout-connect.ts:31`)で、線の端は切り詰められない。なので「中心どうしだと線が箱の文字を横切る」は正しい。
- JSON spec の部品には `steps` / `chevron` はあるが、`row` / `box` / `connect` / `spacer` は無い(`schema/spec.schema.json`)。
- `approvals` で列がずれるという話は ADR 0146 の 81 行と同じ。
- 表の例のファイル(`examples/mindmap-timeline.ts`、`examples/tree-band-funnel.ts`、`examples/steps-loop-back.ts`)はどれもあり、書いてあるとおりの部品を使っている(`layout: 'timeline'`、`band: chevron(...)` と `from`、`loopBack`)。
- 例の列: u1 col 3 は c3 の上、b1 col 2 は c2 の下、b3 col 5 は c5 の下。`connect` の端と合っている。

## Major

### M1. 「ラベル付きの上下の線には `diagram({gap: 48})` くらいの間が要る」は、自動で間を広げる仕組みと合わない。例の `spacer` はその仕組みを止めている

`lib/layout-connect-gaps.ts` の `verticalGaps`(83〜115 行。ADR 0069 D1)は、隣り合う 2 つの帯を、辺を書いたラベル付きの直線(`a:bottom → b:top`、または逆向き)が結ぶとき、その間をラベルに要る分だけ自動で広げる。`chevron` と `row` の組み合わせは `'slanted'` として計算されるが、`labelRoom` の値は有限なので、この場合も広がる。

ただし「隣り合う」の判定では、高さ 0 の `spacer` しか飛ばさない(`flat`、63 行)。例の `spacer(30)` と `spacer(40)` は高さがあるので、それ自体が 1 つの帯として数えられる。その結果、`u1` の row と `chevron`、`chevron` と下の row は隣り合わなくなり、自動では広がらない。いま足りているのは、`gap: 48` が spacer の上下の両方に付き、48 + 30 + 48 = 126px と 48 + 40 + 48 = 136px の間ができているから。

- ガイドの「gap 48 が要る」は、仕組みの説明として正しくない。読み手は既定の間隔(16)のまま、spacer なしで書けば足りるはずの場面で、全体の gap を 3 倍にすることになる。gap は図のすべての帯の間に効く。
- 直し方: spacer と `gap: 48` を外して `check --strict` を通し、間が自動で広がることを確かめる。通れば、ガイドの文を「帯の間は、ラベルに要る分だけ自動で広がる(`spacer` を挟むと広がらないので挟まない)」に替える。通らなければ、なぜ自動では足りないのかを調べて文に書く。
- 補足: 私は CLI を走らせていないので、spacer を外したときの見た目は確かめていない。

### M2. golden の `examples/out/mainline-branches.svg` がまだ追跡されていない

`git status` では `?? examples/out/mainline-branches.svg` と出る。`examples/out` の golden は 256 ファイルが追跡されていて、`pnpm golden` は CI のフォントで作り直し、1 バイト単位で比べる(`test/badge-pill-ink-goldens.test.ts` の冒頭の注釈)。ここで比べる例も、`steps-loop-back.svg` など既存のものはすべて追跡されている。

- 直し方: CI と同じフォントで作った SVG をコミットに含める(いま golden のジョブを走らせているなら、その出力を使う)。

## Minor

### m1. 「デッキには `"figure": "x.ts"` で置く」に、MCP のデッキでは置けないことが書かれていない

ADR 0146 の 51 行には「CLI の JSON のデッキでは置けるが、MCP のデッキには置けない」とある。slides.md は冒頭で MCP の `render_deck` の利用者にも向けて書かれている(4 行目)。動画の節(84 行目)にも「MCP の `render_deck` では使えない」と明記されている。

- 直し方: 「CLI の deck.json には `"figure": "x.ts"` で置く(MCP の `render_deck` には置けない)」とする。

### m2. 例の流れの意味が通りにくい: 「再提出」から「準備」へ戻る線のラベルが「再審査」

差し戻しの枝は「審査」(c2)から出ているのに、戻り先は「準備」(c5)で、ラベルは「再審査」になっている。審査をやり直すなら戻り先は審査のはずだし、承認と契約を飛ばして準備に入る理由も図からは読めない。この図は、表を図に替えるときに手本として写される例なので、業務の筋が通っているほうがよい。

- 直し方の案: 枝の段の名前を「追加書類の確認」「補正」などに替え、承認と契約の代わりになる段(または承認と契約を済ませた段)から戻すようにする。あるいは、戻りのラベルを「補正後に合流」のように、戻り先と矛盾しない言葉にする。

### m3. ADR が残した G1・G4 の注意が、ガイドに半分しか写っていない

- G1: 「列を書き間違えても検査は気づかない(枝が別の段の下に出るだけ)」が抜けている。「手で合わせる」だけでは、検査が守ってくれると読める。
- G4: 「枝の箱は本線の列の幅に並ぶので、戻る先までの段の数より多くの箱は置けない(本線を伸ばすか、案 B を待つ)」が抜けている。いまの書き方では、`span` は間の列を埋める手段としてしか書かれていない。
- 直し方: 「列の番号は手で合わせる」の項目に、上の 2 つを 1 文ずつ足す。

### m4. 例の 1 行目の「上へ戻らない枝が出る」が二通りに読める

「上へ戻らない」が「上には戻らない」とも読める。

- 直し方: 「上へ、本線に戻らない枝(中止)が出る」とする。

### m5. 例の注釈とガイドが、`route: 'straight'` をわざわざ書く必要があるように読める

例の注釈の「上下の線は route: 'straight' にする」と、ガイドの `{route: 'straight'}` のことです。`straight` は既定値なので書かなくても同じ。気をつけるべきなのは「elbow にしない」こと。ADR の試し書きでは、`b3:top → c5:bottom` を elbow にしていた。

- 直し方: 「上下の線は既定の直線のまま(elbow にしない)」とする。例の `route: 'straight'` は、意図を示すために残してもよい。

## Nit

- n1. 表の「判断で分かれる流れ」の行は、例の欄が空。ADR にあった但し書き「本線が 1 本に見えにくい」も落ちている。例を 1 つ(flowchart の例のどれか)挙げるか、但し書きを残す。
- n2. 「ラベルは線の横に出る」のは素のラベルだけ。`chip: true` の札は線の上に乗る(README 441 行の「素のラベルは線の横に出る」と同じ言い方にそろえる)。
- n3. 「12px 以内なら垂直にそろう」には、出発側の端の x が到着側の箱の中(角から 12px 内側)にあるという条件もある(`within`、`lib/layout-connect.ts:61`)。列をそろえていれば満たされるので、本文はこのままでよい。正確にするなら「到着側の端が動いて」と添える。
- n4. 表とガイドは `chevron` / `steps` の両方を勧めているが、例は `chevron` だけ。`steps` の段の中心と `row({cols})` の列の中心の差が 12px 以内に収まるかは、確かめた例がない(ADR の試し書きも、U2 より前の 5 段)。`steps` でも `--strict` で通ることを 1 度確かめるか、ガイドを「`chevron`(`steps` でも同じ。段の数が多いと列がずれることがある)」とする。

## U3 の範囲(ADR 0146 の決定)に照らして

- 例(`examples/mainline-branches.ts`)、slides.md の「表を図に替える」、README の 1 文、ADR の状態の更新: そろっている。
- `accept` なしで `--strict` が通る: 作者が確かめたとのこと。M1 を直した後に、もう一度確かめる。
- golden: M2。
