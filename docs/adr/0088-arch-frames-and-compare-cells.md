# ADR 0088: 構成図の枠の見出し（アイコン・枠の色）、高さの違う箱をつなぐ線とそのラベル、比較表の説明だけのセル・推奨の列・行数、同じに見える凡例

- 状態: 承認（Accepted。2026-11-30。Opus レビュー round 1 の M1〜M9・m1〜m8 を反映済み（持ち主の方針: 設計のレビューは 1 回、仮承認して試しの実装へ）。Q1〜Q11 は持ち主がすべて推奨どおりに決定。Q12 は持ち主の答えで、実装は herdr-cocla で立てる muse code のセッションが行う。U1 → U9 の順で実装する。U1（#519）・U2（#520）・U3（#521）・U4（#523）・U6（#522）・U7（#524）は実装済み。U8（#526）・U9（#525）も実装済み。U5 は本 PR（#527）。U8 の続きとして、比較表の向きを入れ替える `transpose` を #568 で足した（下の「実装との差（U8 の続き: transpose）」））
- 日付: 2026-11-30
- 基点: `origin/main`（2a1a63d8。PR #516 まで）
- 関連: ADR 0014（`group({valign})`、行が枠を伸ばすときの中身の位置）、ADR 0069（D1 ラベルの要る間隔 `labelRoom`、D2 `connect({via})`、D4 spec の `board`）、ADR 0080（tree shaking、Q22 `./browser` の予算）、ADR 0027 / 0054（PPTX。箱のアイコンはまだ描かない）、ADR 0071（JSON Schema）、ADR 0085（デッキの図の小さな文字の警告）、ADR 0087（直近の `./browser` の上限の引き上げ）
- 依頼: 構成図（`node()` + `group()` の入れ子、`icons add-pack` で取り込んだベンダーのアイコン）と比較表（`compare()`）を書いた利用者から、C1〜C4・A1〜A3・B1・B2 の 9 件。
- 範囲外: **C3（`add-pack` の固定色アイコンが `off-token-color` になる）と B2（細い列で 1〜2 字ずつ折り返す説明の警告）は別に実装している**ので、この ADR では扱わない。JSON spec の `board` の箱にアイコンを付けること（今も付けられない。C1 の spec 対応はその後）。
- 例の文言はすべてこの ADR のための作り話（「Outside」「Cloud」「Option X」など）。依頼元の図の文言は使っていない。

## 背景と、main で確かめたこと

`origin/main` で依頼の最小例を（アイコンだけ手元にある `monitor` に替えて）動かし、レイアウトの座標を読んだ。

### C2・C4 の再現（`check` の結果）

```ts
// 依頼の最小例（文言は仮）。b は素の node()、c は 3 段の group の中
row([
  group([node({id: 'a', icon: 'monitor', label: 'A', sub: 'outside'})], {title: 'Outside'}),
  group([row([
    node({id: 'b', icon: 'monitor', label: 'B', sub: 'managed'}),
    group([group([group([node({id: 'c', icon: 'monitor', label: 'C'})], {title: 'Cluster'})], {title: 'Private subnet', dashed: true})], {title: 'VPC'}),
  ], {cols: [3, 8], gap: 56})], {title: 'Cloud'}),
], {cols: [3, 12], gap: 64});
connect('a:right', 'b:left', {label: 'UDP'});
connect('b:right', 'c:left', {label: 'UDP'});
```

| `b → c` の書き方 | 結果 |
|---|---|
| 既定（直線） | ✗ 線が見出し「Private subnet」（107x21px）と「Cluster」（52x21px）に重なる。直し方の案内は `loop-under` / `loop-side`（この形には合わない） |
| `route: 'elbow'`（`bend` 既定 0.5） | ✗ 縦の区間が 2 つの見出しを横切る（6x21px） |
| `route: 'elbow', bend: 'auto'`（ラベルあり） | ✗ 線は通るが、ラベルが見出し「VPC」に重なる（12x17px） |
| `route: 'elbow', bend: 'auto'`（ラベルなし） | ✓ |
| `route: 'elbow', bend: 0.2`（ラベルあり） | ✗ ラベルが短い最初の区間に乗り、自分の端「B」に重なる |
| `via: {to: 'group'}`（ラベルなし） | ✓（線は VPC の枠で止まる） |
| `b` を `group([…], {frame: false, valign: 'center'})` で包む | ✗ `a → b` は水平になるが、`b → c` は y 180 → 240 で斜めのまま |

座標（`laidOut`）: `b` の箱は行に合わせて y 64〜356 まで伸びるが、`b:right` は y 104（**箱の上の方**）。`c:left` は y 240。`a:right` は y 180。

### 分かったこと

1. **素の `node()` は「縦中央」ではなく「上」にいる**（依頼の見立てと逆）。行（`grouprow`）は箱の高さを行の高さまで伸ばすだけで、中身（アイコン・文字）は上のまま（`lib/layout-group-row.ts:25-31`）。中身を動かすのは枠のある `group` だけ（`:45-49`、ADR 0014）。`areas()` も同じ（`lib/layout-areas.ts:33-39`）。枠なしの `node()` の `:left` / `:right` はアイコンの高さなので、y 104 になる。
2. 入れ子の `c` が下にいるのは、外側の 3 つの見出し（1 つ約 28px + 余白）と、枠のある `group` の縦中央寄せのため。**`b` を縦中央に寄せても 60px ずれる**（上の表の最後の行）。`row({valign})` だけでは線は水平にならない。
3. 端の高さをそろえる処理（`levelSides`、`lib/layout-connect.ts:60-74`）は、片方の端の高さが相手の箱の高さの範囲（上下 12px を除く）に入るときだけ働く。`node()` の範囲はアイコンと文字だけなので、この例では入らない。
4. **`bend: 'auto'` は今もある**（`lib/layout-connect.ts:227-239`）。ただし避ける相手は箱（anchor）だけで、**group の見出しを避けない**（`:232`）。この例で通ったのは偶然。
5. 折れ線のラベルは、横から出る折れ線では**最初の区間**に乗る（`:250-255`）。`labelAt` は直線と `loop-under` にしか効かない（`lib/types/containers.ts:242`、`lib/layout-connect.ts:280`）。

### C4 の再現（直線のラベル）

`row([node(p), group([node(q)], {title}), node(r), node(s)], {cols: [2, 4, 3, 3], gap})` で `connect('p:right', 'q:left', {label})`:

| gap | ラベル | 結果 |
|---|---|---|
| 48 | `UDP` | ✗ overlaps its own end "Q" by 14x16px（案内は「44px 以上に広げる」。もう 48px ある） |
| 56 | `HTTPS` | ✗ 16x16px（案内は「60px 以上」） |
| 64 | `HTTPS` | ✗ 14x16px（案内は「60px 以上」。**もう 64px ある**） |
| 64 | `HTTPS`、`labelAt: 0.3` | ✓（**今日の回避策**） |
| 48 | `UDP`、`labelAt: 0.3` | ✓ |
| 56 | `HTTPS`（`cols` なし、箱どうし） | ✓（行が間隔をラベルの分だけ広げる。ADR 0069 D1、`lib/layout-connect-gaps.ts:25-55`） |

原因: ラベルは**線の中点**に置く。線は枠なしの `node()` のアイコンの端から出て、相手側では group の余白（16px）の中の `node()` のアイコンまで行く。そのため中点は「箱と箱のすき間」の中央より相手側にずれ、相手の**箱（セル全体）**に重なる。重なりの検査は箱のセル全体を見る（`lib/verify-connect-geometry.ts:22-27`）ので、アイコンの左の何もない所でも重なりになる。案内の「◯px 以上に広げる」は線の長さで計算した値で（`connectRoom`）、すき間がもう足りていても出る。

### C1: group の見出し

- 見出しは `caption` の帯として置く（`groupTitleBand`、`lib/layout-util.ts:98-100`）。アイコンの欄はない。
- 枠の色はトーン（`tone`、既定 `muted`）だけで決まる（`lib/emit-group.ts:6-9` → `renderBoxRect`、`lib/emit-box-frame.ts:14-20`）。`#rrggbb` を直接書く口はない（`GroupOpts`、`lib/types/containers.ts:7-31`）。
- 今日の回避策に近いもの: `diagram({tones: {new: {stroke: '#…', fill: '#ffffff'}}})` + `group({tone: 'new'})`（`lib/tokens.ts:138-` のトーンの上書き）。ただしトーンは 9 つしかなく、同じトーンの箱まで色が変わる。上書きの色は lint の許可色と暗い配色の対（`dark`）に入る仕組みがある。
- 箱のアイコンは `iconSvg`（`lib/icon-svg.ts:16-26`）。固定色のアイコン（`add-pack`）はその色のまま描く。
- PPTX: group の枠はネイティブの図形（`lib/pptx/group-band.ts:7-11`）。**箱のアイコンは PPTX ではまだ描かない**（`lib/pptx/box-band.ts:23`、ADR 0027 の残り）。

### A1〜A3: `compare()`

- セルは `[mark, note]` か `null`（`lib/charts-compare.ts:14`）。`['', 説明]` は「has no mark」（`:46`）、`['-', 説明]` は「has mark "-"」、`{text}` は「must be [mark, note] or null」（`:35`）で止まる。`null` は「—」（`lib/charts-rating-table.ts:75`）。
- JSON spec では `{mark: '-'}` が未評価で、`'-'` に `note` を付けると誤り（`lib/spec-parts/compare.ts:29`）。
- 推奨の列を示す口はない。
- **12 行の上限**（`lib/charts-compare.ts:25`、spec は `list(…, 12, 1)`、`lib/spec-parts/compare.ts:12,16`）: 最初の実装（1fda51f9、2026-11-12）で「every cell holds a sentence」として決めた読みやすさの上限で、配置の計算の制約ではない（表の高さは行の数に比例するだけ）。同じ表の形の `harvey()` は 20 行（`lib/charts-harvey.ts:29`）、`heatmap()` は 40 行。ADR には理由の記録がない。
- PPTX: グラフの帯は絵として貼る（`lib/pptx/bands.ts:27` の `chart: 'image'`）。A1〜A3 は SVG に出れば PPTX にも出る。（表をネイティブにする PR #372 は開いたまま。入ったら合わせる）

### B1: `new` と `accent`

測った色（theme `blue`）: 箱も凡例の見本も、`new` と `accent` は**塗り `#dce9f7`・枠 `#1d5fa8`・線幅 2.5 で同じバイト列**。箱の題名の文字もどちらも `#22201b`。違いは `accent` の本文などの文字色だけ。これはトーンの表（`lib/tokens.ts:115-116`。`fill: 'soft', stroke: 'accent'`）の設計で、**どのテーマ・暗い配色でも同じ**。README（`emblem` の節）も「`accent` と `new` は文字の色だけ」と書いている。`gray-tone-collision` は塗りが同じ組を意図して除く（`lib/verify-gray-tones.ts:13-14,40`）。凡例の見本は塗りと枠だけ（`lib/emit-legend.ts:23,51`）なので、2 つの見本は見分けられない。`check` は何も言わない（確かめた）。

### `./browser` の予算

`pnpm bundle-size`: **1,110,458 / 1,112,064 バイト（残り 1,606 バイト）**。この ADR が触る所はほぼすべて `./browser` に入る（`layout-connect.ts` 9,549、`verify-connect-geometry.ts` 3,251、`charts-compare.ts` 2,478、`charts-rating-table.ts` 2,759、`verify-gray-tones.ts` 1,848、`emit-legend.ts` 2,308 バイト）。入らないのは spec と PPTX。どの単位も、上限を上げずには入らない見込み。Q11 の決定で、単位ごとに増えた分だけ上限を上げる。

## 決定

Opus レビュー round 1（`docs/adr/0088-opus-review-round1.md`、M1〜M9・m1〜m8）を受けて書き直した。持ち主の決定（Q1〜Q12）はそのまま。決定どおりに書くと動かない所（M1、M4）や、今通っている図を動かしてしまう所（M3、M5）は、**決定を満たす中でいちばん保守的な設計**に替えた。どれを替えたかは各節の「保守的にした所」に書く。

### 共通の約束（全単位）

- **今の golden（`examples/out/`）は 1 バイトも変えない。** 新しい振る舞いは、(a) 今は `check` の誤りで止まる図か、(b) 利用者が新しいオプションを**書いた**図にだけ効く。単位の PR で golden が変わったら、それは不具合として直す（golden を作り直して通さない）。
- 「書いた」の判定は、帯の上の明示の印で行う（既定値で埋まった値と見分けるため。M5・M8）。connect は `connectBand` が `written?: {route?: true; labelAt?: true}` を、`connect()` / `branch()` に書かれたとき（`diagram({connectDefaults})` から来たときも）だけ付ける（`lib/dsl/defaults.ts:27-39`。今ある `GIVEN` は列挙されない symbol で、`clone-data` を通ると落ちるので、それに頼らない）。
- 例・テスト・コミット・PR の文言は作り話だけ（「Outside」「Cloud」「Option X」など）。

### D1（C1）: `group({icon, stroke})` と、名前つきの枠 `frameStyle`

```ts
group([...], {title: 'VPC', icon: 'aws-virtual-private-cloud-vpc', stroke: '#8c4fff'})
group([...], {title: 'Public subnet', icon: 'aws-public-subnet', stroke: {light: '#7aa116', dark: '#9bc53d'}})
group([...], {title: 'Private subnet', frameStyle: 'private-subnet'})
// diagram({frameStyles: {'private-subnet': {icon: 'aws-private-subnet', stroke: '#00a4a6', dashed: false}}})
// または .svg-diagram.json の "frameStyles"（同じ形。図の frameStyles が名前ごとに勝つ。tones と同じ合わせ方: lib/config.ts:98）
```

**`icon`**（m5）
- 大きさ: 見出しの文字の大きさ（`roles.title`、既定の役割の px）と同じ正方形。位置: 見出しの**1 行目**の行の中で縦中央、見出しの文字の左。アイコンと文字の間は 6px。
- 見出しの折り返しの幅は、アイコン + 6px の分だけ狭くする（`lib/layout-group.ts:40-43` の `cw - 2 * gp` から引く）。2 行目以降はアイコンの分だけ字下げする（1 行目とそろえる）。
- `titleAlign: 'center'` / `'right'`: アイコン + 文字のかたまりを中央 / 右に寄せる（アイコンはいつも文字の左）。
- 色: `currentColor` のアイコンは見出しの文字の色（`titleTone` の ink）。固定色のアイコン（`add-pack`）はその色のまま（`iconSvg` の既存の扱い、`lib/icon-svg.ts:16-26`）。`dim` のときは箱のアイコンと同じ扱い。
- 見出しの重なりの矩形（caption の `inkBox`）にアイコンを含める（線がアイコンを横切ったら誤り）。
- 入っていないアイコン名: `box({icon})` と同じエラー文。見出しのない group と `frame: false` の group に `icon` を書くとエラー（`lib/dsl/group.ts:14` の既存の検査に足す）。

**`stroke`**（M7・m5）
- 値は `'#rrggbb'` か `{light: '#rrggbb', dark: '#rrggbb'}` だけ。**トーン名は受けない**（トーンは `tone` で選べる。`solid` のように枠のないトーンで意味がなくなるのを避ける。保守的にした所）。
- 枠の線の色だけを替える。塗り・線幅・破線・見出しの文字の色は今のまま（`tone` / `dashed` / `titleTone`）。`dim` の group は今どおり muted の枠（`lib/emit-box-frame.ts:16`）。
- **色の登録**: 配置の前に帯の木を歩き、group の `stroke` を図の `ToneEnv` に足す（`colors` に光の色と暗い色、`pairs` に光 → 暗い）。`ToneEnv` は今 `diagram({tones})` から 1 回だけ作る（`lib/tokens.ts:133-160`）ので、その入口で group の色も合わせて作る。これで lint の許可色（`data-tone-colors`、`lib/emit-svg-core.ts:80`）と暗い配色の塗り替え（`lib/tokens.ts:28-31`）に乗る。
- 誤り: (1) 同じ光の色に違う暗い色（group どうし、または `tones` と）→ 今の `tones` と同じ文「一つの明るい色には一つの暗い色」。(2) 組み込みの色と同じ光の色に `dark` → 今の `checkTones` と同じ文（`lib/tokens.ts:163`）。(3) 形の誤り（`#rrggbb` でない）→「group({stroke}) は '#rrggbb' か {light, dark}」。
- 既知の制限（ADR に残す。直さない）: 同じ hex を `raw()` でも使うと、暗い配色でいっしょに塗り替わる（`tones` の上書きと同じ）。
- **コントラスト**: `a11y-nontext-contrast` は今は箱のトーンしか見ない（`lib/legacy-core.ts:160-171`）。U2 で **group の `stroke` も**、光の配色と（`appearance: 'dark'` / `'auto'` なら）暗い配色の塗りで、背景に対して 3:1 未満なら警告するように広げる。`dark` を書かずに暗い配色で描くと、光の色のまま描かれてこの警告が出る。

**`frameStyle`**（M8。保守的にした所: 既定の埋め方を `frameStyle` を書いた group だけで変える）
- `frameStyle` の中身は `{icon?, stroke?, tone?, dashed?, titleTone?}`。
- `group()` は、`frameStyle` を**書いたときだけ**、`tone` / `dashed` / 見出しの文字の色の既定を埋めず、書かれた値だけと `frameStyle` の名前を帯に残す。書かなければ今のまま（`lib/dsl/group.ts:13,15`）なので、今の図は変わらない。
- 配置の前の純粋な段（`ToneEnv` を作る所と同じ段）で `resolveFrameStyles(bands, styles)` が、**group に書いた値 > frameStyle の値 > group の既定** の順で埋め、見出しの文字の色（`tone: 'accent'` なら accent）をその後で決める。`lib/dsl/group.ts` と `lib/bands/group.ts`（ADR 0080）の 2 つの定義の両方が同じ結果になること（実装者が確かめる。R4）。
- 名前が見つからないとき: 「frameStyle 'x' がない。diagram({frameStyles}) か .svg-diagram.json の "frameStyles" に書く」で止める。設定ファイルのない所（`./browser`、MCP の `render_diagram`、JSON spec）では `diagram({frameStyles})` に書いたものだけが使える。名前がなければ同じエラー。
- 設定ファイル: `"frameStyles"` を `lib/config.ts` の `applyConfig` で図の `frameStyles` に合わせる（`tones` と同じ。`schema/config.schema.json` は `pnpm schema` で作り直す）。

**PPTX**: `groupFrameXml`（`lib/pptx/shapes.ts:39`）に枠の色（hex）を渡せるようにし、`stroke` を出す。見出しのアイコンは描かない（Q4）。見出しの文字は SVG と同じ字下げの位置に置く。

**JSON spec**: 範囲外（`board` の箱にアイコンがまだない）。

### D2（C2）: 見出しを横切る直線を、配置の後で折れ線に替える

**保守的にした所（M1）**: 線を解く時点では、後で置く group の見出しがまだ分からない（`lib/layout-connect.ts:317-320` は配置の途中で解く。`frames` は `via` の遅らせた線にだけ渡り、見出しは入っていない: `lib/layout-core.ts:158-160`）。そこで、切り替えは**配置がすべて終わった後、`check` の検査の前**の 1 回の段（「線の手直し」の段）で行い、`check` と**同じ矩形と同じ判定**を使う。

- 矩形: `collectRects(d)` の、`backdrop` でないもの（`lib/verify-core.ts:99-102` と同じ）。
- 判定: `checkConnects` の「自分の端」の判定（自分の id・`holds`・`fromArea` / `toArea`・`fromVia` / `toVia`）と、0.5px の許し（`lib/verify-connect-geometry.ts:18-33`）を、**1 つの関数に切り出して**手直しの段と `checkConnects` の両方から呼ぶ。2 つが違う判定になることがない。
- 見出しの印: `lib/verify-caption.ts:10` で group の見出しの矩形に `title: true` を付ける（`CheckRect` に `title?: true` を足す。m1）。

**切り替える線**（M2）: 次のすべてに当てはまるものだけ。
1. `connect()` で書いた線である（`annot` の bracket / callout、`under` の swimlane、`plumb` の versus、`fan` の `branch()`（扇の形を崩さない）、`via` のある線は対象外）。
2. `route` を**書いていない**（`written.route` がない）。`connectDefaults` で `route` を与えたものも書いたものとみなす。
3. 端の向きが左右で向かい合う（`right → left` で相手が右、または `left → right` で相手が左）。上下の線は対象外（今どおり）。
4. 今の直線の経路が、`title: true` の矩形に重なる（上の判定で）。

**候補**（M3）: 今の `bend: 'auto'` の候補 `'end' 'start' 0.5 0.25 0.75`（`lib/layout-connect.ts:238`）を**この順のまま**試し、**その後ろに**「すき間」の候補を足す。
- すき間の候補: 各端について「その端を含み、相手の端を含まない、いちばん外の枠の group」を探す。始点側でそれがあれば、始点の箱の外側の辺とその枠の左右の辺（向かい合う側）の中点、なければ始点の箱の外側の辺と終点側の同じ枠の辺の中点。その x を `bend` の割合（(x − from.x) / (to.x − from.x)）に直す。区間が 16px 未満なら足さない。
- 避ける相手: 上の判定の矩形すべて（箱・見出し・ほかのもの）。`bend: 'auto'` を**書いた**線の候補の順と避ける相手は今のまま変えない（M3: 書いた `bend: 'auto'` の図は動かない）。ただし `bend: 'auto'` の避ける相手に見出しを足すかは R2（下）。

**どの候補も通らないとき**: 直線のまま残す（今の誤りが出る。案内は U1 で直したもの）。通った折れ線だけが直線と置き換わる。

**記録**: 置き換えた線には `LaidOutConnect.autoRoute = 'elbow'` を付け、その後のラベルの誤り文に「（見出しを避けるため自動で折れ線にした）」と添える。

**ラベル**: U4 の段では、置き換えた折れ線のラベルは今の折れ線の置き方（最初の区間）で置く。そこで誤りになる場合（依頼の例の「UDP」）は U5 で直す。**ラベルつきの C2 の例が通るのは U5 から**（M9）。

### D3（C4）: 誤りになるラベルだけを、線に沿って空いた所へずらす

**保守的にした所（M4・M5）**: 探すのは D2 と同じ「線の手直し」の段で、`check` と同じ矩形・同じ判定（端の**セル全体**を含む）を使う。チップの探し方（端のアンカーの矩形だけを見る、`lib/layout-connect.ts:273-274`）は使わない。

- 対象: ラベルのある connect で、今の位置のラベルが `check` で誤り（自分の端・ほかの物への重なり）になるもの。**`labelAt` を書いた線はずらさない**（書いた値を尊重し、今どおり誤りで止まる。案内は U1）。今通っているラベルは動かない。
- 直線: `t` を 0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9 の順に試す（同じ近さなら始点側を先）。各位置で、ラベルの矩形が上の判定の矩形のどれにも重ならず、**`hidesArrow` にも当たらない**（`lib/connect-rules.ts:42`。`lib/verify-connect-label.ts` と同じ計算）最初の位置に置く。選んだ `t` を `LaidOutConnect.labelAt` に書き戻す（`connectRoom` と矢印を隠す検査が、実際の位置で計算するように）。
- 折れ線（D2 で置き換えたものと、もともとの折れ線の両方）: 今の位置（`lib/layout-connect.ts:249-256`）が誤りのときだけ、**横の区間を長い順に**、各区間の中で上と同じ `t` の順に試す。チップの折れ線は今の探し方のまま（対象外）。
- `labelAt` を書いた折れ線（`written.labelAt`）: 経路の長さに対する割合として、その点を含む区間に置く（今は折れ線では無視している。書いた図だけが変わる。M5）。
- どこも通らないとき: 元の位置のまま（今の誤り + U1 の案内）。

### D4（A1）: 印のない、説明だけのセル `['-', 説明]`（m2）

```ts
compare(['Where it runs', 'Latency'], ['Option X', 'Option Y'], [
  [['-', 'managed service'], ['-', 'self-hosted']],
  [['◎', 'low'], ['△', 'high']],
]);
```

- 型: `CompareCell = readonly [mark: Exclude<MatrixMark, '' | undefined>, note: string] | readonly ['-', note: string] | null`。`CompareSpec.cells` の 1 つは `{mark: CellMark | null; note: string} | null`（`mark: null` が説明だけ）。
- 描画: 印の欄と区切りの破線を描かず、説明をセルの左右の余白の内側いっぱいに折り返して書く（`lib/charts-rating-table.ts` の、印の幅を引いている所で、`mark === null` なら引かない）。`null`（「—」）は今のまま。
- `['-', '']`（空の説明）は誤り:「説明が空。未評価なら null」。
- `compareAlt`（`lib/charts-compare.ts:50`）は「Option X managed service」（印なし）。`compareTexts`（`:57`）は `mark === null` の印を数えない。
- JSON spec: `{mark: '-', note: '…'}` を説明だけのセルにする。`{mark: '-'}`（note なし）は今どおり「—」。`{mark: '-', note: ''}` は誤り。spec の説明文（`lib/spec-parts/compare.ts:9,15`）と検査（`:29-30`）を直し、`pnpm schema`。

### D5（A2）: 推奨の列 `highlight`（harvey と同じ形。M6）

**保守的にした所**: 共有の表（`lib/charts-rating-table.ts`）に、`harvey()` の `highlight` がもうある（列の名前の配列、見出しを太字、accent の 0.08 の塗り + 2px の枠: `:16,32,61`、`lib/charts-harvey.ts:20,53`、spec は 3 つまで: `lib/spec-parts/harvey.ts:16`）。compare は**同じ形・同じ描き方**にし、harvey の出力は変えない。決定（Q8 a「太い枠 + 札」）の「太い枠」は、この既存の 2px の枠 + 薄い塗りで満たす（2.5px の別の描き方は作らない）。札だけを compare に足す。

- API: `compare(rows, cols, cells, {highlight: ['Option Y'], highlightLabel: '推奨'})`。`highlight` は列の名前の配列（番号は受けない）、3 つまで、知らない名前は harvey と同じ形の誤り。JSON spec も `highlight: [列の名前]`（3 つまで）と `highlightLabel`。
- 札: 共有の表に `badge?: string` を足し（compare だけが渡す。harvey は渡さないので変わらない）、強調した列の見出しのセルの、列の名前の**下に 1 行**（高さは見出しの行の高さ `lh`）、中央に、accent の札（ADR 0081 の `pillSvg`）で書く。見出しの帯の高さ（`headH`、`:51`）は、`badge` があるときだけ 1 行分増える。
- `highlightLabel`: 既定「推奨」、6 字まで。札の幅が `colW - 16` を超えたら誤り「highlightLabel が列の幅に入らない。短くする」。`highlight` なしで `highlightLabel` を書いたら誤り。
- `a11y-color-only-emphasis`: 札（文字）と太字の見出しがあるので当たらないこと（テストで確かめる）。

### D6（A3）: 行の上限を 20 に（m3）

- `lib/charts-compare.ts:25` の上限と文言、spec の `rows`（`lib/spec-parts/compare.ts:12`）と `cells`（`:17`）の `maxItems` の 3 か所を 20 にし、`pnpm schema`。
- 自動の分割と `maxRows` は作らない。

### D7（B1）: 意味の違う凡例の見本が同じに描かれたら警告する（m4）

- 規則 `legend-swatch-identical`（警告）。`lib/rules.ts` の表と `test/fixtures/rule-locations.ts` に足す。
- 比べるのは、凡例の**箱の見本**（`tone` / `role` の項目。線の見本は対象外）の、塗った後の **(形, 塗り, 枠の色, 枠の線幅, 破線か, 二重か)**。形は四角・六角など（`lib/emit-legend.ts:22-52`）。色はトーンの上書き・テーマ・配色を通した後。`appearance: 'auto'` は光と暗いの両方で比べ、どちらかで同じなら警告。
- ラベルが違う 2 つの項目のこの組が同じなら警告:「凡例の『A』と『B』の見本が同じに見える。片方のトーンを替えるか、diagram({tones}) で色を替える」。ラベルが同じ項目どうしは対象外。
- 箱どうし（凡例なし）は対象外。パレットは変えない（Q10）。

## 実装の単位

順番は U1 → U9（Q12）。どの単位も「共通の約束」を守る。各単位の再現テストは、**直す前の main で落ちる**ことを確かめてから直す（AGENTS.md）。

| 単位 | 内容 | golden | `./browser` の見込み |
|---|---|---|---|
| U1 | 誤りの案内だけを直す（D2・D3 の案内、m1 の `title: true`） | 変わらない | +0.2 KB |
| U2 | C1: `group({icon, stroke})`、色の登録、`a11y-nontext-contrast` の拡張、PPTX の枠の色（D1） | 変わらない | +1〜1.5 KB |
| U3 | A1: `['-', 説明]` と spec（D4） | 変わらない | +0.3 KB |
| U4 | C2: 線の手直しの段と、見出しを避ける自動の折れ線（D2） | 変わらない | +3.6 KB（実測。見込みは +0.6〜1 KB） |
| U5 | C4: 誤りになるラベルだけをずらす、書いた `labelAt` を折れ線にも（D3） | 変わらない（D3 のとおりなら） | +0.4〜0.8 KB |
| U6 | B1: `legend-swatch-identical`（D7） | 変わらない | +0.5 KB |
| U7 | A2: `highlight` と札（D5） | 変わらない（harvey も） | +0.5 KB |
| U8 | A3: 上限 20（D6） | 変わらない | ≈0 |
| U9 | C1 の続き: `frameStyle` / `frameStyles`、設定ファイル、README の AWS の例（D1） | 変わらない | +0.2〜0.4 KB |

合計の見込みは 3.7〜5.4 KB（Q11 の 4〜6 KB の範囲。U4 を実測の +3.6 KB に置き換えると 6.7〜8.0 KB）。

### 受け入れ条件（M9）

すべての単位で: AGENTS.md の完了の定義の 4 つ、golden の比較（CI の `golden (examples/out)`）が差なし、`pnpm bundle-size` が新しい上限以内。既存のテスト（`test/connect-via-group.test.ts`、`bend: 'auto'`・`labelAt` を使うテスト、`test/charts-compare.test.ts`、harvey のテスト）は変えずに通る。

- **U1**
  - 再現: 「C2・C4 の再現」の表の、見出しに重なる直線（1 行目）の誤り文が `route: 'elbow', bend: 'auto'` を案内し、`loop-under` を案内しない。C4 の表の gap 64px の行の文が「広げる」と言わず `labelAt` を案内する。「足りている」= 2 つの端のセルの間の距離が `connectRoom` 以上（m1）。
  - 描画のバイト列が変わらないこと（golden）。
- **U2**
  - `icon` + `stroke: '#7aa116'` の group の SVG: 見出しの左にアイコン、枠の `stroke` がその色、`check --strict` が `off-token-color` を出さない。
  - `stroke: {light, dark}` で `appearance: 'dark'` のとき、枠が暗い色。同じ光の色に違う暗い色 → 誤り。組み込みの色に `dark` → 誤り。
  - 白に近い `stroke`（例 `#f0f0f0`）で `a11y-nontext-contrast` の警告。`dark` なしで `appearance: 'dark'` の暗い背景に近い色でも警告。
  - 見出しが 2 行に折り返す group、`titleAlign: 'center'` / `'right'`、入っていないアイコン、`frame: false` + `icon` の誤り。
  - 線が見出しのアイコンを横切ると誤り（`inkBox` にアイコンが入る）。
  - PPTX: 枠の線の色が出る（`pptx-golden` は Claude が workflow で作り直す。下の申し送り）。
- **U3**
  - 依頼の A1 の例（作り話の文言）が通り、説明だけのセルに印と破線がない。`null` のセルは今どおり「—」。
  - JSON spec の `{mark: '-', note}` が同じ SVG を作る。`{mark: '-', note: ''}` と TS の `['-', '']` が誤り。
  - 代替テキスト、`test/types/*` の型のテスト（`['-', '説明']` が型を通り、`['', '説明']` が通らない）。
- **U4**
  - C2 の表の 1 行目（既定の直線）の**ラベルなし版**が ✓ になり、線が折れ線（`autoRoute: 'elbow'`）。
  - `route: 'straight'` と書いた同じ線は今どおり誤り。`branch()`・`via`・上下の線・bracket / callout は切り替わらない（それぞれ 1 本ずつテスト）。
  - どの候補も通らない形（作り話の図で作る）は直線のまま、U1 の文の誤り。
  - `bend: 'auto'` と書いた既存の図が動かない（既存テスト + golden）。
- **U5**
  - C2 の表の 1 行目（**ラベルつき**）が ✓（U4 + U5 で）。
  - C4 の表の gap 48・56・64px の行が ✓ で、ラベルの `labelAt` がずらした値になっている。
  - `labelAt` を書いた線は、重なっていてもずらさない（今どおり誤り）。
  - 矢印の近くに置くと `hidesArrow` に当たる形で、その位置を選ばない。
  - 書いた `labelAt` が折れ線で効く。書いていない折れ線のラベルは動かない（golden）。
- **U6**
  - 凡例に `new`「A」と `accent`「B」→ 警告。`new` と `changed` → 出ない。同じラベルの 2 項目 → 出ない。`diagram({tones: {new: {fill}}})` で色を替えると出ない。`appearance: 'auto'` で暗い側だけ同じになる上書き → 出る。線の見本どうし → 出ない。
- **U7**
  - `highlight: ['Option Y']` で、その列が harvey と同じ塗りと枠、見出しの下に札「推奨」。`highlightLabel` の替え、長すぎる札・知らない列・`highlight` なしの `highlightLabel` の誤り。harvey の golden とテストが変わらない。JSON spec の同じ指定が同じ SVG。
- **U8**
  - 20 行が通り、21 行が新しい文の誤り。spec の `rows` / `cells` が 20 まで。
- **U9**
  - `diagram({frameStyles})` と `.svg-diagram.json` の `"frameStyles"` の両方で、名前の group が D1 のとおりに描かれる。group に書いた `stroke` / `tone` が frameStyle に勝つ。frameStyle の `tone: 'accent'` で見出しの文字が accent。知らない名前・設定のない所での誤り。`frameStyle` を書かない group の出力が変わらない。

### 試し（spike）で決めること（実装者が報告する）

- **R1（U4・U5）**: 「線の手直しの段」をどこに置くか。候補は `lib/legacy-core.ts` の、配置の後・`verifyWith` の前。`collectRects` は帯の定義（`placedDefinitionOf`）を使うので、その段で呼べるかを確かめる。報告: 置いた場所、`./browser` の増分、手直しの段にかかる時間（`examples/` 全部で、変える前との差）。
- **R2（U4）**: `bend: 'auto'` を書いた線の避ける相手に、見出しも足してよいか。足すと、今 `check` で誤りになる `bend: 'auto'` の図だけが変わるはず。報告: `examples/` と既存テストで変わる図が 0 か。0 でなければ足さない。
- **R3（U2）**: 見出しのアイコンを caption の帯に持たせるか、group の emit で描くか。報告: 選んだ方と理由、`./browser` の増分、html の出力（`lib/html-group.ts`）にも出すか（出さないなら README に書く）。
- **R4（U9）**: `lib/dsl/group.ts` と `lib/bands/group.ts` の 2 つの `group` 定義で、`frameStyle` の解決が同じ結果になるか。報告: どちらの経路でどこを直したか。
- **R5（U5）**: `t` の 9 か所で足りない例があるか（依頼の形の、作り話の図で）。報告: 足りなかった形と、刻みを細かくしたときの結果。刻みを替えるなら ADR の差の節に書く。

各単位の PR の後で、ADR の末尾に「## 実装との差（Un）」を足す（ADR 0087 と同じ）。

## 実装者への申し送り

この ADR と `docs/adr/0088-opus-review-round1.md` だけで始められるように書く。

- **作業の場所**: リポジトリの共有の checkout（ほかのセッションが使っている）では、ブランチの切り替え・コミット・`pnpm` をしない。単位ごとに自分の worktree を作る:
  `git -C <共有の checkout> fetch -q origin && git -C <共有の checkout> worktree add -b feat/adr-0088-u1 <新しいディレクトリ> origin/main`、その中で `pnpm install --frozen-lockfile`。
- **`git stash` は使わない**（stash はすべての worktree で共有される）。作業を脇に置くときは一時のコミットにする。
- **追従は merge**: `git pull --no-rebase origin <branch>`、または `git merge origin/main`。rebase と force-push はしない。最初の push は `git push -u origin <branch>`。
- **文言**: 例・テスト・コミット・PR には作り話の文言だけを書く。依頼元の図の文言（利用者の案件のもの）は、このリポジトリ（公開）に決して入れない。ADR の例と同じ程度の汎用の語（「Outside」「Option X」「VPC」など）にする。
- **完了の定義**（AGENTS.md）: `pnpm typecheck`、`pnpm lint`、`pnpm test`、`node check-diagram.ts --strict examples/*.ts` の 4 つが通る。先に再現テストを書いて main で落ちることを確かめる。新しいコードに変異を 1 つ以上当ててテストが落ちることを確かめ、PR 本文に書く。spec・設定・部品の形を変えたら `pnpm schema`。公開の振る舞いを変えたら README と、この ADR の状態の行を直す。
- **`./browser` の上限**（Q11、m8）: その単位のブランチに `origin/main` を merge した後で `pnpm bundle-size` を測り、`bundle-budget.json` を**測った大きさを 64 バイト単位に切り上げた値**にする。同じ PR で。並行の PR が先に入って上限を超えたら、もう一度 merge して測り直す。PR 本文に増分のバイト数を書く。
- **golden**: この ADR では golden は変わらないはず（共通の約束）。変わったら不具合として直す。新しい例を `examples/` に足したときだけ、その例の golden を作る。作り直しは固定フォントの Docker で: `sg docker -c 'scripts/golden-docker.sh --write'`（このホストでは `sg docker` が要る）。手元の `pnpm golden` の結果は正にしない。
- **PPTX**: `lib/pptx*.ts` を変えたら（U2）PR 本文に書く。PPTX の golden は手で起動する workflow だけが見るので、レビュー側（Claude）が `gh workflow run pptx-golden.yml --ref <branch> -f update=true` を回し、artifact の `pptx-golden.json` をコミットする。実装者は回さない。
- **並行の PR**（m7）: #518（固定色アイコンの lint と `text-narrow-wrap`）は `lib/icon-svg.ts`・`lib/rules.ts`・`schema/config.schema.json` と `./browser` の大きさを触る。U2・U6・U9 は #518 が入った後の main を merge してから始める。#372（compare / harvey を PPTX のネイティブの表に）が先に入ったら、U3 と U7 で説明だけのセルと強調の列・札を、そのネイティブの表にも出す（入っていなければ、グラフは絵として貼るので何もしない）。
- **マージしない**: PR を作って更新するまで。レビュー（Claude）とマージは別の手順。仕様にない判断が要るときは実装で決めず、PR 本文の「Open questions」に書いて止める。

## 持ち主への質問（決定済み: Q1〜Q11 は推奨どおり、Q12 は持ち主の答え。2026-11-30）

1. **（C1）構成図の枠の見た目（アイコンと枠の色）を、どう指定できるようにするか**（決定: **c**）
   - a. 枠ごとに、アイコンと色を直接書く（`group({icon, stroke})`）だけ
   - b. ツールに「AWS の VPC」「AWS の Public subnet」などの名前つきの見た目を組み込む
   - c. a に加え、案件の設定ファイルで「VPC の枠 = このアイコン + この色」と名前を付けて使い回せる（ツールにはベンダーの色を組み込まず、README に AWS の例を載せる）
   - **推奨（決定）: c**。ベンダーの色やアイコン名は版で変わるので組み込みは保守が重く、公開の道具に特定ベンダーの約束を入れない。名前を付けて使い回せれば、図ごとに色コードを書かずに済む。
2. **（C1）枠の色に、任意の色コード（例 `#7aa116`）を使ってよいか**（決定: **a**）
   - a. 任意の色コードを使える。その図の「使ってよい色」に自動で加え、検査で止めない。暗い配色の色は書けば使い、書かなければ同じ色のまま（暗い背景で見えにくければ警告）
   - b. テーマの色（accent・muted など）だけ
   - **推奨（決定）: a**。b ではベンダーの慣習（緑・青の枠）を再現できない。
3. **（C1）見出しのアイコンを置く場所**（決定: **a**）
   - a. 枠の内側、見出しの文字のすぐ左（文字と同じくらいの大きさ）
   - b. 枠の左上の角に、枠の線にまたがって置く（AWS の公式の図に近い）
   - **推奨（決定）: a**。b は角の重なりの検査と置き方の新しい規則が要り、費用が倍以上になる。見た目の差は小さい。
4. **（C1）PowerPoint に書き出したときの見出しのアイコン**（決定: **a**）
   - a. 今の箱のアイコンと同じく、PowerPoint の書き出しでは描かない（枠の色と見出しの文字は出す）。アイコンの書き出しは、箱と見出しをまとめて後で
   - b. この機能のために見出しのアイコンだけ先に PowerPoint に描く
   - **推奨（決定）: a**。箱のアイコンもまだ描いていないので、見出しだけ描くと書き出しの見た目がちぐはぐになる。
5. **（C2）高さの違う 2 つの部品を結ぶ直線が、枠の見出しを横切るとき**（決定: **a**）
   - a. 見出しを避ける折れ線に自動で替える（今は誤りで止まる図だけが対象。「直線」と明示した線は替えない）
   - b. 自動では替えず、誤りの文で「折れ線（`route: 'elbow', bend: 'auto'`）にする」と案内するだけ
   - c. 行に「上・中央・下にそろえる」指定（`row({valign})`）を足す
   - **推奨（決定）: a**（b の案内の改善も同時に入れる）。c は試したところ、依頼の例では線がまっすぐにならなかった（入れ子の見出しの分だけ高さがずれる）。
6. **（C4）短い線のラベルが、端の箱に重なるとき**（決定: **a**）
   - a. 重なるときだけ、ラベルを線に沿って空いた所へ自動でずらす（折れ線では長い区間に乗せる）
   - b. 「線の上に逃がす」などの名前つきの指定を足す
   - c. 誤りの文を直すだけ（今もある `labelAt: 0.3` などの数値の指定を案内する）
   - **推奨（決定）: a**（c の文の改善も入れる）。ラベルはもう線の上側にあり、重なっている相手は横の箱なので、b の「上へ」では直らない。
7. **（A1）比較表で、印を付けずに説明だけを書くセルの書き方と見た目**（決定: **a**）
   - a. `['-', '説明']`（JSON では `{mark: '-', note: '説明'}`）。印の欄と区切りの破線を描かず、説明をセルの幅いっぱいに書く
   - b. `{text: '説明'}` という別の形
   - c. 行ごとに「この行は印なし」（`{marks: false}`）と指定する
   - **推奨（決定）: a**。JSON ではもう `'-'` が「印なし」の意味で、TS と JSON の書き方が 1 つになる。今の「—」（未評価）は `null` のまま残す。
8. **（A2）推奨の列の見せ方**（決定: **a**）
   - a. 列を太い枠で囲み、見出しの下に小さな札「推奨」を付ける（札の文言は替えられる）
   - b. 列を薄く塗るだけ
   - c. 見出しに印（★など）を付けるだけ
   - **推奨（決定）: a**。色だけに頼らず（白黒印刷・色の見分けにくい人にも分かる）、どの列かがひと目で分かる。指定は列の名前で書く（列の並びを変えてもずれない）。
9. **（A3）比較表の行数の上限（今は 12 行）**（決定: **a**）
   - a. 上限を 20 行に上げる（同じ形の表の `harvey` と同じ）
   - b. 図ごとに上限を書けるようにする（`maxRows`）
   - c. 上限を超えたら、見出しを繰り返して 2 つの表に自動で分ける
   - **推奨（決定）: a**。12 行は最初に「セルごとに文がある」ので読みやすさから決めた値で、作りの制約ではない。スライドで小さくなりすぎた図は、すでにある「文字が小さい」警告が知らせる。c は置き方の作り込みが大きい。
10. **（B1）「new」と「accent」の箱が同じ色に見える件**（決定: **a**）
    - a. 色はそのままにし、凡例で意味の違う 2 つの見本が同じに描かれるときに警告する（色の替え方も案内する）
    - b. 「new」の色を変えて、どのテーマでも accent と見分けられるようにする（new を使っている今の図の見た目がすべて変わる）
    - c. a と b の両方
    - **推奨（決定）: a**。今の 2 つは、塗りも枠もまったく同じで、違うのは文字の色だけ（設計どおり、README にもそう書いてある）。見た目を変えると既存の図が予告なく変わるので、まず警告で気づけるようにする。
11. **（全体）ブラウザ版の大きさの上限**（決定: **a**）
    - a. 単位ごとに、増えた分だけ上限を上げる（全部で 4〜6 KB の見込み。今の残りは約 1.6 KB）
    - b. 上限は上げず、ほかの所を削って入れる
    - **推奨（決定）: a**。ADR 0087 までと同じ扱い。b は削れる所を探す作業が別に要り、この依頼の価値に見合わない。
12. **（全体）実装する担い手と順番**（決定: **c**。持ち主の答え）
    - a. Sonnet のサブエージェントが実装し、Claude が仕様とレビューをする
    - b. Codex が実装する（AGENTS.md の既定）
    - c. herdr-cocla で立てる muse code のセッションが実装し、Claude が仕様とレビューをする
    - 決定: **c**。順番は推奨どおり U1 → U2 → U3 → U4 → U5 → U6 → U7 → U8 → U9（優先度の高い C1・C2・A1 を先に）。

## 却下した案

- **`row({valign})` を素の箱にも効かせる（C2）**: 依頼の例で、素の `node()` を縦中央に寄せても、入れ子の `node()` との差は 60px 残った（入れ子の見出しの数だけずれる）。線をまっすぐにする目的には効かず、`grouprow` の 2 回目の配置を素の箱にも広げる費用だけがかかる。必要になれば別の ADR で。
- **ベンダーの組み込みプリセット（`style: 'aws-vpc'` など）（C1）**: 色とアイコン名がベンダーの版と `add-pack --prefix` に依存し、公開のコアがそれを追いかけることになる。設定ファイルの名前つきの枠（D1 / U9）で同じ使い勝手になる。
- **`labelAt: 'above'`（C4）**: ラベルはもう線の上にある。重なりは横方向（端の箱）なので、上へ逃がしても直らない（逃がすなら端の箱の上端より上で、線から離れすぎる）。
- **重なりの検査で、枠なしの `node()` の端をアイコンと文字だけにする（C4）**: 誤りは消えるが、ラベルが群の枠の線やアイコンのすぐ横に来て読みにくくなる。D3 の「空いた所へずらす」の方が見た目を保つ。
- **線を解く時点で見出しを避ける（C2、round 1 の M1）**: 後で置く group の見出しがまだ分からず、`check` と違う判定になる。配置の後の手直しの段（D2）にした。
- **compare だけ 2.5px の枠の別の描き方（A2、round 1 の M6）**: 兄弟の harvey と同じ名前のオプションが違う見た目になる。harvey の描き方に合わせ、札だけを足した。
- **`stroke` にトーン名も受ける（C1、round 1 の m5）**: 枠のないトーン（`solid`）で意味がなくなり、`tone` と役目が重なる。`#rrggbb` だけにした。
- **見出しのアイコンを枠の左上の角に、線にまたがって置く（C1、Q3 の b）**: 角の重なりの検査と置き方の新しい規則が要り、費用が倍以上になる。見た目の差は小さい。
- **「new」の色を変える（B1、Q10 の b）**: `new` を使う今の図の見た目が予告なく変わる。警告（D7）と `diagram({tones})` で足りる。
- **2 つの表への自動の分割（A3）**: 1 つの帯から 2 つの表を出す置き方と、見出しの繰り返しの規則が要る。行の上限を上げれば依頼の 13 行は入る。

## 実装との差（U1）

U1（誤りの案内だけ）を実装して、設計と実際のコードが違った所・決めた所。

1. **実際の文言**（設計どおりの案内。英語の検査文の流儀に合わせた）。
   - 見出しを横切る直線: `connect(b:right -> c:left) path overlaps "group title "Private subnet"" by 107x21px (the line crosses a group title: route: 'elbow' with bend: 'auto' routes it around the title; if it still crosses a title, route: 'loop-under')`（入れ子の群では書いた `bend: 'auto'` が外の見出しを避けられないことがあるため、後ろに `loop-under` の逃げ道を添えた）
   - 箱がすでに離れているラベル: `connect(p:right -> q:left) label "HTTPS" overlaps its own end "Q" by 14x16px (the boxes are already 80px apart: move the label along the line with labelAt, or shorten the label)`（80px = 行のすき間 64px + 群の余白 16px。利用者が書いたすき間と紛らわしいので「the gap ... leaves」から言い換えた）
2. **見出しの案内は x 方向に離れた左右の直線の `connect()` だけ**（`route: 'straight'` かつ `annot` なし、かつ D2 条件 3 の全部：`right` → `left` で相手のセルが右に離れて（`to.x >= from.x + from.w`）、または `left` → `right` で左に離れている。折れ線の縦の区間は 2 つのセルのすき間にしか入らないため。同じ x・重なりは向かい合わない扱い。当初は上下の直線にも、次は向きの名前だけ、次はセルの左端の x だけで出していたが、いずれも誤った案内だった）。上下・後ろ向き・同じ x の直線、すでに見出しを横切る折れ線、`bracket()` / `callout()` の線、端のセルがない線（群の id の端）は今の文言のまま。
3. **「足りている」の判定（`endGap`、`lib/verify-connect-geometry.ts`）**: x 方向に離れた左右の端だけ。端のセルの矩形は検査の矩形から id で探し、なければ `fromArea` / `toArea`（行・列・`areas()` の端）を使う。`via` で枠に止めた端、群の id・図式の部品の端（セルが矩形にない）、上下・後ろ向き・同じ x・重なりの端は判定せず（`undefined`）今の文言のまま。重なりの -1 の枝は、離れていないとここまで来ないので消した。上下の端を外したのは、縦の線ではすき間が足りた時点でラベルが端に届かず（要る長さがつねにラベルの届きの 2 倍を超える）、判定が届かない枝になるため。`endGap` は単体テストのため export した（バンドルへの増加なし）。
4. **`lib/spec-result.ts` は直さない**。新しい文言はどちらも寸法つきで、寸法つきの今の文言（`to Npx or more`）と同じく spec 用の言い換えを通らずにそのまま出る（`board` の箱にアイコンがないため、C4 の形は spec からは起きない）。
5. **README・スキーマは直さない**。案内の文言は README に引用がなく、部品・spec・設定の形も変わらない。
6. **golden は変わらない**。配置と描画には触らず、見出しを横切る図の SVG バイト列が main と同一であることを `renderDiagram` の比較で確かめた。
7. **予算**: `./browser` は 1,111,448（合流元の main、PR #518 まで。実測）→ 1,112,366 バイト（+918。案内文の文字列による。round 3 の x 分離判定と `loop-under` の逃げ道で 42 増えたが、上限 1,112,384 の範囲内）。上限を測った大きさの 64 バイト切り上げ 1,112,384 にした（Q11）。`bracket` / `callout` / `branch` の Vite 予算も 145,800 → 146,944 に上げた（実測 146,698 / 146,907 / 146,814 の最大に合わせた切り上げ。esbuild 側は 116,000 のまま足りる）。`Connect`・`Row loop-back`・spec カタログの予算は足りている。
8. **残した案内の穴（U4・U5 で埋める）**: (a) ラベルつきの C2 再現に U1 の案内どおり `route: 'elbow', bend: 'auto'` を書くと、次は案内のない `label "UDP" overlaps "group title "VPC""` で止まる（ラベルのずらしは U5）。(b) 書いた折れ線が見出しを横切るときは今も `loop-under` の案内が出る（`bend: 'auto'` の案内は U4 の自動化と合わせて見直す）。(a)(b) は U1 では直さない。(c) 入れ子の群では、書いた `bend: 'auto'` の 5 つの候補がすべて外の見出しを横切り、通る折れ点（U4 の「すき間の候補」）を見つけられないことがある。これは案文の中に `loop-under` の逃げ道を添えて手当てした（U4 がすき間の候補を足せば、案内どおりに書いて通るようになる）。

## 実装との差（U2）

U2（D1 の `icon` / `stroke`。`frameStyle` は U9）を実装して、設計と実際のコードが違った所。

1. **R3: アイコンの置き方は「置いた見出しへの後付け」**。`CaptionBand`（共有の型・配置・描き方）は変えず、`layoutGroup` が見出しを狭い幅で置き、絵の位置を `titleIcon` に載せる（`LaidOutGroup` と見出しの `LaidOutCaption` の両方が同じ物を持つ）。描くのは `renderGroup`（`renderCaption` に置くと、見出しだけの bundle まで絵の具（`icon-svg`・`icon-store`）を束ねるため）。選んだ理由: 共有の caption に手を入れないので今の図の出力に触れず（golden は全例バイト一致）、折り返し・字下げ・寄せ・`inkBox` が `layout-group.ts` の 1 か所に収まる。PPTX の caption 受け口は `x` / `w` を読むので、見出しの字下げは自動で出る（受け口の変更なし）。**HTML ではアイコンつきの枠を SVG の重ね描きに回す**ので、絵は描かれる（見出しの文字自体は HTML のまま残る。箱は全体が落ちるのに対し、見出しは位置が定まっているので混ぜてもずれない。round 1 の「描かない」は誤りだったので直した）。寄せの規則は「かたまり」(m2): 狭い箱に見出しなりに置くだけで、左・中央・右のどれもアイコン + いちばん広い行のかたまりが content の端・中央・端に合う（寄せごとの移動は要らない。折り返しの幅は狭いまま残るので、PPTX の `wrap="square"` の余白も残る）。1 行目より後の行が広いとき、絵は広い行に付くので 1 行目の前は 6px より広がる（ブロックに付けるのが仕様）。
2. **R4（U2 のぶん）: 2 つの `group` 定義は作りで一致**。`lib/bands/group.ts` の `group()` は `lib/dsl/group.ts` の `group()` を呼ぶだけなので、`icon` / `stroke` の解決（`resolveIcon` / `checkStroke`）は両経路で同じものが走る。`frameStyle` の解決の一致は U9 の R4 のまま。
3. **`toneEnv()` は変えない**。新しい `toneEnvWithGroups(tones, bands)`（`lib/group-strokes.ts`）を、全部入りの入口（`legacyDiagramFindings`（`check` の経路）と `emitHtml`）では直接、共有の emit（`emit-svg-core`・`pptx/slide-core`・`html-selective`）では `groupDefinition` の `strokeEnv` hook 経由で呼ぶ（m1b。group のない bundle は `lib/group-strokes.ts` を束ねない。選択 HTML の取りこぼしは round 2 の M1 で直した）。`tones` オブジェクトを鍵にする `ENVS` の使い回しには載せない（帯が違えば結果が違うので、古い結果の混入を避ける）。`stroke` がなければ `toneEnv(tones)` 自身を返すので、書かない図の出力は変わらない。
4. **group の `stroke` の収集は帯の定義の hook で**（ADR 0080 D2b）。`verify.frameStroke` を `groupDefinition` に足し、`collectGroupStrokes` が `walkDefinedBands` + hook で集める。`.type === 'group'` は `lib/bands/` の外に増やさない（ラチェットは据え置き）。
5. **誤りの出す場所**: 形の誤りと組み込み色 + `dark` は `group()` の DSL 時（`diagram({tones})` が `checkTones` を DSL 時に呼ぶのと同じ）。同じ光の色に違う暗い色（group どうし・`tones` と）は、図全体が要るので `toneEnvWithGroups` で投げる（`check` でも描画でも投げる）。文は `tones` / `checkTones` と同じ形。管路側の組み込み色の二重検査は消した（`group()` を通れば届かないため。M2・m1d）。
6. **予算は実測の 64 バイト切り上げ**（Q11・m8。round 2 で m1 の削減の後に測り直し、U1（#519）の取り込み後に再測定）。`./browser` は 1,115,725（U2 基点の 1,111,448 から +4,277。U1 と round 3 の M1 ぶんを含む。上限 1,115,776）。`scripts/check-package-bundles.ts` の上げた値はすべて合流後の実測切り上げにし、各行に実測を記録（旧値と旧余白は残さない。`bracket` / `callout` / `branch` の行は U1 と U2 の実測を両方記録）。削減できたもの: (a) `groupBand()` で絵の解決を `group()` だけにし、箱を作らない group の bundle から `icon-registry` を外した（`compose/selective/versus` の単体で確認。`group()` 側に解決を閉じ込めないと shaking が効かないので、コールバックで渡す形にした）。(b) 色登録を `strokeEnv` hook 経由にし、group のない bundle から `lib/group-strokes.ts` を外した（`-657` esbuild ぶん）。(c) 絵の描画を `renderGroup` に移し、見出しだけの bundle から `icon-svg`・`icon-store` を外した（`Selective HTML caption` が `-1,592`）。(d) 管路側の二重検査と `inkBox` の高さの合併を消した。削れなかったもの: 箱も作る bundle（`affinity`・spec 一覧の `versus`・`Composer Affinity`）の `icon-registry`（`dsl/box` の従来の辺で残る。箱経路はこの単位の範囲外）。`affinity` / spec 一覧の `versus` の +3.4KB は `checkStroke`・配置・登録の正味の増分（registry 自体は base からある）。
7. **公開の型が 2 つ増える**: `GroupStroke`（`stroke` の値の形）、`CaptionTitleIcon`（置いた見出しのアイコン。絵・位置・見出しの解決済みの色）。`test/fixtures/public-exports.json` に 3 入口ぶん足した。`LaidOutGroup.stroke` / `.titleIcon` も足した（内部の収集の型は `CollectedStroke` に改名し、公開の `GroupStroke` と分けている。n1）。spec・設定の形は変えないので `schema/` は据え置き。
8. **golden は変わらない**（共通の約束どおり）。全例の SVG を作り直して clean な main と比べ、バイト一致（手元のフォントでずれる `examples/icons.ts` も、作り直しのバイト列が main と一致）。PPTX の golden も main と同じ結果（`icons` のずれ + 未登録 2 例は main からあるもの）。ただし `lib/pptx*.ts` を変えたので、PR 本文に書く（`pptx-golden.yml` の実行はレビュー側。差は出ない見込み）。
9. **枠のコントラストは自分の塗りとも比べる**(m3)。箱のトーンと同じく `min(枠と塗り、枠と紙)` で見る（ADR の「背景に対して」より厳しい）。入れ子の枠が外の枠の塗りに載るときは見ない（親をたどる仕組みが要るため。将来の課題として残す）。3.0〜3.5 の境界の例（`#8a8a8a` は紙に 3.45、accent の塗りに 2.80）をテストに入れた。
10. **細かい差**(n2・n3)。`inkBox` の高さの合併は消した（絵は題名の大きさで 1.4em の行に必ず収まるので、合併しても変わらない）。`legacyDiagramFindings` の帯歩きは 1 回にした（集めた `strokes` を `toneEnvWithStrokes` に渡す）。

## 実装との差（U3）

U3（A1 の説明だけのセル）を実装して、設計と実際のコードが違った所・決めた所。

1. **TS の空の説明の文言**: `compare(): "Where it runs" / "Option X" の説明が空。未評価なら null`（場所つき。空白・改行だけの説明も同じ文言にした: round 1 の m1）。
2. **共有の表の分岐は `rating === null` だけ**（`lib/charts-rating-table.ts`）。印の欄と破線を飛ばし、説明を `colW - 16` で折り返して `x + 8` に書く。行の高さの下限（`ratingH`）と列の幅の検査は今のまま（説明だけのセルが要る幅は印つき以下なので、足りなくなることはない）。`harvey()` の印は `null` にならないので、出力は変わらない。
3. **`draw` には `mark as CellMark` で渡す**（配置が `null` の印を呼ばないことが決まっているため。実行時の分岐を足さないので、死んだ枝の変異が出ない）。
4. **spec の `{mark: '-', note: ''}` はスキーマのもの**（`note` の `minLength: 1`。空白の札と同じ扱い）。`check()` からは `-` と `note` の共存禁止だけを消し、`{mark: '-', note}` を `['-', note]` に、`{mark: '-'}` を `null` に組み立てる。カタログの例（`{mark: '-'}` の未評価）は変えず、今も通る。
5. **README・skill・DSL の説明文**に `['-', 理由]` を 1 行ずつ足した。例は足さない（golden を増やさないため）。
6. **予算**: U3 だけでは `./browser` が +341 バイト（見込み +0.3KB どおり）。U2（#520）を取り込んだ後に測り直し、`./browser` は実測 1,116,337 → 上限 1,116,352、spec カタログの `harvey`（Vite）は表の部品を共有するので実測 98,501 → 98,560 に上げた（どちらも 64 バイト切り上げ、Q11）。ほかの部品ごとの予算は足りている。
7. **golden は変わらない**。印のあるセルと `harvey()` の通る道は変えていない（`rating === null` の分岐だけが新しく、そこには説明だけのセルしか来ない）。
8. **試し（spike）は U3 にかかるものがない**（R1〜R5 は U2・U4・U5・U9 のもの）。PPTX も何もしない（表は絵として貼る。#372 はまだ入っていない）。

## 実装との差（U6）

U6（B1 の凡例の見本の警告）を実装して、設計と実際のコードが違った所・決めた所。

1. **置き場所は凡例の定義の `layoutFindings`**（`gray-tone-collision` のような `legacy-core.ts` の中ではない）。選択的描画（spec/edge・デッキ）と全文描画の検査一致テストが、片方だけの規則を許さないため。入口のトーン環境で比べ、`appearance: 'auto'` のときは光と暗いの両方を規則の中で比べて暗い側だけに印をつける。群の `stroke` の色はトークンの色を向け直さない（U2 の検査が禁じる）ので、入口の環境で描いた色と一致する。
2. **帯ごとの分岐は増やさない**（ADR 0080 D2b）。置いた凡例そのものが渡る `layoutFindings` なので、`lib/bands/` の外に `.type === 'legend'` を足さずに済んだ（一時は `BandDef.verify` に `legendSwatches` を足す案だったが、選択描画との一致のために今の形に変えた）。
3. **突き合わせは描く順と同じ**：`fta`・`edge`・`line` の項目は飛ばし、`swatch` / `mark` と無地の `tone` の項目だけを `(形, 塗り, 枠の色, 枠の線幅, 破線か, 二重か)` で比べる。形は今の描き方では線幅と一対一（六角だけ 2）なので判定には要らないが、D7 の組のまま残した。`solid` 系の枠なしトーンは `resolveBoxStyle` が塗りを枠に回すので、そのまま比べられる。
4. **凡例ごと・組ごとに 1 件**（上限なし）。ラベルが同じ組は飛ばす。自動の凡例も描いたとおりに比べる（手書きと区別しない）。
5. **予算**: `./browser` は 1,116,337（合流元の main。実測）→ 1,117,979 バイト（+1,642。U6 の見込み +0.5KB より多いが、規則文・検査・光/暗い両比べによる。round 1 の文言分けで 229 増えた）。上限を測った大きさの 64 バイト切り上げ 1,118,016 にした（Q11）。部品ごとは `esbuild (Node): Selected table spec` だけ 120,832 → 120,896 に上げた（実測 120,838 の切り上げ。凡例の定義に検査が入った分）。
6. **golden は変わらない**（検査だけ足し、配置と描画には触らない）。`examples/` を `--strict` で回し、新しく警告する例がないことを確かめた。
7. **助言は2通り**（round 1 の m2、round 2 の m1 で修正）。同じトーン由来の組（`role` どうし・`role` とそのトーン・`mark` どうし）は `tones` を替えても両方動くので、`別の role かトーンにするか、見分けが要らないなら accept する` と言う。違うトーン由来の組は `片方のトーンを替えるか、tones（diagram({tones}) か .svg-diagram.json の "tones"）で色を替える` と言う（当初は `diagram({tones})` だけだったが、spec（`mindmap` の `new` / `accent` の自動凡例）やデッキでも違うトーンの組は起きるので、設定ファイルの道も書く）。2026-12-29 追記（オーナーの決定）: 文面を `片方のトーンを替える（または diagram({tones}) か .svg-diagram.json の "tones" で色を替える）` に改めた。JSON spec には tones が無いので spec の結果からは `diagram({tones}) か` を除き、CLI の無い MCP では括弧ごと除いてトーンの替え方だけを勧める。
8. **`solid` と破線つき `solid` は警告しない**（round 1 の n1。そのまま）。破線の有無が組の要素なので D7 の字どおり対象外。枠が塗りと同じ色で見分けにならないのは確かだが、`gray-tone-collision` の README の読み替えまで広げると D7 を出るので、ここでは直さない。

## 実装との差（U7）

U7（A2 の推奨列）を実装して、設計と実際のコードが違った所・決めた所。

1. **`pillSvg` は使わず、同じ形を Canvas の素片で描く**（round 1 の m4: 札の話に R2 の名を借りていたのを直した。R2 は U4 の `bend` の spike）。`pillSvg`（`lib/badge.ts`）は SVG 文字列を返すので、Canvas の素片（`rect`・`path`・`text`）で組む共有の表からは呼べない。代わりに角丸四角の `path`（`rx = h / 2`）と中央の文字で同じ見た目にする（`fill: 'accent'`、`bg` の 700 の文字、左右 8px の余白。タグと同じ）。タグ・表セル・`states`・sankey への `pillSvg` の適用は U7 の範囲外で、調べていない。HTML の出力は SVG を貼るので自動で出る。
2. **札は見出しの下の帯に置く**。`headH` を `badge` があるときだけ `lh + 4` 伸ばし、名前は伸ばす前の基準線のままにして札だけ下の帯に入れる（全列で名前の高さをそろえるため）。札の高さは `lh` に戻し、帯の上下に 2px ずつ空ける（round 2 の M1。当初は帯いっぱいで罫線がかかり、round 1 の m1 で `lh - 4` に縮めたら今度は 14px の字が札からはみ出したので、帯を広げて札を戻した）。`badge` がなければ `headH0 == headH` で、harvey を含め出力は変わらない。
3. **札の文言検査は2段**：`highlightLabel` の 6 字・空・`highlight` なしは `resolveCompare` で、`列の幅に入らない` は列幅の分かる配置で落とす（`who` つきなので `compare():` になる）。TS の `highlight` に件数上限はつけない（harvey の TS と同じ。spec は 3 件まで。round 1 で残すと確認）。字数は TS が符号点（`[...label].length`）、spec が `maxLength`（UTF-16 単位）で数える。6 字の絵文字の札は TS を通り spec で落ちるが、直さない（round 1 の nits で確認）。
4. **`compareAlt` は推奨列を言う**（round 1 の m2 で修正。当初は変えないと書いていた。harvey の `harveyAlt` は推奨列を言わないまま）。`highlight` があるときだけ末尾に `（札: 列、列）`（例 `（推奨: Y）`）を足し、ないときの文は変えない。列は表の順に重複なく並べる（round 2 の n1）。`compareTexts` には札を `[label, 700]` で足す（太字の幅で札の幅を取るため）。
5. **予算**: `./browser` は 1,117,951（合流元の main。実測）→ 1,119,149 バイト（+1,198。札の描画と言葉と推奨列の alt のぶん。round 2 の M1・n1 で 30 増えたが上限 1,119,168 の内側）。上限を測った大きさの 64 バイト切り上げ 1,119,168 にした（Q11。1,119,104 と書いていたのは切り上げの計算違い。round 1 の M1 で測り直し、m2 の alt で増えたぶんを足した）。部品ごとは `Vite: Spec catalog: harvey` だけ 98,560 → 99,200 に上げた（実測 99,196 の切り上げ。共有の表を束ねる分。U7 時点は 99,188 で、round 1 の m2 の alt で 99,196 になった。round 2 の M1・n1 でも 99,196 のまま）。
6. **golden は変わらない**。札を書かない図の通る道は変えていない（`badge` の分岐だけが新しく、harvey のテストと出力は不変）。
7. **a11y のテストは捨てた**（round 1 の nits）。`a11y-color-only-emphasis` の規則は text band（`box`・`banner`・`caption`）の `em` 強調（色だけ）の語だけ見るので（round 2 の n2 で言い方を修正。当初は影つきの文と書いていた）、比較表のテストは落ちようがなく、書いても意味がない。
8. **札の文字が収まるテストは未計測の字形で見る**（round 2 の M1）。`lib/font-box.ts` の fallback（`ascent` 0.88em・`descent` 0.24em。CJK の字とラテンのディセンダを覆う）で文字箱を作り、札の中に収まることを見る。フォント実測の `ascent`（HarfBuzz の win 上端。DejaVu も Noto も 14px で 16px）は行箱の最大で、まともな高さの札には入らないので使わない。

## 実装との差（U4）

U4（D2 の自動 elbow。C2 の行 1・2 と M3・R1・R2）を実装して、設計と実際のコードが違った所。

1. **R1: 手直しの段は `core.ts` の `prepareBands` の中**（`layoutFitted` の直後、reveal・所見・検査・描画より前）。`legacy-core` には配置と検査の間に切れ目がない（`prepareBands` が両方済ませて返す）ので、候補どおりには置けない。`core.ts` に置くと選択描画（`renderBands`）にも効く。`collectRectsWith` は呼べる（`placedDefinition` が手元にある）。共有の判定は `connectSegmentHits`（自分の端 + `rectOverlap` の 0.5px）に切り出し、`checkConnects` と手直しが両方呼ぶ。時間は測れないほど小さい（`examples/` 206 件の `--strict` が 3.43 秒と 3.44 秒で誤差、C2 1 件あたり 1.6ms と 1.7ms で誤差）。（レビュー M1：初版は `core.ts` から手直しを無条件に呼んでいたが、`connect` 定義の `internal` hook（`retouchConnects`）経由に変えた。connect の帯がない図は段も矩形集めも走らないが、`core.ts` の hook 分岐（約 263 B）は `svg-diagram/core` の bundle ならどれも払う（手直しと共有幾何の増分は入らない）。`connectFrame` の有無での絞り込みはしない：外作の帯が見出し印の矩形を出す余地を残すため）
2. **R2: 足した**。書いた `bend: 'auto'` は `examples/` に 0 件、実行されるテストでは通過中の 1 件（via 付きで対象外）のみで、変わる図は 0 件だった。仕組みは手直しの中での選び直し（同じ 5 候補・同じ順、見出し入りの検査矩形で判定。解像時のアンカーではなく検査矩形を見るのは、通るかどうかの判定と一致させるため）。`fan` / `plumb` / `via` は対象外（扇の形・枠沿いの検査が壊れるため）。`autoRoute` の印は付けない（auto はどの曲がりもありなので説明が要らない）。swimlane() の内作フロー（`bend` の既定が `'auto'`）も対象になる（n1。誤りだった図だけが変わるので害はない）。R2 の候補順は合成の直呼びテストで押さえる（実図では layout の auto 選択と順が同じなうえ R2-clear なら layout-clear なので、順の変異は等価になる）。
3. **すき間候補の読み方**：「箱の外側の辺」は向かい合う側の辺（右→左なら始点の箱の右辺。逆だと `bend` が [0, 1] に入らない）。候補は 1 本（始点側の枠があればそこ、なければ終点側の枠）。区間 16px 未満と `bend` が (0, 1) に入らないときは足さない。枠は `connectFrame` hook（`groupDefinition` だけが実装）で集める（`.type` 分岐を増やさないため）。
4. **セルがない端は対象外**（U1 の持ち越しと同じ判断）。群の id・図式の部品の端は `endCells` が `undefined` で、U1 の案内も出ない形なので、切り替えもしない。`written.route` の印は `trackGiven` で絞る（`connect()` / `branch()` と `connectDefaults` の合流だけ。`loopBack` / swimlane の内作には付かない）。
5. **U1 の文言の対応**：書いた折れ線（`bend` 固定、`fan` 除く）が見出しを横切ると `bend: 'auto'` の案内に変えた（U1 差分 8b の見直し）。`fan` と書いた auto が見出しに残るときは `loop-under` のまま。切り替えた線のラベルの誤り文には「（見出しを避けるため自動で折れ線にした）」を添える（`checkConnects` の 2 つのラベル文のみ。`labelCoverFindings` は別規則なので付けない）。（レビュー m3：D2 は「案内は U1 で直したもの」と言うが、切り替え対象だったのにどの候補も通らなかった直線には、試し済みで無駄と分かった elbow+auto ではなく `loop-under` を直接案内する（書いた `bend: 'auto'` に書き換えても R2 が同じ 5 候補を同じ矩形で試すだけなので通らない）。書いた route・under/fan/plumb/via の線は U1 の文言のまま（段が試していないので案内は新しい）。`via` は案内に入れない：`via: {to}` は線の端を枠に付け替えるもので、中程の見出しは避けられないため。注記と英文の間には空白を入れる（n2））
6. **置き場所の整理**：`routePoints` / `pathSegments` / `placeElbowLabel` / `sideOf` と共有判定（`isOwnConnectEnd` / `connectSegmentHits` / `across` / `endCells`）は `lib/connect-geometry.ts` に集めた。`Comic` と `Prepared table spec` の bundle が `layout-connect.js` / `verify-connect-geometry.js` の混入を禁じているため（手直しが届くので、重い側に置くと混ざる。初版は `core.ts` から直接、今は connect 定義の hook 経由）。`routePoints` の elbow 分岐は `elbowPoints` に割って手直しは細い方だけ束ねる。`inventory` の線の品目は作り直す（初版は配置時のままだったが、レビュー m4 で `refreshConnectorItems` を足した。`connectorInventory` は `widthOf` を要さないので線の品目だけ差し替え、箱の品目は位置を保つ）。
7. **予算**：`./browser` は 1,119,916（上限 1,119,936。U4 初版の測定 1,119,397・上限 1,119,424 から +519。m3 の文言と m4 の inventory 作り直しのぶん）。U4 初版は手直し段を `core.ts` から無条件に呼んでいたため、connect のない部品の予算も約 190 件が 4〜6.5KB ずつ上がった。レビュー M1 で段を hook 経由に移し、connect のない部品は戻った（`Core` は esbuild 42,560→38,272、Vite 57,344→51,136。`Comic` も同程度）。connect を含む部品は main 比で約 +3.6 KB（esbuild）/ +4.8 KB（Vite）増える（`Connect` は 114,884→118,468、`board` は 165,807→169,452。Vite の `Connect` は 146,615→151,420。steps・versus・swimlane・Composer Versus・branch/bracket/callout・Row loop-back も同程度）。初版に書いた +576〜768 は U4 初版の膨らんだ測定との差で、main 比ではなかった。見込み（+0.6〜1 KB）を外したのは、手直しの段自体が約 2.1 KB あるのを見落としたため（`connect-retouch` 2,138 B、共有幾何の正味 +925 B、`core.ts` の hook 263 B、`written` 132 B、inventory 作り直し 125 B。`./browser` は main の 1,117,951 から 1,121,530 へ +3,579 B）。`scripts/check-package-bundles.ts` は U4 が触った値をすべて実測切り上げ（各行に実測を記録。U4 以前からの余裕（bpmn・swimlane など）は残す）。U6（#522）を含む main を merge した後に測り直し、`./browser` は 1,121,530（上限 1,121,536。main の上限 1,118,016 から +3,520）。部品の予算も、超えたもの（`Selective PPTX Legend`・`Selected Edge PPTX deck`・`Prepared table spec with description`・`./render`・`Selected table spec`）を合流後の実測の切り上げにした。U7（#524）を含む main を merge した後にもう一度測り、`./browser` は 1,122,731（上限 1,122,752）。超えた部品（spec 一覧の `compare`・`harvey`、`./render`）も実測の切り上げにした。
8. **golden は変わらない**。全例の SVG を作り直して main と比べ、バイト一致（手元のフォントでずれる `examples/icons.ts` のみ、main と同じずれ）。PPTX の golden も main と同じ結果。切り替えた線の PPTX（折れ線コネクタ）は従来の仕組みで出ることを確認した（誤りだった図だけが変わる）。

## 実装との差（U8）

U8（A3 の行上限 20）を実装して、設計と実際のコードが違った所・決めた所。

1. **転置の助言のしきいも 20 にした**。列が 7〜20・行が 6 以下なら転置を勧め、21 列超だけ分割のみ言う（転置先が行上限を超えるため）。D6 の 3 か所のほか、`lib/charts-compare.ts:28` の `cols.length <= 12` も行上限の意味なので 20 にした。
2. **README と skills は変えない**。どちらも比較表の行上限を書いていない（`12` の言及はレーダー軸・脚注など無関係な所だけ）ので、足す所がない。
3. **予算は不変**（Q11）。`12` → `20` は束ねると同じバイト数で、`./browser` は 1,119,149、`Vite: Spec catalog: harvey` は 99,196、`Vite: Spec catalog: compare` は 99,827 のまま。上げた上限はない。
4. **20 行の配置は健全**。10 行で h=370、20 行で h=710 と線形に伸び、`--strict` で findings なし。`highlight` の札も 20 行で描かれる。自動の分割と `maxRows` は作らない（D6 どおり）。

## 実装との差（U5）

U5（D3 のラベルずらし。C4 と C2 ラベルつき、書いた `labelAt` の折れ線対応、R5）を実装して、設計と実際のコードが違った所。

1. **R5: `t` の 9 刻みで足りる**。依頼の形の作り話の図 10 通り（C4 の行で、すき間 32〜80px、ラベル `X` / `UDP` / `HTTPS` / `UDP payload checksum` / `HTTPS flow rate`）で、9 刻み・0.05 刻み・0.025 刻みの成否がすべて一致した。ずらせない例はずらせないまま（刻みを細かくしても通らない。ラベルがすき間より広く、空きがないのが理由）。刻みは設計のまま変えない。
2. **置き場所**：ずらしは U4 と同じ手直しの段で、経路の決定の後に置く（`retouchConnects` の中で `shiftLabel` を呼ぶ。`core.ts` と帯の定義には触らないので、connect のない bundle に増分は入らない）。書いた `labelAt` の折れ線対応は配置（`resolveConnect`）でやる：`written.labelAt` のある 4 点折れ線だけ経路長の割合で置き、ほかは今どおり。切り替え・選び直しで置き直すとき（`relabelled`）も書いた `labelAt` を尊重する（U4 では無視して最初の区間に置いていた）。
3. **共有の切り出し**：直線の `t` の置き方（縦線の横置きつき）を `straightLabelPoint` に、経路長の割合の歩きを `pathPointAt` に、書いた `labelAt` の置き方を `elbowLabelAt` に切り出して `lib/connect-geometry.ts` に置いた。配置の直線分岐は `straightLabelPoint` を呼ぶだけに直した（振る舞いは同じ。golden で確かめる）。縦の区間に落ちた書いた `labelAt` は横に置く（直線の縦線と同じ置き方）。
4. **対象の絞り**：設計の「書いた `labelAt`・loop・折れ線の chip を除く」に加え、bracket / callout もずらさない（callout のラベルは線の上にない泡なので `t` で動かせない。bracket も保守的に外す）。fan・plumb・via は誤りのときだけずらす（形は変えないので害はない）。上下の直線も縦の置き方のまま `t` でずらす。
5. **`hidesArrow` の注意**：横の直線の素のラベルは線の上にあるので線を覆わない（`cover.share` は 0）。`hidesArrow` の検査が効くのは chip・斜めの線・折れ線の置き方で、候補の判定には一律に入れてある。
6. **U1 の文言の対応**：誤りが直った 3 つの U1 テスト（`test/adr0088-u1-messages.test.ts`。`labelAt` 案内・`id:side@t`・via の widen 案内）は書いた `labelAt` 版に直した（案内文自体は同じ）。C2 ラベルつきの U4 テスト（`test/connect-auto-elbow.test.ts`）は「切り替えて通り」に直した。つまり**受け入れ条件「既存のテストは変えずに通る」の例外**が 4 本ある（U5 で誤りでなくなったのが理由で、中身は同じ検査を書いた `labelAt` 版・切り替え版にしたもの）。
7. **予算**（重複を削ってから測り直し。持ち主が 2026-12-01 に「まず削り、次に上げる」と決めた）：直線とずらしの共通の置き方（`labelAnchor`）・`relabelled` の分岐の重なり・`pathPointAt` の `hypot` を削った（振る舞いは同じ。約 -220 バイト）。それでも `./browser` は 1,134,636（main は 1,132,385、差 +2,251）で、上限 1,132,544 を超えるので、1,135,104 に上げた（実測を 512 バイトに切り上げ）。部品ごとは `check-package-bundles` の全 462 行を測り、main は超える行が 0、本 PR は 29 行が超えた。超えた行だけ、実測を 512 バイトに切り上げて上げた（Spec catalog の board・steps・versus・swimlane、Composer Versus、Selected steps spec（Vite のみ）、Connect、bracket・callout・branch、Row loop-back、`.`・`./render`・`./markdown`・`./remark` の Node 描画）。main との差は esbuild で +2,251〜2,261、Vite で +3,243〜3,246（Node 描画は +2,301〜2,306）で、4 KB を超える行はない。見込みの +0.4〜0.8 KB は外した。
8. **golden は変わらない**。main を merge した最終版で `sg docker -c 'scripts/golden-docker.sh'` を回し、207 例すべて最新（差分 0）。`resolveConnect` の直線の枝を `straightLabelPoint` にしても、`examples/` に差は出ない。
9. **書いた `labelAt` の意味は 4 点の折れ線だけ経路長の割合（B1 の決め）**。main の ADR 0089 D4-6 は 3 点の L 字に `placeElbowLabel(…, labelAt, size)` を使い、そこでの `labelAt` は「対角線上の点が線の上にあるときだけ効く」。そこで、経路長の割合（`elbowLabelAt`）は `written.labelAt` があり、かつ**ちょうど 4 点**の折れ線だけに使い、3 点の L 字は書いた `labelAt` があっても ADR 0089 D4-6 のままにした（`resolveConnect` と、切り替え・選び直しで置き直す `relabelled` の両方）。直線は `straightLabelPoint`。これで U4 が作り直した L 字（`bend: 'end'` / `'start'`）や `connect({route: 'elbow', bend: 1, labelAt})` の置き方が main と変わらない。
10. **M2：ずらし済みの案内**。書いていない `labelAt` の直線・素の折れ線は、U5 が線に沿って試し終えている。それでも端のすき間が足りているのに重なるときは、U1 の案内を「`labelAt` で動かせ」ではなく「線に沿って全部試したが空きがない。ラベルを短くするか、ぶつかっている物を動かす」にした（書いた `labelAt`・注釈・chip の折れ線は、ずらしの対象外なので従来の案内のまま）。

## 実装との差（U8 の続き: transpose）

U8 は、列が多すぎる比較表に「選択肢を行に、比較軸を列に入れ替える」よう案内するだけで、入れ替えは書き手がデータを組み直してしていた。#568 で `compare(rows, cols, cells, {transpose: true})` を足し、データを組み直さずに描く向きだけを入れ替えられるようにした。

1. **入れ替えるのは描き方だけ**。`rows` は比較軸、`cols` は選択肢、`cells` は比較軸ごとに 1 行のまま。`resolveCompare` が検査の後で行と列を入れ替えた spec を返すので、代替テキスト・文字の採寸・SVG・PowerPoint の表（`tableSrc`）はどれも描いた向きで作られる。spec は `transposed: true` を持つ。
2. **上限は描いた表で数える**。列 6・行 20 の上限（D6）は、`transpose` では比較軸 6・選択肢 20 になる。上限を超えたときの案内も向きに合わせる。入れ替えないで列が 7〜20・行が 6 以下なら `transpose: true` を勧め、入れ替えて比較軸が 7〜20・選択肢が 6 以下なら `drop transpose` を勧める。どちらでも収まらないときは分割だけを言う。JSON spec の schema は `cols` と `cells[i]` の `maxItems` を 6 → 20 にし、向きに応じた上限は `check` が場所つきで言う（build も `resolveCompare` を通るので、check を通らない経路でも 7 列以上の表は描かれない）。
3. **`highlight` とは併用できない**。推奨の印（D5）は列の枠と見出しの下の札で、行に描く作りがない。行の強調は配置と PowerPoint の表の両方に手が要るので作らず、併用はエラーにした。`highlightLabel` だけを書いたときも、`highlight` を足すよう案内せず `highlightLabel` を外すよう言う。
4. **`corner` は入れ替えた後の左上**。入れ替えると選択肢の列の上に載るので、説明を「行が何か（比較軸）、`transpose` では選択肢が何か（案）」にした。
5. **幅に収まらないときの案内**。`layoutRatingTable` は「N columns do not fit … use fewer columns」と言うが、入れ替えた表の列は比較軸なので、`fewer` で「fewer criteria, or drop transpose」に差し替える（`RatingTable.fewer`。harvey は今までどおり）。
6. **大きさ**（Q11）。上限の判定と spec の組み立てを向きの変数でまとめた。バンドルの大きさの上限は main でなくなった（ce7014ac）ので、測った値だけを書く: main（d61d14f6）を取り込んだあとの `./browser` は main より +487 バイト（1,223,368 → 1,223,855）。
7. **golden は変わらない**。`transpose` を書かない表は前と同じ SVG になる（既存のテストと `examples/out/` はそのまま）。

## 実装との差（U9）

U9（D1 の続きの `frameStyle` / `frameStyles`）を実装して、設計と実際のコードが違った所・決めた所。

1. **R4: 2 つの `group` 定義は作りで一致**。`lib/bands/group.ts` の `group()` は `lib/dsl/group.ts` の `group()` を呼ぶだけなので、`frameStyle` の名前の保持と既定の未充填（下の 2）は両経路で同じものが走る。解決（下の 3）は帯の定義の hook（`groupDefinition.resolveFrameStyles`）に置き、`lib/core.ts` が配置の前に定義経由で呼ぶので、選択的描画（selective）でも全文描画でも同じ結果になる。両経路で同じ SVG になることをテストで確かめた。
2. **未充填は `tone` と `dashed` だけ**。`titleTone` はもともと書かなければ `undefined` のまま（配置で `tone: 'accent'` なら accent と決まる）なので、変えるところがない。`icon` / `stroke` も書かなければ `undefined` のまま。`frameStyle` を書いた group だけ `tone` を `undefined` のまま残し（型も `GroupBand.tone?` にした）、`dashed` の `plain → true` の既定を付けない。書かない group の帯はバイト同一（`JSON.stringify` の比較と、未使用の `frameStyles` を付けた図の SVG 一致で確かめた）。`rewrite({tone: 'plain'})` の派生の `dashed: true` も、未解決の `frameStyle` がある帯には付けない（付けると書いた値として扱われ、スタイルの `dashed: false` に勝ってしまう。解決時に plain の既定をスタイルの後で付ける）。
3. **解決は `lib/frame-styles.ts` の `resolveGroupFrameStyle`**（1 つの group をその場で埋める。`frameStyle` は解決後に消す）。`lib/bands/group.ts` の hook が帯の木を歩いて `frameStyle` の残る group にだけ呼ぶ（`lib/bands/` の中なので `.type === 'group'` を使える。外には増やさない）。`lib/core.ts` は hook のある定義を探して配置の前に 1 回呼ぶ。group のない bundle は `lib/frame-styles.ts` 本体を束ねないが、探す 1 巡り（約 +150 バイト）は払う（`strokeEnv` と同じ構え。当初「払わない」と書いたのは誤りで直した）。`ToneEnv` の登録・`data-tone-colors`・`a11y-nontext-contrast`・暗い配色は、解決後の `stroke` を U2 の経路がそのまま読むので、追加の配線は要らない。
4. **検査は使うときに、その場の検査で**（round 1 の M1・M2）。`diagram({frameStyles})` はしまっておくだけで、使うスタイルだけ解決時に検査する（`renderBands` / `renderBandsHtml` / `renderBandsPptx` も同じ hook を通るので検査される。使わない不良スタイルは黙って通る）。`stroke` は group 自身の `checkStroke`（場所つきに引き出した）、`tone` は `assertOneOf` + `assertBoxTone`、`titleTone` は `assertOneOf` と、既存の検査を使い回す（2 つ目の HEX6・色表は持たない）。設定ファイルだけは読み込み時に全部検査する（`checkFrameStyles`。node のみ）。
5. **誤りの文言**（英語の既存の流儀に合わせた）。知らない名前は全文描画では `frameStyle 'x' is unknown (write it in diagram({frameStyles}) or .svg-diagram.json "frameStyles")`、選択的描画では `write it in renderBands({frameStyles})`（呼び口を渡して書き分ける）。使うスタイルの形の誤りは `frameStyle 's'.tone must be …` のようにスタイル名つき。`stroke` の形と組み込み色 + `dark` は group と同じ規則・同じ文。`frame: false` + `frameStyle` は `group({frame: false}) draws no frame, so it takes no frameStyle`（既存の文言は変えない）。スタイルのアイコンに見出しがないときは `group({frameStyle: 'x'}) needs a title — …`。
6. **見出しの rich text の検査は DSL 時のまま**。`frameStyle` の `tone: 'accent'` で見出しが accent になるとき、DSL 時に許した `em.accent()` が結果的に無色になる（描画は正しく accent）。逆の誤検出はない（group に書いた `tone` は DSL 時に分かる）。再検査の配線は費用に見合わないので足さない。
7. **設定の合わせ方は名前ごと**（`mergeFrameStyles`: `{...base, ...own}`）。`tones` の色ごとの合わせとは違い、図のスタイルが名前の単位で置き換わる（D1 の「名前ごとに勝つ」どおり）。`schema/config.schema.json` は `pnpm schema` で作り直した。
8. **予算**（Q11。64 バイト切り上げ、実測をコメントに記録。round 1 の指摘後に測り直し）。`./browser` は実測 1,121,833 → 上限 1,121,856（`origin/main` の上限 1,119,168 に対し +2,665。`main` は U4・U8 済み・この枝は U7 までの取り込みなので、U4・U8 分を含まない値。内訳の実測: 解決路を抜くと 1,119,612 になるので、検証つきリゾルバ + hook + core の 1 巡りが約 +2.2KB、残り約 +0.4KB が group DSL・rewrite・配置の差分）。部品ごとは、U4 の取り込みで古くなったこの枝の値を `main` の値に戻した上で、測って超えた 12 行だけ上げた（`main` 未満には下げない。いずれも実測の 64 バイト切り上げ）: affinity（esbuild 121,536 / Vite 153,728）、Selective HTML group（91,840 / 115,456）、Selective PPTX Group（150,848 / 178,816）、Composer Affinity（106,944 / 136,256）、Group（88,640 / 111,744）、Group row（99,328 / 126,400）、Areas（103,936 / 132,224）の group 系が +2.3〜2.8KB、Composer Hero・Icon row が +0.3KB（core の 1 巡り分）、`./render`・`./markdown`・`./remark`（Vite の node 描画）が +0.2〜6.2KB。ほかの部品は `main` の余白に収まったので `main` の値のままにした。
9. **golden は変わらない**。`examples/out/` に触らず、`node check-diagram.ts --strict examples/*.ts` が通り、`frameStyle` を書かない図の SVG が main とバイト一致することを確かめた。PPTX・spec の形は変えない（`board` に `frameStyle` は足さない。D1 の「JSON spec: 範囲外」どおり）。
10. **公開の型が 2 つ増える**: `FrameStyle`、`FrameStyles`（`test/fixtures/public-exports.json` に 3 入口ぶん足した）。`GroupBand.tone` は `frameStyle` の未解決のために省略可能になった（解決後は必ず入る。配置は `?? 'muted'` で読む。README の構成図の節にも型の注意を 1 行足した）。README に D1 の AWS 風の例を載せた（作り話の文言だけ）。

**U4・U8 を含む main を merge した後の予算**（Q11）: `./browser` は 1,125,494（上限 1,125,504。main の 1,122,731 から +2,763）。`core.ts` の名前つき枠の探索（約 120〜250 B）が spec 一覧・選択描画など core を使う部品すべてに乗るので、超えた 171 件を実測の切り上げにした。`./render` は esbuild 952,835 / Vite 902,599（`lib/frame-styles.ts` 約 2.1 KB と group・config の検査）。
