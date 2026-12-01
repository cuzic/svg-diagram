# ADR 0068 レビュー round 1(改訂版)— Excel 書き出し

対象: `docs/adr/0068-xlsx-export.md`(PR #373、aeff65fc。origin/main b82e557b を merge 済み)
比較先: 前の版(`HEAD~1`)、前のレビュー(r1: B1・B2・M1〜M5・m1〜m8)、main(b82e557b)のコード、ADR 0080・0086・0088・0089、ADR 0090(`origin/docs/adr-0090-gantt-plan-actual`)

## 結論

**Blocker は無い。Major が 6 つある。保留中の ADR なので急ぎではないが、Excel の作業を始める前の再レビューまでに直す。**

- r1 の指摘は、ほぼ全部が正しく反映されている(下の「r1 の指摘の反映」)。B1(adapter の形)・B2(第 2 段は `cols: 'auto'` だけ)・M1(古い参照)・M4(PowerPoint を 0090 へ)は解消。オーナーの決定(0090 への切り出し、第 2 段の範囲、予算は測ってから、未決 5 つは既定どおり、提案のまま保留)も正しく書かれている。
- 「コードで確かめたこと」の `file:line` は、ほぼ全部が main と合っている(下の表)。誤りは 3 つだけ(m1・m2・m3)。
- 残る問題は、**改訂で新しく書いた部分**にある。D2 の adapter の契約が、素のデータ(全部入りの DSL と JSON の spec)と `xlsxSupported` を扱えない(M1・M2)。飛ばした帯の報告が、飾りの帯で `strict` を使えなくし、入れ物の中身を黙って落とす(M3)。m6 への対応で入れた 1 週 1 列の数式に誤りがある(M4)。D7 の「コネクタは connectors.ts をそのまま使う」は main のコードでは成り立たない(M5)。祝日を `ganttModel` に入れると、Excel を使わない SVG のガントの束と処理に祝日の表が入る(M6)。
- `.type === '<リテラル>'` を `lib/bands/` の外に増やさずに作れるか: 枠(walk・adapter の引き当て)は作れる。ただし今の書き方のままだと、シートの種類の名前(D3)と `xlsxSupported`(D9)の 2 か所で、帯の種類の分岐が要る(M1・M2)。
- 公開リポジトリの文言: 例と説明はどれも汎用(「要件定義」「元日」「箱 12 個」など)。固有の名前は無い。

---

## Blocker

なし。

---

## Major

### M1. D2 の adapter の契約が、素のデータとシートの名前を扱えない — :86, :110, :347, :351-353
- :86 は「素のデータなら `definitionOf` で引く」と書くが、D9 の `toXlsx(diagram, {bands, strict?, today?, measure?})`(:347)に `definitionOf` が無い。`definitionOfBand` は lib/full-definitions.ts:165 にあり、全部の帯の定義を import する(同ファイル 1 行目のコメント「Selective entries must keep this table out」)。`svg-diagram/xlsx` は自分では持てない。
- 素のデータは珍しくない。CLI の `.ts` は全部入りの DSL(dsl-pure)で書かれ、定義を持たない(lib/band-children.ts:4-5)。JSON の spec を全部入りで組み立てた帯も同じ。`defOf` が `undefined` を返すと、adapter が引けず、`childrenOf` も `[]`(lib/band-children.ts:15)になるので、**全部の帯が「adapter 無し」として飛ばされる**。CLI と `./xlsx/edge` は空のブックか誤りになる。
- D3 のシートの名前(:110「種類の名前(`表`・`ガント`・`比較表`・`業務フロー`)」)を枠が決めると、`band.type` か `kind` で分岐するしかない。compare・harvey・heatmap は定義の `type` がどれも `'chart'`(lib/bands/compare.ts:11)なので、型の名前では区別もできない。
- 参考: main の PowerPoint の選択の入口は、定義ではなく**置いた後の `type`** で引いている(`PptxBands = {[T in LaidOutType]?: …}`、lib/pptx/adapter.ts:22、lib/pptx/selective.ts:43)。Excel は 0080 D6 どおり定義で引く最初の出力形式になる。:54 はこの違いを書いていないので、実装する人が PowerPoint を写すと型で引いてしまう。

→ `toXlsx` の options に `definitionOf?: DefinitionOf` を足し、「全部入りの入口(CLI、`./xlsx/edge`)は `definitionOfBand` を渡す。渡されず、帯が定義を持たないときは `xlsx-band-skipped` ではなく『定義の無い帯』の誤りにする」と書く。adapter の形を `{def, name: string, toXlsx(data, ctx)}` にし、シートの種類の名前(`表`・`比較表` …)は adapter が持つと書く(枠は種類で分岐しない)。:54 に「PowerPoint の選択の入口は今、置いた後の `type` で引く。Excel は 0080 D6 どおり定義で引く(chart の kind を区別するため)」と 1 文足す。

### M2. 「`undefined` を返したら adapter 無し」では、`xlsxSupported` と「対応する帯が無い」の判定が作れない — :87, :102, :116, :354
- 断るかどうかは、adapter に**シートを作らせてみるまで**分からない。D3 の「対応する帯が 1 つも無い図は誤り」(:116)は、全部の adapter を実行してからでないと判定できない(作ってから捨てる)。
- D9 の `xlsxSupported(spec)`(:354)は「`cols: 'auto'` でない swimlane は数えない」。**core**(:354「core は … 公開する」)にこれを書くと、(a) `band.type === 'swimlane'` の分岐が `lib/bands/` の外に増える(0080 D2b のラチェット。test/band-type-literals.test.ts)、または (b) core が xlsx の adapter を import して、Excel を使わない束に xlsx のコードが入る(:359 の除外の検査、0080 D3「core はコア所有でない帯を import しない」に反する)。どちらも D2 の約束(:92)と合わない。
- MCP のボタン(:360)は spec を見て決めるので、spec を帯に組み立てて walk する必要があり、これも core の仕事ではない。

→ adapter に任意の述語 `accepts?(data): boolean`(既定は真)を足し、スイムレーンの adapter は `data.arrange === 'auto'` を返す。`toXlsx` が `undefined` を返す契約は消すか、「`accepts` が真のときは必ずシートを返す」とする。`xlsxSupported(spec)` は core ではなく `svg-diagram/xlsx/edge`(全部の adapter を持つ入口)から出し、spec を組み立てて `childrenOf` で walk し、`accepts` で数えると書く。D10(:367)に「`xlsxSupported` が明示の列の swimlane だけの図で偽」のテストを足す。

### M3. 飛ばした帯の報告の決め方が、飾りの帯で `strict` を使えなくし、入れ物の中身を黙って落とす — :88-90, :115
- adapter の無い帯は全部 `xlsx-band-skipped`(警告)、`strict` ならエラー(:88)。すると `caption`・`spacer`・`legend`・`connect` を 1 つでも含む図は、`--strict` で**必ず**落ちる。examples だけでも `caption(`・`spacer(`・`legend(` は 83 か所ある。ガントや表に題の帯を添えた図で `strict` が使えず、警告も毎回出る。
- 逆に :90 は、子を持つ帯は「それ自身は報告しない」とし、`image` の絵や `tree` の箱、`group` の `title`(lib/types/containers.ts:57)を**黙って落とす**。0080 D6 は「adapter が無い帯の既定(帯ごとに決める。**黙って落とさない**)」と決めている。前の版は「それ自身(絵やツリー)は『飛ばした』に数える」だったので、この改訂で逆になった。
- 報告の粒度も食い違う。:88 は「帯の型名と、あれば `id`」(1 帯 1 件)、:115 は「種類ごとに 1 つにまとめて」。chart は型名が全部 `chart` なので「chart 3 個を飛ばした」では何が落ちたか分からない。

→ 次のように決め直す。(1) 文字だけの飾り(`caption`・`spacer`・`legend`・`connect`)は、Excel の側で「表にする中身が無い」帯として、報告せずに飛ばす(または情報の重さにし、`strict` の対象にしない)。一覧は xlsx の枠の中の定義の集合(`Set<BandDef>`)で持ち、型の文字列で比べない。(2) 子を持つ帯は子をたどり、**自分の中身を持つもの(`image`・`tree`・題のある `group`)は、それ自身も報告する**(「tree の箱を飛ばした。中の表は『表 1』にした」)。見分けが要るなら、それは xlsx の側の集合で持ち、`BandDef` に hook を足さない(0080 D6「BandDef に出力形式のコードを入れない」)。(3) 報告は 1 帯 1 件(型名、chart なら kind、あれば id)で `issues` に入れ、CLI の表示だけを種類ごとにまとめる、と :88 と :115 を揃える。

### M4. 1 週 1 列の「済んだ部分」の数式が、週の途中から始まるタスクの最初の週を「済み」にする — :198
:198 は「済んだ部分の判定は、週の最初の日で比べる(`G$3<$B4+ROUND(…)` をそのまま使う)」とする。週の最初の日 `G$3`(月曜)は、週の途中(例: 水曜)に始まるタスクの開始日 `$B4` より前なので、進捗が 0(`ROUND(…)=0`。`N("")` で 0 になる進捗の無いタスクも)でも `G$3 < $B4` が真になり、**最初の週が `2`(済み)で塗られる**。進捗の無いタスクのほとんど(月曜始まりでないもの)が、最初の週だけ済みに見える。r1 の m6 への対応で入った誤り。
→ 比べる日を「その週のうちタスクに入る最初の日」にする: `IF(MAX(G$3,$B4)<$B4+ROUND(($C4-$B4+1)*$D4,0),2,1)`。進捗 0 なら `$B4<$B4` で偽、済んだ部分の終わりが週の途中なら真(今の意図どおり)。D10(:370)の数式の評価のテストに「水曜始まり・進捗 0 → 最初の週は 1」「水曜始まり・済みが同じ週の金曜まで → 2」を足す。

### M5. D7 の「コネクタは connectors.ts をそのまま使い、新しく作るのはノードの図形だけ」は main では成り立たない — :319, :323
- lib/pptx/connectors.ts の `connectorXml` は `cxnSp`(lib/pptx/xml.ts:39-40)で `<p:cxnSp><p:nvCxnSpPr>…<p:nvPr/>…` を書く。**PresentationML の `p:` の要素**で、SpreadsheetML の描画(`xl/drawings/drawingN.xml`)では `xdr:cxnSp`・`xdr:nvCxnSpPr` になり、`p:nvPr` は無い。図形も `p:sp` ではなく `xdr:sp`。共有できるのは `a:` の中身(`spPr` の幾何・線・矢じり)だけ。`freeformXml`(:26)も `unglued`(lib/pptx/free-line.ts)経由で同じ。
- 入力の型も違う。`connectorXml` は `LaidOutConnect` と `LaidOutDiagram['day']` を取るが、BPMN の矢印は `LaidOutBpmn.edges`(`{from, to, line, points}`、lib/types/diagrams.ts:603)で、`LaidOutConnect` ではない。接続先の `Glue`(`connector-geometry-xml.ts`)も PPTX のスライドの図形の id の表(`Ctx.glue`)を前提にしている。
- さらに connectors.ts を import すると lib/pptx/xml.ts ほか PPTX の部品が xlsx の束に入る(D9 の予算)。

→ :319 と :323 を「`a:` の中身(コネクタの幾何 `prstGeom`/`avLst`、線、矢じり、接続の `stCxn`/`endCxn`)を書く関数を、`p:` の枠から切り離して共有の小さなモジュールに出し、PPTX は `p:cxnSp`、Excel は `xdr:cxnSp` で包む。BPMN の `edges` を、その関数が読む形(点列と両端の図形)に直す関数を書く」に直す。切り出しは PowerPoint の golden を変えない(PPTX の出力のバイトが同じこと)を受け入れ条件に足す。新しく作るものは「ノードの図形だけ」ではないと書く。

### M6. 祝日を `ganttModel` に入れると、SVG のガントの束と処理に祝日の表が入る — :241-248, :261-262
- 0090 D2 で `layoutGantt` と `ganttTexts` は `ganttModel` を読む。D4a は、そのモデルに `holidays`(`jpHolidays` で計算した祝日)を足す(:241-243)。すると **SVG と PowerPoint の経路が、描かない休日を毎回計算**し、`jpHolidays`(2000〜2099 年の規則、一回きりの例外の表、春分・秋分の近似)が lib/gantt.ts から引かれて、`Gantt` の帯の入口(scripts/check-package-bundles.ts の Gantt の行)と spec の部品 `gantt` の束に入る。0090 D9 は「新しい入口や依存は足さない」とし、上げるにはオーナーの承認が要る(0080 D12)。休日の計算は Excel だけの物なのに、この費用を Excel を使わない利用者が払う。
- :259 の「軸が 2000〜2099 年の外なら Excel の書き出しだけで警告」も、モデルが計算する形だと、警告を出す場所とモデルの場所が分かれる。

→ `ganttModel` は 0090 D2 の形のまま(`weekend`・`holidays` を持たない)にし、Excel の adapter が呼ぶ別の純粋な関数 `ganttCalendar(model, band): {weekend, holidays, warnings}`(`jpHolidays` を含めて xlsx の側か、`svg-diagram/xlsx/bands/gantt` からだけ届くモジュール)に置く、と書く。入力の検査(`weekend` が 7 曜日すべて、`holidays` の日付の書式)は SVG でも同じ誤りにしたいなら、検査だけを `ganttModel` に置き、祝日の計算は置かない。0090 D2 の :67(「このモデルに `weekend` と `holidays` を足す」)も合わせて直す必要がある(0090 の側の小さな直し)。D9 の除外の検査に「`Gantt` の帯の入口に `jp-holidays` が入らない」を足す。

---

## Minor

- m1 :50 「ADR 0088 D4 で、… 説明だけのセル … と、推奨の列(`highlight`、札の `highlightLabel`)が加わった。行は 20 まで」→ 推奨の列は 0088 **D5**、行の上限は **D6**(0088:185, :194)。:6 の関連の書き方も合わせる。
- m2 :89 「grid の中の表やガントも落とさない」→ `GridBand.children` は `BoxBand[]`(lib/types/containers.ts:216)で、表やガントは入らない。`grouprow` も `(BoxBand | GroupBand)[]`(:92)。表やガントを子に持てるのは `group`(:56)・`tree` の帯のノード・`image` の `children`。:90 の列挙もこれに合わせる。
- m3 :65 「帯の値(`BandDef.build` が作るデータ)」→ main の `BandDef` に `build` の hook は無い(lib/band-def.ts。0080 D6 の言い方が先走っている)。「DSL の構築関数が作り、`band()` で定義を付けた帯のデータ」と書く。
- m4 :220, :226 予実のタスクのシートで、マイルストーンの H を `=G4` にすると、実績の無いマイルストーンは 0 になり、日付の書式で `1900/1/0` と見える。`=IF(G4="","",G4)` にする。下の行の D(実績の終了の写し)の数式も書かれていない。「H が空で G があれば `today` の定数(`today` が無ければ `$C`、つまり開始の日)、G も空なら 0」の形を書く。
- m5 :341 `deflateRaw` と `zipPackage` を `svg-diagram/zip` から届く所に移すと、`./zip` の公開の名前が増える(`zipPackage`)。「公開の名前は変えない」と食い違う。足すなら test/fixtures/public-exports.json と README の更新を書く。足さないなら、移した先を `./zip` から export しない、と書く。
- m6 :355 `./xlsx/bands/*` は、PowerPoint と同じく 1 つずつの入口(`./xlsx/bands/table` …)で書く。test/package.test.ts:54 は exports のキーを全部並べて比べており、scripts/check-package-bundles.ts は入口ごとに分類する(`ExportClassificationError`)。
- m7 :357 「箱・行 + Excel」の組み合わせは、箱と行に adapter が無い(全部飛ばされる)ので、Excel の枠の大きさを測ることにしかならない。代表の組み合わせは「表・ガント + Excel」にし、0080 D12 の表の行もそう読み替えると書く。
- m8 :88, :347 `strict` の「エラー」が、投げるのか、`{xlsx: null, issues}` を返すのかが決まっていない。PowerPoint の選択の入口は投げる(lib/pptx/selective.ts:49)。edge は `issues` で返す形(`noPptx`)。入口ごとに書く。
- m9 :281 harvey の `notes` はセルごと(`HarveySpec.notes: string[][]`、lib/charts-harvey.ts:22)で、値は `number | null`。「`notes` はその右の列」では、選択肢の列ごとに注記の列を置くのか分からない。列の並び(選択肢ごとに 評価・玉・注記 の 3 列か)と、`null` のセル(空にするか「—」か)を書く。
- m10 :374 ゴールデン: データのシートはフォントに依らないが、BPMN のフロー図のシート(第 2 段)は文字の計測に依る(:349)。そのバイトの固定は `scripts/golden-docker.sh` の固定フォントで作る、と書く(AGENTS.md の golden の約束)。
- m11 :349 `measure` の型(0080 D7 の text engine か `WidthOf` か)と、フロー図のレイアウトに渡す幅 `w`・`roles` の出どころ(図の `width`?)が書かれていない。第 2 段の着手のときでよいが、未定であることを書く。
- m12 :371 内閣府の祝日の CSV をリポジトリに置くなら、出典と利用条件(政府標準利用規約。出典の記載が要る)をファイルの先頭のコメントに書く。

## nit

- n1 :37 検査の範囲「:84-115」→ 最後の検査(`today` が軸の外)は lib/gantt.ts:114。ADR 0090 の :27 と :82(「lib/gantt.ts:115」)も同じずれ。
- n2 :43 ノードの項目に `iconTone`・`iconGlyph` が抜けている(0086 D1 の写像の一覧と合わせる)。
- n3 :110 id のある帯と無い帯が混ざったとき(表が 2 つで片方だけ id)、id の無いほうが `表` か `表 1` か。「番号は id の無い帯だけを数える」と書く。
- n4 生の `{type: 'bpmn'}` のデータは `swimlaneAutoDefinition`(lib/full-definitions.ts:115)に引かれ、スイムレーンの adapter(`swimlaneDefinition` がキー)には当たらず飛ばされる。もう描けないデータなので、それでよいと 1 文書く。

---

## r1 の指摘の反映

| r1 | 反映 | 判定 |
|---|---|---|
| B1 adapter の形・`xlsx-band-skipped`・`svg-diagram/zip`・D9 | D2(:75-106)、D8(:340)、D9(:346-359) | 済み。ただし契約の細部に M1・M2・M3 |
| B2 第 2 段の対象 | D2 :102、D7 :294-296、オーナーの決定 :404 | 済み |
| M1 古い参照 | 「コードで確かめたこと」を b82e557b に合わせた | 済み(下の表。誤りは m1〜m3 と n1) |
| M2 zip | D8 :340-341 | 済み(公開の名前に m5) |
| M3 入口・予算・ports | D9 :346-359 | 済み(m6・m7・m11) |
| M4 PowerPoint の部分 | 0090 へ移した(:25、:214-216) | 済み。0090 D6 と合っている |
| M5 オーナーの回答 | 「決定済みの問い」:393-405、状態 :3-4 | 済み |
| m1 `ChartKind` 21 種 | :49、:106 | 済み |
| m2 `extendToToday` | :36(軸との関係は 0090 D3) | 済み |
| m3 `checkGanttInput` | :37、:71(`ganttModel` に統一) | 済み |
| m4 compare | D5 :276-280 | 済み(節の番号に m1) |
| m5 シートの名前 | D3 :110 | 済み(n3) |
| m6 1 週 1 列の済んだ部分 | :198 | **数式に誤り(M4)** |
| m7 祝日の CSV | :371 | 済み(m12) |
| m8 xlsx のゴールデン | :374 | 済み(m10) |

## 「コードで確かめたこと」の照合(main b82e557b)

合っていたもの: lib/band-children.ts:1-5, :14, :19, :20 / lib/gantt.ts の `spanOf`:32、`axisOf`:50(非 export)、`SHORT_AXIS`:63、`layoutGantt`:84 / lib/types/timeline.ts:89 `extendToToday` / lib/today-auto.ts:12、lib/dsl/diagram.ts:117(`detachData` の中、:114 から)/ lib/spec-parts/gantt.ts・selective/gantt.ts / lib/types/sequence-table-swimlane.ts:233-246 / lib/layout-swimlane-auto.ts:42 `checkSwimlaneAutoInput`、`layoutLayered` を使う(:113、`tighten: false` で層は大きさに依らない)/ lib/types/diagrams.ts:443 `BpmnBand`、:584 `LaidOutBpmn` / lib/semantic-table.ts:104, :138-139 / lib/layout-table.ts:26 `cellOf` / lib/charts-base.ts:13(21 種)/ lib/spec-parts/compare.ts:12(20 行)/ lib/charts-lines.ts:54 / lib/types/bars.ts / lib/pptx/selective.ts:43-50 / lib/pptx/bands.ts:23 / package.json `./zip` → lib/pptx/zip.ts `zipEntries` / lib/pptx/zip-node.ts / lib/pptx-edge-core.ts:32(非 export)、:39 / test/helpers/pptx/xsd.ts(`pml.xsd`)/ bundle-budget.json(`./browser` だけ)と scripts/check-package-bundles.ts / 明示の列の swimlane の `steps` は `childrenOf` に入らない(`swimlaneDefinition` に `children` が無い)。

誤り・不足: m1(0088 の節番号)、m2(grid の子)、m3(`BandDef.build`)、n1(:115)、:54(PowerPoint の adapter が型で引くことを書いていない。M1)。

## ADR 0090 との整合

D4 の予実のシート(:214-237)は 0090 と合っている: バンドの `actual: true` で `progress` が誤り(0090 D2)→ G 列を実績開始に替える、マイルストーンの実績は `{start}` だけ(0090 D1)→ H は G の写し、予定 ◇ / 実績 ◆(0090 D4)、進行中は `today` の日を丸ごと含む(0090 D2・D4 の注)、遅れの色はしない(0090 D7)。0090 の実績の `days` は、タスクのシートでは計算した終了日を H に値で書く、と 1 文あるとよい(nit)。食い違いは M6(`ganttModel` に休日を足すこと。0090 :67 も直す)だけ。
