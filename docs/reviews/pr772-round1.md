# PR #772 review (Opus, round 1)

Blocker 0 / Major 1 / Minor 3 / Nit 4

対象: base `origin/main` @ `2760eb4d` … head `feat/box-quotes` @ `a7a7260b`(ADR 0149 U1: `box({quotes})`。仕様は `docs/adr/0149-box-quotes.md`(決定。オーナーは 1〜7 を推奨どおりに決定、決定 4 は (a))と `0149-opus-review-round1〜3.md`)

## 結論

D1〜D4 の筋はほぼ仕様どおりに入っている。確かめたこと:

- DSL(D1): `BOX_KEYS` に `quotes`、`quotes: []`・空白だけの声・`frame: false`(`node()` から来るものも)で throw。`steps()` は項目の欄を名前で選んで `box()` を呼ぶので、`quotes` は通らない。
- 帯(D2): 高さは「本文 + 上下の `padY` + 声の帯 + 札の帯」で、各行の上に 12px(しっぽ 6px + 上との間 6px)。流し・上そろえ・`align` の寄せ・4 の倍数の幅は `fitQuotes` の 1 か所、絶対位置は `quoteGeometry` の 1 か所で、SVG(`renderQuotes`)・inventory(`boxChrome`・`framedQuotes`)・空き(`judgeBox`)・PPTX(`quoteShapes`)がすべてこれを読む。`\n` を含む声の折り返し(句 → 1 字ずつ)も `wrapAtoms` が `\n` を改行として扱うので正しい(手で試した: 長い英字の語と `\n` の声が 3 行に割れた)。
- `stamp` との並び: 帯の下端 = 枠の下端 − `padY` − 札の帯で、札の上端との間は `padY`。本文 → 声 → 札の順は崩れない。row で引き伸ばされた箱では帯が下端に付いてくる(決定 4 (a))。grid・row の中の group の中の箱でも同じだった。
- 空き(D4): `judgeBox` の `contentBottom` を帯の下端に広げただけで、`stamp` の扱い(本文と札の間を数えない)と同じ結果になる(`Math.max` の左の項は帯が常に本文の下なので効かないが害は無い)。
- 色(D3): 字は `PALETTE.text`(`dim` で `muted`)、塗りは `PALETTE.bg`、線は `resolveBoxStyle(...).stroke`。`solid`・`c1`〜`c6`・暗い配色で字が本文の色に引きずられないことは、テストとエミットした SVG で確かめた。
- HTML は `accepts` で SVG の重ねに回り、PPTX はほかの飾りの無い箱でも早く返さず、フリーフォーム(`custGeom`)・`wrap="none"`・`sz` が `roles.note` になる。
- `fit: 'content'` は最も広い吹き出し + 左右の `padX` を比べ、`padX` が 4 の倍数でなくても `floor4(inner)` が吹き出しの幅を下回らない。`textScale: 1.25` で 18px。
- 既存の golden: CI の `golden (examples/out)` で SVG は 244 件すべて最新、PPTX も「0 changed, 1 new(box-quotes)」で、既存の図は変わっていない。
- `node --test test/box-quotes.test.ts`(14 件)と、関係するテスト(`layout-metrics`・`inventory`・`framed-text`・`box-fit-content`・`band-type-literals`・`public-exports`・`pure-*`・`core-purity`・`schema-files`。106 件)はすべて通る。`tsc -p .` も通る。`check-diagram.ts --strict examples/box-quotes.ts` も通る。
- フォントへの依存: 幾何のテストは 1 字 = `size` px の作り物の `widthOf` で数を決め、`renderDiagram` を使うテストは描いた結果どうし(レイアウトの値と SVG・PPTX)を比べるので、CI のフォントが違っても落ちない。`quote-too-wide` の場合も内側 20px に 1 字なので、どのフォントでも出る。
- ADR の試しの表(高さ)を実装の PR で直しているが、D2 の文(行の間 12px、先と上の吹き出しの間 6px)に合わせた直しで、注も付いている。仕様の判断を実装で変えたものではない。

ただし、吹き出しの絶対位置が格子に乗らず、描いた枠とずれる(M1)。手で当てた変異 16 個のうち 10 個がテストを通り抜けた(2 個は同値かそれに近い。残りは m2・m3)。

## 指摘

### M1 (Major): 吹き出しの絶対位置が 4 の倍数に乗らず、描いた枠(格子に乗せた枠)からの距離が箱ごとに変わる

- `lib/emit-box-frame.ts:42-43`(`quoteGeometry` の `bottom`・`strip`)、`lib/layout-box-like.ts:59`(箱の高さ)
- 何が誤りか: D2 は「レイアウトが `quoteBoxes` を 4 の倍数で決め、描く側は帯の基点に足すだけ(丸めない)」とする。ところが基点の `band.y + band.h` は格子に乗っていない。箱の高さは本文の行の送り(14px × 1.4 = 19.6px)を足した値で、丸められていないからである。一方、枠は `frameGeometry` が `snap4` して描く。`stampGeometry` は `snap4` するので、札は格子に乗る。
  golden の `examples/out/box-quotes.svg` がそのまま例になっている:

  | 箱 | 描いた枠の下端 | 吹き出しの本体 | 枠の下端との間 |
  | --- | --- | --- | --- |
  | 段 1〜3(row) | 200 | y 152.2〜184.2 | 15.8px |
  | 全体(`c1`) | 340 | y 292.6〜324.6 | 15.4px |

  吹き出しの線(1.5px)と字の基線(173.5、313.75)が半端な位置に来る。手で試すと、`padY: 0` の箱(`box({title, body: '本文\n二行目', padY: 0, quotes: [...]})`)は、本体の下端が 132.2 で、描いた枠の下端 132 より下に出る。枠の線(2.5px)に 0.2px + 線の半分だけ重なるが、`check` は何も言わない(inventory の `badge` と枠を比べる検査は無い)。
- なぜ問題か: 並べた 2 つの箱(row ではなく縦に並べた箱)で、吹き出しと枠の下端の間が 15.4px と 15.8px のように違う。`padY` を小さくすると最大 2px 枠の線に食い込み、検査で拾えない。D2 の「4 の倍数」がテストでは帯の中の相対位置でしか確かめられていない(`test/box-quotes.test.ts:46`)ので、この食い違いに気づけない。マージ後に直すと golden の作り直しになる。
- 直し方: 帯の基点を描いた枠から出す。たとえば、`layoutBoxLike` で `quotes` のある箱の `h` を 4 の倍数に切り上げ(本文と帯の間に入る 0〜3px は、1 行目の 12px の上の分に含める)、`quoteGeometry` の下端を `frameGeometry(band)` の下端 − `padY` − 札の帯にして、`snap4`(札と同じ扱い。`padY` や札の帯が 4 の倍数でなくても格子に乗る)。`quotes` を持たない箱は変えないので、既存の golden は変わらない。
  テストを足す: (1) 既定の `padX`・`padY` の箱で、`quoteGeometry` の吹き出しの `x`・`y`・`w`・`h` が絶対値で 4 の倍数(札あり・なし、row で引き伸ばされた箱)。(2) `padY: 0` でも、本体の下端 + 0.75 が描いた枠の内側(`frameGeometry` の下端 − 1.25)を越えない。

### m1 (Minor): row・grid・areas の子の箱の声の字が `textSizes` に入らない(ADR レビュー 3 回目 m2 が残っている)

- `lib/bands/box.ts:32`、`lib/band-text-sizes.ts:10`(`childRuns`)、`lib/row-output.ts:21`
- 何が誤りか: `boxDefinition.textSizes` には `quoteSize` を足したが、`row`・`grid`・`areas` の `textSizes` は子の定義を呼ばず、`childRuns` で子の `wrappedRuns` を直接読む。依頼の中心の形(段を row に並べた箱)では、声の字の大きさが `slide-min-text`・`doc-small-text`・`analyzeFit` に届かない。0149 の 3 回目のレビュー m2 が同じことを指摘したが、ADR にも実装にも入っていない。
- 失敗の筋書き: `row([box({title: '段 1', quotes: [...]}), box({title: '段 2', quotes: [...]})])` のように題名と声だけの箱を並べると、図の最小の字は 15px(題名)と数えられ、14px の声を小さい字の検査が見ない。今は本文(`body` 14px)を持つ箱が多いので表に出にくいが、`roles` が変わると(`note` < `body`)そのまま見逃す。
- 直し方: `childRuns` が、子が `quoteSize` を持てばそれも返すようにする(`ownRunSizes` は caption・banner・swimlane も使うので、`childRuns` の側で `'quoteSize' in c` を足すのが小さい)。テストを「最上位の箱と、row の子の箱の両方で `textSizes` が `roles.note` を含む」にする。

### m2 (Minor): 流し・折り返し・字の縦位置の変異がテストを通り抜ける

- `lib/layout-util.ts:133`(流しの幅の数え方)、`lib/layout-util.ts:122`(1 字ずつの折り返し)、`lib/emit-box-frame.ts:45`(字を吹き出しの縦の中央に置く)、`lib/bands/box.ts:39`(1 字ずつの原子の測り)、`test/box-quotes.test.ts:76-104,133-142`
- 何が誤りか: 手で当てた変異のうち、次はテストが全部通った。
  - 流しで次の行へ送るかの判断から横の間 8px を外す(`x += q.w`): 2 つの吹き出しが内側の幅を最大 8px はみ出して同じ行に並ぶ。
  - 1 字ずつの折り返し(`wrapAtoms([...text], …)`)を消す: 長い英字の語や URL の声が吹き出しからはみ出す。テストの長い声は `'あ'.repeat(30)` で、句の折り返しで割れてしまうため、この枝を通らない。
  - 字の縦の中央寄せを外す(`top = y`): 字が吹き出しの上に寄る。テストは「基線が吹き出しの上下の間にある」だけを見ている。
  - `measure` から 1 字ずつの原子を外す: 1 字ずつ折る声を実際のフォントで描くテストが無いので、測っていない原子で落ちる場合を拾えない。
  また、U1 の「3 列の row の箱で 3 行」「row で 200px に引き伸ばされた箱」は、`lay(…, 288)` と `{...lay(...), h: 200}` の作り物で試していて、`layoutRow` が子の `h` をそろえる道(`lib/layout-row.ts:113-114`)を通っていない。
- 直し方: 1 つずつ assert を足す。(a) `fitQuotes(square, ['ab', 'cd'], ROLES, 100, 'left')`(48 + 48 = 96 ≤ 100、間を入れると 104 > 100)が 2 行になる。(b) `padX` で内側を狭くした箱に `'abcdefghijklmnopqrstuvwxyz'` の声で、各行が `maxWidth` 以下で `quoteOver` が無い。(c) 1 行の吹き出しで基線が `q.y + q.h / 2` の近く(`inkBaseline` の値と一致)。(d) 実際の `row([...])` を `renderDiagram` で組み、声の少ない箱が引き伸ばされて、両方の箱の帯の下端がそろい、`layout-unused-space` が出ない。(b) を `renderDiagram`(実フォント)でも描けば、`measure` の変異も落ちる。

### m3 (Minor): 線の色、PPTX の字の色と `dim`、inventory の `badge` のしっぽの変異がテストを通り抜ける

- `lib/emit-box.ts:38`(吹き出しの線の色)、`lib/pptx/box-band.ts:61`(PPTX の線と字の色・`dim`)、`lib/inventory-boxes.ts:48`(`badge` の矩形にしっぽを含める)、`test/box-quotes.test.ts:119-129,144-162,187-214`
- 何が誤りか: 次の変異はテストを通った。
  - SVG の吹き出しの線を箱の枠の色ではなく `PALETTE.text` にする(D3 は「線は箱のトーンの枠の色」)。テストは `stroke="[^"]+"` としか見ていない。
  - PPTX の字の色を `#ffffff` にする。PPTX の線の `dim` を外す。D3 は「3 経路で同じ」で、`solid` の箱の白い字の事故(D3 が防ぎたいもの)は PPTX では確かめられていない。
  - inventory の `badge` の矩形をしっぽを含まない本体にする。実装はしっぽを含む外接矩形(PPTX の `rect` と同じ)にしているが、それを固めるテストが無い。
- 直し方: SVG で `solid`・`c1` の箱の吹き出しの `stroke` が `resolveBoxStyle(tones, tone, 'blue').stroke` と等しいこと。PPTX のテスト(`test/box-quotes.test.ts:204-213`)に、`solid` の箱で `<a:solidFill><a:srgbClr val="…">` の字の色が `PALETTE.text`、線が枠の色であることと、`dim` の箱で両方 `muted` であること。`badge` の `rect.y` が本体の `y − 6`、`h` が本体 + 6 であること。

### n1 (Nit): `quote-too-wide` の文の「吹き出しの中(0px)」と、`text-crosses-rule` との二重の報告

- `lib/layout-util.ts:113,124`、`lib/layout-util.ts:323-324`
- 内側が 20px 以下のとき `maxWidth = room − 20` が 0 や負になり、文が「吹き出しの中(0px)」「(-16px)」になる。同じ声で `text-crosses-rule`(「『声』が右の線を 4.8px 越える」)も出て、問題が 2 つになる(`padX: 440` の箱で確かめた)。`stamp-too-wide` は札の幅で言う。
- 直し方: 文は箱の内側の幅(`inner`)で言う(「箱の内側(20px)に、余白 10px ずつを取った吹き出しが入らない」)。二重の報告は、`quoteOver` のある吹き出しを `framedQuotes` で外すか、そのままにするなら README に書く。

### n2 (Nit): 末尾の `\n` が空の行を作り、吹き出しが 1 行ぶん高くなる

- `lib/layout-util.ts:118`(`text.split('\n')`)
- `quotes: ['声の例\n']` は 2 行の吹き出しになる。`wrapBalanced` は「末尾の `\n` は空の最後の行を足さない」としている。D1 は「`\n` は改行」で、末尾の扱いは書いていない。
- 直し方: `wrapBalanced` と同じく末尾の空の行を落とす(行の両端の空白も、SVG では詰まるので同じく落とす)。

### n3 (Nit): `TEXT_KEYS` に足したことで、声が `text-stock-phrase`・`text-placeholder` にも読まれる

- `lib/term-rules.ts:8`(`TEXT_KEYS`)、`lib/stock-phrase-rules.ts:82`、`lib/placeholder-rules.ts:30`
- D4 が検討したのは `term-variant` だけだが、`locatedTexts` は決まり文句(info)と仮の文字(warn)の検査も使う。人の声はそのまま引くものなので、決まり文句の言い換えを勧めるのは筋が合わない(D4 が `text-two-sentences` から声を外すのと同じ考え)。仮の文字(「〇〇」など)は拾ってよい。
- 直し方: 決まり文句の検査で `quotes` を外すか、そのまま読むなら ADR D4 に一言書く。どちらにするかは小さな判断なので、PR の Open questions に書いてオーナーに聞く。

### n4 (Nit): `examples/out/pptx-golden.json` に `box-quotes` が無く、CI の `golden (examples/out)` が落ちている

- CI のログ: 「new (not in the manifest): box-quotes」「0 changed, 1 new of 244」
- 既存の図の PPTX は変わっていない。AGENTS.md の手順どおり、`gh workflow run pptx-golden.yml --ref feat/box-quotes -f update=true` の artifact の `pptx-golden.json` をコミットする(M1 を直すと吹き出しの位置が変わるので、その後に回す)。

## 当てた変異

| 変異 | 結果 |
| --- | --- |
| 字の縦の中央寄せを外す(`emit-box-frame.ts:45`) | 通り抜けた(m2) |
| `measure` から声を全部外す | 落ちた |
| `measure` から 1 字ずつの原子だけ外す | 通り抜けた(m2) |
| 1 字ずつの折り返しを外す(`layout-util.ts:122`) | 通り抜けた(m2) |
| 並べる位置から横の間を外す | 落ちた |
| 流しの判断から横の間を外す(`layout-util.ts:133`) | 通り抜けた(m2) |
| `room` を `floor4` しない | 通り抜けた(テストの内側が 4 の倍数のため。実害は右端の 0〜3px) |
| PPTX の `dim` を外す・PPTX の字の色を白にする | 通り抜けた(m3) |
| PPTX の `noWrap` を外す | 落ちた |
| SVG の線の色を `PALETTE.text` にする | 通り抜けた(m3) |
| `badge` の矩形からしっぽを外す | 通り抜けた(m3) |
| 箱の高さに声の帯を足さない | 落ちた |
| SVG の `dim` を外す | 落ちた |
| `judgeBox` の `Math.max` の左の項を外す | 通り抜けた(帯は常に本文の下なので同値の変異) |
| `frame: false` の throw を外す | 落ちた |

## 判定

未収束(Blocker 0 / Major 1 / Minor 3 / Nit 4)。M1(吹き出しを描いた枠と同じ格子に乗せる)を直し、m1〜m3 のテストを足せば、次の回で収束できる見込み。
