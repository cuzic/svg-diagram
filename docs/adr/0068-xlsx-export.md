# ADR 0068: 一部の図を Excel(.xlsx)に書き出す(`svg-diagram xlsx`)。描いた絵ではなく、図の元のデータを表にする

- 状態: 提案(2026-11-20。Opus のレビューを 4 回反映。同日、利用者の決定(ガントの形、休日、140 日、BPMN の 2 枚のシート)を反映し、さらに Opus のレビューを 2 回反映。同日、予実のガントを足し、Opus のレビューを反映。2026-12-01 改訂(同日、Opus のレビュー 1 回を反映): ADR 0080(帯の定義と adapter)、0086(`bpmn()` を `swimlane()` に統合)、0089(明示の列の `kind`)に合わせて書き直し、予実のガントの SVG・PowerPoint の部分を ADR 0090 に切り出した。未決 5 つはオーナーが既定どおりに回答した)
- **保留: オーナーが Excel の作業を始めるまで、実装しない。** 始めるときに、もう一度 Opus のレビューを回して承認を取る。
- 基点: `origin/main`(b82e557b、ADR 0089 まで)
- 関連: ADR 0090(予実のガント。PR #374 の根拠)、ADR 0080(`BandDef`、出力形式の adapter、`svg-diagram/zip`、大きさの予算)、ADR 0086(`bpmn()` → `swimlane({cols: 'auto'})`)、ADR 0089(明示の列の swimlane の `kind`)、ADR 0088(比較表の説明だけのセル・推奨の列・行の上限。D4〜D6)、ADR 0027(PowerPoint への書き出し)、ADR 0054(PowerPoint のグループと表)、ADR 0007(結果が入力だけで決まること)、ADR 0071(JSON Schema)
- 例のデータはすべてこの ADR のための作り話

## 背景

PowerPoint に加えて、Excel でも保存したいという要望が届いた(利用者、2026-11-20)。例として挙がったのは BPMN とガントで、「すべての図を Excel にできる必要はなく、表形式やグラフなどを含めて一部の図だけでよい」とのこと。

Excel で図を受け取った人がしたいことは、PowerPoint の場合とは違う。PowerPoint では見た目を少し直してスライドに貼る。Excel では、並べ替える、日付を書き換える、行を足す、集計する、別の表に写すといった、**データとしての使い方**をする。そのため Excel に図の絵(図形の配置)を写しても、使い道は少ない。ただし BPMN については、日本の現場で多い「Excel 方眼紙に描いたフロー図」の需要もある。

初稿を見た利用者が、次のことを決めた(2026-11-20)。

- ガントは「表現と内部データを分離した上で、Excel 方眼紙で、セルの背景色や IF を使って」Excel にする(D4)。
- 「土日、祝日とかも内部データとして持たせた上で、休日と分かるように出力」する(D4a)。
- 1 日 1 列と 1 週 1 列の境は 140 日でよい(D4)。
- BPMN は「両方の書き方のシートを含む Excel を出力して、使う側が選択できるように」する。業務の一覧の表と、方眼紙に描いたフロー図の 2 枚(D7)。
- 予定と実績の 2 段のガントを、新しいバンドではなく既存の `gantt` の入力で指定できるようにする。

2026-12-01、オーナーが次のことを決めた。

- 予実のガントの入力・検査・SVG・PowerPoint は、ADR 0090 に切り出して先に決める(以前の D4b)。Excel の書き出しを待たずに PR #374 を進めるため。予実のガントを Excel にしたときのシートの形は、この ADR の D4 に残す。
- 未決だった 5 つは、どれもこの ADR の既定のとおりとする(「決定済みの問い」の節)。
- この ADR は、オーナーが Excel の作業を始めるまで保留とする。

その間に main は大きく変わった。ADR 0080 で帯は帯ごとの定義(`BandDef`)になり、全帯の表(`LAYOUT_HANDLERS`・`EMIT_HANDLERS`・`CHILD_BANDS` など)は消えた。0080 の Q13 は、この ADR を「帯ごとの adapter の形に改訂してから実装する」と決めている。ADR 0086 で `bpmn()` は `swimlane({cols: 'auto'})` の非推奨の別名になり、ADR 0089 で明示の列の swimlane にもイベントとゲートウェイを書けるようになった。この改訂は、それらに合わせたものである。

## コードで確かめたこと(`origin/main` b82e557b)

- **帯の定義**: どの帯も `BandDef`(lib/band-def.ts)を持ち、DSL が作る帯の値は定義への参照を持つ(`defOf`)。全部入りの DSL(`dsl-pure`)が作る素のデータは、描くときに定義が付く。たどる側は `definitionOf`(lib/full-definitions.ts の `definitionOfBand`)を渡す(lib/band-children.ts:1-5 のコメント)。
- **入れ物**: 子の帯は `childrenOf(band, definitionOf)`(lib/band-children.ts:14)が定義の `children` から返す。swimlane の手順も含めるのは `nestedBandsOf`(:19)で、`cols: 'auto'` の swimlane では `[]` を返す(:20)。
- **ガント**(lib/bands/gantt.ts、lib/gantt.ts、型は lib/types/timeline.ts):
  - 入力 `GanttBand` は、タスク `{label, id?, start, end? | days?, milestone?, progress?, after?, tone?}` かセクション `{section}` の `rows` と、`from` / `to` / `today` / `todayLabel` / `extendToToday`(:89)。ADR 0090 で `actual` が加わる。
  - `spanOf`(lib/gantt.ts:32)は export された純粋な関数。`axisOf`(:50)は export されていない。入力の検査は今 `layoutGantt` の中(:88-114)にあり、ADR 0090 の D2 で純粋な関数 `ganttModel` に移る。
  - 目盛りを週から月に切り替える日数は `SHORT_AXIS = 140`(:63)。
  - `today: 'auto'` は `fillAutoToday`(lib/today-auto.ts:12。呼び出しは lib/dsl/diagram.ts:117 の `detachData`)で日付になる。JSON の spec は `auto` を受け付けない。
  - JSON の spec の部品は lib/spec-parts/gantt.ts(`defineGanttPart`)と lib/spec-parts/selective/gantt.ts。schema は `pnpm schema` で作る。
- **スイムレーン(BPMN)**(ADR 0086):
  - `bpmn()`(lib/dsl/bpmn.ts)は非推奨の別名で、`SwimlaneAutoBand`(lib/types/sequence-table-swimlane.ts:233-246。`type: 'swimlane'`、`arrange: 'auto'`、`lanes`、`nodes`、`flows`、`dir?`、`via?: 'bpmn'`)を返す。DSL の `swimlane(…, {cols: 'auto'})` の手順の `title` / `body` は、ノードの `label` / `sub` に入る(0086 D1)。
  - ノードは `{id, lane, label?, sub?, kind?, tone?, icon?, iconTone?}`(DSL が `iconGlyph` を足す)(kind は `task` / `start` / `end` / `xor` / `and` / `or`)、フローは `{from, to, label?, line?}`(`line: 'dashed'` はレーンをまたぐメッセージ)。
  - 入力の検査は `checkSwimlaneAutoInput`(lib/layout-swimlane-auto.ts:42)。層は `layoutLayered`(lib/graph-layout.ts)で決まる。
  - 置いた後は `LaidOutBpmn`(lib/types/diagrams.ts:584。`type: 'bpmn'`)のまま。
  - 明示の列の swimlane(`SwimlaneTimedBand`)は、手順が `steps` の box の帯で、ADR 0089 で `kind`(イベント・ゲートウェイ)を持てるようになった。記号の手順は、置いた後に 1 つずつ `LaidOutBpmn` になる(0089 D5)。
  - `BpmnBand` の型(lib/types/diagrams.ts:443)は公開の型として残るが、DSL は作らない。
- **表**: `TableBand`(lib/bands/table.ts)。セルは `string | number | {text?, mark?, icon?, tone?, …}`。利用者が直接書いた数値は数値のまま残る。**しかし意味の表の組み立て側は、数値を文字にしている**: FMEA の RPN は `{text: String(n)}`(lib/semantic-table.ts:104)、QFD の得点は `String(n)`、相対 % は `n.toFixed(1)`(同 :138-139)。列の見出しにも `'故障\nモード'` のような手で入れた改行がある。セルの解き方は `cellOf`(lib/layout-table.ts:26)。
- **グラフ**: `chart` の帯は kind ごとに別の帯の定義を持つ(lib/bands/compare.ts、harvey.ts、heatmap.ts …。どれもデータの `type` は `'chart'`)。`ChartKind` は 21 種(lib/charts-base.ts:13)。
  - compare のセルは `[mark, note]` か `null`。ADR 0088 で、印の無い説明だけのセル(D4。`['-', 説明]`、JSON では `{mark: '-', note}`)と、推奨の列(D5。`highlight`、札の `highlightLabel`)が加わり、行の上限が 20 になった(D6。lib/spec-parts/compare.ts:12)。
  - harvey は評価のほかに `notes`・`levels`・`highlight`、heatmap は `min`・`max`・`levels`・`unit`・`decimals` を持つ。
  - **折れ線・棒・散布図は `chart` の帯ではない**。`lines()` は `plane` の帯に展開され(lib/charts-lines.ts:54 の `linesOpts`)、系列の構造は帯に残らない。`bars`・`stackedBars`・`pareto`・`histogram` は `BarsBand`(lib/types/bars.ts)。
- **出力形式の adapter**(ADR 0080 D6):
  - PowerPoint の選択の入口 `svg-diagram/pptx`(lib/pptx/selective.ts)は、帯ごとの adapter(`svg-diagram/pptx/bands/<名前>`)を受け取る。adapter の無い帯は絵になり、`fallbacks` に載る。`strict` ならエラー(:43-50)。全部入りの表 `BAND_HANDLERS`(lib/pptx/bands.ts:23)はまだ残っているが、0080 D13 S3 で消える。
  - 0080 D6 は、Excel を最初から `svg-diagram/xlsx` と `svg-diagram/xlsx/bands/<名前>` の adapter の形で書き、adapter の無い帯を飛ばして `xlsx-band-skipped`(警告。`strict` ならエラー)と報告する、と決めている。
- **zip**: `svg-diagram/zip`(package.json の `./zip` → lib/pptx/zip.ts の `zipEntries`)が公開されている。圧縮は呼び出し側の仕事で、Node は lib/pptx/zip-node.ts、edge は lib/pptx-edge-core.ts の `deflateRaw`(:32。export されていない)と `zipPackage`(:39)。同じ入力から同じバイト列を出す(ADR 0027)。
- **PowerPoint のコネクタ**: lib/pptx/connectors.ts。今の PowerPoint の BPMN は `bpmn: 'image'` → `svgShapesXml` で、SVG から変換した図形になり、矢印はノードに接続されていない。
- **XSD の検査**(test/helpers/pptx/xsd.ts)は、取得済みの ECMA-376 の過渡的スキーマを使い、`pml.xsd` を決め打ちしている。同じ場所に `sml.xsd` もある。
- **大きさの予算**: 入口と組み合わせごとの上限は scripts/check-package-bundles.ts にあり、全部入りのブラウザの上限は bundle-budget.json にある。ADR 0080 D12 の表は「箱・行 + Excel: 約 270〜300 KB(コードが無いので根拠は弱い)、0068 の実装の後に有効」としている。

## 決定

### D1: 元はレイアウトの結果ではなく、帯の入力のデータ。検査と計算は共有する

Excel のシートは、`Diagram` の `bands`(入力)から作る。adapter は、帯のデータ(DSL の構築関数が作り、`band()` で定義を付けたもの、または全部入りの素のデータ)を読む(0080 D6)。`LaidOut*` は使わない。

- 理由: Excel に写したいのは位置ではなく意味(タスク、日付、担当、値)である。入力にはそれが残っている。レイアウトの結果は、ピクセルに直したあとの値である。
- 結果として、データのシートを作るのに**レイアウトをしない**。文字の幅の計測もフォントも要らない。
- 例外は BPMN のフロー図のシート(D7)で、図形の位置にレイアウトの結果(`LaidOutBpmn`)を使う。このシートだけは文字の計測が要る(D9)。
- レイアウトの中にある**入力の検査と計算は、純粋な関数として共有し**、SVG・PowerPoint・Excel が同じものを呼ぶ。入力の検査で誤りになる入力は、Excel でも同じメッセージで誤りにする。Excel 用に書き直さない。レイアウトでしか分からない誤り(ガントのタスク名が長すぎる、描画の領域が狭すぎる、BPMN が幅に収まらない)は、計測しない Excel では出さない。
  - ガント: ADR 0090 D2 の `ganttModel`(検査、軸、期間、実績)を読む。休日は、このモデルに足さず、Excel の側の別の関数で計算する(D4a)。
  - スイムレーン(`cols: 'auto'`): 既存の `checkSwimlaneAutoInput` を使う。
- `today: 'auto'` は CLI でも埋める(D9)。

### D2: 帯ごとの adapter。adapter の無い帯は飛ばして報告する

ADR 0080 D6 のとおり、全帯の表(`satisfies {[T in Band['type']]: …}`)は作らない。

- **形**: `svg-diagram/xlsx` が書き出しの枠(ブック、シート、共有文字列、書式、zip)を持ち、帯ごとの adapter を `svg-diagram/xlsx/bands/<名前>` に置く。
  ```ts
  import {toXlsx} from 'svg-diagram/xlsx';
  import {xlsxGantt} from 'svg-diagram/xlsx/bands/gantt';
  import {xlsxTable} from 'svg-diagram/xlsx/bands/table';
  const {xlsx, issues} = await toXlsx(d, {bands: [xlsxGantt, xlsxTable]});
  ```
- **adapter の形**: `{def, name, accepts?(data): boolean, toXlsx(data, ctx) → シートの並び}`。
  - `def` は帯の定義。枠は呼び出しごとに `Map<BandDef, adapter>` を作り、帯ごとに定義で引く。chart の kind(compare・harvey・heatmap)はデータの `type` がどれも `'chart'` なので、型の名前ではなく定義で引く必要がある。**adapter を import しなければ、その帯の Excel のコードは束ねられない**。
  - `name` はシートの種類の名前(`表`・`ガント`・`比較表`・`業務フロー` など。D3)。枠は帯の種類で分岐しない。
  - `accepts` は、同じ定義の帯のうち一部だけを受け持つための述語(既定は常に真)。スイムレーンの adapter は `data.arrange === 'auto'` で真を返す(帯のデータの項目で判定するので、`.type === '<リテラル>'` は増えない)。`accepts` が真の帯には、`toXlsx` は必ずシートを返す(「作ってから捨てる」をしない)。
  - 参考: PowerPoint の選択の入口は今、置いた後の `type` で adapter を引いている(`PptxBands`、lib/pptx/adapter.ts:22、lib/pptx/selective.ts:43)。Excel は 0080 D6 どおり定義で引く最初の出力形式になる。PowerPoint を写して型で引かない。
- **定義の無い帯(素のデータ)**: CLI の `.ts`(全部入りの DSL)と、全部入りで組み立てた JSON の spec の帯は、定義を持たない(lib/band-children.ts:4-5)。`toXlsx` の options に `definitionOf?: DefinitionOf` を持たせ、全部入りの入口(CLI、`./xlsx/edge`)は `definitionOfBand`(lib/full-definitions.ts)を渡す。渡されず、帯が定義を持たないときは、飛ばさずに誤り(「定義の無い帯。選択の入口の構築関数で作るか、`definitionOf` を渡す」)にする。
- **入れ物**: 枠は、どの帯についても `childrenOf(band, definitionOf)` で子をたどる。シートの順は、深さ優先の出現順。group の中の表やガントも落とさない(表やガントを子に持てるのは `group`・`tree` の帯のノード・`image` の `children`。`grid` と `grouprow` の子は箱だけ。lib/types/containers.ts:216、:92)。
  - 明示の列の swimlane の手順(`steps`)は `childrenOf` に入らない(`nestedBandsOf` だけが返す)ので、たどらない。手順は箱なので、たどっても飛ばすだけである。
- **飛ばした帯の報告**(0080 D6「黙って落とさない」):
  - adapter の無い帯(`accepts` が偽のものを含む)は、シートにせず、`xlsx-band-skipped`(警告)として **1 帯 1 件**(型名、chart なら kind、あれば `id`)で `issues` に入れる。子を持つ帯(`image`・`tree`)も、それ自身の中身(絵、箱)を飛ばしたことを報告する(「tree の箱を飛ばした。中の表は『表』のシートにした」)。
  - ただし、**表にする中身が無い帯**は報告しない: 文字や飾りだけの帯(`caption`・`spacer`・`legend`・`connect`)と、中身が子だけの入れ物(`group`・`row`・`grid`・`grouprow`)。これらは `svg-diagram/xlsx/bands/layout` の adapter の束(`xlsxLayout`)が「シート 0 枚」で受け持つ(子は枠がたどる)。全部入りの入口は、これも渡す。選択の入口で渡さなければ、ほかの帯と同じく報告される。一覧は adapter の束で持ち、`BandDef` に Excel のための印を足さない(0080 D6「BandDef に出力形式のコードを入れない」)。`group` の題は、シートの 1 行目の題と同じく見出しであって、表のデータではないので落としてよい。
  - CLI は、表示するときだけ種類ごとにまとめる(「箱 12 個を飛ばした」)。
  - `strict: true` のときは、`xlsx-band-skipped` が 1 つでもあれば、ブックを作らずに `{xlsx: null, issues}`(誤りの重さ)を返す。CLI は 0 でない終了コードで終わる。投げはしない(edge の PowerPoint の `noPptx` と同じ形)。
- **対応する帯が 1 つも無い図**(D3)は、`accepts` だけで判定できる(シートを作る前に)。
- 生の `{type: 'bpmn'}` のデータは、定義が `swimlaneAutoDefinition`(lib/full-definitions.ts:115)で、スイムレーンの adapter(`swimlaneDefinition` がキー)には当たらず、飛ばして報告する。もう描けないデータ(ADR 0086 D6)なので、それでよい。

第 1 段の adapter:

| adapter | 受け持つ帯 | シート |
|---|---|---|
| `xlsx/bands/table` | `table`(RACI、マトリクス、FMEA、QFD などの意味の表を含む) | 表(D5) |
| `xlsx/bands/compare`・`harvey`・`heatmap` | `chart` のそれぞれの kind(帯の定義が kind ごとに別) | 表(D5) |
| `xlsx/bands/gantt` | `gantt`(予実のガントを含む) | データのシート(タスク、休日)と、方眼紙の表示のシート(D4、D4a) |
| `xlsx/bands/layout` | 文字・飾り・入れ物(上) | なし(子をたどるだけ) |

第 2 段: `xlsx/bands/swimlane`。**`cols: 'auto'` の swimlane(`arrange: 'auto'`。非推奨の `bpmn()` で書いたものを含む)だけ**を受け持ち(`accepts`)、業務一覧とフロー図の 2 枚のシートにする(D7)。明示の列の swimlane(ADR 0089 の `kind` 付きを含む)は `accepts` が偽で、飛ばして報告する。

第 3 段: 数値のグラフ(D6)と、明示の列の swimlane。

adapter を作らないもの: 構成図、箱と矢印、マインドマップ、ワイヤーフレーム、数式など、データの表にすると意味を失う図。`chart` の 21 種のうち第 1 段・第 3 段に挙げていない kind も、adapter を作るまでは飛ばして報告する。

### D3: 1 つの図は 1 つのブック。対応する帯ごとにシート(ガントと BPMN は複数枚)

- シートの名前は、帯の `id` があればそれ、なければ adapter の `name`(`表`・`ガント`・`比較表`・`業務フロー` など。D2)。`id` の無い同じ種類の帯がブックに 2 つ以上あるときだけ、それらに出現順に番号を付ける(`表 1`・`表 2`。`id` のある帯は数えない)。1 つの帯が複数枚になるときは、名前の後ろにシートの役目を付ける(`ガント`・`ガント タスク`・`ガント 休日`、`業務フロー 業務一覧`・`業務フロー フロー図`)。Excel の決まりに合わせて直す。31 文字を超えるときは、役目の部分(` タスク` など)を残して、id の側を切る。
  - 31 文字まで(UTF-16 の単位で数える)。
  - `[ ] : * ? / \` を使わない。空にしない。先頭と末尾に `'` を置かない。
  - `History` は予約されているので使わない。
  - 重複は大文字と小文字を区別せずに判定し、重なれば番号を付ける。
- 飛ばした帯の報告と `strict` は D2 のとおり(`issues` には 1 帯 1 件、CLI の表示は種類ごとにまとめる)。
- 対応する帯(`accepts` が真の adapter のある帯)が 1 つも無い図は、ブックを作らずに誤りにする。メッセージには、Excel にできる部品の一覧を入れる。
- **シートの行の配置**(全シート共通):
  - 1 行目: 図の題(`title`)。出典(`sourceLine`)、アイコンを省いた注記(D5)、harvey の段階の名前と compare の札の文字(D5)があれば、同じ行の右に続けて書く。
  - 2 行目: 空ける。題と見出しのあいだに空の行が無いと、Excel の並べ替えとフィルターが見出しを見誤る。
  - 3 行目: 見出し。4 行目から本体。
  - 出典や注記を表の下に置かないのは、行を足したときにぶつかるため。
  - 並べ替えとフィルターの範囲は `<autoFilter ref="A3:…"/>` で見出しの行から明示する(ガントのタスクのシートは、色の列を含む全列。並べ替えで色がタスクから離れないように)。自動の範囲検出に任せない。
  - ガントの表示のシートと BPMN のフロー図のシートは表ではないので、この配置に従わない(D4、D7)。
- 表の帯自身の `title`(ER のエンティティ名など)は、図の題とは別に、1 行目の題の後ろに「 — 」で続けて書く。
- 図の絵(SVG や PNG)は、第 1 段ではブックに入れない(オーナーの回答、2026-12-01)。

### D4: ガントはデータのシートと、Excel 方眼紙の表示のシートに分ける

ガントの 1 つの帯は、次の 3 枚のシートになる。利用者が直すのはデータのシートで、表示のシートは数式で追いかける。

| シート | 役目 |
|---|---|
| `ガント タスク` | データ。1 行 1 タスク(セクションも 1 行)。利用者が直す |
| `ガント 休日` | データ。軸の期間の祝日と指定の休日(D4a)。利用者が足せる |
| `ガント` | 表示。方眼紙の上にバーを描く。セルは数式だけで、手では書かない |

ブックを開いたときに見えるのは、最初のガントの表示のシートとする(作業中のシートに指定する)。

#### タスクのシート(データ)

D3 の行の配置に従う(見出しは 3 行目、本体は 4 行目から)。

| 列 | 中身 |
|---|---|
| A | 種類: `タスク`・`マイルストーン`・`セクション` |
| B | 名前(タスク名、またはセクション名) |
| C | 開始日(日付の値) |
| D | 終了日。`end` のタスクは値、`days` のタスクは数式 `=C4+E4-1`、マイルストーンは `=C4` |
| E | 日数。`end` のタスクは数式 `=D4-C4+1`、`days` のタスクは値、マイルストーンは `1`(両端を含む暦日。SVG と同じ) |
| F | 稼働日数: `NETWORKDAYS.INTL(C4,D4,週末,休日)`。週末は D4a の曜日、休日は休日のシートの日付の列 |
| G | 進捗(`progress` を `0%` の表示形式で。無ければ空) |
| H | 先行タスク(`after` の id を、そのタスクの名前で書く) |
| I | 色: `danger` / `muted`。`accent` と、利用者が足した行は空 |
| J | id(`after` が参照する名前。無ければ空) |

- D 列と E 列を入力の形に合わせるのは、`days` で書いたタスクの期間を、数式を書き換えずに E 列の値で直せるようにするため。
- セクションの行は C〜J を空にし、灰色と太字を条件付き書式(A 列が `セクション`)で付ける。並べ替えても書式が行についていく。
- `NETWORKDAYS.INTL` は Excel 2010 で入った関数なので、ファイルには `_xlfn.` を付けて書く必要がある見込み(実機で確かめる)。週末を 7 曜日すべてにする入力(`"1111111"`)は Excel でエラーになるので、`ganttModel` の検査で弾く。
- 列の文字は、書き出しの中で列の名前から引き、数式に直接書かない(予実のガントで列がずれるため。下の「予実のガント」)。

#### 休日のシート(データ)と名前の定義

- 列: A 日付、B 名前(`元日`・`振替休日` など)、C 種類(`祝日`・`振替休日`・`国民の休日`・`指定`)。行は日付の順。
- 本体の最後の行より 50 行先までを、`休日` という名前にする(範囲は `'ガント 休日'!$A$4:$A$N`)。名前はシートに限った定義名(`localSheetId` 付き)とし、同じ名前をタスクのシートと表示のシートに 1 つずつ定義する(シートに限った名前は、そのシートからしか引けないため)。ガントが 2 つあるブックでも衝突させない。タスクのシートの F 列と、表示のシートの補助の行(後述)は、この名前を参照する。利用者が下に休日を足せば、どちらにも効く。
- 週末の曜日は、`ganttCalendar` の値(D4a)を数式の中に定数として書く(`NETWORKDAYS.INTL` の週末の文字列 `"0000011"` など)。シートの上では変えられない(オーナーの回答、2026-12-01)。

#### 表示のシート(方眼紙)

列の並び:

| 列 | 中身 |
|---|---|
| A | 名前 `=IF(INDEX('ガント タスク'!$B:$B,ROW())="","",INDEX('ガント タスク'!$B:$B,ROW()))` の形 |
| B | 開始日(写し。`=N(INDEX('ガント タスク'!$C:$C,ROW()))`) |
| C | 終了日(写し。同じく `N(INDEX(…))`) |
| D | 進捗(写し。同じく `N(INDEX(…))`) |
| E | 種類(写し。文字なので A と同じ形。隠す) |
| F | 色(写し。A と同じ形。隠す) |
| G 以降 | 日付の方眼 |

- 行はタスクのシートの行と 1 対 1 で、**同じ行の番号の行を `INDEX(列, ROW())` で引く**。決まったセル(`'ガント タスク'!B4`)を参照すると、タスクのシートの途中に行を挿入したときに参照がずれて足した行が表示されず、行を削除したときに `#REF!` になるため。`INDEX` は揮発性の関数ではない。
- この形で、タスクのシートの並べ替え・途中への挿入・削除・末尾への追加のどれにも、表示が追随する。行の数は、タスクの数より 50 行多く用意する。予備の 50 行を超えて足した行は、表示されない。
- 数値の写し(B〜D)は `N(…)` で包み、空のセルを 0 にする。空の文字列 `""` のままだと、進捗の無いタスクや開始日だけの行で、方眼の数式が `#VALUE!` になるため。
- タスクのシートでフィルターをかけて行を隠しても、表示のシートの行は隠れない(仕様)。
- 条件付き書式は、同じシートの写しの列(B〜F)と補助の行だけを参照する。別のシート(定義名を通すものも含む)を条件付き書式から参照しない(古い Excel と LibreOffice で効かないことがあるため)。別のシートを参照するのは、セルの数式だけにする。
- 1〜3 行目: 1 行目に題、2 行目に月(`m月`)、3 行目に日(日付の値を `d` で見せる)。4 行目から本体。見出しの行と A〜D 列を固定する。
- 補助の行(隠す。本体の最後の予備の行の下に置く): 日付の列ごとに休日かどうかを `=IF(OR(COUNTIF(休日,G$3)>0,週末の判定),1,0)` の形で出す。週末の判定は、D4a の曜日を `WEEKDAY(G$3)` と比べる式にする。**土日も祝日と同じく休日として塗る**。1 週 1 列のときは、補助の行も休日の規則も置かない(週の最初の月曜が祝日のとき、週全体が塗られてしまうため)。
- 方眼: 日付の列は正方形に近い幅(1 日 1 列は約 3 文字、1 週 1 列は約 4 文字)にし、行の高さをそろえる。
- 軸が 140 日以下なら 1 日 1 列、それより長ければ 1 週 1 列(月曜始まり)。境は、SVG が目盛りを週から月に切り替える日数(lib/gantt.ts:63 の `SHORT_AXIS` = 140)と同じ(利用者が決定)。

方眼のセルは **IF の数式で状態を出し、背景色は条件付き書式で塗る**。Excel では数式からセルの色を変えられないので、役目を分ける。

- セルの数式(1 日 1 列): 次の値を返す。
  - マイルストーンの日は `"◆"`。
  - 済んだ部分は `2`、残りの期間は `1`、期間の外は `""`。
  - 済んだ部分の判定は、開始日から `ROUND(日数×進捗,0)` 日ぶん。
  - 例: `=IF($E4="マイルストーン",IF(G$3=$B4,"◆",""),IF(AND($B4>0,G$3>=$B4,G$3<=$C4),IF(G$3<$B4+ROUND(($C4-$B4+1)*$D4,0),2,1),""))`。`$B4>0` は、開始日の無い行(写しが 0)を期間の外にするため。
- 1 週 1 列のときは、比較を「週の範囲との重なり」に替える。週の最初の日を `G$3` として、期間の判定を `AND($B4>0,G$3<=$C4,G$3+6>=$B4)` にする。済んだ部分の判定は、**その週のうちタスクに入る最初の日**(`MAX(G$3,$B4)`)で比べる: `IF(MAX(G$3,$B4)<$B4+ROUND(($C4-$B4+1)*$D4,0),2,1)`。週の途中から始まるタスクでも、進捗が 0 なら最初の週は `1` になり、済んだ部分の終わりが週の途中にあれば、その週は `2` になる。マイルストーンの判定も `G$3=$B4` を `AND(G$3<=$B4,G$3+6>=$B4)` に替える(月曜でないマイルストーンも、その週の列に出るように)。
- 表示形式は `;;;@` にする。数字(1・2)は見せず、文字(◆)だけを見せる。
- 条件付き書式(評価の順。`stopIfTrue`):
  1. 済んだ部分: 値が `2` のセルを濃い色にする。
  2. バーの色: 値が `1` のセルを、F 列(色)に応じて塗る。まず `danger`・`muted` の規則を置き、最後に F 列の条件なしで accent の規則を置く。**F 列が空の行(利用者が足した行を含む)は accent で塗られる**。
  3. セクションの行: E 列が `セクション` の行を灰色にし、A 列を太字にする(`dxf` の `font`)。静的な書式にしないのは、並べ替えで書式が行から離れるため。
  4. 休日: 補助の行が `1` の列を薄い灰色にする(バーより後に評価するので、バーは休日の上でも途切れない)。規則は同じシートの補助の行だけを参照する。
- `today` は、その日(週)の列の見出しを赤にする。静的な塗りで、`TODAY()` は使わない。ビルドは時計を読まない(ADR 0007)。
- 依存の矢印は描かない(タスクのシートの H 列の文字だけ)。

日付は 1900 年方式のシリアル値で書く。

- 値は 1899-12-30 からの日数(UTC の日の通し番号 + 25569)。
- Excel は 1900 年 2 月 29 日を実在の日として数えるので、1900-03-01 より前の日付はこの式で 1 日ずれる。そうした日付は誤りにする。
- 計算は UTC の日で行い、実行環境のタイムゾーンに依存させない。

#### 予実のガント(ADR 0090 の `actual: true`)

入力・検査・軸・SVG・PowerPoint は ADR 0090 で決まっている。ここでは Excel のシートの形だけを決める。遅れ(実績の終わりが予定の終わりより後)は、Excel でも自動で色にしない(0090 D7)。

- タスクのシートの列は、次のように変える。
  - C・D の見出しを「予定開始」「予定終了」にする。E 日数と F 稼働日数は予定について数える。実績の日数の列は置かない(実績開始と実績終了から分かり、列を増やさないため)。
  - G 進捗の代わりに、G 実績開始、H 実績終了を置く(`actual: true` のガントは `progress` を持たないため)。値は日付。進行中のタスクは H を空にする。マイルストーンの H は `=IF(G4="","",G4)` とする(実績の無いマイルストーンを 0、つまり 1900/1/0 と見せないため)。`days` で書いた実績は、計算した終了日を H に値で書く。
  - 先行タスク・色・id は I・J・K にずれる。セクションの行で空にするのは C〜K。
- 表示のシートは、**1 タスクを 2 行**(上が予定、下が実績)にする。
  - 写しの式は、`INDEX(列, ROW())` の代わりに `INDEX(列, 4+INT((ROW()-4)/2))` でタスクのシートの行を引く。決まったセルを参照しないので、上と同じく並べ替え・挿入・削除・追加に追随する。予備の行は 50 タスク分(100 行)にする。
  - 上の行か下の行かは、書き出すときに行ごとに決め、それぞれの行に別の式を書く(`ISODD(ROW())` のような数式では決めない)。
  - 列: A 名前(上の行だけに出す)、B 区分(`予定` / `実績` の定数)、C 開始・D 終了(上の行は予定、下の行は実績の写し。どちらも `N(…)`)、E 種類・F 色(隠す。上と同じ位置)、G 以降は方眼。進捗の列は無い。
  - 下の行の D(実績の終了の写し)は、`=IF(N(INDEX(H列,行))>0,N(INDEX(H列,行)),IF(N(INDEX(G列,行))>0,today の定数,0))` の形にする。終了があればその日、終了が空で開始があれば(進行中)書き出したときの `today` の値(数式の中の定数。`TODAY()` は使わない。`today` の無いガントでは開始の日 `$C` にし、開始の日だけを塗る)、どちらも空なら 0。マイルストーンはタスクのシートの H が G の写しなので、進行中にならない。
  - 方眼の数式(1 日 1 列)。上の行の例:
    `=IF($E4="マイルストーン",IF(G$3=$C4,"◇",""),IF(AND($C4>0,G$3>=$C4,G$3<=$D4),1,""))`
    下の行は `1` を `2` に、`"◇"` を `"◆"` に替えた式にする。`$C4>0` で、実績の無いタスクの下の行は空になる。
  - 1 週 1 列のときは、比較を `AND($C4>0,G$3<=$D4,G$3+6>=$C4)` にする。マイルストーンの判定も、`G$3=$C4` を `AND(G$3<=$C4,G$3+6>=$C4)`(その週に入るか)に替える。
  - 固定する列は A〜D。
  - 条件付き書式(評価の順。どれも `stopIfTrue`):
    1. 値が `2`(実績)で F 列が `danger` → 濃い danger。同じく `muted` → 濃い muted。値が `2` → 濃い accent(F 列の条件なし)。
    2. 値が `1`(予定)で、同じ順に薄い danger・薄い muted・薄い accent。
    3. セクションの行(E 列が `セクション`)を灰色にし、A 列を太字にする。セクションの 2 行はどちらも灰色にし、名前は上の行にだけ出す。セクションの行の方眼は空なので、バーの規則が先に止めることはない。
    4. 休日(D4a)。最後。
- モデル(`ganttModel`)は進行中の実績を `today` の日まで丸ごと含めるので、Excel でも今日のセルまで塗る(0090 D4 の注)。

### D4a: 土日と祝日は、ガントの内部データとして持つ

- 休日は、ADR 0090 D2 の `ganttModel` には足さない。SVG と PowerPoint は休日を描かないので、祝日の表と計算を SVG のガントの束(`Gantt` の帯の入口、spec の部品 `gantt`)に入れないためである。Excel の adapter(`xlsx/bands/gantt`)からだけ届く純粋な関数 `ganttCalendar(model, band): {weekend, holidays, warnings}` が、モデルと入力から次を計算する。
  - `weekend: number[]`: 週末の曜日(0 = 日曜)。既定は `[0, 6]`(土日)。
  - `holidays: {day: number, name: string, kind: '祝日' | '振替休日' | '国民の休日' | '指定'}[]`: 軸の期間の休日。
- 入力に次を足す(`GanttOpts`)。
  - `calendar?: 'jp' | 'none'`: 祝日の暦。既定は `'jp'`(日本の国民の祝日)。
  - `holidays?: (string | {date: string; name?: string})[]`: 会社の休業日など、指定の休日。
  - `weekend?: number[]`: 週末の曜日。
  - これらの入力の検査(`weekend` が 7 曜日すべて、`holidays` の日付の書式)は、SVG でも同じ誤りにするため、検査だけを `ganttModel` に置く(祝日の計算は置かない)。
- 日本の祝日は、外から取ってこずに、祝日法の規則を書いた純粋な関数(`jpHolidays(year)`)で計算する。ビルドがネットワークに触れず、結果が入力だけで決まるようにするため(ADR 0007)。
  - 扱うもの: 日付の決まった祝日、ハッピーマンデー、春分の日と秋分の日、振替休日、国民の休日。
  - 2000 年以降の規則の切り替え:
    - 成人の日と体育の日のハッピーマンデー(2000 年から)
    - 海の日と敬老の日のハッピーマンデー(2003 年から)
    - 昭和の日の新設、みどりの日の 5 月 4 日への移動、振替休日の規則の変更(2007 年から)
    - 山の日(2016 年から)
    - 天皇誕生日の 12 月 23 日から 2 月 23 日への移動(2019 年は該当日なし、2020 年から 2 月 23 日)
    - 体育の日からスポーツの日への改称(2020 年から)
  - 一回きりの例外: 2019 年の即位の日(5 月 1 日)と即位礼正殿の儀の日(10 月 22 日)、それに伴う国民の休日、2020・2021 年のオリンピックとパラリンピックによる海の日・スポーツの日・山の日の移動(2021 年 8 月 9 日の振替休日を含む)。
  - 春分の日と秋分の日は、天文の計算による近似の式で出す。正式には前年の 2 月に官報で決まるので、発表のない年の値は予測である。
  - 扱う範囲は 2000〜2099 年(春分と秋分の近似の式は 1980〜2099 年で有効とされる)。軸がその外にかかるときは誤りにせず、範囲の外の祝日を空にし、Excel の書き出しだけで警告を出す(`ganttCalendar` の `warnings`)。SVG と PowerPoint は休日を描かないので、今描ける SVG のガント(1990 年の計画など)が描けなくなることはない。
  - 法の改正があれば、この関数を直して新しい版を出す。
- 休日は、Excel では休日のシート(D4)と方眼の塗りに使う。1 週 1 列のときは、週の中に休日と平日が混ざるので方眼は塗らず、稼働日数(F 列)にだけ効く。
- **SVG と PowerPoint のガントには休日を描かない**(オーナーの回答、2026-12-01)。描くことにしたときは、`ganttCalendar` を SVG の側から呼べばよい。
- JSON の spec の gantt の部品(lib/spec-parts/gantt.ts)の schema・説明・例に、`calendar`・`holidays`・`weekend` を足し、`pnpm schema` で schema を作り直す。

### D5: 表はセルに、意味の値はセルの値に

- **数値は数値で書く**。利用者が直接書いた数値はそのまま書く。意味の表の組み立て側が文字にしている値(RPN、QFD の得点と相対 %)は、`TableCellSpec` に `value?: number` を足し、組み立て側で元の数値を残す。
  - `value` は内部用とする(`iconGlyph` と同じく組み立て側だけが入れる)。spec の schema には出さず、Excel の書き出しだけが読む。
  - `value` があれば、Excel には `text` ではなく `value` を書く。`text` は SVG の表示にだけ使う。
  - 表示形式は組み立て側が `value` と一緒に決める(`valueFormat?: string`)。QFD の相対 % は 12.3 のまま `0.0` で書く(SVG の表示と同じ数字にする)。
  - 文字列を正規表現で数値に戻すことはしない(郵便番号や品番を数値にしてしまうため)。
- `mark`(○△×◎)は、`cellOf`(lib/layout-table.ts:26)と同じ規則で、記号と、`text` があれば空白を挟んで続けて書く。`icon` は書き出さない(Excel のセルは SVG のアイコンを持てない)。代わりに 1 行目の題の行に注記を書く(D3)。
- 見出しの行、`rowHeader` の列、行の `tone` の塗り、太字、揃え、罫線は、SVG と同じ色で写す。色は常にライトの配色にする(Excel にはダークモードの考え方が無い)。
- 見出しの中の `\n` はセルの中の改行にし、折り返しを有効にする。
- 列の幅は、列の中の最長の文字列から決める(全角は半角 2 文字分として数える。改行のある文字列は最長の行で数える)。レイアウトの結果は使わない(D1)。
- **compare**:
  - 印のあるセルは、table の `mark` と同じく「記号 + 空白 + note」。
  - 説明だけのセル(ADR 0088 D4 の `['-', 説明]`)は、note だけを書く。`null`(未評価)は SVG と同じく「—」。
  - 推奨の列(`highlight`)は、harvey と同じく見出しを太字にする。札の文字(`highlightLabel`。既定「推奨」)は、1 行目の注記に「推奨: 列の名前」の形で書く。
  - 行は 20 まで(spec の上限)。
- **harvey**: 行は評価の観点、列は選択肢。選択肢ごとに、評価(0〜4 の数値)、玉の文字(◔◑◕● など)、注記(`notes` はセルごと。どれかのセルに注記がある選択肢だけ)の列を並べる。`null`(未評価)は、評価を空、玉を「—」にする。`levels`(段階の名前)は 1 行目の題の行に凡例として書く(D3)。`highlight` の列は見出しを太字にする。玉の字形が Excel の標準のフォント(游ゴシック、MS ゴシック)にあるかは未確認で、実装の前に確かめる。無ければ玉の列は書かない。
- **heatmap**: 値は数値のまま書く。濃淡は、`spec` の `min`・`max`・`levels` から段階ごとの `cellIs`(値の範囲)の条件付き書式を作って写す。値を直すと色も変わる。`unit` と `decimals` は表示形式に写す(例: `0.0"件"`)。

### D6(第 3 段): 数値のグラフは、データの表と Excel のグラフ

- 1 枚のシートの上にデータの表を書き、その表を参照する Excel のグラフ(`xl/charts/chartN.xml`、`c:chartSpace`)を、シートの描画(`xl/drawings/drawingN.xml`)に置く。データを直すとグラフも変わる。
- **前提として、元の系列を帯に残す型の変更が要る**。`lines()` は `plane` に展開されて系列の構造を失い、棒は `BarsBand` という別の帯である。組み立て関数が `source?: {kind: 'lines', series: …}` のように元のデータを残すようにする。この変更は、PowerPoint のネイティブのグラフ(ADR 0027 D3 で後回しにしたもの)の前提でもある。
- 写す先: `bars`・`stackedBars`・chart の `stacked` は `c:barChart`、`lines` は `c:lineChart`、`radar` は `c:radarChart`、散布図と `bubble` は `c:scatterChart` / `c:bubbleChart`。それぞれ帯の定義ごとの adapter(`xlsx/bands/<名前>`)にする。
- Excel の従来のグラフに無いもの(waterfall、treemap は chartex の `cx:chart`。sankey は該当なし)は、データの表だけを書く。
- グラフの XML の部品は、PowerPoint と共有できる形で作る。

### D7(第 2 段): `cols: 'auto'` のスイムレーン(BPMN)は、業務一覧とフロー図の 2 枚のシートを 1 つのブックに入れる

利用者の決定に従い、使う側が選べるように両方を出す。対象は `swimlane(…, {cols: 'auto'})` と、非推奨の `bpmn()` で書いた図(どちらもデータは `SwimlaneAutoBand`)。`via: 'bpmn'` の有無で出力を変えない。シートの種類の名前は `業務フロー`(D3)。

明示の列の swimlane は第 2 段では受け持たない(D2)。手順の列がすでに書き手の意図で決まっていて、業務一覧の並び順(層)の決め方が違うため。第 3 段で、手順の列(`col`)をそのまま並び順にする形で別に決める。

#### 業務一覧のシート(データ)

- D3 の行の配置に従う。1 行 1 ノードの表にする。列は次のとおり。
  - 番号
  - レーン
  - 種類: タスク、開始、終了、排他分岐(xor)、並行分岐(and)、包含分岐(or)
  - 名前(`label`)、補足(`sub`)
  - 次の手順: 番号と、条件があれば条件。複数あれば改行で区切る
  - 前の手順: 番号
  - 受け渡し: 次の手順へのフローが `line: 'dashed'`(レーンをまたぐメッセージ)なら、その旨
- 並び順のキーは(層、レーンの順、入力の順)。層は、`layoutLayered` のうちノードの大きさに依らない層の割り当て(循環を切ったあとの最長路の層)だけを、D1 に従って純粋な関数として切り出して使う。差し戻しのフローは、切られた辺として「次の手順」に書く。
- 入力の検査は `checkSwimlaneAutoInput`(D1)。

#### フロー図のシート(方眼紙の上の図形)

- シートの全部の列の幅と行の高さを、同じ大きさの正方形(20px 程度)にそろえる。いわゆる Excel 方眼紙にする。
- レーンの枠はセルで描く。
  - レーンのセルの範囲に罫線と塗りを付ける。
  - レーン名は、名前の列(縦向きの図では名前の行)の結合したセルに書く。
- ノードと矢印は、シートの描画(`xl/drawings/drawingN.xml`)の図形にする。
  - タスクは角丸の四角、イベントは円、ゲートウェイはひし形。
  - 矢印は、PowerPoint のコネクタの書き出しと中身を共有する(下)。経路が既定の折れ線(`bentConnector`)の形に合う矢印は、両端をノードの接続点に結ぶ(`a:stCxn` / `a:endCxn`)。合わない矢印は、接続しない折れ線(`freeform`)にする。**ノードを動かしたときについてくるのは、接続できた矢印だけ**である。
  - ノードの形(角丸の四角・円・ひし形)ごとに、接続点の番号(`idx`)と、レイアウトが選んだ辺(上下左右)との対応を決める。
  - 条件のラベルは、テキストボックスにする。
- 位置は `LaidOutBpmn`(レイアウトの結果)から取り、px を方眼のセルとセルの中のずれ(`xdr:twoCellAnchor`)に直す(D1 の例外)。利用者が列の幅を変えたときに図形が伸び縮みしないよう、`editAs="oneCell"` を検討する。
- 図形の共有は `a:` の中身に限る。lib/pptx/connectors.ts の `connectorXml` は PresentationML の `p:cxnSp`(`p:nvPr` を含む。lib/pptx/xml.ts:39-40)を書き、入力は `LaidOutConnect` とスライドの図形の id の表(`Ctx.glue`)である。Excel の描画は `xdr:cxnSp`・`xdr:sp` で、BPMN の矢印は `LaidOutBpmn.edges`(`{from, to, line, points}`)である。そのため:
  - コネクタの幾何(`prstGeom` と `avLst`)、線、矢じり、接続(`stCxn` / `endCxn`)を書く関数を、`p:` の枠から切り離して小さな共有のモジュールに出す。PowerPoint は `p:cxnSp`、Excel は `xdr:cxnSp` で包む。切り出しの受け入れ条件は、PowerPoint の出力のバイトが変わらないこと(PPTX の golden)。xlsx の束に lib/pptx/xml.ts など PowerPoint の部品が入らないことも、除外の検査で確かめる。
  - BPMN の `edges` を、その関数が読む形(点列と両端の図形)に直す関数を書く。
  - ノードの図形(角丸の四角・円・ひし形と、その中の印や文字)を書く関数を新しく作る。
  - 今の PowerPoint の BPMN は、SVG から変換した図形で、矢印がノードに接続されていない。
  - PowerPoint の BPMN を、この関数とコネクタの書き出しに替えるかは、**今は決めず、後で決める**(オーナーの回答、2026-12-01)。替えるときは、0080 の形の `pptx/bands/swimlane` の adapter の中の変更になる。

### D8: パッケージは自前で書き、zip は `svg-diagram/zip` を使う

- 書くパーツは次のとおり。第 2 段で `xl/drawings/`(BPMN のフロー図)、第 3 段で `xl/charts/` が加わる。
  - `[Content_Types].xml`、`_rels/.rels`
  - `xl/workbook.xml`、`xl/_rels/workbook.xml.rels`、`xl/styles.xml`、`xl/worksheets/sheetN.xml`、`xl/sharedStrings.xml`
  - `docProps/app.xml`、`docProps/core.xml`
- `styles.xml` に入れるもの:
  - 日付の表示形式(`d`、`m月`)と `0%`、`0.0` などを、id 164 以降の `numFmts` に足す。
  - 条件付き書式の塗りは `dxfs` に置く。`dxf` の `patternFill` では `fgColor` ではなく `bgColor` で色を指定する。
- 文字列は共有文字列(`sharedStrings.xml`)に置き、前後の空白と改行を保つために `<t xml:space="preserve">` で書く。
- ブックの定義名(`<definedNames>`)に、ガントの `休日`(D4)を書く。
- `autoFilter` を置くシートには、Excel が自分で保存するときと同じく、隠れた定義名 `_xlnm._FilterDatabase`(`localSheetId` 付き、`hidden="1"`)を `workbook.xml` に書く。
- `docProps/core.xml` に作成日時を書かない。同じ入力から同じバイト列を出す(ADR 0027 と同じ保証)。
- zip は、共有の小さな入口 `svg-diagram/zip` の `zipEntries` を使う(0080 D6)。圧縮は呼び出し側が渡す(Node は lib/pptx/zip-node.ts、edge は `CompressionStream` の `deflate-raw`)。
  - edge の `deflateRaw` と `zipPackage` は今 lib/pptx-edge-core.ts の中にある(`zipPackage` だけが export されている)。Excel の edge が PowerPoint の束を引かないよう、この 2 つを lib/pptx/zip.ts の隣の小さなモジュールに移し、pptx-edge-core.ts と Excel の edge がそれを import する。移した先は `./zip` から export しない(公開の名前を増やさない。`svg-diagram/pptx/edge` からの `zipPackage` の公開はそのまま)。
- 依存のライブラリ(exceljs、SheetJS など)は入れない。理由は ADR 0027 D4 と同じで、出力の決定性と、edge(Cloudflare Worker)で動くかどうかを自分で管理するため。ライブラリごとの詳しい比較はしていない。

### D9: 入口と大きさの予算

- **選択の入口**(0080 D3、D6):
  - `svg-diagram/xlsx`: 書き出しの枠。`toXlsx(diagram, {bands, definitionOf?, strict?, today?, measure?}): Promise<{xlsx: Uint8Array | null; issues}>`。
  - `svg-diagram/xlsx/bands/<名前>`: 帯ごとの adapter(第 1 段は `table`・`compare`・`harvey`・`heatmap`・`gantt`・`layout`、第 2 段は `swimlane`)。祝日の計算(`jpHolidays`、`ganttCalendar`)は `xlsx/bands/gantt` からだけ届く。
  - BPMN のフロー図のシートに要る文字の計測は、0080 D7 の ports として `measure` で受け取る(`svg-diagram/xlsx` は HarfBuzz や測定器を直接 import しない)。渡されなければ業務一覧のシートだけを書き、フロー図を省いたことを `issues` に入れる。データのシートには計測が要らない(D1)。rasterize は受け取らない。 `measure` の型(0080 D7 の text engine か `WidthOf` か)と、フロー図のレイアウトに渡す幅と `roles` の出どころは、第 2 段の着手のときに決める(今は未定)。
- **全部入りの入口**:
  - CLI: `svg-diagram xlsx <source.ts>... [--out FILE | --out-dir DIR] [--today YYYY-MM-DD] [--strict]`(`xlsx-diagram.ts`)。全部の adapter と Node の測定器を渡す。
    - `.ts` の入力は `detachData` を通し、`today: 'auto'` を `--today`、`SVG_DIAGRAM_TODAY`、`.svg-diagram.json` の `today` の順で埋める(`build` と同じ)。
  - edge: `svg-diagram/xlsx/edge` の `renderXlsxEdge(spec, engine?): Promise<{xlsx: Uint8Array | null, issues}>`。JSON の spec を受け取り、全部の adapter を渡す。text engine は省略できる引数とし、渡されたときだけフロー図のシートを書く。MCP のダウンロードは、PowerPoint と同じく text engine を渡す。
  - `svg-diagram/xlsx/edge` は `xlsxSupported(spec): boolean` も公開する。spec を帯に組み立て、`childrenOf` で入れ物の中までたどり、`accepts` が真の adapter のある帯(`layout` の束は数えない)が 1 つでもあるかを判定する。core には置かない(core に置くと、帯の種類の分岐を `lib/bands/` の外に足すか、core が xlsx の adapter を引くことになる)。
  - `strict` は、CLI では `--strict` で 0 でない終了コード、`toXlsx` と `renderXlsxEdge` では `{xlsx: null, issues}` を返す(D2)。
- package.json の `exports` に `./xlsx`、帯ごとの入口(`./xlsx/bands/table`・`./xlsx/bands/compare` … を 1 つずつ。PowerPoint の `./pptx/bands/*` と同じく、ワイルドカードにしない)、`./xlsx/edge` を足し、test/package.test.ts の入口の一覧と、純粋さの検査(test/pure-entries.test.ts など)を直す。
- **大きさの予算**(0080 D12):
  - scripts/check-package-bundles.ts に、`xlsx` の枠、帯ごとの adapter、代表の組み合わせ「表・ガント + Excel」、`./xlsx/edge` を足し、esbuild と Vite(Rollup)の両方で測る。
  - 上限の数字は、**最初の実装の PR で測った値 + 10%** で置く(0080 D12 の規則)。0080 の見積もり(約 270〜300 KB)は根拠が弱いので、数字は今決めない。以後は下げる方向にだけ直し、**上げるにはオーナーの承認が要る**。
  - 0080 D12 の表の「箱・行 + Excel」は、箱と行が Excel では飛ばす帯なので Excel の枠の大きさを測ることにしかならない。「表・ガント + Excel」と読み替える。
  - Excel を使わない入口(全部入りのブラウザ `./browser`、spec の部品、PowerPoint、`Gantt` の帯の入口)の束に、`xlsx` のコードと祝日の計算が入らないことを、除外の検査で確かめる。
- MCP のダウンロード(svg-diagram-mcp-plugin)に「Excel で保存」を足すのは、別の変更とする。ボタンは `xlsxSupported` が真の図にだけ出す。
- デッキ(`deck.json`)の Excel 化は範囲外にする。

### D10: 確かめ方

- 単体のテスト:
  - adapter ごとに、セルの値・数式・書式・条件付き書式を確かめる。
  - adapter を渡さない帯が飛ばされ、1 帯 1 件の `xlsx-band-skipped` が出ること、`strict` で `{xlsx: null}` になること。`layout` の束を渡すと、題・凡例・入れ物では報告が出ないこと。`tree` や `image` は、子がシートになり、それ自身は報告されること。定義の無い素のデータで `definitionOf` を渡さないと誤りになること。明示の列の swimlane が第 2 段の adapter で飛ばされ、`xlsxSupported` が明示の列の swimlane だけの図で偽になること。
  - 日付のシリアル値は、うるう年・月末・年またぎ・1900-03-01 の前後で確かめる。
  - 入れ物の中の帯がシートになること(`childrenOf` でたどる)。
  - ガント: 行を足したとき(色の列が空)に accent のバーで塗られることを、条件付き書式の規則の形で確かめる。方眼のセルの数式が、期間・進捗・マイルストーン・週の重なり(1 週 1 列の済んだ部分。水曜始まりで進捗 0 なら最初の週は `1`、済んだ部分が同じ週の金曜までなら `2`)で正しい値を返すことを、式を評価する小さな関数で確かめる。予実のガントの表示のシートの 2 行の写しと方眼の値も確かめる。
  - 祝日: `jpHolidays` の結果を、内閣府が公開している祝日の一覧(CSV)と突き合わせる(2000 年から、一覧にある最後の年まで)。ADR 0007 のとおりテストもネットワークに触れないので、CSV は取得済みのものを UTF-8 に直して `test/fixtures/` に置く(取り込みの手順と、出典と利用条件(政府標準利用規約。出典の記載が要る)はファイルの先頭のコメントに書く)。振替休日と国民の休日はどちらも「休日」という名前で載るので、突き合わせは日付で行い、名前は祝日に限って比べる。
  - 入力の検査で誤りになる入力が、Excel でも同じ誤りになることを確かめる。
- XML の検査: `test/helpers/pptx/xsd.ts` を一般化し、各シート・`workbook.xml`・`styles.xml` を `sml.xsd` で検査する。
- ゴールデン: 例(`examples/gantt.ts`、表の例、`chart-compare.ts` など)の .xlsx のバイト列を固定する。第 2 段の BPMN のフロー図のシートは文字の計測に依るので、固定したフォントの `scripts/golden-docker.sh` で作る。ADR 0080 D13 が捨てたのは既存の SVG・HTML・PPTX の出力の一致を経路の間で保つことで、新しく作る xlsx の出力をバイト列で固定することとは別である。
- 大きさの予算: D9 の項目が CI で測られ、上限を超えると落ちること。
- 実機:
  - Excel(Microsoft 365)と LibreOffice Calc で開く。ガントのタスクのシートで日付・進捗・色を直すと表示のシートのバーが変わること、タスクのシートの並べ替えで表示も並び替わること、休日のシートに日付を足すと方眼と稼働日数に効くこと、タスクのシートの途中への行の挿入と行の削除に表示が追随すること、行を足しても塗られること、フィルターから並べ替えたあともバーの色とマイルストーンがタスクに付いていること、範囲の下に足した行も並べ替えに入ること、条件付き書式の優先度が効くことを確かめる。BPMN のフロー図で、ノードを動かすと接続できた矢印がついてくることを確かめる。
  - Google スプレッドシートは、開けることと、条件付き書式が読まれるかだけを確かめる(互換は未確認)。xlsx の図形は読み込まないはずなので、BPMN のフロー図のシートは見えない見込み(未確認)。
  - 実装の前に実機で確かめること(オーナーの判断ではない): `NETWORKDAYS.INTL` に `_xlfn.` が要るか、harvey の玉の字形があるか、`editAs="oneCell"` を使うか。

## 検討した別案

- **図の絵を Excel に描く**(PowerPoint の図形の書き出しを、シートの描画に向ける): 作るのは比較的易しい。ただし、並べ替え・集計・日付の修正といった、Excel で受け取った人がしたいことには役立たない。BPMN だけは、データの一覧と並べて出す(D7)。
- **全帯の表(`XLSX_HANDLERS satisfies {[T in Band['type']]: …}`)で書く**(この ADR の改訂前の D2): 新しい帯の種類に宣言が無いとコンパイルが通らない。しかし ADR 0080 で全帯の表は消えることになり、帯を 1 つ import すると Excel のコードが付いてくる。帯ごとの adapter にする(0080 D6、Q13)。
- **明示の列の swimlane も第 2 段に入れる**: ADR 0089 で記号を書けるようになったので、同じ業務一覧にできそうに見える。しかし明示の図は列を書き手が決めていて、層で並べ替えると書き手の順を崩す。手順が箱の帯で、`label`/`sub` ではなく `title`/`body` を持つ点も違う。第 3 段で別に決める。
- **ガントを 1 枚のシートにする**(タスクの列と方眼を同じシートに置く。初稿の形): シートが少なく済む。しかし利用者は表現と内部データを分けることを選んだ。データのシートは並べ替えやフィルターを自由に使え、表示のシートは方眼の見た目に専念できる。
- **祝日を外のデータ(内閣府の CSV、API)から取る**: 規則を書かずに済む。しかし、ビルドがネットワークに依存し、結果が実行した日で変わる。規則の関数とし、内閣府の一覧はテストの突き合わせにだけ使う。
- **ガントのバーをセルの直接の塗りにする**: 実装は単純になる。しかし日付を直してもバーが動かず、Excel のガントとしての価値が下がる。条件付き書式を選ぶ。
- **tone ごとに行単位の条件付き書式を作る**: 並べ替えや行の追加で、規則と行がずれる。隠した色の列を参照する、範囲全体の規則を選ぶ。
- **文字列のセルを正規表現で数値に戻す**: 型の変更が要らない。しかし品番や郵便番号まで数値にしてしまう。`value` を足す。
- **レイアウトの結果から作る**: PowerPoint と揃う。ただし、レイアウトはピクセルに直したあとの値で、Excel に要る意味(日付、数値)が落ちている。また文字の計測が要り、edge が重くなる。

## 決定済みの問い(2026-12-01。オーナー。どれもこの ADR の既定のとおり)

1. SVG と PowerPoint のガントにも休日を描くか(D4a) → **描かない**。休日は `ganttCalendar` で計算できるので、あとから描くことはできる。
2. 週末の曜日をシートの上で変えられるようにするか(D4) → **変えない**。数式の中の定数とする。
3. 図の絵(SVG / PNG)を別のシートに添えるか(D3) → **第 1 段では添えない**。
4. PowerPoint の BPMN を、D7 で作るノードとコネクタの関数に替えるか → **後で決める**(D7)。
5. 予実のガントで、遅れを自動で色にするか → **しない**(ADR 0090 D7。Excel でも同じ)。

この改訂で、次のことも決めた(オーナーの指示、2026-12-01)。

- 予実のガントの入力・検査・SVG・PowerPoint は ADR 0090 に切り出す。
- 第 2 段は `cols: 'auto'` の swimlane(非推奨の `bpmn()` を含む)だけにする。明示の列の swimlane は第 3 段。
- xlsx の大きさの予算は、実装を測ってから置く。上げるにはオーナーの承認が要る。

## 未決

なし。この ADR は保留中で、オーナーが Excel の作業を始めるときに、もう一度レビューして承認を取る。
