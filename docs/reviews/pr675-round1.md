# PR #675 レビュー(1 巡目): routeStrip U1(ADR 0125 D1〜D10)

## Method

- `AGENTS.md`、`docs/adr/0125-route-strip.md`(D1〜D10、テストの計画)、`0125-opus-review-round1..4.md` を読んだ。
- `git diff origin/main...HEAD` のうち、`lib/route-strip.ts`・`lib/clock.ts`・`lib/dsl/route-strip.ts`・`lib/emit-route-strip.ts`・`lib/bands/route-strip.ts`・`lib/route-strip-rules.ts`・`lib/types/route-strip.ts`・登録(`rules.ts`・`rule-ids.ts`・`full-definitions.ts`・`dsl-pure.ts`・`types/index.ts`・`pptx/bands.ts`・`package.json`・`check-package-bundles.ts`)・`lint-svg.ts`・fixtures・README・skill・例・golden を ADR と 1 行ずつ突き合わせた。glue の判定は `lib/pptx/svg-shapes.ts` の `touches`/`glueAt` を読んで確かめた。
- 実行: `node --test test/route-strip.test.ts`(17/17 通る)、`pnpm typecheck`(通る)、`test/band-type-literals`・`rule-locations`・`core-purity`(通る)。
- 端の場合をスクラッチ(`/tmp/.../review675/edge.ts`・`edge2.ts`)で描いた: 最初と最後が滞在、0:00〜47:59、0 分の移動から始まる本、輪の半径より短い比例の部分、点の半径より短い余白、夜をまたぐ逆転の文、canvas で最初が 1 分の滞在。

ADR と一致を確かめた所(指摘なし): D4 1 の m(滞在 `h − l/2 + g`、移動 `s + g (+ h_leg + g) + l/2`、s は前が点のとき `h_P − l/2`)、一言を「空いている所」の中央に置く式、`L = max(k·t, m)`、C_s(見出しと上の張り出しは横並びで最大、下の張り出しは本ごと)、`fitScale` の折れ線の解き方と `max(B, Σm)`、0 分の区間を折れ目から外すこと、`k = max(k_floor, min(H*/T_max, k_fit))`、注記を長い方で見積もること、D5 の 300/180 × geometryScale と 24 × gs、D3 の表の文と path、D8 の 4 規則の重さと文、D10 の要素の制約と `0 6` + 丸い端、端を輪と点の縁で止めること、`.type === 'routeStrip'` が `lib/bands/` の中だけ、コメントは英語・利用者向けの文は日本語。

## Findings

### Blocker

なし。

### Major

**M1 移動の比例の部分が、輪・点の半径の中に消える(点線が 1 つも描かれず、時間の部分が「時間を表さない」細い線で描かれる)**

- `lib/route-strip.ts:184-187`: 比例の部分は場所の中心 `y` から `y + prop` だが、点線は輪・点の縁 `top = y + edge(seg.stop)` から描く。`prop ≤ edge`(輪 7、点 4 × gs)だと `dotsTo − top ≤ 0.5` で点線を描かず、細い線が `max(y + prop, top)` = `top` から始まる。
- 再現(既定の幅、1 本、夜をまたぐ巡回 18:00〜41:00): k = 0.348、最初の 20 分の移動は prop = 7.0 = 輪の半径。出力は `travels` に該当なし、`pads [[66,107]]` で、移動の全体が細い線になる。`checkDiagram` の問題は 0、知らせは `route-strip-padded` の info だけ。
- 起きる範囲は狭くない: k は `H*/T_max` なので、長い本(夜をまたぐ・47:59 まで)や canvas で k_floor(= 1/4)まで縮んだときに、輪の後で約 7/k 分、点の後で約 4/k 分より短い移動はすべてこうなる(k = 0.17 なら輪の後の 40 分の移動)。
- これは D4 5「帯と点線の長さはいつも時間に比例する」「細い線は時間を表さない」(注記がそう言う)に反し、図が「この移動は 0 分で、余白だけ」と読まれる。D10 の「余白のある移動: 点線は上の端だけ、細い線は下の端だけがつながる」とも違う(細い線の上の端が輪につながる)。
- 直し方(どちらか。ADR の D4 5 の文と合わせる):
  1. 小さい直し: `t > 0` の移動は、滞在の 2px と同じく、点線を少なくとも 1 つの点ぶん描く。`dotsTo = Math.min(Math.max(y + prop, top + 2 * gs), end)` とし、細い線はそこから。D4 5 に「比例の部分が輪・点の縁に届かない移動は点 1 つで描く」と足す。
  2. 正確な直し: 移動の比例の部分を縁から測る(点線 `top .. top + k·t`)。そのぶん m に `edge(前) + edge(次)` を含め、`pad = len − edge(前) − k·t − edge(次)` にする。golden が変わる。
- テスト: 上の 18:00〜41:00 の本(または `{at:'8:00'}` → `{at:'8:03', until:'16:00'}` → `{at:'16:30'}`)で、`t > 0` のどの移動にも `travels` の線が 1 本あり、細い線の上の端が輪につながらない(PPTX の `ends`)ことを確かめる。今のテストはどれも k ≈ 1 で、この場合を通らない(機能が壊れていても通る)。

### Minor

**m1 点の半径より短い余白が、逆向きの線として点の中に描かれ、注記と知らせだけが「細い線を足した」と言う**

- `lib/route-strip.ts:175` は `pad < 2` だけで余白を捨て、`:185-187` は `dotsTo = min(y + prop, end)`、細い線は `y1 = max(y + prop, top)`・`y2 = end`。`2 ≤ pad < edge(次)` だと `y1 > y2` になる。
- 再現: `[{leg:'車', stops:[{at:'8:00',label:'A'},{at:'8:46',label:'B'},{at:'16:10',label:'C'}]}]` で `pads [[75.1, 74]]`(逆向き、点 B の中)。点が上に描かれるので見えないが、知らせは「46分に 3px の余白を足した(細い線)」と言い、注記も「細い線は…」を足す。PPTX には長さ 1px の逆向きのコネクタが出る。
- 直し方: 余白を描ける長さ `end − (y + prop)` で判定する(`< 2` なら点線を `end` まで伸ばし、`pad = 0`、知らせも出さない)。上の例をテストに足す。

**m2 夜をまたぐ逆転の助言が、前が 24 時以降のとき誤った時刻を勧める**

- `lib/dsl/route-strip.ts:242`: 条件は `depart ≥ 20:00 && a < 6:00` だけ。前の発った時刻が `'25:00'` で次が `'0:40'` だと「'24:40' のように 24 を足して書く」と出るが、24:40 も 25:00 より早く、直してもまた同じ誤りになる。
- 直し方: `a + 24 * 60 >= depart.minutes` のときだけ助言を足す(ADR の D3 の表の行に「足した時刻が前の時刻以上になるとき」と書き足す)。`{at:'22:00', until:'25:00'}` → `{at:'0:40'}` のテストを足す。

**m3 テストの計画の抜けと、機能なしでも通る確かめ**

- 最初の場所が滞在の本(輪が無く、`over` と最初の帯が接する)を描くテストが無い。スクラッチでは問題 0 だったが、D2 の表の「最初・最後の滞在には輪を付けない」は未検証。`ROUTE(12)` の最後は滞在なので、最後の側だけは通っている。
- `verify.tones` / `layoutTones`(D8 の灰色の比較)と `tone: 'muted' | 'danger'` の帯の色(明・暗)を通すテストが無い。
- `test/route-strip.test.ts:158-159`: `fitScale(segments, Σ len)` は、`len = max(k·t, m)` を定義どおり足し戻すので、どの k でも `band.k` に一致する(恒真)。予算の一致を実際に確かめているのは `:157` だけ。`:158-159` を消すか、`canvas.height − band.y − padY − 注記の見積もり − C_s` から独立に予算を作って `fitScale` に渡す。
- 直し方: 上の 3 つを足す(M1・m1 の再現も)。

### Nit

- `lib/route-strip-rules.ts:97`: `route-strip-narrow` の説明が「180px より狭い」。canvas では `180 × geometryScale`(D5)。「180px(canvas では文字の倍率をかけた幅)」に。README の同じ文も。
- `lib/route-strip.ts:140`: `fmt` は `formatDuration(m,'ja') || '0分'`。知らせは日本語なので正しいが、`'ja'` 固定の理由(D8「知らせの文は lang によらず日本語」)を 1 行のコメントに。
- `lib/route-strip.ts:225`: `texts` は `laid.texts` を同じ形に写し直しているだけ。`RouteStripText` が `TextItem` を満たすなら `laid.texts` をそのまま返せる。
- PR 本文「ADR から外れた所」の、見出しを `roles.title`・`sub` を `note` にした件は ADR に無い判断。AGENTS.md の「仕様に無い判断は Open questions に」に合わせ、Open questions に移すか ADR の D2 の表に書き足す。

## Conclusion

配置の式(D4 の m・C_s・予算の解き方・k の決め方)、D5 の境目、D3・D8 の文と重さ、D10 の SVG の制約、登録の一式は ADR どおりで、テストの計画もほぼ網羅している。ただし M1(比例の点線が輪・点の半径の中に消え、時間の部分が「時間を表さない」細い線で描かれる)は、長い本や canvas で k が小さいときに普通に起き、この帯の中心の約束(帯と点線は時間に比例、細い線は時間でない)を破る。今のテストはどれも k ≈ 1 なので通ってしまう。M1 と m1 は同じ所(`lib/route-strip.ts:174-187`)なので一緒に直し、再現テストを足してから再レビューを求める。**変更を求める(Request changes)。**

確かめていないこと: `row()`/`areas()` の中に置いた帯での canvas の予算(`env.y` が絶対の座標か)、`fit` が `'content'` でない canvas、実際の PowerPoint での見た目(XML の glue だけを見た)、`pnpm test` の全体と `check-diagram --strict`。

## 指摘 → 修正

| 指摘 | 直し方 |
|---|---|
| M1 | 案 1 を採った。時間のかかる移動は、比例の部分が輪や点の中に入っても、縁から 2 × gs までは点線を描く(点が最低 1 つ見える)。細い線はその点線の終わりから始まり、輪の縁から始まらない。golden は変わらない(既存の例はこの場合を通らない)。18:00〜41:00 の夜の巡回(k = 0.348)を回帰テストにした(直す前の lib で落ちる) |
| m1 | 細い線は、次の印の縁(`end`)までに 2px 取れないときは描かない。帯または点線を次の印まで伸ばし、`route-strip-padded` も出さない。8:00 → 8:46 → 16:10 を同じテストに入れた(直す前の lib で落ちる) |
| m2 | 「24 を足して」の助言は、24 を足せば前の時刻以降になるときだけにした。ADR D3 の表に 1 行で書き足した。テストを足した(直す前の lib で落ちる) |
| m3 | 最初と最後が滞在の本、`tone` の `muted`・`danger`・`accent` の帯の色(明・暗)と `tones` のテストを足した。恒真だった `fitScale(segs, Σlen)` の確かめを外し、canvas を 40px 低くすると k が下がって、やはり予算を埋めることを確かめるテストにした |
| Nit 1 | 規則の文と README に「canvas では geometryScale 倍」と書いた |
| Nit 2 | `formatDuration(m, 'ja')` に、知らせの文は lang によらず日本語(D8)というコメントを付けた |
| Nit 3 | `texts` は `laid.texts` をそのまま返す |
| Nit 4 | 見出しの役割(`title` は `roles.title`、`sub` は `note`)は PR 本文の Open questions に移した |
