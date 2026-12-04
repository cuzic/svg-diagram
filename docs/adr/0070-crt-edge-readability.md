# ADR 0070: CRT の辺の読みやすさ(`tree: 'crt'` の既定を ALAP に、隙間のトラック割り当て、AND の組ごとの入口、並走の検査)

- 状態: 承認(2026-11-20、Opus のレビュー 2 回を反映)。U0〜U5 は実装済み、**U6(測り直し)の測定は 2026-11-21 に完了**(「U6 測定結果」)。**U7(高さの上限を超える図のフォールバック、D7 の追記)を 2026-12-04 に追加**。残りの作業と、完了の基準の乱数の CRT の「図ごとに」は ADR 0073(提案)が持つ
- 日付: 2026-11-20
- 基点: `main`(7a95096e、PR #371 まで)
- 関連: ADR 0015(`tree`・`cause-parallel` / `cause-crossing`。G6 の AND の並走)、ADR 0016(D3 直線化、D6 `edge-bends`、D11〜D14 の並走のずらし)、ADR 0019(D1 `layer: 'alap'` と既定、D4 交差の再探索は `cause-crossing` だけ)、ADR 0020(TOC の検査)、ADR 0028(交差の hop)。ADR 0068・0069 は別の PR で提案中のため、この ADR は 0070
- 範囲外: 節の並び(交差最小化)そのものの改良(ADR 0019 D4 の範囲)。`causeTree` 以外の図の経路の変更: D3・D4・D7・D8 は `causeTree` の帯(`band.base === undefined && band.layerFrom === undefined`)だけで有効にする。同じ `layoutCauseBand` を通る pdpc・relationDiagram・whyWhyTree と、states・classes・semnet・bpmn は出力を変えない(広げるのは未決)

## 背景

利用者の CRT(現状問題構造ツリー、`tree: 'crt'`)が読みにくい、という報告が届いた(2026-11-20)。図は 25 節・25 本の link(AND を展開すると矢印 31 本、AND 6 組)で、指定は `{tree: 'crt', dir: 'up', maxNodeW: 260, fold: true, roleTags: true, coreDriver: true}`、`canvas: {width: 2600, minText: 18}`。利用者は報告のあと `layer: 'alap'` も書いた。

報告された見え方の問題:

| # | 問題 |
|---|---|
| P1 | 層を飛ぶ長い辺が、1〜数 px の間隔の平行線の束になり、たどれない |
| P2 | 階段状の経路: 1 本の辺が 5〜10 回折れる |
| P3 | AND の弧: 1 つの節(例 u4)に AND の弧つきの矢印が 3〜4 本入ると、弧と矢じりが重なる |
| P4 | 1 つの節から出る複数の辺が、同じ x から出て、しばらく重なる |

利用者の案(優先順): (a) 辺どうしの最小間隔の保証と、チャネルでのトラック割り当て、(b) ダミー節・交差最小化・ダミーの列をまっすぐに(Brandes–Köpf)、(c) 折れの上限と並べ替えでの再試行。`edge-bends` を info から warn に上げることも検討、(d) 前提条件を行き先の 1 つ下の層に置く、(e) AND の組ごとに入口を分ける、(f) `dir: 'up'` で `edges: 'curve'`、(g) 並走の長さと重なりを測る検査(`cause-parallel` より強いもの)。

## 現状(コードで確かめた事実)

### 実測(報告の図、`layer` を書かない = asap と、`layer: 'alap'`)

測り方: 報告の図のソースを `renderDiagram`(`lib/dsl/render.ts:27`)に通し、`laidOut` の cause の帯の `edges[].points`・`ands`・`anchors` から数えた(スクリプトは PR 本文に載せる。図のファイルは利用者のもので、リポジトリには入れない。U0 で、構造だけを写した図をテストの fixture にする)。「並走」は、別の矢印の**同じ軸の** run(水平どうし・垂直どうし。進む向きは問わない)で、長さ方向に 4px を超えて重なるもの。値は SVG の座標(px)。この図の文字の最小は `minText` = 18px。

| 指標 | asap(いまの既定) | alap |
|---|---|---|
| 図の大きさ | 2600×1700 | 2600×1767 |
| 層を 2 つ以上飛ぶ矢印 | 18 / 31 本 | 8 / 31 本 |
| 折れの合計 / 平均 | 116 / 3.74 | 54 / 1.74 |
| 折れの分布(回数: 本数) | 0:7, 2:6, 4:11, 6:3, 8:1, 10:1, 12:2 | 0:5, 2:25, 4:1 |
| 最も折れる矢印 | pre3→u4・pre4→u4 が 12 回、r5→u3 が 10 回、r6→u3 が 8 回 | r1→e2 が 4 回 |
| `edge-bends`(info) | 出る(5 回以上が 7 本、平均 3.7) | 出ない |
| 並走: 間隔 4px 未満 | 12 組、計 1175px(最小間隔 **0px** = 同じ線の上) | 0 組 |
| 並走: 間隔 8px 未満(関係別) | 端を共有しない 7 組 960px、同じ頭 7 組 374px、同じ尾 1 組 26px | 0 組 |
| 並走する run の最小間隔(重なり 4px 超) | 0px | 14px(= `LANE`) |
| `cause-crossing` | u1→u2 × e2→u2、e8→u4 × pre4→u4 | pre1→e2 × r1→e2、u3→u4 × pre4→u4 |
| `cause-parallel` | pre3→u4 × pre4→u4 | なし |
| AND の弧が描けない(`loose`) | なし | なし |
| 並走の最小間隔 ÷ `minText` | 0 | 0.78(14 / 18) |

asap で最も長い並走は r5→u3 と r1→e7(間隔 0px、266px)、r4→u5 と r1→e7(0px、250px)、r2→e1 と r3→e3a(0px、204px)。どれも端を共有しない長い矢印どうしが、同じ線の上に重なっている。

節に入る矢印(alap。asap も間隔は同じ):

| 節 | 箱の幅 | 入る矢印 | AND の組 | 矢じりの間隔 | 弧の x の範囲 |
|---|---|---|---|---|---|
| u4 | 244 | 4 | 2(e8+pre3、u3+pre4) | すべて 22px(703, 725, 747, 769) | 693–731 と 741–779(2 つの弧の間 10px、y は同じ 398) |
| e2 | 244 | 3 | 1(pre1+r1) | 22px | 1345–1387 |
| u2 | 244 | 3 | 1(u1+e3) | 22px | 1872–1910 |
| e3・u3 | 244・262 | 3 | 0 | 22px | — |

AND の弧と矢じり(P3、alap。asap も同じ形): 弧は 2 次曲線で、両端が先端から `AND_END = 21`、頂点が先端から `AND_PEAK = 15`(`lib/toc.ts:29`・`:353`)。矢じりは長さ `ARROW_L = 12`・半幅 5(`lib/cause-hop.ts:11`、`lib/emit-common.ts:157`)、弧の線幅 2(`lib/emit-figures.ts:360`)。AND の 12 本の矢印のそれぞれで、弧が矢印の軸を横切る位置を数えると、先端から 16.3〜17.8px。**矢じりの根元から弧の中心線まで 4.3〜5.8px、線幅の半分を引いた見える隙間は 3.3〜4.8px**(`minText` の 0.18〜0.27 倍)。頂点(組の真ん中の矢印が来うる位置)では、中心線で 3px・見える隙間 2px。弧と矢じりが重なって見える(P3)のは、この隙間の狭さと、隣の組の弧との 10px の切れ目の両方による。

出る矢印(P4): alap では、2 本以上の出る矢印を持つ 5 節(r1・r2・e2・e3・u3)すべてで出口の間隔が 22px、最初の run を共有する組は無く、同じ尾の並走(8px 未満)も 0 組。asap では同じ尾の並走が 1 組(26px、間隔 0px)。**P4 は alap では、この図では再現しない**。

### 層(d)

- `layer: 'alap'` はある(ADR 0019 D1、`lib/graph-layout.ts:369` の `alap`)。`causeTree` の既定は `alapOf`(`lib/toc.ts:223-226`)で、`tree` が `'prt'`・`'frt'`・`'tt'`・`'nbr'` なら `'alap'`、**`'crt'` を含むそれ以外は `'asap'`**。`keep` は役割 `root`・`injection`・`start` の節で、根本原因は最下段に残る。
- `examples/` で `tree: 'crt'` を書くのは `examples/toc-compact.ts:30` だけ(`examples/toc-crt.ts` は `tree` を書かない)。`toc-compact` には `role: 'precondition'` の節が無い。入る辺の無い節は c1・c2(root)と b3(役割なし)。
- `test/` には `tree: 'crt'` が 11 ファイルに 25 か所ある: toc・toc-fit・toc-rules・cause-hop・spec・spec-edge・keep-words・wrap-soft・diagnostics-hints・pptx-edge・pptx-groups(`*.test.ts`)。
- ALAP の動く節は「`keep` に無く、循環を切った後の DAG で、入る辺がすべて動く節から来る節」(`lib/graph-layout.ts:369-381`、`:374`)。DAG の先行節が無い節は `[].every` が真になり、`keep` に無ければ動く。CRT の検査は root が 1 つ以上あることしか求めない(`lib/toc-rules.ts:35`)ので、根本原因に役割を付けない入口の節(`toc-compact` の b3 など)は普通にある。

### 層の中の列(b)

(b) は大部分が実装済み。

- ダミー節: 層を飛ぶ辺は、層ごとに大きさ 1×1 のダミーの slot を持つ(`lib/graph-layout.ts:445`)。ダミーどうし・ダミーと箱の間は、節の間隔 `gap`(causeTree は `GAP = 28`、`lib/toc.ts:25`)だけ離れる。**層の中を通る run の間隔は、すでに保証されている**。
- 交差最小化: 重心法の掃き出しと `transpose`(ADR 0016 D2)、`causeTree` の並びの再探索(ADR 0019 D4、`lib/toc.ts:94-160`)。
- Brandes–Köpf: `brandesKoepf`(`lib/graph-layout.ts:252`、`coord: 'bk'`)。`layeredAttempt` の `pick0`(`lib/layered-route.ts:580-588`)が、素の案(`coord: 'relax'`)と BK の案を (交差, 折れ) の辞書式で比べる。
- 経路はダミーの点を通る: `routeOnce` の `build` は `elbows([start, ...e.points.slice(1, -1), end], turn, lastTurn)`(`lib/layered-route.ts:258`)。BK でダミーの列がまっすぐなら、長い矢印は層の中をまっすぐ通る。
- 実測(`pick0` の最後に、両案の `score`・`fits`・幅と選んだ側を `console.error` で出す 1 行を一時的に入れて数えた。コードは戻した): asap では `pick0` の 1 回で、BK の案(交差 12・折れ 66)が素の案(交差 10・折れ 112)に負けた(交差が 2 少ないことが、折れ 46 回より優先される)。**最終の図の折れ 116 は素の案の値**(`pick0` 以降の選び方の経路は追い切っていない)。alap では記録した `pick0`(並びの再探索を含め 28 回以上)のすべてで BK の案(交差 11〜14・折れ 54〜58)が勝った。

### 隙間の中の曲がり(a、P1・P2)

**(b) の残りの穴はここにある。** 層と層の間の隙間で、どこで曲がるかの決め方が、矢印の種類で違う。

- 直接の矢印(隣の層へ。`points.length === 2`)は、隙間ごとに**レーン**を持つ(`corridors`、`lib/layered-route.ts:130-141`。`assignLanes`、`:182-197`)。レーンの間隔は `laneIn(g)`(`:124-128`)で、`LANE = 14`(`:17`)以上、`2 × LANE` 以下。
- **長い矢印**(層を飛ぶ)は、途中の曲がりにレーンを持たない。`elbows` は、`turn` / `lastTurn` が無い区間を**隙間の真ん中** `(p.x + q.x) / 2` で曲げる(`lib/layered-route.ts:32`)。同じ隙間を通る長い矢印は、みな同じ座標で曲がり、向きが合えば**同じ線の上に重なる**(実測の間隔 0px の並走はこれ)。例外は AND の頭へ入る長い矢印の最後の曲がり(`lastTurn`、`:249-255`)だけ。
- 隙間の広さ: `layoutWithLanes`(`:432-436`)は `corridorLoad`(`:409-426`)で隙間を広げるが、**数えるのは直接の矢印と外周の戻り辺だけ**で、長い矢印の曲がりは数えない。`laneIn` の混み具合 `crowdOf`(`:114-123`)も、長い矢印は AND の頭へ入るものの最後の隙間しか数えない。
- 後からのずらし: ADR 0016 D12〜D14(`aside`、`apartOf` → `moveApart`、`lib/route-apart.ts`)は、選んだ案の並走を 8〜24px ずらす。**何も悪くしないときだけ、1 回だけ**採る(`lib/layered-route.ts:560-575`)。さらに「交差が 1 つ以上ある図で、ずらしが交差を 0 にした」場合は採らない(`:573`)。asap の図では、0px の並走が計 1175px 残った。
- 曲がりを決めた後に経路を動かす処理は、ずらしのほかに、`detour`(箱を避ける探索。`causeTree` では既定で有効、`lib/toc.ts:279`。探した経路は `elbows` を通らずに置き換わる、`lib/layered-route.ts:258`)、ADR 0016 D3 の `align`(口の高さをそろえる)、D11 の `laneShare`/`longLane`(`:176-181`・`:254`)がある。どれも採否を `runsTogether`(4px 未満)と (交差, 折れ) で決め、`LANE` 未満に近づくことは止めない。
- 隙間の高さは図全体で 1 つ(`corridorLoad` が全隙間の最大を返し、`layoutWithLanes` がそれで `levelGap` を決める、`:425`・`:434`)。レビューの実測では、報告の図の隙間ごとの水平の run の最大の重なり(左端法に要るトラック数の下限)は asap・alap とも 3 で、`gapFor(3) = 80` は今の隙間(94・136)に収まる。
- 段差(P2): 1 本の長い矢印のダミーの位置が層ごとに違うと、隙間ごとに 2 回ずつ折れる(層を 6 つ飛ぶ pre3→u4 が 12 回)。asap で素の案が選ばれたことと、層を飛ぶ矢印の多さ(18 本)が重なった結果。alap では層を 2 つ以上飛ぶ矢印が 8 本に減り、最大 4 回になった。

### AND の入口(e、P3)

- 1 つの面に入る矢印の口(port)は、`portOf`(`lib/layered-route.ts:143-164`)が、他端の位置の順(AND の矢印は組の平均の位置でまとめる)に並べ、**組の区別なく等間隔** `step = min(portStep, (h - 12) / (n - 1))` に置く。`causeTree` の `portStep` は `PORT = 22`(`lib/toc.ts:25`、`:279`)。口の列は面の中央に寄り、面の幅は使わない(u4 は幅 244 の面の中央の 66px に 4 本)。
- 箱は、口が入るだけ伸びる(`need = 12 + (degree - 1) × PORT`、`lib/toc.ts:261`)。組の間の余白は数えない。
- AND の弧は、組の外側の矢印から `reachTo` = `min(AND_REACH = 10, 隣の矢印までの半分 - 5)` だけ伸びる(`lib/toc.ts:345-353`、`:29`)。口の間隔が 22px なら 6px で、隣の組の弧との間は 22 - 2×6 = **10px**。弧の高さ(`AND_END`・`AND_PEAK`)は全組で同じなので、2 つの弧は同じ y に 10px の切れ目で並び、1 本の弧に見える。検査の「2 つの弧が触れる」(`lib/verify-handlers.ts:151`)は 8px 未満で出るので、10px は検査を通る。
- alap に残る 2 つの `cause-crossing` は、**どちらも同じ AND の組の中**(pre1+r1 → e2、u3+pre4 → u4)。レーンの順の規則(`lib/layered-route.ts:189-193`)は、1 つの隙間の矢印が**全部同じ頭へ入るときだけ** fan-in の順(近い尾が先に曲がる)を使い、ほかの頭へ入る矢印が混じる隙間では fan-out の順(遠い方が先に曲がる)になる。レビュー(第 1 巡)が経路を出して確かめた:
  - u4: `u3→u4` は `1260,525 → 1260,465 → 769,465 → 769,377`、`pre4→u4` は `990,525 → 990,437 → 747,437 → 747,377`。u3 の水平の run(y = 465)が pre4 の縦の run(x = 990)を横切る。交差しない順は「pre4 が尾の側、u3 が頭の側」で、2 つの縦の制約が同じ向きを求め、循環しない。
  - e2: `r1→e2` の最後の曲がりは y = 1121(頭の近く、`lastTurn`)、`pre1→e2` の曲がりは y = 1213(尾の近く)。交差しない順は「pre1 が頭の側、r1 が尾の側」で、これも循環しない。
  - どちらも、D4 の縦の制約つきの割り当てで交差 0 にできる(U4b のテストの期待値にする)。

### 検査(g、c)

- `cause-parallel` / `cause-crossing`(warn)は、**AND を持つ頭へ入る矢印どうし**だけを見る(`andClashes`、`lib/cause-clash.ts:14-27`)。並走の判定は `runsTogether`(`lib/polyline-metrics.ts:111-117`): 間隔 4px 未満・重なり 4px 超。asap の 0px の並走 960px(端を共有しない組)は、どの検査にも出ない。
- `edge-bends`(`lib/rules.ts:644-675`): 1 本 5 回以上、または平均 3 回超。既定は info、`diagram({layoutCheck: 'strict'})` で warn(`layoutSeverity`、`:605`)。対象は cause・states・bpmn・classes・ネットワークの図。
- 経路の部品は `layeredAttempt` を通して states(`lib/states.ts:94`)・classes(`lib/classes.ts:71`)・semnet(`lib/semnet-common.ts:99`)と共有している。cause の帯の中でも、pdpc・relationDiagram(`base: 'down'`、`lib/dsl/diagrams.ts:255`)と whyWhyTree(`layerFrom = 'effect'`、`:348`)は `causeTree` と同じ `layoutCauseBand` → `tryLayoutCause` → `layeredAttempt`(`lib/toc.ts:278-279`)を通り、`groupOf` も全 cause の帯に渡る。pdpc の既定は `returns: 'outer'`(`:472`)。
- `tree` を書いた CRT は `hop: 'all'` が既定(`lib/dsl/diagrams.ts:294`)。hop は、同じ向きの線が近いとき(`room = R + 線幅/2 + 3`、約 10.5px)などに省かれる(`lib/cause-hop.ts:55-82`)。

### 曲線(f)

- 経路と検査は直交の線分を前提にしている: 交差の判定 `cross`(`lib/cause-clash.ts:7-11`)と `runsTogether` は水平・垂直の線分だけを扱う。AND の弧は、組の矢印の最後の run が同じ向きにそろうこと(`andEnds`、`lib/toc.ts:233-243`)を条件に描く。ADR 0028 の hop も直交の交点で決める。
- 曲線の辺は mindmap(`edges: 'elbow' | 'curve' | 'straight'`、`lib/types/diagrams.ts:53`)にだけある。

### 大きさの単位

`causeTree` の `PORT`・`GAP`・`LEVEL`(`lib/toc.ts:25`)と `LANE`・`STUB`(`lib/layered-route.ts:16-17`)は `density` の `space` でだけ縮み(`PORT` は `space` でも変わらない、`:279`)、`canvas.minText` の文字の倍率(`canvasFontScale`、`lib/tokens.ts:280`。`minText: 18` で 1.29)では大きくならない。帯の種類ごとに canvas の倍率で固定の大きさを大きくする仕組みは既にある(`canvasGeom`、`lib/layout-handlers.ts:603`。gantt・bars・chart・plane が使い、canvas の無い図は不変)が、cause の帯には渡していない(`:606`)。文字は 1.29 倍、矢印の間隔は 1 倍のまま。図を縮めて見ると(2600px の図を 1000px 幅で見ると 0.38 倍)、14px のレーンは 5px に見える。P1 の「1〜数 px」は、asap の 0px の重なりと、縮小で詰まって見える 14〜22px の間隔の両方を指していると考えられる。

## 論点

1. (d) は既にある。CRT の既定を alap にするか。ADR 0019 D1 は CRT を asap に残した(代替案「全図で ALAP を既定にする」を、CRT の根本原因の位置を理由に退けた)。`keep` があるいま、その理由は残るか。
2. (b) は実装済み。残りの穴は「隙間の中の長い矢印の曲がり」で、(a) と同じ問題になる。
3. (a) のトラック割り当てを、既存のレーン(直接の矢印)と後からのずらし(D12〜D14)にどう重ねるか。ほかの図への影響をどう閉じるか。
4. (e) と P3: 組の区別のない等間隔の口と、組の中の交差。
5. (c): 折れの上限と再試行は、alap の後にも要るか。`edge-bends` を warn にするか。
6. (g): 並走を、AND の頭に限らず測る指標と検査。
7. (f): 曲線。

## 決定

### D1: `tree: 'crt'` の既定を `layer: 'alap'` にする(d。ADR 0019 D1 の変更)

- `alapOf`(`lib/toc.ts:224`)で、`tree: 'crt'` かつ `layer` を書かないときの既定を、**前提条件だけの ALAP** にする。動く節の集合 M を、**循環を切る前の link の上で**、前から不動点で求める: M は `role: 'precondition'` の節と、「入る link が 1 本以上あり、その尾がすべて M に入る節」(最小の不動点。循環の節は、循環の中の尾が M に入らないので M に入らない)。`keep` は **M の外の全節**。`graph-layout.ts` の ALAP は循環を切った後の DAG の先行節で動く節を決める(`lib/graph-layout.ts:374`、`preds.every(p => movers.has(p))`)ので、「入る辺の無い節」で `keep` を作ると、循環の切れ目で DAG の入口になった節(根本原因の側のこともある)が動いてしまう。M の補集合を `keep` にすれば、動くのは前提条件とそこから始まる連鎖だけになる。
- CRT に前提条件が 1 つも無ければ `alap` を渡さない(層も循環の切り方も今と同じで、出力はバイト単位で同じ)。
- **明示の `layer: 'alap'` は ADR 0019 D1 の意味のまま**(`keep` は root・injection・start)。`layer: 'asap'` と書けば今の図に戻る。`tree` を書かない `causeTree`、pdpc・relationDiagram・whyWhyTree・arrowDiagram は今のまま。
- 理由: 実測で、折れの合計 116 → 54、最大 12 → 4、0px の並走 1175px → 0、`edge-bends` が出なくなり、図の高さの増えは 67px(4%)。報告の図の入口の節はすべて root か precondition なので、前提条件だけの ALAP でも結果は上の alap の実測と同じ。役割を付けない入口の節(タグの付け忘れた根本原因)は最下段に残るので、ADR 0019 が CRT を asap に残した理由(「根本原因は最下段」)に当たらない。動く範囲は利用者の案 (d)「前提条件を行き先の 1 つ下へ」と一致する。
- **ADR 0019 D1 の「既定」の項を書き換える**(`'crt'` を `'alap'` の側へ)。ADR 0019 の本文には、この ADR への参照を 1 行足す。
- 既存の出力への影響:
  - `examples/`: `tree: 'crt'` を書くのは `toc-compact` だけで、前提条件が無いので `alap` を渡さず、**出力は変わらない**(b3 も、b3 だけから入る a3 も動かない)。U1 の PR で `pnpm golden` の差分 0 を示す。
  - `test/`: `tree: 'crt'` を書く 25 か所(11 ファイル、上の一覧)のうち、前提条件を含み、層や座標を固定しているものを U1 で直す。直したものは PR 本文に一覧で書く。
  - 利用者の既存の CRT: 前提条件のある図は、前提条件が行き先の手前へ動く。リリースノート(PR 本文と README の追記)に `layer: 'asap'` で戻せることを書く。

### D2: 並走の指標と検査 `edge-parallel`(g)。U2 以降の物差しにする

- `lib/polyline-metrics.ts` に `parallelRuns(routes, sep)` を足す: 別の矢印の、同じ軸の run の組のうち、間隔が `sep` 未満で、長さ方向に 4px を超えて重なるもの。組ごとに重なりの長さと間隔を返す。`runsTogether`(4px 未満)は `sep = 4` の特別な場合として残す(`cause-parallel` と D11〜D14 は今の定義のまま)。
- `sep` は `laneStepOf(space)`(既定 14、`density: 'compact'` で 11。**canvas では文字の倍率 `s` を掛けた `laneStepOf(space × s)`、U5**)。フォントに依らない。
- 規則 `edge-parallel`(`lib/rules.ts`、`edge-bends` の隣): **`causeTree` の帯だけ**(pdpc・relationDiagram・whyWhyTree、states・classes・ネットワークの図は対象にしない。states・classes は `portStep` が 14 で面が短いと縮み、fan-in の最後の run が常に該当するため)で、`parallelRuns` の重なりの合計が `2 × sep` を超える帯に出す。**端を共有する組も数える**(P4 の、同じ尾から出て重なる辺はこれで見える)。文面には、最も長い 3 組(尾 → 頭、間隔、長さ)と合計を出す。`data` に `measured`(合計の長さ)と `threshold`。
- 帯の判別: レイアウトの後の帯(`LaidOutCause`、型は `lib/types/diagrams.ts:446`、作るのは `lib/toc.ts:320-323`)には `base`・`layerFrom` に当たる印が無く、`lib/rules.ts` の規則は `d.laidOut` だけを読む。`LaidOutCause` に `origin?: 'pdpc' | 'relation' | 'whywhy'` を足し、`causeTree` のときはキーを付けない(既存のレイアウトの JSON を比べるテストを壊さない。ADR 0028 D7 の `crossings` と同じやり方)。`edge-parallel` は `origin` の無い cause の帯だけに出す。U2 に入れる。
- 重さは `edge-bends` と同じ `layoutSeverity`(info、`layoutCheck: 'strict'` で warn)。`cause-parallel`(warn)はそのまま残す(AND の頭への 4px 未満の並走は、どの矢印が AND かを読み違えるので、別の重さで扱う)。
- この指標を、U3・U4 の完了の基準と、D4 の後段の処理の採否(D4)に使う。ほかの図へ広げるかは U6 の測り直しの後に決める。

### D3: AND の組ごとの入口(e、P3)

- 口の並べ方(`lib/layered-route.ts:143-164`)で、**AND の組と、それに隣り合う口との境界だけ**、間隔を `2 × portStep` にする(AND の組と AND の組の間、AND の組と OR の矢印の間)。組の中と、AND でない矢印どうし(普通の fan-in)は今の `portStep` のまま。AND の無い頭は、口も箱の幅も変わらない(幅の探索 `maxNodeW: 'auto'` と `fold` の判定に影響しない)。
- 広げる幅は `2 × portStep` に固定する。面の幅いっぱいに広げることはしない(口が箱の中央から離れると、長い矢印のダミーの列(中央)とずれ、最後の隙間で段差が 1 つ増える)。
- 箱の伸び(`lib/toc.ts:261`)の `need` に、(AND の組に接する境界の数)× `portStep` を足す。
- 弧の切れ目: `reachTo` は隣の矢印までの半分から決まるので、組の間が `2 × portStep` なら弧は `AND_REACH` まで伸び、2 つの弧の切れ目は `2 × portStep - 2 × AND_REACH`(今の定数で 24px、u4 は 10px から)になる。D7 の倍率の後も同じ式。
- 組の中の交差(alap の残りの 2 つ)は、D4 のトラックの順で直す。D3 は口の位置だけを変える。
- 対象は `causeTree` の帯だけ(範囲外の条件を見よ)。

### D4: 隙間のトラック割り当て(a・b の残り、P1・P2・P4)

- **1 つの隙間の、すべての曲がりを 1 回で割り当てる**: 直接の矢印の曲がり、長い矢印の途中の曲がり(今は真ん中、`lib/layered-route.ts:32`)と最後の曲がり(`lastTurn`)、外周の戻り辺の曲がり。各曲がりは、隙間を横切る run(`dir: 'up'` で水平の線分)を持ち、その範囲(across の区間)が決まっている。
- **D11 のレーンの共有(`laneShare`/`longLane`)と `lastTurn` は、`tracks` のときは使わず、この割り当てに吸収する**(長い矢印の最後の曲がりも 1 つの曲がりとして、縦の制約で位置が決まる)。AND の矢印の最後の曲がりは、頭から `AND_END + 1`(D8 の値)以上離れたトラックに置く(弧の置き場所。足りなければ隙間の側を広げる)。U4b では、この最後の曲がり(`headRun`)を `lastTurn`(`turnRun` = `headRun` + 4 の位置)の代わりに置くので、頭の手前の最後の run は `headRun` まで縮みうる(D8 の「4px の差」は 0 になる)。**main の `lastTurn` の位置を「今」とする**(U4b 第 1 巡 M1): 最初の段(U4a の段)は、最後の曲がりを真ん中からではなく main の `lastTurn` の位置から評価し、その位置を候補の 1 つに入れる。狭い隙間で、`lastTurn` の位置より悪い置き場所(交差が増える)を採らない。`tracks` のとき、`sharing()`(`lib/layered-route.ts:551`)は `laneShare` の案を作らない(割り当てに吸収済みで、作っても同じ経路になる)。
- 割り当ては、チャネル配線の左端法(left-edge)に**縦の制約**を足したもの: 同じ across の位置に、一方の曲がりの「入る側の縦の run」と、他方の「出る側の縦の run」が来る組は、交差しない上下の順を制約にする(fan-in・fan-out・頭が混じる隙間を同じ規則で扱う。今の `fanIn` の分岐(`:189-193`)を置き換える)。制約に循環があれば、その組だけ今の順に戻す(交差は残り、`cause-crossing` が出る)。
  - **U4b の読み方(「同じ across の位置」を置き換える)**: 曲がりは、隙間の左側の run(層に沿う、across の位置 `left`)・隙間を横切る run・右側の run(`right`)の 3 本の線分で、2 つの曲がり a・b の交差は、x の位置の順で決まる。x_a < x_b なら「b の左の run が a の範囲(across の区間)にある」+「a の右の run が b の範囲にある」、x_b < x_a なら「a の左の run が b の範囲にある」+「b の右の run が a の範囲にある」が、それぞれちょうど交差の条件になる(平面の 1 層の交差の条件と一致する)。そのため、「b の左の run が a の範囲にある」なら b は a の右(x が大きい側)に置けない向きが 1 つ決まり、これを制約にする。両向きに決まる組(どちらの順でも交差が 1 つになる)には制約を加えず、制約が循環するときは、加える前に `reaches` で閉じるかを見て、閉じる制約を落とす。範囲の端が `LANE` 未満で近い run は、交差ではなく並走(`LANE` 未満)になるので、弱い制約として先に交差の制約を、次に並走の制約を加える。
- 範囲が重ならない曲がりは同じトラックを使ってよい(左端法)。ただし重なりの判定の前に、各区間を**両端で `laneStepOf(space)` ずつ伸ばす**(同じトラックの 2 本の run の端が近いと、1 本につながって見えるため)。重なるものは別のトラックで、トラックの間隔は `laneIn(g)`(`LANE` 以上)。
- **後段の処理も間隔を壊さない**(割り当ての後に経路を動かす処理):
  1. `detour`: 探した経路も、層の間の区間ではその矢印に割り当てたトラックの座標に合わせる。合わせられない(箱にかかる)ときは detour を採らない。
  2. ADR 0016 D3 の `align`、D12 `shiftOf`・D13 `turnAt`・D14 `moveApart`: 今の採否の条件に、「`parallelRuns(routes, laneStepOf(space))` の組が 1 つも増えない」を足す(4px 未満だけでなく、`LANE` 未満の組を増やす変更を採らない)。
  3. この 2 つの上で、**同じ軸の run が `LANE` 未満で並ぶことは、`causeTree` では起きない**(層の中の run はダミーの slot の `gap` で既に離れている)。U4 のテストは、detour が効く図(箱を避ける長い矢印)でも回す。
- 隙間の広さ: `corridorLoad` と、`laneIn` の分母になる `crowdOf` を、**同じ**隙間ごとのトラックの数(長い矢印の曲がりを含む)で数える。`levelGap` は今どおり全隙間の最大で 1 つ(隙間ごとの `levelGap` は `graph-layout.ts` に手が入るので、この ADR ではしない)。報告の図では必要トラック数が 3 で、高さは増えない見込み。ほかの図で高くなれば、`fitLayout` の高さの予算がそのまま効く(収まらなければ今どおり狭める・折り返す)。**(U4c: 隙間の高さを `trackLoad` で数えるのは、順序探索の「同じ層」の検査と合わず戻した。`crowdOf` だけが数える。下の U4c の実装メモ)**
- トラックの間隔の下限は、hop(ADR 0028)の「同じ向きの線が近い」の閾値(約 10.5px)より大きく保つ(`density: 'compact'` の 11px が下限)。
- D8 で弧が頭から遠くなる(深さ 21 → 25〜29px)ので、hop を省く範囲(弧の外接矩形 ±8px、`lib/cause-hop.ts:63-66`、理由 `and-arc`)も頭から遠くまで広がる。**これは受け入れる効果とする**(弧の近くで線が飛び越すと、弧と hop の半円が重なって読みにくいので、省くこと自体は正しい)。トラックの配置で帯を避ける制約は足さない(隙間が高くなるため)。U3・U4 の PR の hop の内訳に `and-arc` を含め、`toc-hop`・`toc-hop-all` で `and-arc` の省きが増えたら、U4c で「頭の手前 `AND_END + 8` の帯に、ほかの頭へ入る矢印の水平の run を置かない」を足すかを決める。
- `elbows` は、区間ごとの曲がりの座標(トラック)を受け取る形にする(`turn` / `lastTurn` の 2 つの引数を、区間の配列に置き換える)。
- **`causeTree` の帯だけで有効にする**: `AttemptOpts` に `tracks?: boolean` を足し、`tryLayoutCause` が `band.base === undefined && band.layerFrom === undefined` のときだけ渡す。pdpc(外周の戻り辺が既定)・relationDiagram・whyWhyTree と states・classes・semnet は今の経路で、出力はバイト単位で同じ。**`straighten: false` の帯にも渡さない**(U4a で追記)。`straighten: false` は「従来の図に戻す手段」(`layeredAttempt` の説明)なので、トラックの割り当ても従来の真ん中の曲がりに戻す。ただし U3 の `heads`(D3・D8)は `straighten: false` でも効く。そのため、従来の図に戻るのは `tracks` の分だけで、図全体は従来とバイト単位では同じにならない。
- **重なりと交差の交換**(U4a で追記): トラックの置き場所を選ぶときは、1 本の線の上に重なる 2 本の矢印(4px 未満。組ごとに 1 回)を、交差 1 つと同じ重さで数える。重なった 2 本はどちらがどこへ行くかが読めず、トラックで離すと、隠れていた交差が見えることがある。そのため、重なり 1 組を本物の交差 1 つと交換することがある(`cause-crossing` が増えうる)。`tracks` のとき、`routeLayered` の `fixed` と `spread` の選び方も同じ基準(交差 + 重なり、次に折れ)にそろえる。次の基準として、レーン未満の並走の組を数える。
- **U4b の実装メモ**(U4b 第 1 巡で追記):
  - 直接の矢印のレーンの順(`assignLanes`)を縦の制約の順に並べ替えるのは、並べ替えた図と main の順の図を (交差, 1 本の線の上に重なる組, 折れ) で比べ、悪くならない方を採る(並べ替えは長い矢印の曲がりを数えないため)。比べる 2 回目の `build()` の分、費用が増える。
  - **asap の隙間をまたぐ交差(別々の頭に入る矢印どうし)は U4c への入力**: asap の図には AND の組の間の `cause-crossing` が残る(fixture で 2 件)。口の順(D3)を見直して減らす。**U4c の結果: 口の順では減らせない**(次の U4c の実装メモ)。
  - **順序探索(`toc.ts` の再探索)が図の高さを見ず、ある段で探索をやめる規則は U6 の対象**: 探索が通る道は与えられた経路で変わり、同じ配置で main より交差が増えなくても、探索の結果の図は main と別の並びになりうる(乱数の CRT で AND の頭に入る矢印どうしの交差が増える図がある)。高さについては Issue #397。
- **U4c の実装メモ**(U4c で追記):
  - **隙間のトラック数(`trackLoad`、`corridorLoad`・`crowdOf` を同じ数にする)は U4c では入れない。U5・U6 に回す**(PR #398 のレビュー)。2 回試して外した。(1) 隙間の高さを `trackLoad` で数える: `trackLoad` は長い矢印の曲がりの区間が重なるかで決まり、同じ層でも箱の並びで変わる。並びごとに層の座標が変わり、順序探索の「同じ層」の検査(`toc.ts` の `axisOf`)が、交差の少ない候補を丸ごと捨てた(乱数の CRT #7 の交差 1 → 5・高さ 616 → 672、#33 の 7 → 16)。最初の版はこれを「高さのふるい」(#397)のせいと書いたが、違う。(2) `crowdOf`(`laneIn` の分母)に `min(trackLoad, 今までの数)` を使う: 乱数の CRT の並走(14px 未満)の合計は減る(57 → 44)が、トラックが数 px 動き、**5 枚/218 枚(#85・#117・#142・canvas #6・#70)で並走の組が 1 つずつ増えた**(ゲートを外しても同じ。`crowdOf` を今までの数に戻すと 5 枚とも main 以下)。利得が見えるのは 18px 以上の基準で、今の刻み(`laneStepOf()` = 14)の基準には関係しない。**刻みを文字の倍率で広げる U5 で、`trackLoad` の `crowdOf` をその倍率の基準で測り直し、図ごとの検査(悪化 0)を付けて入れる**。隙間の高さに使うなら、base の並びで 1 回数えて固定する形で U6 に回す。U4c の `crowdOf`・`corridorLoad` は今までの数のまま。
  - **後段の採否(`gainsRunPairs`)**: align・D12 `shiftOf`・D13 `turnAt`・D14 `moveApart`・detour は、経路の組が **`laneStepOf(space)` 未満で並ぶ組**(`parallelRuns` の組)と、**同じ線の上で端が `laneStepOf(space)` 未満の組**(U4a 第 1 巡 m2。D13 の `at ± 6`)を、新しく作る動きを採らない。数えるのは動いた経路だけで、(経路の組, 水平か垂直か)が新しい、または動いた経路の組の合計が増えるとき。**交差を 1 つでも減らす動きは採る**(交差は並走の組より悪い。この条件が無いと、交差を減らす align が main より交差を増やした)。D12・D13 は、同じ AND の矢印どうしの交差が増える動きも採らず、2 本を 1 本の線の上(4px 未満)から離す動きは、離す重なり 1 つにつき 2 組まで(動いた先の両側の隣り合う線)の組を足しても採る(重なりの方が読みにくい。採らないと、乱数の CRT #93 で重なりが 0 → 1 になった。上限は #93 の足す 2 組に合わせた)。乱数の CRT 218 枚で、並走の組が main より増える図は 0 枚。
  - **detour をトラックに合わせる**: 見つけた経路をそのまま採って組が増えないときは採る。増えるときは、隙間の中の縦の run を、その矢印が隙間でもらったトラックの座標に寄せた経路(隙間ごとに、見つけた経路にも元の経路にも run が 1 つのときだけ)を試し、箱にかかる・向きが戻るときはその経路を採らない。最初に「寄せた経路だけ」にした版は、`toc-hop-all` の detour を落とし、図が変わった(交差 4 → 5、折れ 22 → 28、AND の弧の上を線が通る)ので、そのままの経路を先に試す形にした。
  - **`routeLayered` の `fixed` と `spread`**: 同じ AND の矢印どうしの交差の数を最初に比べる(`laneIn` の間隔が変わると、トラックが数 px 動き、AND の組の中の交差だけが増える案が、全体の交差・折れが同じで選ばれた)。
  - **D8 の `and-arc` の判断(「頭の手前 `AND_END + 8` の帯に、ほかの頭へ入る矢印の run を置かない」は足さない)**: `toc-hop`・`toc-hop-all` の `and-arc` の省きは、U3 の前・main・U4c のどれも 0(`toc-hop-all` は U3 の前が hop 3・corner 2・neighbour 2、main と U4c が hop 4)。乱数の CRT 218 枚でも main・U4c とも 0。途中の版で `toc-hop-all` に 2 件出たことがあり(detour を寄せた版)、そのとき帯を足して試した: 帯に当たる長い矢印の曲がりは、隙間の幅がちょうど `trackLoad` の分しか無く、帯の分(約 15px)の置き場所が無いので、置き直せずに真ん中の曲がりに戻り、効かなかった。隙間を広げるなら高さの話になるので、足さない。
  - **asap の `cause-crossing` 2 件(別々の組が 1 つの頭へ入る)は口の順では減らせない**: u1→u2 × e2→u2 は、組 {u1, e3} の出どころ(頭の手前の層の way point、層に沿う座標)が 1643・1464、e2 が 1614 で、e2 が組の 2 本の間に入る。組の口は並べて置く(D3)ので、組の左に置いても右に置いても 1 回交差する。e8→u4 × pre4→u4 は、組 {e8, pre3} が 1047・868、組 {u3, pre4} が 1319・897 で、同じく入り組む(組の順 2 通りの逆転が 1 と 3)。今の並び(組の平均)は、この 2 つでは逆転が最少(同点)。減らせるのは層の中の並び(順序探索、U6)。
  - **U6 の入力**: 順序探索の「同じ層」の検査(`toc.ts:156`)は、隙間の大きさが並びで変わる実装を壊す。隙間を並びから切り離す(base の並びで 1 回数える)か、検査を層の番号で見る形に直す必要がある。高さのふるいを直しても #7・#33 は直らない。
  - **費用**: 60 節 96 本の CRT で 3.0s → 2.3s、120 節 200 本で 6.6s → 4.4s(同じ手元の機械で交互に測った 9 回の最小。機械の負荷で ±10%)。出力を変えない別のコミット: 経路の組の索引(`alongEach`・`searchRoute` の箱と `stepCost`)、近くの経路の x の範囲の走査、`constrainedOrder` と隙間ごとの段(U4a・U4b)の結果の記憶、試行で作り直す経路と交差の run の使い回し、`simplify` の 1 回の走査。目標の 60 節 2.0s・120 節 4.0s にはあと一息。
- 案の比べ方は変えない(`pick0`・`sharing`・`apartOf` は (交差, 折れ) のまま)。D12〜D14 のずらしは上の条件つきで残し、D4 の後に何かを動かしているかを D2 で数え、何も動かさないなら別の PR で外す(未決)。
- P4(同じ尾から出る辺の重なり): 別の仕組みは作らない。同じ尾から出る矢印の曲がりも D4 の同じ割り当てに入り、口は今どおり `PORT` 間隔で分かれる。alap の実測では P4 は再現しないので、D2 の検査で見張る。

### D5: 折れの上限と再試行は入れない。`edge-bends` は info のまま(c)

- 実測で、P2 の段差は asap と素の案の組み合わせで起き、alap(D1)では最大 4 回・平均 1.74(`edge-bends` の閾値 5 回・平均 3 の内側)になった。上限を超えた辺のための並べ替えの再試行は、ADR 0019 D4 の再探索(最大で数十回の `layeredAttempt`)にもう 1 つ探索を重ねることになり、費用に見合う図が今は無い。
- `edge-bends` を warn に上げない: 規則は cause・states・bpmn・classes・ネットワークの図で共有で(`lib/rules.ts:652-659`)、warn にすると、意図して折れる図の `check` が一斉に警告を出す。強く見たい図は今どおり `layoutCheck: 'strict'`。
- ただし、asap で BK の案(交差 12・折れ 66)が素の案(交差 10・折れ 112)に負けた事実は記録し、U4 の後に D2 の物差しで測り直す(未決)。

### D6: 曲線(`edges: 'curve'`)は入れない(f)

代替案を見よ。

### D7: canvas では、cause の帯の線の間隔を文字の倍率で大きくする(P1)

- `layoutCauseOrCloud`(`lib/layout-handlers.ts:606`)から `layoutCauseBand` へ `s = max(1, canvasGeom(ctx))` を渡す(canvas が無ければ 1。**下限を 1 にする**: `minText` は 10 まで書け(`lib/types/core.ts:77`)、`canvasFontScale(10)` は 0.72 になるが、文字が小さくても線を今より詰めない)。`causeTree` の帯(範囲外の条件)では、線の定数をこの倍率で大きくする。`layeredAttempt` には `space` とは別の線の倍率として渡し、経路の中では `unit = space × s` を 1 か所で求めて使う。
- 経路の間隔の値(レビュー第 2 巡が数えた 16 か所。`lib/layered-route.ts` の `routeOnce` と、そこから呼ぶ `lib/route-search.ts`・`lib/route-apart.ts`)と、U5 での扱い:

  | # | 値 | 場所 | U5 |
  |---|---|---|---|
  | 1 | `STUB`(18) | `:68`(`stubOf(space)`) | `unit` を掛ける |
  | 2 | `LANE`(14) | `:68`(`laneStepOf(space)`) | `unit` を掛ける |
  | 3 | `laneIn` の上限 `2 × LANE` と余白 `16 × space` | `:127` | `unit` を掛ける |
  | 4 | `gapFor` の `2 × stub + lane × (n − 1) + 16`・`chip + stub + 26` | `:19` | `unit` を掛ける |
  | 5 | `portStep`(cause は `PORT = 22`) | `:155`、`lib/toc.ts:279` | `s` を掛ける(U5: 実装は `round(22 × s)`。`PORT` には `space` が掛かっていない) |
  | 6 | 外周の戻り辺が頭へ入る最後の run `max(STUB, 22)` | `:209` | U3 で弧の深さから求める(MA)、`s` も掛かる |
  | 7 | 直接の矢印の最後の run `gw − 22` | `:246` | 同上 |
  | 8 | 長い矢印の `lastTurn` の `gr − 26`(2 か所) | `:254` | 同上 |
  | 9 | D13 の候補 `±LANE`・`±6` と範囲 `4`・`22` | `:394` | `22` は U3 で弧の深さから、`LANE` は `unit`、`6`・`4` は `s` だけ(U5) |
  | 10 | D12 のずらし `±8`・`±16` | `:386` | `s` だけを掛ける(U5) |
  | 11 | detour の `stub`(`STUB` を渡す)と `margin` 8 | `:344`、`lib/route-search.ts:54` | `stub` は `unit`、`margin` は `s` だけ(U5) |
  | 12 | detour の最後の run `tail` 26 | `lib/route-search.ts:54` | U3 で弧の深さから求める(MA) |
  | 13 | `moveApart` の歩幅 `STEPS` 8〜24・`CLEAR` 6・`JOG` 10 | `lib/route-apart.ts:18-21` | `s` だけを掛ける(U5) |
  | 14 | 口を箱の縁から離す `h − 12`・`h / 2 − 6`・`align` の 6 | `:155`・`:159`・`align` | **固定**(箱の縁と角の丸みからの距離で、線どうしの間隔ではない。箱の枠は倍率で太くならない) |
  | 15 | 同じ高さとみなす許容 3px(`align`・`alongOther`) | `:289`・`:299` | **固定**(座標の一致の判定の許容で、見える間隔ではない) |
  | 16 | `runsTogether` の 4px | `lib/polyline-metrics.ts:111-117` | **固定**(`cause-parallel` の定義。D2 の `parallelRuns` が `LANE × unit` で別に測る) |

  **U5 の注記**: 「`s` だけ」の行は、`space`(`density: 'compact'` の 0.75)がもともと掛かっていない素の数字で、`unit` を掛けると canvas の無い compact の図の出力が変わる(「canvas の無い図は不変」と矛盾)ので、`s` だけを掛ける。

  なお、`routeOnce` の中の `STUB`・`LANE` は `stubOf(space)`・`laneStepOf(space)` で既に `space` が掛かっている(`:68` で影を作る)。`space` が届いていないのは 3〜13 のうちの素の数字で、U5 でそれらを倍率の倍数に書き換える(**U5 の実装: `space` がもともと掛かっていない素の数字は `s` だけを掛ける。`density: 'compact'` の canvas の無い図の出力を変えないため、`space` は掛けない**。下の U5 の実装メモ)。
- `GAP`(箱と箱の間)は `max(GAP × space, LANE × unit)` にする(**U5 で `2 × LANE × unit` から直した**。層の中のダミーの間隔 `gap` が、倍率を掛けたレーン 1 本分を下回らないため。保証するのは「隙間にダミー(長い矢印の通り道)が 1 本」の場合で、2 本が並ぶ層の隙間は保証しない。`s ≤ 2` では今の `GAP = 28` のまま。`2 × LANE × unit` = 36 にすると報告の図が canvas の幅を超えて BK の案が `fits` で落ちる(交差 5 → 8)ので外した。**この幅の崖(34 まで可、36 から不可)は、canvas の幅が数 px 狭い図でも同じ形で起きうる脆さ**)。`LEVEL`(隙間の高さの下限 64)は倍率を掛けない(隙間の高さは `gapFor` の `unit` の部分が決める)。それ以外の `GAP`・`LEVEL` は変えない(隙間の高さは `gapFor` が線の値から決めるので、線に合わせて広がる)。矢じりの大きさ(`ARROW_L`、emitter の定数)は変えない。
- **U5 の実装メモ**(U5 で追記。完了の基準の「図ごとに」は、U5 では fixture と報告の図で満たし、canvas の乱数の CRT の #0・#4・#75 などは U6 に回す):
  - 倍率 `s` は `WrapEnv.lineScale`(`layoutCauseOrCloud` が canvas のとき `max(1, canvasFontScale)` を入れる)で `layoutCauseBand` に届き、`layeredAttempt` の `AttemptOpts.scale` として `space` と別に渡る。経路の中の `unit = space × scale`。表の 1・2・3・4(`gapFor` の `16`)は `unit`、`space` がもともと掛かっていなかった素の数字(4 の `26`、9 の `±6`・`4`、10、11 の `margin`、13)は **`scale` だけ**を掛ける(`density: 'compact'` で canvas の無い図の出力を変えないため。表の「compact でも縮む」は取り下げ)。5 は `PORT × s`(箱の幅 `need` も同じ)。6〜8 の AND の頭の手前の run は D8 の `andArc(s)` 由来で `s` が掛かり、AND の無い頭の `22`・`26`(矢じりの置き場)は固定。12 の detour `tail` も同じ。テスト専用の `arcScale` は外した。
  - **`GAP` の下限は `2 × LANE × unit` ではなく `LANE × unit` にした**。報告の図そのもの(canvas・`minText: 18`)で、`2 × LANE × unit` = 36 にすると層の幅が canvas を 1 px 余らせ、交差の少ない BK の案が `fits` で落ちて素の案になり、交差 5 → 8・折れ 56 → 76・並走 4.5px になった(GAP 34 までは 5/56、36 以上は 8/76。幅の探索の閾値にあたる)。ダミー(長い矢印の通り道)の間隔の保証に要るのは 1 レーン分で、28 のままで最小間隔 ÷ `minText` = 1.0 を満たす。`s ≤ 2` では `GAP` は今のまま 28。
  - 倍率を掛けた図が、古い間隔なら収まるのに収まらない(`NoFit`)ときは、倍率なしで描き直す(`layoutCauseBand`。`toc.test.ts` の `tt` の図が 1080px の canvas に収まらなくなった)。倍率が「描けていた図をエラーにする」ことは無い。
  - 完了の基準の「図ごとに」は、**倍率のレーン(`laneStepOf(unit)`、18px)で測る**。canvas の乱数の CRT 80 枚で、18px 未満の組は合計 143 → 30(増える図は #0 と #4 の 2 枚)。倍率なしの 14px 未満の組は、main に無かった図が 7 枚(#1・#16・#29・#34・#53・#70・#75、いずれも 0 → 1。口が 22 → 28 に動き、`better()`/`worse()` は (交差, 折れ) だけで比べるため)。**U6 の入力: 並走の組を `better()` に入れる**(測定の結論は、第 3 のキーでなく (交差, 組, 折れ)。Q2・ADR 0073 D2。または `placeTracks` の `near` に隙間の端の口の run を足す)。`edge-parallel` の `sep` も canvas では倍率を掛けるので、canvas の乱数の CRT 80 枚のうち 9 枚(#0・#1・#4・#6・#16・#29・#34・#70・#75)が info を新しく出す(出る図は 6 → 14 枚)。canvas の無い `examples/toc-*` は変わらない。
  - #4 の交差 2 → 3 は、main の経路が退化していたため。main では `n2→n9` のレーンが頭の箱の左の縁より 0.8px 内側(`pierces` の許容 1px)を通って、交差を隠していた。倍率のレーンでは縁から離れるので、交差が見える(強いられた交差)。#75 の 2 → 4 は順序探索の問題(U6)と見た(当時の読み。探索が配置した並びが 5 通りで、main の 11 通り(U5 の前)より少なく見えた)。**U6 の測定の結論は違う**: 本体は高さのふるいで、並びの数ではない(Q3。5 通りと 11 通りの差の理由は未確認)。
  - **追記(PR #402。PR #401 の帯ごとの高さの検査を置き換えた)**: 倍率なしへのフォールバックは 2 段になった。(1) 帯の単位(従来どおり): 倍率を掛けた帯がレイアウトに収まらない(`NoFit`)ときは、その帯を倍率なしで描く。(2) 図全体(`lib/layout.ts` の `fitLineScale`。今は `lib/layout-cause-fit.ts`、呼び出しは `lib/layout-core.ts:65`): 全体のレイアウトの後、内容の高さ(タイトル・凡例・出典行・ほかの帯・余白を含む)が canvas の高さを超えるときは、図をもう一度レイアウトする。cause の帯の倍率を、レイアウトの順に上から 1 帯ずつ外していき、最初に収まった結果を採る。どれも収まらなければ、倍率を掛けた図を残し `slide-canvas-overflow` を出す。再レイアウトが例外を投げたときは、最初のレイアウトを残す。倍率を外した帯ごとに `cause-line-scale-dropped` を出す。PR #401 の帯ごとの高さの検査は外した。
  - 倍率を掛けて収まらず、倍率なしで描いた図は、帯に `lineScaleDropped` が付き、info `cause-line-scale-dropped`(`check` が出す。canvas を高くする・`minText` を下げる・図を分けると広げられる)を出す。`edge-parallel` は canvas の倍率をかけた間隔で測るので、この図の 14px のレーンも報告する。
  - **追記(2026-12-04、U7。オーナーの決定。Opus のレビュー第 3 巡を反映)**: PR #399(`b355fba9`、D7)で、硬い高さの上限で断られる図ができた。その後の図全体のフォールバック(PR #402)も、これを直していない。canvas 3840×2160 に原因ツリー 4 つ(各 21 節・31 リンク・AND 3 組)の図は、倍率を掛けた最初の図が 6,992px、帯を 1 つずつ外した図が 6,402・5,812・5,222・4,632px で、どれも canvas に収まらない。「どれも収まらなければ最初の図を残す」ので 6,992px が残り、edge の上限(`MAX_EDGE_HEIGHT` = 6,000px、`lib/spec-edge-core.ts`)を超えて断られる。PR #399 の前の core は、この図を 4,632px で描いていた(Node で `b355fba9^1` と `b355fba9` を描いて確かめた)。`fitLineScale` は `data.canvas.height` しか読まず、呼び出し側の上限を知らない。意図しない副作用で、断ることにした決定ではない。
    - **決定**: 硬い高さの上限で図を断る入口は、解決した上限を `fitLineScale` に渡す。`fitLineScale` は、どの配置し直しも canvas に収まらず、残す図(今の決まりで返す図: `taller` のときは交換なしの図 `fallback`、そうでなければ最初の図)が上限を超えるとき、**配置し直しのうち、ループの順(倍率を外す帯が少ない順)で最初に上限の内に収まる図**を採る。どれも上限を超えるなら今のまま(残す図を返し、入口が断る)。
    - 上限の内で、倍率を外す帯がいちばん少ない配置し直しを採る(帯が `NoFit` で自分から倍率を外すことはあるので、「倍率の残る帯がいちばん多い図」とは限らない)。今のループは、何も canvas に収まらないとき、全部の配置し直しを作っている。だから費用は増えない。例の図では 5,812px(帯 2 つを倍率のまま)を採る。高さが帯の数に対して単調でなくても(Issue #553 の反例)、作った図の中から選ぶので決まる。
    - **比べる高さ**: canvas に収まらない図では、SVG の高さ = `canvasHeight` = `contentHeight`(`lib/layout-core.ts:163-165`、`lib/core.ts:437`)。`fitLineScale` は `contentHeight` を上限と `>` で比べる(入口と同じ比べ方)。
    - **入口**: edge の `renderSpecEdge`・`planFigureEdge` とその selective 版は `opts.maxHeight ?? MAX_EDGE_HEIGHT` を渡す。Node の `renderSpec`(`lib/spec-render.ts`・`lib/spec-selective-node.ts`)は `opts.maxHeight ?? MAX_FIGURE_HEIGHT`(8,000px、`lib/spec-node-result.ts`)を渡す。同じ spec でも、上限の違う入口(6,000 と 8,000)の間では図が変わりうる。上限の厳しい入口が断るか描くかだけを変え、緩い入口の出力は変えないため。
    - **届け方**: 上限は、`renderInBrowser`・`prepareBands` と、Node の `renderSpec` が通る `renderDiagram`(`lib/spec-render.ts:48` → `lib/dsl/render.ts:58` → `renderLegacyDiagramWithCore`)の option から、レイアウトの内部の引数(`createLayoutWith` か `DiagramData` の内部の field)で `fitLineScale` に届ける。JSON spec・DSL・schema の field にはしない(利用者が設定するものではない)。公開の DSL の API(`renderDiagram`)には足さず、`renderSpec` が `renderLegacyDiagramWithCore` を直接呼ぶか、option を `@internal` にする。上限を渡さない呼び出し(CLI の `render`・`check`、DSL の `render`)は出力を変えない。
    - **変わらないもの**: 上限の内に収まる図、canvas に収まる図、デッキ(canvas を断る。`lib/deck-spec-core.ts:168-169`)。変わるのは、今は上限で断られている単体の図だけ。
    - **例外**: 配置し直しが例外を投げたときは今のまま(`fallback ?? out` を返す)。それまでに上限の内の図ができていても使わない。
    - **所見**: 採った図は、外した帯ごとに今と同じ `cause-line-scale-dropped` を出し、canvas に収まらないので `slide-canvas-overflow` も出す。
    - **MCP のサーバー**: 検査と描画の道具が同じ上限を使うかは、このリポジトリの外。U7 の後にサーバー側で確かめる。
    - **ADR 0073 D1 (g) との関係**: `taller` のとき上限と比べるのは交換なしの図なので、「高い並びが帯の倍率を外させない」という D1 (g) の主張は保たれる。D1 (g) の「何も収まらなければ交換なしの最初の図」に、この例外の注記を足した。
    - **採らなかった案**: (1) 全部の倍率を外した図を採る(いちばん低いとは限らず、上限の内に倍率を残せる図があっても外す)。(2) 何も収まらなければ、上限に関係なく、いつも全部外した図を返す(上限を core に通さずに済み、入口の差も消える。しかし CLI・Node の canvas からはみ出す図の出力も変わり、PR #402 の「はみ出しが倍率のせいでなければ倍率を残す」にも反する)。(3) `MAX_EDGE_HEIGHT` を上げる(サーバーの負荷の上限で、オーナーの承認が要る)。(4) 入口で判定して倍率なしで描き直す(配置をもう 1 回やり直し、倍率の知識が core の外に漏れる)。
  - `trackLoad` の `crowdOf`・`corridorLoad` は U5 でも入れない(U6)。canvas 1.29 の乱数の CRT 80 枚で、倍率のレーン(18px)の組は合計 143 → 30 だが、2 枚(#0・#4)で増え、交差が増える図が 2 枚(#4・#75)ある。順序は同じでも経路の座標が動くため。図ごとの単調性は U6 に回す。
- canvas の無い図、pdpc・relationDiagram・whyWhyTree は不変。canvas の `causeTree` だけが動く。
- 報告の図(`minText: 18`、`s = 1.29`)では、`LANE` 14 → 18、`PORT` 22 → 28、`GAP` 28(変わらない。U5 で `2 × LANE × unit` = 36 にした案は幅の崖で取り下げた)。並走の最小間隔 ÷ `minText` は 0.78 → 1.0。この比は図を縮めて見ても変わらない(文字と線が同じ倍率で縮む)ので、「縮小して見ると線が詰まって見える」の基準になる。

### D8: AND の弧を矢じりから離す(P3)

- 弧が矢印の軸を横切る位置は、組の真ん中で最も先端に近く、先端から `AND_PEAK`。矢じりの根元との**見える隙間**(弧の線幅の半分を引く)は `AND_PEAK − ARROW_L − 1` が最小になる。今は 15 − 12 − 1 = 2px(実測でも各矢印で 3.3〜4.8px)。
- 見える隙間の最小を、文字の大きさの 0.4 倍以上にする。文字の大きさは canvas では `minText`、canvas が無ければ 14(`s = 1` のときの本文)。
  - `AND_PEAK = ARROW_L + 1 + ceil(0.4 × 14 × s)`(`s = 1` で 19、`s = 1.29` で 21)
  - `AND_END = AND_PEAK + round(6 × s)`(弧の反りは今と同じ 6px を倍率で)
  - `AND_REACH = round(10 × s)`
- 弧を描く条件(`andEnds` の `room >= AND_END + 1`、`lib/toc.ts:241`)は、`AND_END` が伸びた分だけ厳しくなる(`AND_END + 1` は `s = 1` で 26、`s = 1.29` で 30)。今これを守っているのは、`AND_END = 21` に合わせた経路の側の 5 つの長さ: 直接の矢印の最後の run 22(`lib/layered-route.ts:246`)、長い矢印の `lastTurn` の 26(`:254`)、頭へ入る外周の戻り辺の 22(`:209`)、D13 の候補の範囲 22(`:394`)、detour の最後の run `tail = 26`(`lib/route-search.ts:54`)。
- **U3 で、この 5 つを弧の深さから求める**: `headRun = AND_END + 1` とし、22 の 3 か所は `max(22, headRun)`、26 の 2 か所(`lastTurn` と detour の `tail`)は `max(26, headRun + 4)`(今の 4px の差を保つ)。値は `AttemptOpts` で渡し、渡さない図(states・classes・semnet、pdpc・relationDiagram・whyWhyTree)は今の 22・26 のまま。D8 は U3 に置いたままにする(U4b の後に回さない)。D4 の後は、AND の矢印の最後の曲がりを頭から `headRun` 以上のトラックに置くことで同じ下限を守る。
- 「2 つの弧が触れる」の検査(`lib/verify-handlers.ts:151`、8px 未満で error)は変えない。D3 で切れ目は `2 × PORT × s − 2 × AND_REACH`(報告の図で 56 − 26 = 30px)になる。

## 代替案

| 案 | 採らない理由 |
|---|---|
| CRT の既定は asap のまま、利用者に `layer: 'alap'` を勧める(文書と `edge-bends` の文面で) | 実測で、CRT の前提条件の図は alap で折れが半分以下、0px の並走が 0 になる。根本原因は `keep` で最下段に残る。既定を良い方にし、戻し方(`layer: 'asap'`)を書く方が利用者に優しい |
| 後からのずらし(ADR 0016 D14 `moveApart`)の歩幅・回数を増やす | ずらしは「何も悪くしないときだけ、1 回」で、交差が増える・別の run に近づくと採られない(asap で 1175px が残った)。曲がりの位置を最初から割り当てる D4 の方が、間隔を構成で保証できる |
| 長い矢印の曲がりを、隙間の真ん中から一律にずらす(矢印の番号で `±k × LANE`) | 同じ隙間の直接の矢印のレーンと重なる。範囲と縦の制約を見ない割り当ては、交差を増やす |
| 折れの上限(例 4 回)を超えた図で、並べ替えを再試行する(c) | D5。alap で上限を超える辺が無い。探索の費用が ADR 0019 D4 に重なる |
| `edge-bends` を warn に上げる(c) | D5。5 種類の図で共有の規則で、影響が CRT に閉じない |
| `edges: 'curve'`(`dir: 'up'` の曲線の辺、f) | 交差・並走の判定(`cause-clash.ts`・`runsTogether`)、AND の弧(最後の run がそろうことが条件)、hop(ADR 0028)がすべて直交の線分を前提にしている。曲線にすると、それらをすべて作り直すことになる。また曲線は束を解かない(同じ隙間を通る曲線は、同じあたりで重なって曲がる)。間隔の保証(D4)を先にやり、それでも読みにくい図があれば、別の ADR で検討する |
| 隙間のトラック割り当てを、最初から全図(states・classes・semnet)で有効にする | 出力が広く動き、golden の差分が大きくなって確かめにくい。`causeTree` で効果を確かめてから広げる |
| D3・D4 を pdpc・relationDiagram・whyWhyTree にも同時に入れる | 同じ経路を通るが、pdpc は外周の戻り辺が既定で、`turnOuter` を割り当てに入れる話と直に当たる。`causeTree` で確かめてから広げる(未決) |
| D3 で AND の無い入口(普通の fan-in)の口も広げる、口を面の幅いっぱいに広げる | 箱が広がり、幅の探索と `fold` の判定、文字の折り返しまで動く。口が中央から離れると、長い矢印のダミーの列とずれて段差が増える |
| 線の倍率(D7)を `GAP`・`LEVEL` にも掛ける(`env.space` に倍率を掛ける) | 箱と箱の間も広がり、幅の探索で `maxNodeW` が狭まる図が出る。間隔の保証に要るのは線の定数だけ |

## 影響

- **変わる出力**:
  - D1: `tree: 'crt'` を書き、`role: 'precondition'` の節を持つ図の層。`examples/` では差分 0(`toc-compact` に前提条件が無い)。
  - D3: AND を持つ `causeTree` の図の、AND の組の隣の口の位置と、その箱の幅。
  - D4: `causeTree` のすべての図の、隙間の中の曲がりの位置(隙間の高さは、必要トラック数が今のレーン数を超える図だけ)。hop(ADR 0028)の飛び越す交差・省く交差の組も変わりうる。
  - D7: canvas の `causeTree` の図の、線の間隔・口の間隔・隙間の高さ。
  - D8: AND を持つ `causeTree` の図の、弧の位置。
  - D2: 新しい規則 `edge-parallel`(info、`causeTree` の帯だけ)。
- **変わらない出力(バイト単位)**: pdpc・relationDiagram・whyWhyTree(`examples/qc-pdpc`・`qc-relation`・`why-why`)、states・classes・semnet・bpmn。`tree` を書かない `causeTree` の層。D3・D4・D7・D8 は `causeTree` の帯の条件の外で何もしない。
- **触るファイル**: `lib/toc.ts`(D1 の既定、D3 の `need`、D4 の `tracks` を渡す、D7 の倍率、D8 の定数)、`lib/layout-handlers.ts`(D7 の `canvasGeom` を渡す)、`lib/layered-route.ts`(D3 の口、D4 の割り当て・`elbows`・`corridorLoad`)、`lib/route-search.ts`(U3 の `tail` を弧の深さから、U5 の `stub`・`margin` の倍率)、`lib/route-apart.ts`(U5 の歩幅の倍率)、`lib/polyline-metrics.ts`(D2 の `parallelRuns`)、`lib/rules.ts`(D2 の規則と `RULE_DOCS`)、`lib/types/diagrams.ts`(`LaidOutCause` の `origin`)、ADR 0019(D1 の既定の書き換えの注記)、README・`skills/svg-diagram/SKILL.md`(運用どおり PR 本文に書き、最後にまとめて反映)。
- **費用**(U4a の見積もり「今の `assignLanes` と同程度」は外れた。実測は U4c の入力): U4b の `causeTree` 全体で main の約 1.5〜1.75 倍(60 節 96 本の CRT)・約 1.9 倍(120 節 200 本)、乱数の CRT で約 1.8 倍。交差は 25 → 17・83 → 62 に減る。120 節の `placeTracks` は 0.6s → 2.6s。レーンの順を main の順と比べる 2 回目の `build()` が全体の約 11% で、`reordered` はほぼ常に真なので、順が違うときだけ比べる条件では安くならない。U4c で安くした(`placeTracks` を試行のたびに作り直す費用。上の U4c の実装メモ): 60 節で 3.0s → 2.3s、120 節で 6.6s → 4.4s。2 回目の `build()` を安くする案(順の変わった隙間の腕だけ)は、全体の約 4% で、入れていない。align の試行は 99.9% が採られるので、効かない試行を飛ばす案は効かない。残りは、1 つの矢印の口が動くたびに `build()` が全体を作り直す費用で、試行ごとの経路の作り直しを動いた矢印の周りだけにするのが次の段階(未決)。
- **リスク**: D4・D7 で隙間が高くなり、高さの予算に収まらない図が `fold` や狭めに回る。U4c・U5 の PR で、`examples/` の `toc-*` の高さの増え方を表で出す。D4 で hop の組が変わるので、U4 の PR で `toc-hop`・`toc-hop-all` の hop の数と省いた理由ごとの内訳を before / after で出す。

## 実装計画

| 単位 | 内容 | 依存 | 大きさ |
|---|---|---|---|
| U0 | 報告の図の構造だけを写した fixture(`test/fixtures/crt-report-shape.ts`: 25 節・同じ link と AND・同じ役割、ラベルは同じ文字数のダミー)。pdpc・relationDiagram・whyWhyTree の不変は、各 PR で golden(`pnpm golden`)の `qc-pdpc`・`qc-relation`・`why-why` の差分 0 で示す | なし | 小 |
| U1 | D1: CRT の既定を前提条件だけの ALAP に(link の上の不動点 M、`keep` = M の外、前提条件が無ければ渡さない)。ADR 0019 への注記。`test/` の `tree: 'crt'` の見直し。`pnpm golden`(差分 0) | U0 | 小 |
| U2 | D2: `parallelRuns` と `edge-parallel`(info、`causeTree` の帯だけ)。`LaidOutCause` の `origin`。`RULE_DOCS`・`check --explain` | なし(U1 と並行可) | 小 |
| U3 | D3 と D8: AND の組の隣の口の間隔、`need`、弧の定数、**頭の手前の最後の run の 5 つの下限を弧の深さから求める**(`layered-route.ts:209`・`:246`・`:254`・`:394`、`route-search.ts:54`) | U2(物差し) | 中 |
| U4a | D4 の一部: 長い矢印の途中の曲がりにトラックを割り当てる(真ん中の重なりを消す。P1 の主因)。区間の両端の伸ばし、`elbows` の区間ごとの曲がり、`tracks` の口 | U2 | 中 |
| U4b | D4 の一部: 縦の制約で `fanIn` の分岐と D11 の `laneShare`/`lastTurn` を置き換える。最初のテストは u4・e2 の再現(交差 0) | U4a | 中 |
| U4c | D4 の一部: `corridorLoad`・`crowdOf` を同じトラック数で数える。detour をトラックに合わせる。後段(align・D12〜D14)の採否に `parallelRuns(·, LANE)` を足す | U4b | 中 |
| U5 | D7: `s = max(1, canvas の倍率)`、表の 1〜13 に `unit` を掛ける、`GAP` の下限 | U4c | 中 |
| U6 | **測定は完了(2026-11-21。「U6 測定結果」)。残りと、乱数の「図ごとに」の基準は ADR 0073** 測り直し: D12〜D14 のずらしが何かを動かすか、`pick0` の比べ方(D5 の記録)、`edge-parallel` をほかの図へ広げるか。結果をこの ADR に戻す。**U5 からの入力**: 並走の組を `better()` に入れる(canvas の乱数の CRT 7 枚で 14px 未満の組が増えた。結論は (交差, 組, 折れ): Q2)、#75 の順序探索の経路(5 通りしか試さない、は当時の読み。結論は Q3 の高さのふるい)、Issue #397(高さのふるい)、順序探索の「同じ層」の検査(`toc.ts:156`)、`trackLoad` の `crowdOf`・`corridorLoad`、AND の矢印の段差(尾の口が真ん中、頭の口が組の端で、`align` が AND の矢印を飛ばす。報告の図の点 2) | U5 | 小(測定と ADR) |
| U7 | D7 の追記(2026-12-04): 硬い上限で断る入口(edge 4 つ、Node 2 つ)が解決した上限を `fitLineScale` に渡し、上限を超える図を、上限の内の最初の配置し直しで描く。テスト: (a) stub の `layout` で `fitLineScale` を単体で(ADR 0073 のテスト 9 (e) の形): 採るのが上限の内で最初の配置し直しであること、`taller` のとき比べる相手が交換なしの図であること、境界(残す図 = 上限なら変えない、配置し直し = 上限なら採る)、全部超えるとき・例外のとき今と同じ図、単調でない高さ。(b) 入口ごとに、小さい canvas の図と、倍率つきと倍率なしの高さの間の `maxHeight`(測ってから決める)で、描けて所見が出ること。(c) 上の 3840×2160 の図を 1 本だけ、px を直書きせず関係で(高さ ≤ 6,000、採った図と同じ配置し直しの高さ、外した帯に `lineScaleDropped`)。変異: 比べる相手を `out` にする、`>` を `>=` にする、上限の内の最後の図を採る、入口の 1 つが上限を渡さない | Issue #553 の見直し(同じ関数を触るので、後に積む) | 小 |

最も安く効果が大きいのは U1(数行で、報告の図の折れが半分、0px の並走が 0)。U0 は U1 以降の基準を、利用者のファイルに頼らずに確かめるために先に入れる。U2 は、U3・U4 の効果を数えるために先に入れる。

### テスト方針

- **フォントに依存する絶対値を使わない**。箱の大きさや座標の px を固定しない。比べるのは、数(交差・並走の組・折れ)、順序(口の並び、トラックの順)、間隔と定数(`laneStepOf(space)`・`portStep`)の大小、asap と alap の比較。
- U0: pdpc・relationDiagram・whyWhyTree は、各 PR の golden(`test/helpers/strict-width.ts` を使う `pnpm golden`)で `qc-pdpc`・`qc-relation`・`why-why` の差分 0 を示す。出力のハッシュは固定しない(フォントの測り方に依存するため)。
- U1: 前提条件 → 結果 ← 根本原因 の小さな図で、`tree: 'crt'` の前提条件が行き先の層 - 1 にあり、root は層 0 のまま。**役割の無い入口の節は CRT の既定で asap の層のまま**(行き先が深い図で)。明示の `layer: 'alap'` では ADR 0019 どおり動く。前提条件の無い CRT の SVG が今と同じ。`layer: 'asap'` で今の層に戻る。`tree` を書かない図の層が変わらない。**前提条件と循環(`back: true` の負のループ)の両方を持つ CRT で、動くのは M の節だけで、ほかの節(循環の節を含む)の層は asap と同じ。反転した link の集合(`breakCycles` の結果)が asap と同じ**。
- U2: 合成した経路(数値の点列)で、間隔 `sep` 未満の重なりを数える。端を共有する組も数える。`runsTogether` の結果が変わらない。 `origin` の付いた cause の帯(pdpc など)には `edge-parallel` が出ない。
- U3: AND 2 組(4 本)が 1 つの頭に入る図で、組の間の口の間隔が組の中の間隔の 2 倍。2 つの弧の範囲の間が `2 × portStep - 2 × AND_REACH` 以上。**AND の無い頭の口と箱の幅が変わらない**。弧の見える隙間 `AND_PEAK − ARROW_L − 1` が 0.4 × 文字の大きさ以上。`loose` が増えない。折れの合計が増えない。 **すべての AND の弧が描ける: 各 AND の矢印の最後の run ≥ `AND_END + 1`(`loose` = 0)を、倍率 1 と 1.29 の両方で**(1.29 は U5 の前は `AND_*` だけに倍率を掛けたテスト用の指定で確かめる)。
- U4a: 同じ隙間を通る長い矢印 2 本が、`LANE` 以上離れて曲がる(`parallelRuns(routes, laneStepOf())` が 0)。同じトラックに並ぶ 2 本の run の端が `laneStepOf()` 以上離れる。
- U4b: u4 の再現(1 つの頭へ入る AND の組の 2 本と、別の頭へ入る矢印が同じ隙間を通る)と e2 の再現(長い矢印と直接の矢印が 1 つの AND に入る)で、組の中の交差が 0。
- U4c: detour が効く図(箱を避ける長い矢印)でも `parallelRuns(routes, laneStepOf())` が 0。`tracks` を渡さない `layeredAttempt`(states など)の経路が、今と同じ点列。
- U5: canvas の有無だけが違う 2 つの図で、並走の最小間隔 ÷ 文字の大きさが同じ。表の 1〜13 の値が倍率どおり(例: 隙間の中の隣り合うレーンの間隔が `LANE × unit`)。`minText` が 14 未満の図で、間隔が今より狭くならない(`s` の下限 1)。canvas の無い図の SVG が変わらない。
- 実行は対象のファイルだけ(`node --test test/<file>.test.ts`)。golden は U1・U3・U4 の PR で 1 回ずつ。

### 完了の基準

- U0 の fixture(報告の図の構造の写し)を、報告の図と同じ指定(`tree: 'crt'`、`dir: 'up'`、canvas の `minText: 18` など)で描いたとき、既定(`layer` を書かない)で次が成り立つ。テストにする(どれもフォントに依らない比・数):
  - 折れの最大 ≤ 4、**後段の動き(align・D12〜D14・detour)の後でも、図ごとに**、交差は main より増えない(同じレイアウトで比べる)。レーン未満の並走の組と、同じ線の上で端がレーン未満の組は、1 つの図でも main より増えない(乱数の CRT で合計も減る)。折れは、この組を避けた分だけ増えうる(1 つの図で 2 つ単位。乱数の CRT の合計で +1% 未満を目安にし、増える図の数と合計を PR で報告する)。折れが増えた図で組が減るとは限らない(U4c の測定で 14 枚中 5 枚は組が同じ)
  - `parallelRuns(routes, laneStepOf(space) × s)` = 0
    - `minText: 10` の報告の形の図は、間隔 10px の組 1 を owner が受け入れた(2026-11-22、ADR 0075 U1)。
  - `cause-crossing` = 0、`loose` = 0
  - **並走の最小間隔 ÷ `minText` ≥ 0.9**(`density: 'compact'` では ≥ 0.7)。SVG の座標で測る(図を縮めて表示しても、文字と線が同じ倍率で縮むので、表示の px での比と同じ)
  - **AND の矢印のそれぞれで、矢じりの根元から弧までの見える隙間 ≥ 0.4 × `minText`**(今は最小 3.3px = 0.18 倍)
  - 2 つの AND の弧の切れ目 ≥ `2 × portStep − 2 × AND_REACH`(倍率込み)
- **U5 の注記**: 「図ごとに」は fixture と報告の図で満たす。canvas の乱数の CRT では #0・#4・#75 などが main より悪い(交差・倍率のレーンの組)ままで、U6 の入力(上の U5 の実装メモ)。**U6 の後も乱数の CRT の「図ごとに」は満たしていない。この基準は ADR 0073 の完了の基準(ピンの図)が持つ**。
  - **ADR 0073 U5(2026-11-22)の最終の測り直し**: fixture(既定・asap・compact・canvas なし)と報告の図の実ファイルは、この基準を満たす(asap の折れ・`cause-crossing` は基準の対象外のまま)。乱数の CRT(ピンの生成器。幅 1800 の 142 枚 / canvas の 80 枚)で図ごとに満たさないのは、交差が増える図(#33。AND の交差 1 → 0 との交換。幅 1800・canvas とも)、倍率の線の間隔の組が増える図(幅 1800 の #33・#42・#71・#130、canvas の #33・#42・#71)、組の合計(canvas の 80 枚で 25 → 26)。折れの増えは図ごとに最大 +12(幅 1800)・+8(canvas)、高さは最大 1.242 倍・1.109 倍。数字と内訳は ADR 0073「U5 の測り直し」。
- 報告の図そのもの(利用者のファイル)でも同じ値を測り、PR 本文に載せる(テストには入れない)。
- `edge-parallel` が、`examples/` の `toc-*` で 0 件(出るものは、PR で理由を書く)。
- pdpc・relationDiagram・whyWhyTree、states・classes・semnet・bpmn の golden の差分が 0。

## U6 測定結果(2026-11-21)

測定の基点は `main`(PR #402 まで)。**lib/ の動きは変えていない**。測定に使った切り替え(環境変数 `U6` の JSON で、D12〜D14・比べ方・順序探索の各規則を 1 つずつ止める・変える)は `scripts/crt-u6-measure/probe.patch` に差分として置いた(`git apply` して使う捨ての worktree 用。リポジトリの lib/ には入れない)。スクリプトも同じ場所にある。

### 測り方と標本

- **乱数の CRT**: 幅 1800 の図 150 枚のうち描けた 138 枚(12 枚は幅に収まらずエラー。U4c・U5 と同じ分布)と、canvas(2400×1800、`minText: 18`、倍率 1.29)の 80 枚。生成は `scripts/crt-u6-measure/random-crt.ts`(`crt6p.ts` の系統。AND を 1〜3 組持つ 8〜19 節の CRT、向きは 4 通り)。「並走の組」は **図の線の間隔の倍率で測る**: 幅 1800 では 14px、canvas では 18px(`parallelRuns` と同じ組の数え方。run の組)。交差・折れは `crossingsOf`・`bendsOf` の合計。
- **U0 の fixture と、報告の図**(利用者の実ファイル。数値だけを使い、文言はどこにも写さない)。両者は経路の点列までほぼ同じ(測定した全項目で一致)。
- **`examples/toc-*`**(16 枚)。**費用**: 60 節 96 本・120 節 200 本の乱数の CRT(3 回の最小)。
- 比べる相手は main。「図ごとに」は、main の同じ図との差(上がった・下がった図の数)で書く。

### Q1: D12〜D14(`shiftOf`・`turnAt`・`moveApart`)は何かを動かすか

| 止めるもの | 経路が変わる図(幅 1800 の 138 + canvas 80) | 変わった図の中身 | 費用 |
|---|---|---|---|
| D14 `moveApart` のみ | **0 + 0**(順序探索を止めた同じ配置では 0 + 1。点が数 px 動くだけで、交差・折れ・組・高さは同じ) | — | (下の「3 つとも」の行) |
| D12 `shiftOf` のみ | 2 + 1 | #26(交差 4 → 7、折れ +10、`cause-crossing` 1 → 0)、#83(折れ +4、組 1 → 2、`cause-crossing` 1 → 0)。配置を固定する(順序探索を止める)と、変わるのは #83 の 1 枚(`cause-crossing` 1 → 0)だけ | 同上 |
| D13 `turnAt` のみ | 2 + 0 | #42(交差 1 → 4、折れ −2、高さ +25)、#93(組 2 → 1)。配置を固定すると #42・#93 の 2 枚(交差・折れは同じ。組が 2 → 1 と、`cause-crossing` が 1 → 0 の変化) | 同上 |
| 3 つとも | 4 + 1(#26 の交差 4 → 7、#42 の 1 → 4。#83・#93 は上と同じ) | 交差の合計 +6(幅 1800)・+3(canvas) | 60 節 2.19s → 2.24s、120 節 4.36s → 4.46s(差は測定の幅内。幅は同じ機械でも負荷で ±2〜10%) |

- 採られる回数(順序探索の全試行を数えたもの。幅 1800): D12 は 86 回(5 図)、D13 は 11 回(2 図)、D14 は 12 回(4 図。試行 2100 回のうち)。**最終の図に残るのは、上のとおり 4 + 1 枚**で、D12・D13 が最終の図で直接動かすのは、配置を固定した測定で 1〜2 枚ずつ。D14 は最終の図を動かさない。
- D12・D13 を止めたときの交差の増減(#26・#42)は、動かした経路の差ではなく**順序探索に入る条件**(`movedAside`: D12・D13 が AND の交差を消した図は、探索を省く)が変わるための差。つまり D12・D13 は「経路を直す」より「探索に入るかどうかを決める」働きをいま持っている。
- **勧め**: D14 は外す(0 図、費用の差なし、`route-apart.ts` と `apartOf` が減る)。D12・D13 は、順序探索の見直し(ADR 0073 U1〜U2)の後に測り直して外す。いま外すと、#26 が悪化する(上の表)。

### Q2: `better()`/`pick0` の比べ方に、並走の組を足す

比べる 3 通り(`pick0`・`worse`・`apartOf` の `better()` に入れる。順序探索の `scoreOfCause` に入れる版も測った)。組の数は図の線の間隔(14px・18px)で数える。

| 版 | 幅 1800: 組 / 折れ / 交差 | 図ごとの差(組・折れ・交差) | canvas: 組 / 折れ / 交差 | 図ごとの差 |
|---|---|---|---|---|
| main | 43 / 3770 / 344 | — | 30 / 2190 / 183 | — |
| 組を (交差, **組**, 折れ) の順に | 38 / 3820 / 348 | 組 ↑1 ↓7、折れ ↑6 ↓1、交差 ↑1(#137 1 → 5。探索の道が変わった)、`cause-crossing` ↓1(#48 の AND の交差 2 → 0) | 25 / 2194 / 181 | 組 ↑0 ↓4、折れ ↑1 ↓1、交差 ↓1(#75 4 → 2) |
| 組を (交差, 折れ, **組**) の順に(第 3 のキー) | 42 / 3770 / 344 | 組 ↓1(#93)だけ | 30 / 2190 / 183(全図で同じ) | 差なし |
| 探索の `scoreOfCause` だけに (交差, 組, 折れ) | 41 / 3774 / 344 | 組 ↓2、折れ ↑1 | 27 / 2192 / 183 | 組 ↓3、折れ ↑1 ↓1 |

- **配置を固定した同じ図では**、(交差, 組, 折れ) の順にすると、組が 44 → 35(−20%)・折れが +76(+1.9%)・交差は同じ(幅 1800)。canvas で 28 → 23・折れ +24(+1.1%)。折れが増えるのは数図(#47 +16、#48 +20、#143 +14)。第 3 のキーにすると、組は 1 図しか動かない(キーとして、ほとんど効かない)。
- U5 が canvas で増やした図(14px の組が 0 → 1 の 7 枚: #1・#16・#29・#34・#53・#70・#75)は、(交差, 組, 折れ) の版で #16・#75 が 1 → 0(14px)になる。ほかは同じ。#0・#4(18px の組)は直らない。
- **勧め**: 組は (交差, **組**, 折れ) の順で `better()` と探索の採点の両方に入れる。折れが +1〜2% になる代わりに、組が 12〜33% 減る(ADR 0073 D2)。**決定済み(2026-11-21、ADR 0073 D2・D1-2・D1-4)**: 折れを増やしてよい(順位は (交差, 組, 折れ, 高さ))。組だけの改善での折れの増えは +4 まで(U2 で測る)。

### Q3: 順序探索

- **高さのふるい(`t.h > base.h + 0.5`、Issue #397)**: 捨てる候補がより良い図は、幅 1800 の **14 / 138 枚**・canvas の **10 / 80 枚**(候補で 88 + 40 個。理由はすべて高さだけ)。ふるいを外すと、交差の合計が 344 → 320(−7%)・183 → 172(−6%)。代わりに高さが、13 枚で合計 +490px(+0.56%。個別には #86 +65、#106 +61、#130 +67、#75 +87)。捨てた候補のうち**交差が減るもの**だけを、高さ +25% までの条件で採る版(「高さと交差の交換」)で、外した版と同じ利得になる(交差 344 → 320、183 → 172。`cause-crossing` 35 → 29、19 → 16)。高さの増えは 11 + 8 枚。(この交換の費用は、ADR 0073 の「影響」のとおり測定の幅の内で、増えるとも増えないとも言えない。)**+10% までだと** 344 → 323(canvas 174)で、#106・#75 が残る。25% の版の折れ・組の増減は、折れ ↑3 ↓4、組 ↑4 ↓1(幅 1800)。ふるいを丸ごと外した版は、折れ ↑3 ↓6、組 ↑6 ↓1。
  - **#70**(`cause-crossing` 3 → 0): 交差 3 → 1・折れ −2。高さ 263 → 282(+7%)。**#75**(canvas): 交差 4 → 2・折れ 60 → 38。高さ 465 → 552(+19%)。
  - **#75 の「5 通り」**: 探索は 15 通りを数え(`tried`)、そのうち 9 通りは予想(`proxy`: 交差の予想が最良より多い並びは配置しない)で飛ばされ、**配置したのは 5 通り**。5 通りのうち 3 通りが高さだけで落ち(交差 2〜3 の候補。高さ +61〜+87)、残りは良くない。`PATIENCE_QUIET` = 14 は飛ばした並びも数えるので、改善が 1 つも見つからない図は 15 通りで止まる。main(U5 の前)の 11 通りとの差は、**U5 の前の版では測っていないので、この差の理由は未確認**(結論には使わない)。予想のふるいを外しても 1 枚(#80、交差 1 → 2)しか変わらず、害は小さい。つまり #75 の本体は**高さのふるい**で、探索の本数ではない。
- **層の座標の検査(`toc.ts:156`、`axisOf`)**: いまの main では**捨てる候補が 0**(幅 1800・canvas とも、理由が `axis` の候補は 0 個)。トラックで隙間の大きさを決める版(Q4)に変えたときだけ、#7(交差 1 → 5)・#33(7 → 16)で候補が落ちる。層の**順位**(座標の値を並べた順位)で比べる版にすると、トラック版でも #7・#33 は main と同じ点列に戻る(138 + 80 枚のうち 136 + 80 枚が同じ)。層の番号を渡す必要は無い(座標の順位で足りる)。
- **打ち切り(give-up/patience)**: 探索した 113 枚のうち **109 枚(96%)が `PATIENCE` で終わる**(中央値 19 通りを数えて止まる。待たなければ 43 通り)。待たない(1000)と、交差の合計が 344 → 335・183 → 179、変わる図は 10 + 4 枚(交差が減る図は 4 + 2 枚)。**費用は大きい**: 幅 1800 の 138 枚で約 +70%(並列に走らせた測定時間)、60 節で 2.2s → 8.5s(×3.9)。**配置した数だけで待つ**(飛ばした並びを数えない)版は、変わる図が 6 + 3 枚(交差 344 → 342・183 → 180)。高さの交換と合わせると 60 節 3.2s・120 節 10.8s(2.2s・4.4s から。×1.5・×2.5)。得に見合わない。
- **報告の図の点 1(5 つの交差。fixture の節名で書く)**: 5 つの交差のうち 4 つは、下の根本原因 r5・r6 から結果 u3 まで 3 層を飛ぶ 2 本の縦の線が、r1 → e7 と e2 → e4 の長い横の線を横切るもの(利用者の指した 3 つの箱は、fixture の r5・r6・u3 に当たると読んだ)。残り 1 つは e2 → u2 と e3 → u3。
  - **提案(r5・r6 を u3 の下の真ん中へ)を、探索が届く範囲で試した**: 書く順を 8 通りの乱数の種から山登りで 800 回ずつ(探索なし)・250 回ずつ(探索あり)動かした(合計 8400 配置)。**交差は 5 より減らなかった**(探索なしの出発点は 6、5 に届く)。
  - **なぜ探索が見つけないか**: 層の中の並びは、書いた順を種に、重心法の掃引 4 回と隣どうしの入れ替えで決まる(`graph-layout.ts` の 4)。**書いた順を変えても、この手続きが出す並びは限られる**。ランダムな 3000 通りの書き順に対する層の間の交差の予想(`proxy`)の最小は 5(現在の並びは 6)。同じ層・同じ辺で、層の中の並びを直接焼きなまし(60 回 × 6000 手)で探すと **2 まで下がる**(層の番号は図から取った。並びは r5・r6 を右端へ寄せ、u3 を右端へ置く別の全体の形で、「真ん中」ではない)。**この 2 は層の間の交差だけの下限で、ポートや AND の弧を含む経路の交差は未確認**(並びを強制する実験は、ダミー節の名前の対応が合わず途中で止めた。一部だけ強制した図は交差 4・`cause-crossing` 2 で、結論は出せない)。したがって、「探索の範囲の問題」より「探索が並びを動かす手段の問題」(書く順を種にした局所の改善だけ)。層の並びそのものを探す(例: 層ごとの並びを直接動かす焼きなまし)のは、ADR 0073 の範囲外の提案(論点 Q3)。

### Q4: トラックで数える `crowdOf`・`corridorLoad`

順序探索の変更(Q3: 高さの交換・層の順位の検査・組を比べる)を入れた上で測った。

| 版 | 幅 1800 | canvas |
|---|---|---|
| 隙間の大きさを `trackLoad` で(`corridorLoad`) | 現在の層の座標の検査では #7(1 → 5)・#33(7 → 16)が悪化し、**#101 が幅に収まらずエラー**(U4c が持っていた「広げて収まらなければ広げる前の隙間」の戻しを移していない)。層の順位の検査では 136 / 137 枚が同じ(**ほぼ何も変えない**) | 同じ(#7・#33。層の順位で 80 / 80 枚が同じ) |
| `crowdOf` を `min(trackLoad, 今までの数)` に | 組が増える図が **3 枚**(#85 1 → 2、#117 0 → 1、#142 1 → 2)。組を比べる版でも #85・#142 が残る(組が増える図 2 枚)。点が数 px 動く図は 97 枚(138 のうち) | main に対しては悪化する図 0。順序探索の変更の上では、増える図 1 枚(#53)、減る図 1 枚(#3)。組を比べる版では #34・#53 が増える(2 枚) |

- 隙間の大きさ(`corridorLoad`)をトラックにしても、**実 CRT では何も得られない**(U4c の結論のとおり)。層の順位の検査なら害もない。`crowdOf` の方は、順序探索を直しても「図ごとに悪化 0」を満たせない。
- **勧め**: やらない(ADR 0073 の範囲外)。層の順位の検査だけは、探索の変更として入れる(将来トラックの隙間を入れても壊れない)。

### Q5: AND の矢印の段差(点 2)

原因は予想どおり: `align`(`direct` が `groupOf` のある矢印を除く)が AND の矢印を直線にせず、尾の口は箱の真ん中、頭の口は組の端(D3)なので、1 つの口の幅(22px、canvas 28px)の段差が残る。fixture と報告の図で pre2 → e1・r4 → u5 の 2 本(どちらも 28px、折れ 2)。

2 つの試作(捨ての branch。`probe.patch` の `andAlign`):
- **A: `align` に AND の矢印も通す**(両方の口を 1 つの高さに寄せる)。**B: 頭の口は動かさず、尾の口だけを頭の高さへ寄せる**(`align(i, tailOnly)`)。どちらも採る条件は直接の矢印と同じ((交差, 折れ)が厳密に良くなる、並走が増えない)に、AND の中の交差が増えない条件を足した。

| | 報告の図・fixture | 乱数(幅 1800 / canvas) | 弧・口 |
|---|---|---|---|
| main | 折れ 56、段差 2 本(28px)、交差 5 | 折れ 3770 / 2190 | 見える隙間 10.2px、弧の切れ目 30px |
| A | 折れ 50(−6)、段差 0、交差 5、組 0 | 折れ −68(29 枚が減る) / −42(18 枚)、交差・`cause-crossing`・`loose` は図ごとに増えず。組は canvas で 3 図が動く(↑2 ↓1)。高さ +35(1 枚) | 隙間 10.2・切れ目 30(同じ)。**頭の口の間隔が一部変わる**(最大 103 → 116) |
| **B** | 折れ 52(−4)、段差 0、交差 5、組 0 | 折れ −58(26 枚が減る) / −40(18 枚)、同上 | 隙間・切れ目・口の間隔とも**変わらない** |

- 試作 B 単独の費用の差は無い(60 節 2.16s、120 節 4.35s)。`examples/toc-*` は、この提案の全部入りの版(高さの交換・組を比べる・B)で 9 枚が動き(8 枚は折れが減る(−2〜−4)、`toc-nbr` は点だけ)、**golden が動く**(`toc-hop` は折れ +2・組 1 → 0)。
- **勧め**: B(尾の口だけを動かす。D3 の頭の口と弧は変えない。ADR 0073 D3)。

### Q6: 点 4(箱の上の辺から並んで出る 3 本)

**利用者の回答(2026-11-21)で、点 4 は取り下げられた**。線は e3 → u2 ではなかった(最初の読みは外れ)。利用者が指していたのは、**ある箱の上の辺から並んで出る 3 本の矢印**だった。fixture の id に直すと、**e2 の上の辺から出る 3 本**(左から e2 → e4、e2 → u2、e2 → e3。上の辺の x = 1413・1441・1469)。

- U4 の時点では、この 3 本の間隔が約 20px で、入る矢印のように見えた。U5(canvas の倍率)の後は 28px(口 1 つ分 × 倍率)で、読めるようになった。利用者はこれで点 4 を取り下げた。
- 真ん中の線(e2 → u2 の縦の run、x = 1441)は、箱の左上の角の近くを通り(どの箱かは確かめていない)、e3 から出る横の線(e3 → u3、y = 871)を横切る。**この交差は、5 つの交差のうちの 1 つ**(e2 → u2 × e3 → u3)で、点 1 に属する(Q3 の点 1 を見よ)。
- 同じ間隔(28px)で並ぶ組は fixture に 17 組ある(口の間隔どおり)。これが点 4 の見え方の原因だったので、新しい作業は無い。

### Q7: `edge-parallel` を causeTree 以外へ(`origin` の検査を外した場合の件数)

乱数の図 100 枚ずつ(幅 1800)と `examples/`:

| 図 | 指摘が出る図 | `examples/` |
|---|---|---|
| pdpc | 19 / 100 | `qc-pdpc` 0 |
| relationDiagram | **68 / 100** | `qc-relation` 1 |
| whyWhyTree | 0 / 98 | `why-why` 0 |
| causeTree(参照) | 3 / 100 | — |

relationDiagram・pdpc は D3・D4(トラック)が効かない図で、ポートの間隔で近づくのは設計どおり(`rules.ts` の説明)。広げても利用者が直せない指摘になる(68%)。whyWhyTree は 0 件で、広げても何も変わらない。**勧め**: 広げない(ADR 0073 D6)。広げるなら、D4 を pdpc・relation に入れてから。

### Q8: 最終の数値

U0 の fixture(報告の図と同じ指定。canvas 2600、`minText: 18`)の完了の基準:

| 項目 | 基準 | 既定(alap) | asap(`layer: 'asap'`) | `density: 'compact'` | canvas なし |
|---|---|---|---|---|---|
| 折れの最大 | ≤ 4 | 4 ✓ | 12(基準の対象外) | 4 ✓ | 4 ✓ |
| 倍率の線の間隔の組 | 0 | 0 ✓ | 0 ✓ | 0 ✓(0.75 の間隔) | 0 ✓ |
| `cause-crossing` | 0 | 0 ✓ | 2(U4b の入力どおり) | 0 ✓ | 0 ✓ |
| `loose` | 0 | 0 ✓ | 0 ✓ | 0 ✓ | 0 ✓ |
| 並走の最小間隔 ÷ `minText` | ≥ 0.9(compact ≥ 0.7) | 1.00 ✓ | 1.00 ✓ | 0.78 ✓ | (14px 線。比 1.0) |
| 弧の見える隙間 | ≥ 0.4 × `minText` = 7.2 | 10.2 ✓ | 10.2 | 10.2 | 7.6(`minText` 14 の 5.6 以上) |
| 弧の切れ目 | ≥ `2 × portStep − 2 × AND_REACH` = 30 | 30 ✓ | 30 | 30 | 24 ✓(22 × 2 − 20) |
| 交差(全体)/ 高さ | — | 5 / 1818 | 9 / 1689 | 5 / 1566 | 5 / 1384 |

- 報告の図の実ファイルも、fixture と同じ値(上の全項目が一致。交差 5、折れ 56、最大 4、`cause-crossing` 0)。
- `minText: 14` は canvas なしと同じ(倍率 1)。**`minText: 24`(canvas 2600×2400)は倍率を掛けた図が収まらず、倍率なしで描かれる**(`cause-line-scale-dropped`。組 23、間隔 ÷ `minText` = 0.58)。完了の基準は `minText` が大きいほど満たしにくい(幅の予算の問題)。
- 乱数の CRT(幅 1800 の 138 枚 / canvas 80 枚)の合計: 交差 344 / 183、折れ 3770 / 2190、組(14px / 18px)43 / 30、`cause-crossing` 35 / 19。**U5 の注記の canvas の未達(#0・#4・#75)は、いまも残る**(#0・#4 は 18px の組 0 → 1・1 → 2、#4・#75 は交差。#75 は Q3 の高さのふるいが本体)。
- 費用(3 回の最小、手元の機械): 60 節 96 本 **2.26s**、120 節 200 本 **4.44s**(目標 2.0s・4.0s にはあと約 11〜13%)。Q1 のとおり、D12〜D14 を外しても差は 2% 以内。順序探索の変更の費用: 高さの交換だけなら 2.2s / 4.2s(測定の幅の内。ADR 0073 影響)。待つ数を増やす版は 3.2s / 10.8s。

### U6 のまとめと残り

- 完了の基準は、fixture・報告の図で**満たしている**(上の表)。乱数の「図ごと」の未達は、高さの交換(Q3)・組を比べる(Q2)で縮むが、ゼロにはならない(高さの交換と組を比べる版でも、組が増える図が幅 1800 で 4 枚、canvas で 2 枚)。
- 残りの作業は **ADR 0073**(順序探索の採点と打ち切り・高さの交換・組を比べる・AND の段差・D12〜D14 の整理・`edge-parallel` の範囲)に移す。ADR 0070 は、U0〜U5 の実装と U6 の測定で閉じる。

## 未決

U6 の測定(「U6 測定結果」)で、次のとおりに整理した。残りは ADR 0073 で決める。

- D3・D4・D7・D8 を pdpc・relationDiagram・whyWhyTree へ広げるか(pdpc は外周の戻り辺の曲がり `turnOuter` を割り当てに入れる設計が要る)。**U6 の後も未決**(ADR 0073 の範囲外。`edge-parallel` を広げることも、これが決まるまで広げない: Q7)。
- asap の最終の図が素の案になった経路(`pick0` の後の `sharing`・並びの再探索・fit のどこで決まったか): **追い切っていない。D1 で前提条件のある CRT が ALAP になれば報告の図では問題にならない**(変わらず)。
- D12〜D14 のずらしを D4 の後も残すか: **測定した(Q1)**。D14 は外してよい(最終の図を動かさない)。D12・D13 は、順序探索に入る条件(`movedAside`)を通して #26 などに効いているので、ADR 0073 U1〜U2 の後に測り直して外す。
- (ADR 0073 U4、2026-11-22 の注記)上の D12〜D14 は、U1〜U3 の後に測り直した結果、**3 つとも残す**。D14 は 2 / 436 枚を動かし(#33 は厳密に悪化)、D12 は 7 + 3 枚、D13 は 0 + 1 枚を動かして、悪い値が出る。D12・D13 の効きは `movedAside` の入り口ではなく、探索が配置する各案の経路を通る(入り口は 0 枚)。
- 順序探索の高さのふるい(Issue #397): **測定した(Q3)**。ふるいで捨てた、より良い候補が出る図は、幅 1800 の 14 / 138 枚、canvas の 10 / 80 枚。「高さと交差の交換」(交差が減るときだけ、+25% まで)が、ふるいを外した版と同じ利得(交差 −7%・−6%)で、費用は測定の幅の内(ADR 0073 影響)。ADR 0073 D1(高さの最後の key・canvas の再配置の順も決定済み)。
- 順序探索の「同じ層」の検査(`toc.ts:156`): **測定した(Q3・Q4)**。main では捨てる候補が 0。座標でなく層の順位で比べる形に直す(ADR 0073 D1)。トラックによる隙間の大きさ(`trackLoad`)は、直しても実 CRT で得が無い(ADR 0073 の範囲外)。
- 並走の組を `better()` に入れる(D5 の記録): **測定した(Q2)**。ADR 0073 D2。
- AND の矢印の段差(点 2): **試作した(Q5)**。ADR 0073 D3。
- `edge-parallel` を、ほかの自動配置の図へ広げるか: **測定した(Q7)**。広げない(ADR 0073 D6)。
- 隙間ごとの `levelGap`(混む隙間だけを広げる): 変わらず未決。`graph-layout.ts` に手が入るので、D4 で図が高くなる例が出たら別の ADR で。
- D8 の 0.4 倍・D7 の完了の基準 0.9 倍の係数: U6 で fixture と報告の図を測り直し、そのままで基準を満たすことを確かめた(Q8)。`minText` が大きい図(24)は、倍率を掛けた図が収まらず倍率なしで描かれる(基準の対象外)。
- 点 4(箱の上の辺から並んで出る 3 本): **利用者が取り下げた**(U5 の後は 28px 間隔で読める。Q6)。残っていた交差(e2 → u2 × e3 → u3)は点 1 に属する。
- 点 1(5 つの交差。下の根本原因 r5・r6 が u3 へ 3 層を飛ぶ線が 4 つ、e2 → u2 × e3 → u3 が 1 つ): 書く順を動かす探索では 5 より減らない(Q3)。層の並びそのものを探す案は ADR 0073 の論点。 **ADR 0073 U5 で測った**: 下限の並びを強制して経路を通すと、点 1 の交差は 5 → 2(下限の 2 に届く)。推奨は、スパイクと別の ADR を始めること。

## 改訂履歴

- 2026-11-20 第 1 巡(Opus レビュー `docs/adr/0070-opus-review-round1.md`、Major 6・Minor 8・Nit 3)を反映: M1 D3・D4 の範囲を `causeTree` の帯に限り、pdpc・relationDiagram・whyWhyTree のバイト単位の不変をテストに(U0)。M2 D11 を D4 に吸収、detour をトラックに合わせる、後段の採否に `LANE` 未満の並走を増やさない条件。M3 D3 は AND の組の隣だけ広げる。M4 D7(canvas の倍率)と、並走の間隔 ÷ `minText` の完了の基準。M5 弧と矢じりの隙間を実測し D8 と完了の基準に。M6 CRT の既定は前提条件だけの ALAP。Minor: 11 ファイル、`crowdOf`、区間の両端の伸ばし、hop、fixture、U4 の 3 分割、`edge-parallel` を `causeTree` だけに、D3 の広げ幅の固定。Nit: 「同じ軸」、toc-compact の a3、`pick0` の記録の手順。alap の 2 つの交差は、レビューの経路の確認で D4 で解けると分かったので未決から外した。
- 2026-11-20 第 2 巡(Opus レビュー `docs/adr/0070-opus-review-round2.md`、Major 2・Minor 6・Nit 2、条件付き承認)を反映し、状態を承認にした: MA 頭の手前の最後の run の 5 つの下限を U3 で弧の深さから求め、弧が描けることを倍率 1・1.29 でテスト。MB `keep` を link の上の不動点 M の補集合にし、循環つきの CRT のテストを足す。Minor: D7 の倍率の下限 1、経路の間隔 16 か所の表と U5 での扱い、`GAP` を倍率つきレーンの 2 倍以上に、U0 は golden の差分で、`LaidOutCause` の `origin`(U2)、hop の `and-arc` の範囲の広がりは受け入れる効果とする。Nit: D8 の弧の位置の書き方、`tracks` のとき `sharing()` の `laneShare` の案を作らない。
- 2026-11-21 U4b 第 1 巡(PR #396 のレビュー、Major 1・Minor 6・Nit 5)を反映: D4 に「範囲にある」の読み方(交差の条件との一致)、`headRun` に置く最後の曲がり、main の `lastTurn` を基準にすること、実装メモ(asap の交差は U4c、順序探索の打ち切りは U6)を追記。完了の基準の折れを「(交差, 折れ)が main より悪くならない」に、費用を実測に直した。
- 2026-11-21 U4c(`corridorLoad`・`crowdOf` を `trackLoad` で数える、後段の採否に `gainsRunPairs`、detour をトラックに合わせる)を実装し、D4 に実装メモ(隙間のトラック数・幅に収まらない図の扱い・後段の採否と detour・D8 の `and-arc` の判断・asap の `cause-crossing` の原因・費用)を追記した。D4「後段の処理も間隔を壊さない」の 1・2 を実装した。
- 2026-11-21 U4c の第 1 巡(PR #398 のレビュー、Major 1・Minor 6・Nit 3)を反映: 隙間の大きさを `trackLoad` にしない(M1。原因は高さのふるいでなく「同じ層」の検査)、完了の基準の折れの書き方、ゲートが重なりを離す動きを採ること、U6 の入力を追記した。
- 2026-11-21 U4c の第 2 巡(PR #398 のレビュー、Major 1・Minor 3・Nit 3)を反映: `crowdOf` の `trackLoad` も外した(並走の組が 1 つの図で増える 5 枚。U5・U6 に回す)、完了の基準を図ごとに、ゲートの例外の上限を足した。
- 2026-11-21 U6(測り直し、PR 本文と「U6 測定結果」。lib/ は変えていない)を記録し、残りの作業を ADR 0073 に移した。PR #401・#402(canvas の高さからはみ出すときの倍率なしへの戻し)を D7 の U5 の実装メモに追記した。
