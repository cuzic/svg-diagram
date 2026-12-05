対象: PR #560 `docs/adr-aside-search` @ 564a9397(base `main` 2e40c8cf)。ADR 0094(順序探索の候補では D12/D13 を省く)

# ADR 0094 レビュー(第 1 巡、Opus)

## 結論(先に)

方向(順序探索の候補では `aside` を切る)は、コードの上では 1 か所で入れられる。`noDetour` は順序探索の配置をちょうど言い当てている。ただし、測ってみると、ADR の前提と受け入れの基準に、オーナーが方針を考え直すべき事実が 2 つある。

- (M1) D1 は、MCP の PR #40 の重い図のうち「同じ原因ツリー ×4、canvas」(found39 の #4)をまったく速くしない(Node で 15.4 → 15.2 秒、出力も同じ)。試作 perf-f-p4 でこの図が速かったのは、捨てた `fitLineScale` の近道のおかげである。その近道を範囲外にしたままだと、D3(3.5 秒)には届かない。
- (M2) 試作 (a) は、ADR 0075 のテストの図(乱数の CRT 300 + 150 枚)で、すでに D2 の基準を破っている。交差の合計が増え(+10・+5)、図ごとの交差 +2 の上限も超える(幅 1800 の #50 で +9、canvas の #89 で +3)。変わった 9 枚のうち 8 枚で、4px 未満の重なりが 0 → 1 になる。この取引は、ADR 0073 U4 が「D12・D13 は残す」と決めた理由そのもの(ADR 0016 D12 の注記)である。

残りの Major 3 件は、仕様の書き漏らしである。ADR 0075 D3 の 2 段の選びに合わせて D1 を書き直すこと、`straighten: false` の扱い、既存のピンのテストをどう直すか。どれも文言の修正で済む。

## 確かめたこと(コードと測定)

- **`aside` が走る所**: `aside` の既定は `!plainRoutes`(`lib/toc.ts:472`)。`plainRoutes` を true で渡す呼び出しは lib に無い(`layoutCauseBandOnce` の引数だけで、使うのはテストだけ)。つまり今は、すべての配置で D12/D13 が走る。D12 は `sharing` から呼ばれ(`lib/layered-route.ts:1195`・`:1198`)、`aside(a)`(`:1183`)が `build(opts, laneShare, true, near)` で 2 回目の配置を作る。D12/D13 の試行のループは `routeOnce` の中にある(`:961` 以降)。`o.aside === false` なら、`sharing` は D12/D13 を飛ばす。
- **`noDetour` は順序探索の配置をちょうど言い当てる**: `noDetour = true` の `once` は 4 か所ある。`base`(`lib/toc.ts:93`。`straighten: false` のときは `first` そのもの)、並びの候補(`:151`)、行の候補(`tryRows`、`:118`)、2 回目の行の探索の読み取り(`:168`)。`noDetour = false` は 2 か所ある。`first`(`:81`)と、最後の作り直しの `detour()`(`:175`。`foundMain`・`foundRows`)。
- **ほかの呼び出し元**: 帯の入口は `layoutCauseBand` → `layoutCauseBandAt` だけ(`lib/layout-cause.ts:18`)。倍率の線を外す再試行(`lib/toc.ts:58-62`)、`density` の再試行(`:64-73`)、canvas の `fitLineScale` の全体の配置し直し、デッキ、pptx の書き出しは、どれも `layoutCauseBandAt` を丸ごと呼び直す。だから、D1 の効き(と出力の変化)は再試行のたびに同じように掛かる。ADR が書いていない副作用は見つからなかった(m2 は除く)。
- **変わらないと言う図**: pdpc・relationDiagram は `band.base !== undefined` で、探索の前に `first` を返す(`:85`)。探索に入らない図は `:86` で `first` を返す。どちらも変わらない。whyWhyTree は探索に入る(`layerFrom` は探索を止めない)。ただし、リンクは 1 本ずつなので AND の組が無い(`lib/dsl/diagrams.ts:49`、`prepareCause` の `froms.length > 1`)。組が無ければ D12/D13 は何もしない(`parallels` = 0、`heads` が空)。AND の無い図も同じ理由で変わらない。**ADR の「変わらない」の一覧は正しい**。ただし `straighten: false` は別(M4)。
- **行の探索と `aside`**: `rowSearch` の結果は、最初の `layoutLayered` の呼び出しだけが書く(`lib/graph-layout.ts:542`。`!opts.rowSearch.result`)。`aside` の 2 回目の配置は、行の探索の結果を変えない。一方 `forceRows.took` は、呼び出しのたびに上書きされる(`:540`)(m2)。
- **キャッシュ**: main の `routeOnce` のキャッシュ(`crossCache`・`runCache`・`stageMemo`)は、1 回の経路づくりの中で閉じている。`aside` を鍵に持つキャッシュは無い。PR #559 の `routeMemo` は、要求の中で配置をまたいで共有され、鍵は矢印の中継点である。`aside` を鍵に入れる必要は無いと読んだ。ただし、効きの見込みについては m5 を見ること。
- **試作の中身**: `perf-f-p4/lib` は、`perf-f-p1/lib` に `toc.ts:472` の 1 行を足したものである。ただし p1 も p4 も、main と比べると `lib/layout-cause-fit.ts` が違う(捨てた `fitLineScale` の近道)。そこで私は、main(2e40c8cf)の lib に 1 行だけを足した版を作って測った(`aside: !plainRoutes && !noDetour`。以下「main+(a)」)。

### 測定 1: 時間(Node、`perf-f-bench/case.mjs`、各 1 回、負荷 10〜16 の機械)

| found39 | 図 | main | main+(a) | 出力 |
|---|---|---|---|---|
| #0 | export 1 cause tree | 10.1 s | 5.8 s | 同じ |
| #1 | render 2-4 cause trees | 7.9 s | 5.0 s | **変わる** |
| #2 | render 1 cause tree, canvas | 13.2 s | 4.1 s | 同じ |
| #3 | render same tree ×4, no canvas | 20.0 s | 8.3 s | 同じ |
| #4 | render same tree ×4, canvas | **15.4 s** | **15.2 s** | 同じ |
| #5 | export 2 cause trees in 30 nodes | 8.1 s | 5.5 s | **変わる** |
| #6 | export cause tree + 4 pdpc | 4.4 s | 4.1 s | 同じ |
| #7 | refused: same tree ×4, canvas | 42.7 s | 31.0 s | (断る) |
| #8 | refused: export cause tree + 4 pdpc | 9.9 s | 5.4 s | (断る) |

ADR の表の 3 つの図(#2・#3・#0 に当たる)の「1.7〜2.6 倍」は、ほぼ再現した(1.75・2.4・3.2 倍)。#4 は速くならない。`perf-f-bench/inst-4785.txt` の計装の値でも、#4 の `aside` は 26.7 秒のうち 0.25 秒、#7 は 63 秒のうち 2.3 秒しかない。時間は `fitLineScale` の再配置 4 回(`lsRetry: 4`)と行の探索に使われている。`perf-f-bench/ab.txt` では、#4 は p2(近道だけ)で 6.6 秒、p4 で 6.7 秒である。つまり、試作で #4 が速かったのは近道のおかげだった。

### 測定 2: 出力(ADR 0075 のテストと同じ図。`test/helpers/random-crt.ts`、種 4711、幅 1800 の先頭 300 枚(描けるのは 286 枚)、canvas 2400×1800 の先頭 150 枚。基準は `test/fixtures/crt-layer-order-pins.json` の main の行)

| | 変わる図 | 交差 | `cause-crossing` | AND の交差 | 組 | 折れ | 高さ | 4px 未満の重なり | 配置の数 |
|---|---|---|---|---|---|---|---|---|---|
| 幅 1800 | 6 / 286 | 合計 +10(増える図 2) | −5 | −5 | −2(増える図 4) | +20 | −59 | +4(増える図 5) | 4210 → 4415 |
| canvas | 3 / 150 | 合計 +5(増える図 2) | −2 | −2 | +2 | +2 | +17 | +3(増える図 3) | 2484 → 2613 |

図ごとの値(main からの差)は次のとおり。
- 幅 1800:
  - #50: 交差 +9、AND −1、折れ +6、重なり +1
  - #83・#170・#294: AND −1、組 +1、重なり +1
  - #234: 交差 +1、AND ±0
  - #289: AND −1、折れ +6、重なり +1
- canvas:
  - #22: AND −1、重なり +1
  - #83: 交差 +2、AND −1、高さ +17、重なり +1
  - #89: 交差 +3、AND ±0、重なり +1

既存のテストのうち、落ちるのは 3 つである。`test/cause-layer-order.test.ts` の 2 つ(幅 1800 の #50 と canvas の #22 で「4px 未満の重なり 0 -> 1」。最初の失敗で止まるので、ほかにもある)と、`test/cause-order-pins.test.ts` の canvas の P3(#83 の `laneStep` のハッシュ)である。cause・toc・crt・why・pdpc・relation の名前を持つほかの 23 個のファイル(350 個のテスト)は通る。

## 指摘

### Major

**M1. D1 では MCP の PR #40 の「同じ原因ツリー ×4、canvas」が速くならない。D3 の目標に、D1 と #559 だけでは届かない見込み**(オーナーが考え直すべき事実)
- 根拠: 測定 1 の #4(15.4 → 15.2 秒、出力は同じ)。`inst-4785.txt` では、#4 の `aside` は 0.25 / 26.7 秒、#7 は 2.3 / 63 秒だった。`ab.txt` では、#4 の短縮は p2(近道だけ)と p4 で同じだった。背景の「時間の大半は D12/D13 にある」は、ADR の表の 3 つの図にしか当てはまらない。#4 と #7 では、時間の大半は `fitLineScale` の再配置(帯 4 つ × 4 回)と行の探索にある。それなのに ADR は「canvas の配置し直し(`fitLineScale`)の回数」を範囲外にしている(ADR:7)。#559 の 1.2〜1.8 倍を足しても、#4 は Node で 8〜13 秒の見込みで、3.5 秒には遠い。
- 直し:
  - 背景の表に #4(と #7)を足し、「D1 はこの図には効かない」と書く。
  - D3 の前に、オーナーの判断を仰ぐ項を置く。`fitLineScale` の再配置の回数(または近道。p2 の版は eq5 の 48 図で出力が同じだった)を、この ADR の範囲に入れるか。それとも D3 の目標から #4 型の図を外すか(断る・`cpu_ms`)。
  - D3 の「届かなければ」は、今の見込みでは「ほぼ確実に届かない」になる。そのことを ADR に書く。

**M2. 試作 (a) は、ADR 0075 の図で D2 の基準をすでに破っている。この取引は、ADR 0073 U4 が D12・D13 を残した理由と同じである**(オーナーが考え直すべき事実)
- 根拠: 測定 2。
  - 「合計で交差が増えない」を、幅 1800 で +10、canvas で +5 と破る。
  - 「図ごとの交差 +2 まで」を、#50(+9)と canvas の #89(+3。AND の交差も減らない純粋な悪化)が破る。
  - 変わる 9 枚のうち 8 枚で、4px 未満の重なりが 0 → 1 になる。重なりは D2 の表にも基準にも無い。ADR 0070 U4c は「重なりを作らない」、ADR 0075 D3 は「最終の図の重なりは main 以下(構成による保証)」とした値である。
  - ADR 0016 の D12 の注記(ADR 0073 D5、U4 の測り直し)は、「切ると幅 1800 の 7 / 286 枚・canvas の 3 / 150 枚が変わり、良くなる値(`cause-crossing`・AND の交差)と引き換えに悪い値(4px 未満の重なり・組・折れ・高さ・交差)が出る。効きは探索が配置する各案の経路を通る」と記録している。D1 (a) はこれをほぼそのまま再現する。ADR 0094 はこの記録に触れず、「図ごとの悪化 0」で D12・D13 を残した決定を事実上ひっくり返している。
- 直し:
  - 背景か D2 に、この ADR 0073 U4 の記録と測定 2 の数を書く。そのうえで、「図ごとの悪化 0」をやめて、どの悪化を受け入れるのかを決める。
  - D2 の基準を、探索の点数の辞書式の順(AND の交差が先。ADR 0073 D1-3 は「交差が増えてよいのは AND の交差が減るときだけ」)と食い違わないように書き直す。例: 「AND の交差が減らない図では、交差は増えない」「AND の交差が減る図の交差の増加は列挙して描く」。
  - 表と基準に、4px 未満の重なり(`parallelRuns(·, 4)`)と `cause-crossing` を足す。
  - (b) はまだ測っていない。(b) が重なりを戻せるかを U1 の最初に測り、(a)・(b) のどちらも基準を満たさないときの道(止めて伺う)を書く。

**M3. D1 の「最後に比べる 3 つ」は古い。今は ADR 0075 D3 の 2 段の選びである。(a)・(b) が何に掛かるのかが決まっていない**
- 根拠: `lib/toc.ts:183` の `pickTwoStage(first, [foundMain, mainPick.t], rowsWon ? [foundRows, best] : [], …)`。D12/D13 なしで採点した図は、`mainPick.t`(M の段)だけでなく、`best`(行の候補。R の段)もある。`mainPick.t` が `base` そのもののこともある。さらに、R が M を置き換える条件 `ovOf(t) <= ovOf(m)`(4px 未満の重なり)と、`tryRows` の `overlapsOf(t) > overlapsOf(pool.best)`(`:123`)も、D12/D13 の有る図と無い図を比べることになる。(a) では、`mainPick.t` や `best` が選ばれると、**出力の図は D12/D13 を一度も通らない**。D1 の 2 つ目の点(作り直しでは今と同じに掛ける)を読むと、出力にはいつも D12/D13 が掛かるように読めるが、そうではない。ADR 0075 D3 の「最終の図の重なりは main 以下」の保証も崩れる(測定 2 の重なり +1)。
- 直し:
  - D1 を `pickTwoStage` の言葉で書き直す。M の段 = `first`・`foundMain`・`mainPick.t`、R の段 = `foundRows`・`best`。
  - (b) の「1 回掛ける」を、R の `best` にも掛けるのかを決める。どの引数で配置し直すのかも書く(候補と同じ `noDetour`・`sameFit`・`tailOff`・`layers`/`force` で `aside` だけを入れるのか)。
  - (a) の影響に「出力が D12/D13 なしの図になりうる」と書く。
  - ADR 0075 D3 を関連に足し、その保証が変わることを注記する。

**M4. `straighten: false` の帯では、最後の作り直しが無い。D1 の試作のままだと、出力が D12/D13 なしの図になる**
- 根拠: `straighten: false` では、`base = first`(`lib/toc.ts:93`)。固定の 7 つの並びは `noDetour` で配置され(`:151`)、最後は `return best`(`:173`)で、`detour()` も `pickTwoStage` も通らない。一方 D12/D13 は `straighten: false` でも走る(`tracks` が false なので `sharing` → `aside(chosen)`、`lib/layered-route.ts:1198`)。試作の `aside: !plainRoutes && !noDetour` は、この帯の候補でも D12/D13 を切る。並びが `first` に勝てば、出力から D12/D13 が消える。`straighten: false` は「古い図へ戻る道」(`:128` のコメント)なので、黙って変わるのはよくない。ADR は `straighten: false` に触れていない。
- 直し: 2 つのどちらかを ADR に書く。
  - `aside: !plainRoutes && !(noDetour && straighten)` にして、`straighten: false` は今のままにする。`detour: straighten && !noDetour` と同じ形になる。
  - `straighten: false` でも切ると決めて、影響とテストに足す。

**M5. 既存のピンのテストが落ちる。その直し方が ADR に無いので、テストの約束を黙って緩めることになる**
- 根拠:
  - ADR は「`test/cause-order-pins.test.ts` の固定の図 #83 のハッシュが変わる」とだけ書く(ADR:45)。
  - 実際には、`test/cause-layer-order.test.ts` の 2 つのテストも落ちる(測定 2)。このテストには、D1 と根本で両立しない約束がある。
    - 「図が main と違うのは、行の候補が main の選びを置き換えたときだけ」(`:59-60`)
    - 図ごとの P1(重なりを含む)
    - 変わらない図の `deepEqual`
    - 配置の数 main + 4 まで
  - `cause-order-pins` の P1(AND の交差が図ごとに増えない)と `x.pairs === n[4]`(組はピンのとおり)も、D2 の「+1・+2 まで」と食い違う。
- 直し: U1 のテスト方針に、次の 3 つを書く。
  - (1) ピン(`crt-random-pins.json`・`crt-layer-order-pins.json`)を、どの版の値で作り直すか。
  - (2) どの約束を残し、どれを D2 の基準に置き換えるか。少なくとも次を決める。
    - 「AND の交差が減らない図で交差が増えない」
    - 重なり
    - `lineScaleDropped`
    - 高さ 1.25 倍
  - (3) 「図が変わるのは R が置き換えたときだけ」の約束を、D1 の後にどう言い直すか。例: 「D12/D13 を掛けた順序探索と同じ図か、D2 の表に載る図」。

### Minor

**m1. D2 の比べる図の集まりが決まっていない。数も合わない**
- 「ADR 0073 のピンの図(幅 1800 の 138 枚、canvas の 80 枚)」とあるが、138・80 は `scripts/crt-u6-measure/random-crt.ts`(ID つきのラベル)の測定の数である。ピンのテストの生成器(`test/helpers/random-crt.ts`、ラベルは「あ」)では、描ける図は 142 枚になる(ADR 0073:301)。ピンに載るのは幅 1800 の 61 枚と canvas の 40 枚だけである(`crt-random-pins.json`)。
- 「AND の多い乱数の原因ツリー(200 枚以上。AND の組 3〜15、デッキを含む)」には、生成器・種・canvas の大きさ・デッキの作り方が無い。
- 直し: 次のどちらかを書く。
  - ADR 0075 と同じ集まり(`test/helpers/random-crt.ts`、先頭 300 / 150 枚。基準の値はすでに `crt-layer-order-pins.json` にある)。
  - AND の多い図の生成器と種を `scripts/` に置き、その名前を書く。

**m2. 候補だけでなく `base` も D12/D13 なしになる。その影響が書かれていない**
- `base` は、探索の枠(`loose`・層)、高さの関門の基準(`base.h`)、プールの種である。`aside` は `loose` を増やさない(`worse` で退ける)ので、D12/D13 なしの `base.loose` は増えうる。そうなると、`inFrame` の枠が緩み、最終の選びでも `{loose: base.loose.length}`(`lib/toc.ts:183`)が使われる。
- 戻りの側(`selectSides`、`lib/layered-route.ts:1239`)と、outer か inline か(`lib/toc.ts:483`)も、`aside` の後の値で選ばれる。だから、経路だけでなく配置そのものが変わる候補もありうる。
- `tryRows` の `force.took` は「最後の `layoutLayered` の呼び出し」の値である(`lib/graph-layout.ts:540`)。`aside` の 2 回目の配置が無くなると、どの呼び出しが最後になるかが変わる。
- 直し: D1 に「`base` も対象」と書く。テストに、`loose` が増えた `base` の場合と、`force.took` が main と同じであることを足す。

**m3. 引用の誤りと、関連の漏れ**
- 「ADR 0035 D3(探索は経路探索を切った図で採点し、最後に作り直す)」とあるが、その決定は ADR 0035 **D2** である(0035:31-32)。D3 は経路探索そのもの。
- 関連に ADR 0075 D3(2 段の選び)が無い(M3)。
- U1 の注記の先に、ADR 0075 も足す。

**m4. 試作の数字は、1 行の版で取ったものではない。割合も合わない**
- `perf-f-p4` は、`fitLineScale` の近道を含む(`layout-cause-fit.ts` の差)。D2 の「デッキ 114 枚のうち 15 枚、描画 119 枚のうち 3 枚」は、`eq-perf-f.tsv` と `eq-perf-f-p4.tsv` の比較である。私が数えると、共通はデッキ 120 枚(描けたのは 104)、描画 119 枚(描けたのは 62)で、違うのは 15 と 3 だった。114 は再現できなかった。
- 影響の「乱数の 7〜13%」は、15/114 = 13% と 3/119 = 2.5%(描けた図のうちなら 4.8%)に合わない。
- 直し: main に 1 行だけを足した版で測り直す。分母は「描けた図」にして書く。

**m5. D3 の測り方が決まっていない**
- 「MCP の PR #40 の測定の図」は、このリポジトリからは特定できない。found39.jsonl の 9 件だとすると、そこには断られる図(#7・#8)も入る。#7 は main+(a) でも Node で 31 秒かかる。Worker では、断りの文の前に CPU の上限で落ちる。
- 直し:
  - 図の一覧(spec)を ADR か `scripts/` に置く。
  - 断る図を数に入れるかを書く。
  - 回数と、何を採るか(中央値か最大か)を書く。
- #559 との重なり: #559 の `routeMemo` は、D12/D13 の試行で同じ隙間を何度も計算し直すところに効くと読める。D1 で試行が消えると、#559 の 1.2〜1.8 倍は小さくなりうる。足し算(掛け算)で見込まないこと。

**m6. テスト方針の穴**
- 「D12/D13 が走らないこと(回数で見る)」の回数を数える仕組みが、今は無い(`searchStats` に `aside` の項が無い)。何を足すか(`searchStats.asides` か、フック)を書く。
- 変異に次の 2 つを足す。
  - `straighten: false` の帯(M4)
  - (b) を R の `best` にも掛けたか(M3)
- 配置の数が増える(測定 2: 4210 → 4415、2484 → 2613、+5%)。D12/D13 なしの点数では、探索の打ち切りの数え方(`lastBetter`)が変わるからである。1 回の配置は軽くなるが、配置の数を費用の物差しにしているテスト(`cause-order-pins` の `laid <= main`、`cause-layer-order` の main + 4 と +30%)の扱いも、M5 で決める。

### nit

- n1. 「順序探索の候補(帯ごとに最大 60)」: `MAX_ORDERS` 60 に、`base`・行の候補 2 つ・読み取り 1 回が加わるので、最大 64 回になる。
- n2. 「探索に入らない図(最初の図 `first`)」: `first` は、探索に入る図でも最終の選びの種になる。「`first`(すべての図)と、探索に入らない図」と書き分ける。
- n3. `lib/toc.ts:83` のコメント「judged before the side-by-side runs are moved aside」は、今のコード(`first` は `aside` つき)と合わない。U1 で直すなら、触るファイルに書く。
- n4. 状態の行の「レビュー前」は、この巡の後に更新する。

## 確かめられなかった数字

- 背景の表(`routeLayered` の呼び出し数、D12/D13 の秒、試行 3,161・5,184・680)、「採られる試行 5.5%」「85%」「52 回のうち 36 回」「24 回」: 計装した版(`fcf5396b`)が要るので、測らなかった。ただし、表の 3 つの図で D1 の短縮が大きいことは、測定 1 と矛盾しない。
- Worker の 6.8〜13.9 秒・5.1〜7.0 秒・31.7 秒: ローカルの Worker は使わない約束なので、確かめていない。
- 「固定の 12 枚の spec は同じ」: どの 12 枚かが特定できず、確かめていない。

## 件数

- Major 5(M1 #4 は速くならず D3 に届かない、M2 D2 の基準をすでに破る・ADR 0073 U4 との矛盾、M3 2 段の選び、M4 `straighten: false`、M5 既存のピンのテスト)
- Minor 6(m1〜m6)
- nit 4(n1〜n4)

converged: no (Blocker 0 / Major 5 / Minor 6 / nit 4)
