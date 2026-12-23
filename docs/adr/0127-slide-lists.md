# ADR 0127: スライドの箇条書きを、見出し・説明・数字・流れ・チップで描き分ける(段の `list`)

- 状態: 実装済み(U1 = PR #688、U2 = PR #691。オーナー承認 2026-12-23 の決定。「オーナーに決めてほしいこと」の 1〜8 はすべて推奨どおり)。Opus のレビューは第 4 巡で Blocker・Major が無くなった(`0127-opus-review-round1.md`〜`round4.md`。第 4 巡の Minor と nit も反映した)
- 日付: 2026-12-22
- 基点: `origin/main`(b8980c67)
- 関連: ADR 0003(部分強調。文字列の記法を採らなかった)、ADR 0055(デッキ)、ADR 0058(段組み)、ADR 0061(段の幅の選び方)、
  ADR 0085(デッキの図の文字の大きさ)、ADR 0095(資料の作法の検査。C4・C5)、ADR 0096(`areas` と `cells`)、ADR 0110(議題の `items`)、
  ADR 0111(`{ref:…}`)、ADR 0122(Claude のスライドへの書き出し)
- 範囲外: 図の中の箱の文字(ADR 0003 の範囲)、`lead`・`callouts`・`notes` の書き方、表紙

## 背景

スライドを作っているセッションから、次の依頼が来た(最初は自己紹介専用の部品の依頼だったが、依頼者が「自己紹介専用にはしない」と直した)。

> スライドの本文の箇条書きを、もっと見栄えよく書ける記法がほしい。今は「・」で始まる行を `\n` でつなぐだけで、どの行も同じ大きさ・同じ色の
> 文字になり、文字の壁になる。自己紹介はその一例で、「この回で学ぶこと」・タイムテーブル・手順の説明でも同じことが起きる。

今は描き分けられないもの(依頼の文から):

1. 見出しと説明(太い見出しと、その下の小さい説明)
2. いちばん言いたい 1 行(強調)
3. 数字(「200 店舗以上」「6 分野」「2020 年に上場」)
4. 流れ(A → B → C)
5. 年と出来事、時刻と中身(年表・タイムテーブル)
6. 入れ子
7. チップのように横に並べる一覧(資格の一覧など)

あわせて、記法が「短く書く」ほうへ書き手を導くこと(長すぎる項目・多すぎる項目・強調の多すぎを知らせる)が求められた。

### 今の仕組み(調べた結果)

- 本文の文字は、段組みの段(`slides[i].columns[j].text`)と、`areas` のセル(`slides[i].cells[k].text`)にだけ書ける。スライドの直下に本文の欄は無い。
  `columns` は 2〜3 段(`MIN_COLUMNS = 2`、`lib/deck-spec-core.ts:23`)で、1 段の本文は `areas: ["main"]` と 1 つのセルで書く。
  スキーマの説明は「行を `\n` で区切り、`・` か `- ` で始まる行は箇条書き」(`lib/deck-spec-core.ts:85`・`:95`)。上限 600 字。
- 描くのは `columnText`(`lib/deck-layout.ts:346`)ただ 1 か所。段落ごとに `TextBlock` を作り、行頭が `・`/`- `(`BULLET`、`:88`)なら
  `・` の箱と、ぶら下げた本文の箱の 2 つにする。大きさは `STYLE.lead.size`(19px)、色は `1F2328`、太字なし。空の行は半行あける。
- その `TextBlock`(と `RectBlock`)の列を、2 つの描き手が同じに描く(ADR 0055 の「1 つの計算」)。
  - スライドの SVG: `lib/present/slide-svg.ts` の `textSvg`・`blockSvg`。`serve`・`site`・`publish` の HTML はこの SVG を使う。
  - PowerPoint: `lib/pptx/deck.ts` の `textShape`・`rectShape`(`:93`〜`:108`)。段の文字は `:175` で 1 ブロック 1 図形にする。
  - Claude のスライド(ADR 0122)は、書いた .pptx を読んで作る(`lib/slides/read.ts`)。`roundRect` も読める(`:177`)。
  - MCP の `render_deck` の画像はこのリポジトリの外で作る。どちらから作るかを確かめることを、U2 の前提にする(D4・段階)。
- 文字の幅は先に測っておく(`deckTexts`、`lib/deck-layout.ts:408`)。段の文字は 19px の 1 種類だけを登録している(`:421`)。
- 「この段は図か文字か」を、多くの所が `c.text === undefined` で決めている(`lib/present/render-deck.ts:123`・`:146`、
  `lib/pptx-deck-edge-core.ts:174`、`lib/deck-plan-node.ts:91`・`:101`、`lib/deck-layout.ts:613`〜`:662`、`lib/deck-spec-core.ts:356` の `rowShares`、
  `lib/deck-rules.ts:171`)。
- 箱の色: 強調の帯は `callouts` の色(`STYLE.callout`、塗り `EEF4FB`・左の棒 `1F5FA8`)がある。`RectBlock` は塗りだけで、角の丸み・枠の線を持たない。
  `Run` は太さと色を持つが、大きさは箱(`TextBlock.size`)に 1 つ。
- 検査(ADR 0095 C5)は `deckFindings`(`lib/deck-rules.ts:146`)。段の文字は D30(表記の揺れ)と D7(チャートの言いたいこと)で読むだけで、
  長さ・数を見る規則は無い。ADR 0095 C4 により、デッキの規則は「文字と部品の種類だけで決まり、配置の幅に依らない」。
- デッキの直下の `items` は、ADR 0110 の議題の項目である(`schema/deck.schema.json`)。同じ名前を段に使うと紛らわしい。

### 今の部品との差(調べた結果)

段の `figure` には、今でも JSON の spec の部品を置ける。依頼の 7 つのうち、部品で近いものは:

| 依頼 | 近い部品 | 段の図にしたときの不足 |
|---|---|---|
| 流れ | `steps`・`chevron` | 図は段の部屋に合わせて拡大・縮小される(ADR 0085)ので、文字の大きさが隣の段の文字とそろわない。1 段に図は 1 つで、文字と混ぜられない |
| 年と出来事 | `timeline` | 同上。年が 3〜5 個の一覧には軸と目盛りが重い |
| 数字 | DSL の `stat` | JSON の spec の部品に無い(`schema/spec.schema.json` の部品の一覧に `stat` が無い) |
| チップ | 表のセルの `badge`(ADR 0114) | 表のセルの中だけ。段の中には置けない |
| 見出しと説明・強調・入れ子 | なし | — |

部品は「1 つの図」であって、「箇条書きの 1 行」ではない。依頼の核は、1 つの一覧の中で行の種類を混ぜ、スライドの文字と同じ大きさの系列で描くことなので、
部品を呼ぶだけでは満たせない。そこで、一覧は自分の箱を描き、色と形は部品とスライドの既存の色(`callouts` の帯、`accent` の `1F5FA8`)を借りる。
長い流れ・長い年表は部品のほうが合うので、検査で部品へ案内する(D6)。

## 決定(提案)

### D1: 書き方 — 段とセルに `list` を足す(構造の形。文字列の記法は使わない)

段(`columns[j]`)とセル(`cells[k]`)に、`figure`・`text` と並ぶ 3 つ目の中身 `list` を足す。3 つのうち 1 つだけを書く。

```jsonc
{"caption": "この回で学ぶこと", "list": [
  "ふつうの行(今の「・」の行と同じに描く)",
  {"head": "見出し", "text": "その下の小さい説明"},
  {"text": "いちばん言いたい 1 行", "emphasis": true},
  {"stat": "200", "unit": "店舗以上", "text": "国内の拠点"},
  {"when": "2020", "text": "東証に上場"},
  {"flow": ["調べる", "試す", "広げる"]},
  {"chips": ["中小企業診断士", "統計検定 2 級"], "head": "資格"},
  {"head": "入れ子の親", "sub": ["子の 1 行", "子の 1 行"]}
], "numbered": false}
```

- `text` は今のまま、まったく変えない。`list` を書いた段だけが新しい描き方になる。**今の `・`+`\n` の文字は 1 バイトも変わらない**(D7)。
- 名前は `list`。デッキの直下の `items`(ADR 0110 の議題)と混ざらないように、`items` は使わない。
- `numbered: true`(段・セルの欄)は、**行の項目だけ**(文字列の項目を含む)に、書いた順に `1` `2` … を振る(手順の説明)。数字・時・流れ・チップ・強調の項目には番号を振らず、
  数えもしない(次の行の項目が続きの番号になる)。番号の欄の幅は、その一覧でいちばん幅のある番号(`10` など)に合わせる。既定は false。
  `list` の無い段・セルに `numbered` を書くと誤り(`…columns[j].numbered: is for a list: write list, or leave numbered out`)。
- 文字列の項目と `sub` の頭に、すでに `・` か `- `(今の `BULLET`)があれば取り除いてから描く(今の `text` から貼り写すと `・` が 2 つになるのを防ぐ)。
- `{ref:…}`(ADR 0111)は、デッキの「どの文字にも」効くので、`list` の文字にも効く(`withRefs` が文字列を総なめにすることを実装で確かめる)。
- 文字列の記法(Markdown 風の `-`・`**`・字下げ・「見出し: 説明」)は、この ADR では採らない。理由は「検討した案」の A。
  採るかどうかはオーナーの決定 1 で、採る場合も、この構造の形に変換する糖衣にする(描き方と検査は 1 つ)。

### D2: 項目の種類と誤り

項目は、文字列か、次の 5 種類のどれか 1 つのオブジェクト。種類は、`stat`・`when`・`flow`・`chips` のどれを書いたかで決まる(2 つ以上書くと誤り)。
どれも書かなければ「行」(見出しと説明)。強調(`emphasis`)と入れ子(`sub`)は行の項目の欄である。

| 種類 | 欄 | 意味 | スキーマの上限(誤り) |
|---|---|---|---|
| 行(文字列) | 文字列 | 今の `・` の 1 行 | 120 字 |
| 行 | `head?`・`text?`(少なくとも 1 つ)・`emphasis?: true`・`sub?: string[]` | 太い見出しと小さい説明。`emphasis` で帯。`sub` で 1 段の入れ子 | `head` 40 字、`text` 120 字、`sub` 6 個・各 60 字 |
| 数字 | `stat`・`unit?`・`text?` | 大きな数字、単位、下の小さい説明 | `stat` 10 字、`unit` 8 字、`text` 30 字 |
| 時 | `when`・`head?`・`text?`(どちらか 1 つは要る) | 左に年・日付・時刻、右に出来事 | `when` 12 字、`head` 40 字、`text` 120 字 |
| 流れ | `flow: string[]`・`head?` | 段階を矢印でつなぐ | 2〜8 個・各 20 字、`head` 40 字 |
| チップ | `chips: string[]`・`head?` | 短い語を横に並べる | 1〜16 個・各 24 字、`head` 40 字 |

- 一覧の長さは 1〜16 項目(スキーマ)。`emphasis` は行の項目にだけ書ける。`sub` は文字列だけで、入れ子の中に入れ子は書けない(スキーマで止める)。
- スキーマの上限は「明らかな書き間違い」を止めるためで、ゆるい。「短く書く」は D6 の検査が担う。
- スキーマの形: 項目は `oneOf` で、枝の順は `stat`・`when`・`flow`・`chips`(それぞれ自分の欄を `required`)、最後に行。今の `validateOneOf`
  (`lib/spec-validation.ts:81`)は `required` がそろった最初の枝を選ぶので、行を先に置くとすべてを飲み込む。そのうえで、「種類を 2 つ書いた」と
  「行・時に `head` も `text` も無い」は `deckIssues` で調べ、次の文で言う。`deckIssues` はスキーマの誤りを先に積み、自分の誤りを後に足す(`lib/deck-spec-core.ts:172`)ので、
  種類の誤りを出した項目については、その `…list[k]` の下のスキーマの誤り(`additionalProperties` の「not allowed」など)を落とす(`stringCalloutIssues` が
  `callouts` の誤りを落とすのと同じ、`:160`〜`:162`)。1 つの項目には 1 つの誤りだけが出る:
  `slides[2].columns[0].list[3]: has both stat and when: write one kind per item (split it into two items)`、
  `slides[2].columns[0].list[4]: has neither head nor text: write one of them`。
- `list` の文字には改行を書けない(今の制御文字の検査、`lib/spec-validation.ts:5`、のまま。`withoutBreaks` は `text` だけを平らにするので、広げない)。
- 段・セルの中身は「`figure`・`text`・`list` のちょうど 1 つ」にする。今の `has('figure') === has('text')`(`lib/deck-spec-core.ts:202`・`:253`)を 3 つに広げ、文は
  `has both text and list: write one of them`・`has both figure and list: write one of them`・`needs a figure, text or list`。`areas` の文
  (`:242`・`:266` の「one entry {area, figure | text}」)とスキーマの説明(`:84`〜`:85`・`:94`〜`:95` の「Write either figure or text」)も 3 つにする。
- `.ts` の図を読む所(`lib/deck-file.ts:95`〜`:96`)は、図の代わりに `{...c, text: '-'}` を検べるので、`list` のある段では代わりを入れない。`:157` は
  `list` にも「has both figure and list」を言う。

### D3: 描き方

大きさは px(1280×720 のスライド)。色は今のスライドの色(`STYLE`)を使い、新しい 2 色(チップの塗りと枠)は `STYLE.list` に名前を付けて足す。

| 種類 | 形 |
|---|---|
| 文字列の行 | 今の `columnText` の 1 行と同じ(`・` をぶら下げ、19px、`1F2328`) |
| 見出しと説明 | 見出しは 19px 太字 `1F2328`、説明はその下に 16px `5B6370`(`lead` の色)。頭に `・`(`numbered` なら番号、19px 太字 `1F5FA8`) |
| 見出しだけ | 19px 太字の 1 行 |
| 説明だけ | 文字列の行と同じ |
| 強調(`emphasis`) | 色の帯(依頼のとおり): 塗り `EEF4FB`、左に 4px の棒 `1F5FA8`、内側の余白 横 16・縦 8。見出し・説明とも 19px 太字 `1A2A3A`。`・` も番号も付けない。帯の幅は段の幅ではなく、**文字の幅 + 余白**(長い文は段の幅で折り返し、そのときだけ段の幅)にする。帯を文字の幅に合わせたとき(見出しと説明の 2 行の帯も含む)、帯の文字の箱は `wrap: 'none'` にする(PowerPoint の文字の箱は測った幅 + 10px しか無く、閲覧側のフォントが少し広いと折り返して帯からはみ出すため。今の表紙と同じ扱い)。そのとき閲覧側のフォントが約 3% 広いと、段の幅に近い長い 1 行は帯の右へ十数 px はみ出しうるが、受け入れる。`callouts` はスライドの端から端までの 16px の帯なので、段の幅いっぱいのセル(例 2)でも形で見分けられる(オーナーの決定 8) |
| 入れ子(`sub`) | 親の本文の左端から 1 字下げ、16px `1F2328`、頭に `–`(16px `5B6370`) |
| 数字 | 続けて書いた数字の項目を、横に並べたタイル(1 行に最大 4 つ、それ以上は次の行)にする。数字 40px 太字 `1F5FA8`、単位 19px 太字 `1F5FA8`(数字と同じ基準線。D4 の 4)、説明はその下に 16px `5B6370` |
| 時 | 続けて書いた時の項目の `when` を、左の欄(幅は、その並びでいちばん長い `when` の幅)に 19px 太字 `1F5FA8` で置き、右に見出しと説明(行と同じ形) |
| 流れ | `head` があれば上に 16px 太字。段階を角の丸い箱(塗り `EEF4FB`、枠の線 1px `C9D3DF`、16px `1F2328`、内側の余白 横 10・縦 4)にし、間に `→`(19px 太字 `1F5FA8`)。段の幅に入らなければ、矢印の後で折り返す |
| チップ | `head` があれば上に 16px 太字。語を角の丸い枠(塗り `F3F6FA`、枠の線 1px `C9D3DF`、16px `1F2328`)で横に並べ、段の幅で折り返す。`F3F6FA` の上の `1F2328` のコントラストは 15:1 を超える |

- 項目の間は 10px、種類が変わる所(行 → 数字など)は 16px。ただし文字列の項目どうしは、今の `text` の段落の間と同じ 4px(`lib/deck-layout.ts:356`)にする
  (`・` の行どうしは、同じ中身を `text` から `list` に移しても背が伸びない。`・` の無い `text` の行は、`list` では `・` が付いて 1 字分狭くなる)。
- 数字と単位の間は 4px。
- 1 語の箱(数字・単位・`when`・チップ・流れの箱の文字)も `wrap: 'none'` にする(箱が文字の幅ぴったりなので、閲覧側のフォントが少し広いと PowerPoint が折り返して枠の外に出るため)。
- 見出しだけの行にも `・`(`numbered` なら番号)を付ける。時の項目の右の見出しと説明には付けない(左の `when` が印の役をする)。
- 文字の大きさの最小は 16px(12pt)で、ADR 0085 の下限(9pt)を下回らない。
- 文字は今と同じ `wrapped`(句の境目で折り返す)で折り返す。数字・単位・`when`・チップ・流れの箱の 1 語は折り返さない(1 語が段の幅を超えたら、
  D5 の「入らない」にする)。

見本(架空の自己紹介。D9 の例 1 の左のセル):

```
 120 社        15 年         3 冊
 研修を担当    需要予測と     共著
               物流の改善

▌いちばん得意なのは、数字で現場を説明すること   ← 強調の帯
```

### D4: 描く仕組み — `Block` を 2 か所だけ広げ、描き手は今のまま共通にする

1. **`withLists`**(新しい純粋な関数、`lib/deck-lists.ts`)を `prepareDeck`(`lib/deck-prepare.ts:13`)の最後(`withTrails` の後、`withPageNumbers` の前)に入れる。後の段がスライドを作り直しても、平文が付く。`list` を書いた段・セルに、
   **読み上げ用の平文**を `text` として入れ、`list` は残す。平文は「・見出し: 説明」「200店舗以上 国内の拠点」「調べる → 試す → 広げる」「資格: A、B」を `\n` でつないだもの。
   - `list` を書いたスライドが 1 枚も無ければ、受け取ったデッキをそのまま(`===`)返す(他の `with*` と同じ。`replaceRefs`、`lib/deck-refs.ts:99`)。
   - これで「図か文字か」を `c.text === undefined` で決めている所(背景の一覧の 10 か所余り)は、そのままで正しく動く。`rowShares` も `list` のセルを文字の
     セルとして扱い、行を `'auto'` にできる(`withAreaColumns` は `prepareDeck` の後に呼ばれる: `lib/pptx-deck-edge-core.ts:69`・`lib/present/render-deck.ts:65`)。
   - この平文を**読んでよい**所: スライドの代替の文字(`slideText`、`lib/present/slide-svg.ts:87`〜`:91`。画像の `alt` になる)、D30 の表記の揺れ
     (`lib/deck-rules.ts:165`)、`deck-chart-no-message`(`:171`。`list` の段も「文の段」に数える。ADR 0095 O2 と同じ考え)。
   - この平文を**読んではいけない**所: D6 の規則(`deck-text-wall` を含む)。`deckFindings` はどの道でも準備した後のデッキを受け取る
     (`lib/present/render-deck.ts:172`、`lib/pptx-deck-edge-core.ts:54`・`:186`、`lib/deck-plan-node.ts:105`)。D6 の規則は、その準備した後のデッキの `list` を読む(`withLists` は `list` を残し、`{ref:…}` も解決済み。`deckIssues` が字数を
     `replaceRefs(written)` で数えるのとそろう、`lib/deck-spec-core.ts:170`)。平文の `text` は読まない。`deck-text-wall` は、第 3 引数の書いたままのデッキ
     (`written`)でその段・セルに `list` が無いときだけ、準備した後の `text` に当てる。
   - 書いた人が `text` と `list` を両方書くことは D2 の誤りで止まるので、ここで `text` を入れても衝突しない。
2. **配置**: `columnText` の隣に `columnList` を足し、`columnBody(c)`(`c.list` があれば `columnList`、なければ今の `columnText`)を、
   `planColumns`(`:340`)・`planCells` の高さ(`:378`)と配置(`:401`)から呼ぶ。どちらも `{blocks, bottom}` を返す。
   - `ColumnPlace` に `noRoomItem?: number`(入らなかった項目の番号、D5)を足す。`chooseColumns`(`:662`〜`:665`)は、使った高さを
     「最初のブロックの `y` から最後のブロックの下端まで」で出している。最後のブロックが `RectBlock` になりうるので、`list` の段だけ
     「ブロックの上端の最小から下端の最大まで」(文字は `y + 行数 · pitch + 2 · inset.y`、四角は `y + h`、ブロックが無ければ 0)で出す。
     `text` の段は今の式のままにする(`columnText` の `bottom` は先頭・末尾の空行の分だけ今の式とずれ、段の幅の選び方が変わりうるため)。
   - `figureRooms`(`:611`。`areas` の `'auto'` の行の高さに段の文字を数える。今 `text` を `s.grid` のときだけ渡すのと同じく、`list` も `s.grid` のときだけ渡す)・`chooseColumns`(`:654`)と、`ColumnIn` を作る 4 か所
     (`lib/present/render-deck.ts:142`、`lib/pptx-deck-edge-core.ts:169`、`lib/deck-plan-node.ts:98`、`lib/pptx/deck.ts:155`)は `list` と `numbered` を渡す。
     `ColumnIn` と `DeckColumnIn`(`lib/pptx/deck.ts:19`)に `list?`・`numbered?` を足す。
3. **測る文字**: 手で 2 つ目の一覧を持たない。`deckTexts`(`:408`)は、`list` のある段について、`columnList` を幅 `SLIDE_W − 2 · MARGIN_X` で 1 度動かし、その間に
   `TextWidth` に聞かれた `(文字, 大きさ, 太さ)` をすべて記録して返す(記録する `TextWidth` を渡す)。これで `→`・`–`・番号・強調の文字など、配置が測るものが
   漏れない。CLI と `serve` は、登録の無い文字を `文字数 × 大きさ` で黙って見積もる(`lib/present/render-deck.ts:79`、`lib/deck-plan-node.ts:47`)ので、
   漏れると Worker(MCP)の配置とずれる。あわせて、D9 の例を「登録の無い文字を聞かれたら throw する `TextWidth`」で配置するテストを足す(U1 は例 2、U2 で例 1・3 を足す)。
   - `columnList` は、入らない項目があっても途中で止めず、すべての項目を配置する(記録の幅では入らなくても、本当の幅では入ることがあり、止まると後の項目が記録されない)。
   - 記録した文字は、今と同じく `splitAtoms` で atom に分けて登録される(`lib/present/render-deck.ts:77`、`lib/deck-plan-node.ts:45`)。
   - 行より長い 1 語は、折り返しが字ごとに切る(`lib/wrap.ts:288`〜`:319`)。その切れ端は幅で変わるので、1 度の記録では集まらない。これは今の `text` にも
     ある抜けで(`:421` も段落の atom しか登録しない)、この ADR では直さない。throw するテストは D9 の例(行より長い 1 語が無い)で行う。
4. **`Block` の広げ方**(この 2 つだけ):
   - `ColumnPlace.text` の型を `TextBlock[]` から `Block[]` にする(帯・箱・枠の `RectBlock` を入れるため。U1 の強調の帯から要る)。描き手
     (`slide-svg.ts:78`、`pptx/deck.ts:175`)はすでに `blockSvg`・`blockShape` を呼んでいるので、変えなくてよい。
   - `RectBlock` に `radius?: number` と `stroke?: string` を足す。SVG は `rx`・`stroke`、PowerPoint は `prstGeom prst="roundRect"`(`adj` を半径から計算)と `a:ln`。
     **書かなければ今と同じ文字列を出す**(属性を足さない)。
   - `Run` には大きさを足さない。数字と単位は別の `TextBlock` にする。単位の箱は 19px のふつうの `pitch`(25)で、
     `y = 数字の y + 0.8 · (52 − 25)`、`x = 数字の x + 数字の幅(40px 太字) + 4`。0.8 は「行の高さを決めた行で、基準線は行の上端から行の高さの約 0.8」という、
     リポジトリが PowerPoint にすでに使っている見方(`lib/pptx/shapes.ts:30`〜`:33`、`lib/pptx/table.ts:33`)で、配置にフォントの寸法を渡さずに済む。
     単位の箱に数字と同じ `pitch` を持たせる案は採らない: Claude のスライドは行の高さを CSS の `line-height` で書き(`lib/slides/write.ts:125`)、余白を上下に
     半分ずつ配るので、行の高さが文字の 2.7 倍だと単位が約 9px 浮く。この式では、SVG・PowerPoint・Claude のスライドのずれは 1px 前後に収まる
     (第 3 巡のレビューが Noto Sans JP で計算した値。golden のフォントと PowerPoint の実機では実装の PR で確かめる)。
     1px 前後のずれは 40px の数字の横の単位では見えない。
5. **名前**: PowerPoint の図形の名前は `list head`・`list text`・`list band`・`list bar`(帯の左の棒)・`list stat`・`list unit`・`list when`・`list flow`(箱)・`list flow text`・`list arrow`・`list chip`(枠)・`list chip text` にする
   (今の `column text`・`column bullet` と同じ付け方)。

HTML・PowerPoint が同じになるのは、今と同じく、1 つの配置(`planDeckLayout`)の `Block` の列を、スライドの SVG と PowerPoint の 2 つの描き手が描くからである。
Claude のスライドは PowerPoint から読むので、`roundRect` の枠の線を読めることを、実装の PR のテストで確かめる。
PNG は、MCP の `render_deck` がどちらから作るかが、このリポジトリからは分からない。U2(角の丸い枠が入る段)の**前提**として、それを確かめてこの ADR に書く。
スライドの SVG から作るなら HTML と同じになる。PowerPoint を別の描き手で画像にしているなら、角の丸み・枠の線をその描き手で確かめる。

### D5: 入らないとき

- 一覧が段の部屋に入らなければ、今の段の文字と同じく `noRoom` にする。文は 2 か所で作っている(`lib/present/render-deck.ts:146`〜`:147` と、`pptx-deck`・Worker・MCP が使う
  `slideIssues`、`lib/pptx/deck.ts:273`〜`:274`)。どちらも、`list` の段では場所を `…columns[j].list`(項目が分かれば `…list[k]`)にし、文を
  「the text does not fit the column: shorten the items or split the list into two slides」にする。文の頭を今と同じにするのは、`cellPaths` の言い換え
  (`lib/deck-spec-core.ts:370`)が「the text does not fit the column」で始まる文だけを「cell」に直すからである。
- `slideIssues` に渡す段の種類(`'figure' | 'text'`。`lib/pptx-deck-edge-core.ts:174`、`lib/deck-plan-node.ts:101`)に `'list'` を足す。
- 1 語(数字・単位・`when`・チップ・流れの箱の 1 つ)が段の幅を超えたら、同じく入らない扱いにし、`noRoomItem` から `…list[k]` を言う。
  `noRoomItem` が言う所まで届くように:
  - `slideIssues` が読む `PlannedSlide.columns[j]`(`lib/pptx/deck.ts:160`・`:169` の `{scale, minTextPt, noRoom}`)に `noRoomItem` を足す。
  - `chooseColumns` の失敗を `{ok: false, why, column?: number, item?: number}` にする(今は `{ok: false, why}`、`:690`)。どの候補でも入らないときは、
    どの候補でも入らない段のそれぞれについて、その段にいちばん大きい割り当てをした候補で入らなかった項目を言う(狭い候補ほど多く入らないため)。呼ぶ 3 か所(`lib/present/render-deck.ts:101`、
    `lib/deck-plan-node.ts:73`、`lib/pptx-deck-edge-core.ts:145`)は、`item` があれば `…columns[j].list[k]` に書く。

### D6: 検査 — 「短く書く」へ導く

ADR 0095 の `deckFindings` に足す。C4 に従い、文字の数と項目の数だけで決め、段の幅には依らない。読むのは準備した後のデッキの `list`(D4 の 1)。
場所は今の `holderAt` と同じく `slides[i].columns[j].list[k]` か `slides[i].cells[k].list[m]` を直接書く(`deckFindings` は `withAreaColumns` の前のデッキを読む、
`lib/deck-rules.ts:157`〜`:160`)。`accept`(ADR 0095 C6)で受け入れられる。

| 規則 id | 重さ | 当てるとき | 文(例) |
|---|---|---|---|
| `deck-list-many` | warn | 1 つの一覧の項目(数字・チップの 1 つずつではなく、項目の数)が 7 以上 | 「一覧に 8 項目ある。6 項目までに絞るか、2 枚に分ける」 |
| `deck-list-long` | info | 見出しが 16 字超、説明・文字列の行が 50 字超、`sub` の 1 行が 30 字超 | 「『…』は 62 字。見出しは 16 字、説明は 50 字までを目安に短くし、残りはノートへ」 |
| `deck-list-emphasis-many` | warn | 1 枚のスライドの `emphasis` が 2 つ以上 | 「強調が 3 か所ある。いちばん言いたい 1 つにする」 |
| `deck-list-emphasis-long` | info | 強調の行の文字(見出しと説明の合計)が 40 字超 | 「強調の行は 1 文、40 字までにする」 |
| `deck-list-stat-text` | warn | `stat` に数字(0〜9・全角の 0〜9)が 1 つも無い(「+15%」「¥3億」「約 200」は通す。漢数字は数えない。「十分」「一流」を通さず、算用数字へ導く) | 「『多数』は数字でない。数字にするか、ふつうの行にする」 |
| `deck-list-stat-many` | info | 続けた数字の項目が 5 つ以上 | 「数字が 5 つ並ぶ。いちばん効く 4 つまでにする」 |
| `deck-list-flow-long` | info | 流れの段階が 6 以上 | 「流れが 7 段ある。`steps` か `chevron` の図にする」 |
| `deck-list-when-many` | info | 続けた時の項目が 7 以上 | 「年表が 8 行ある。`timeline` の図にする」 |
| `deck-list-chips-many` | info | 1 つのチップの項目の語が 11 以上 | 「チップが 12 個ある。10 個までに絞る」 |
| `deck-text-wall` | info | **今の `text`**(書いたままのデッキで `list` の無い段・セル)で、空でない行が 7 以上か、1 行が 60 字超 | 「段の文字が 9 行ある。`list` で見出しと説明に分けるか、6 行までにする」 |

- `deck-list-emphasis-many` は `emphasis` だけを数え、下の `callouts` は数えない。`callouts` は「意味合い・次の行動」の欄で、本文の中の強調とは役目が違い、
  数は今のスキーマが決めている。置き場所と文字の大きさも違う(D3)。
- 項目の文字には、今の `text-two-sentences`(ADR 0095 D9)も当てる(見出し・強調の行は 1 文)。`DECK_RULE_DOCS['text-two-sentences']` の文を
  「デッキの図の 1 つの箱か、一覧の 1 つの項目に 2 文以上ある」に直し、一覧の項目への指摘の文は「要点の 1 文にし、説明はノートか次の項目へ」にする。場所は `…list[k]`(文字列の項目)・`…list[k].head` / `.text`・`…list[k].sub[m]`。字数を数える規則(D6 の表)も `text-two-sentences` も、頭の `・`/`- ` を取った後の文字で数える(D1)。
- 新しい規則 id は `DECK_RULE_DOCS`(`lib/deck-rules.ts:9`)と、`accept` を検べる `DECK_RULE_IDS`(`lib/rule-ids.ts:29`〜`:31`)の両方に足し、
  skill の規則の一覧(`skills/svg-diagram/references/workflow.md:26`)にも書く。
- 値(6・16・50・40 …)は仮の値である。ADR 0095 の方針(O1・O10)に従い、出どころは [J] にしない。実装の PR で、D9 の 3 つの例と `examples/` のデッキで
  当たり方を見て決め、どのデッキで測ったかを PR に書き、変えるときはこの ADR を直す。
- `deck-text-wall` は今の `text` にも当たる(描き方は変えない。検査の出力にだけ info が増える)。当てるかはオーナーの決定 5。
- テスト: 7 項目の `list` は `deck-list-many` を 1 つ出し、`deck-text-wall` を出さない。

### D7: 今の出力を変えない

- `list` を書かないデッキは、配置・SVG・PowerPoint とも 1 バイトも変わらない。`text` の道(`columnText`)は触らず、`Block` に足す欄は書かなければ出さない。
  `withLists` は `list` が無ければ同じデッキを返す(`serve` のキャッシュの鍵、`lib/present/render-deck.ts:72`、も変わらない)。
- 確かめ方: SVG の golden(`scripts/golden-docker.sh`)と PowerPoint の golden(CI の `golden (examples/out)`)が今の例で変わらないこと。加えて
  `test/deck-columns.test.ts`・`test/pptx-deck.test.ts` に「`list` が無い段の `ColumnPlace` は今と同じ」を、今の段の文字の例で比べるテストと、「先頭と末尾に空行のある `text` の 2 段で、`chooseColumns` が今と同じ
  幅を選ぶ」テストを足す。
- 検査の出力は、オーナーの決定 5 を採ると、今の `text` に info が増えうる(図は変わらない)。

### D8: 足す所(end to end)

| 所 | 何を |
|---|---|
| `lib/deck-spec-core.ts` | `DeckColumn`・`DeckCell` に `list`・`numbered`。スキーマ(D2 の枝の順)、D2 の誤り、中身 3 つの排他、`areas` の文、`cellPaths` の文の頭(D5)。このファイルはスキーマの道具の `list(...)` を import している(`:5`)ので、欄の名前と取り違えないよう、読む所は `c['list']` と書く(`lib/deck-file.ts:155` の局所の `list` も同じ) |
| `lib/deck-file.ts` | `.ts` の図の代わりの `text` を `list` の段に入れない(`:95`〜`:96`)。`:157` で figure と list の両方を言う |
| `lib/deck-lists.ts`(新) | 項目の型、種類の判定、頭の `・` を取る、平文(D4 の 1)、`withLists` |
| `lib/deck-prepare.ts` | `withLists` を `drawn` の鎖の最後(`withTrails` の後、`withPageNumbers` の前)に |
| `lib/deck-layout.ts` | `columnList`・`columnBody`、記録する `TextWidth` を使う `deckTexts`、`ColumnPlace.text` を `Block[]`・`noRoomItem`、`chooseColumns` の `list` の段の高さと失敗の返り値、`RectBlock` の欄、`STYLE.list` |
| `lib/present/slide-svg.ts` | `rx`・`stroke` |
| `lib/pptx/deck.ts` | `roundRect`・`a:ln`、`DeckColumnIn` の `list`・`numbered`、`PlannedSlide.columns[j].noRoomItem`、`slideIssues` の `'list'` と文 |
| `lib/present/render-deck.ts`・`lib/pptx-deck-edge-core.ts`・`lib/deck-plan-node.ts` | `ColumnIn` に `list` を渡す、段の種類 `'list'`、入らないときの場所と文 |
| `lib/deck-rules.ts`・`lib/rule-ids.ts` | D6 の規則、`DECK_RULE_DOCS`・`DECK_RULE_IDS`、`text-two-sentences` の文 |
| `schema/deck.schema.json` | `pnpm schema` で作り直す |
| `skills/svg-diagram/references/slides.md`・`workflow.md`・README のデッキの節 | 書き方、D9 の例、D6 の規則 id。MCP の `render_deck` の説明はスキーマの説明から出る |
| `examples/` | D9 の 3 つの例を 1 つのデッキの例にする(PowerPoint の golden に足す) |

### D9: 例(すべて架空)

例 1: 自己紹介(架空の講師「青木 遥」。実在の人物・経歴ではない)。

```json
{"title": "数字で現場を説明する仕事を 15 年続けてきた",
 "areas": ["who career"], "cols": [5, 6],
 "cells": [
  {"area": "who", "caption": "青木 遥(架空)", "list": [
    {"stat": "120", "unit": "社", "text": "研修を担当"},
    {"stat": "15", "unit": "年", "text": "需要予測と物流の改善"},
    {"stat": "3", "unit": "冊", "text": "共著"},
    {"text": "いちばん得意なのは、数字で現場を説明すること", "emphasis": true}]},
  {"area": "career", "caption": "歩み", "list": [
    {"when": "2011", "head": "食品の会社に入る", "text": "需要予測の担当"},
    {"when": "2017", "head": "物流の改善へ", "text": "倉庫の作業時間を 3 割減らす"},
    {"when": "2022", "head": "独立", "text": "研修と改善の伴走"},
    {"head": "資格", "chips": ["中小企業診断士", "統計検定 2 級", "QC 検定 2 級"]}]}]}
```

例 2: この回で学ぶこと(研修の 1 枚目。番号つきの見出しと説明、強調 1 つ)。

```json
{"title": "この 90 分で、在庫の数字を自分で読めるようになる",
 "areas": ["main"], "cells": [{"area": "main", "numbered": true, "list": [
   {"head": "在庫の 3 つの数字", "text": "手元の量・回転・欠品の率の意味と計算"},
   {"head": "グラフの読み方", "text": "増えた・減ったを、季節の波と分けて見る"},
   {"head": "次の打ち手の選び方", "text": "数字から、まず試す 1 つを決める"},
   {"text": "持ち帰るのは「明日の会議で使う 1 枚」", "emphasis": true}]}]}
```

例 3: 当日の流れ(タイムテーブルと、作業の流れ)。

```json
{"title": "午前に手を動かし、午後に自分の職場の数字へ当てはめる",
 "columns": [
  {"caption": "タイムテーブル", "list": [
    {"when": "10:00", "head": "講義", "text": "在庫の数字の見方"},
    {"when": "11:00", "head": "演習 1", "text": "架空の店の数字を読む"},
    {"when": "13:00", "head": "演習 2", "text": "自分の職場の数字に当てはめる"},
    {"when": "15:30", "head": "発表と振り返り"}]},
  {"caption": "演習の進め方", "list": [
    {"flow": ["数字を集める", "グラフにする", "1 つ決める"]},
    {"head": "1 人 1 台", "text": "表計算のソフトを使う"},
    {"head": "3 人の組", "text": "互いの 1 枚を見せ合う"}]}]}
```

## 段階(各段で出荷できる)

- U1: `list` の行(文字列・見出しと説明・強調・入れ子)と `numbered`、D5・D7、D6 のうち `deck-list-many`・`deck-list-long`・`deck-list-emphasis-*`・
  `deck-text-wall`・`text-two-sentences` の広げ。`ColumnPlace.text` を `Block[]` にし(強調の帯)、`noRoomItem` を足す。`RectBlock` は今の形のまま。
  依頼の 1・2・6 と、手順・学ぶことの例が書ける。
- U2: 数字・時・流れ・チップと、`RectBlock` の `radius`/`stroke`、残りの検査。前提: MCP の `render_deck` の画像の作り方を確かめて書く(D4)。依頼の 3・4・5・7 と自己紹介の例が書ける。

## テストの計画

- スキーマと誤り: 文字列と 5 種類それぞれの正しい例、種類を 2 つ書いた項目(場所 `…list[k]` と D2 の文)、`head` も `text` も無い行、`text` と `list` の両方、`figure` と `list` の両方(`.ts` の図でも)、`list` の無い `numbered`、`sub` の入れ子の入れ子、上限を超える数。
- 平文(`withLists`): 各種類の平文、頭の `・` を取ること、`list` が無ければ同じデッキ(`===`)を返すこと、`rowShares` が `list` のセルを文字のセルとして扱うこと。
- 配置: 各種類の `Block` の位置と大きさ(見出しの下に説明、数字のタイルの横並び、時の左の欄の幅がそろう、流れ・チップの折り返し、`numbered` の番号と飛ばし方と `10` の幅、単位の箱の位置)。
  入らないときの `noRoom` と、CLI(`render-deck`)と `slideIssues` の両方の場所と文、セルでは `cellPaths` が「cell」に直すこと。
  `chooseColumns` が 2 つの `list` の段(例 3)で幅を選べること。測る文字: 登録の無い文字で throw する `TextWidth` で D9 の例を配置する(D4 の 3)。
- 描き手: 同じ `Block` の列から、SVG・PowerPoint・Claude のスライド(`.pptx` を読んで書く道、ADR 0122)の座標・大きさ・色が一致すること(今の `test/` の deck の比べ方に足す)。数字と単位の基準線の差が、SVG(`<text y>`)と Claude のスライド(`top + (L − (A + D)) / 2 + A` を `textBox` で計算、1280px のスライドの単位)で 2px 以内であること(PowerPoint は 0.8 の見方そのものなので、式で 0)。`radius`・`stroke` が
  無い `Block` の出力が今と同じ文字列であること。
- 今の出力: D7。
- 検査: D6 の各規則の当たる例・当たらない例(境目の値の前後。`deck-list-stat-text` は「+15%」「¥3億」「約 200」を通し、「多数」「十分」を止める)。`accept` で info になること。
- 変異: `columnBody` が `list` を無視する、単位の箱の `y` から `0.8 · (52 − 25)` を落とす、`deckTexts` が `list` を記録しない、`deck-list-emphasis-many` のしきい値を 1 つずらす。

## 検討した案

- A. **文字列の記法(Markdown 風)だけにする。** `text` の中で `**見出し** 説明`、字下げで入れ子、`> ` で強調、`→` でつないだ行を流れ、などと読む。
  採らない(オーナーの決定 1)。理由:
  1. 今の `text` と区別できない。`- ` はすでに箇条書きの印で、`**` は今はそのまま描かれる。「見出し: 説明」の `:` は「10:00」や「出典:」と区別できない。
     今の文字を変えないためには、どのみち「記法を使う」という欄か印が要る。
  2. 書き手の多くは LLM で、JSON の spec を書く(MCP の `render_deck`)。構造の形のほうが、スキーマが書き方を教え、誤りの場所を `list[3]` と言える。
  3. 数字・単位・説明、年と出来事のように、1 項目に欄が 3 つある種類は、記法にすると約束が増える(区切りの記号と、その逃がし方)。
  4. ADR 0003 は、図の箱の部分強調で同じ理由から文字列の記法を採らなかった。
  - 採るなら、`list` に文字列を 1 つ書いたとき(`"list": "- **見出し** 説明\n  - 子\n> 強調"`)だけ記法として読み、D2 の構造に変換する。描き方と検査は 1 つのまま。
    記法は「`- `/`・` で項目、2 字の字下げで `sub`、行頭の `**…**` を見出し、`> ` で強調」の 4 つだけにし、数字・時・流れ・チップは構造の形でだけ書く。
- B. **段の図に既存の部品を置くだけにする**(`steps`・`timeline` を `figure` に)。今でもできるが、文字の大きさがそろわず、1 段に 1 つで、行と混ぜられない(背景の表)。
  `list` は部品を置き換えない。長い流れ・年表は D6 で部品へ案内する。
- C. **`list` の項目から部品を呼ぶ**(流れの項目を `steps` の図として描く)。図は大きさが部屋で決まり、項目の高さを先に決められないので、
  一覧の高さの計算(D4 の 2)と `chooseColumns` が図を描いて測る仕組みに入る。重いので採らない。
- D. **自己紹介専用の部品**(依頼者の最初の案)。依頼者自身が取り下げた。自己紹介は D9 の例 1 のとおり、`list` の組み合わせで書ける。
- E. **スライドの直下に `list` を置く**(`areas` を書かずに 1 段の本文)。便利だが、スライドの中身の欄(`figure`・`columns`・`areas`)の排他の規則が 1 つ増える。
  1 段の本文は `areas: ["main"]` で書けるので、この ADR では足さない(オーナーの決定 2)。

## オーナーに決めてほしいこと(2026-12-23 決定: すべて推奨どおり)

1. **記法を構造の形(`list` の配列)だけにするか、Markdown 風の文字列の記法も入れるか。**
   推奨: 構造の形だけで始める。今の `text` と区別がつき、スキーマが書き方を教え、検査が場所を言える。記法は、使ってみて欲しくなったら、
   「`list` に文字列を書いたら 4 つの約束で読む」糖衣として後で足せる(検討した案の A。描き方と検査は変わらない)。
2. **1 段だけの本文のために、スライドの直下にも `list` を置けるようにするか。**
   推奨: 置かない。`"areas": ["main"]` と 1 つのセルで書ける(例 2)。スライドの欄の排他の規則を増やさない。書く手間が問題になったら別の ADR にする。
3. **項目の種類(行と、その強調・入れ子、数字・時・流れ・チップ)をすべて作るか。**
   推奨: すべて作る。ただし 2 段に分ける(U1 で行・強調・入れ子・番号、U2 で数字・時・流れ・チップ)。U1 だけでも「文字の壁」の多くは解ける。
4. **短さの目安の値(項目 6 まで、見出し 16 字、説明 50 字、強調 1 か所で 40 字、数字 4 つ、流れ 5 段、年表 6 行、チップ 10 個)。**
   推奨: この値で始め、実装の PR で例のデッキに当てて直す。項目の数と強調の数だけを warn(直すもの)にし、字数は info(参考)にする。
   字数は内容によって正当に長くなるためである。
5. **今の `text`(`・`+`\n`)にも「文字の壁」の検査(`deck-text-wall`、info)を当てるか。**
   推奨: 当てる。描き方は変えず、検査の出力に参考の info が増えるだけで、`list` へ移る案内になる。要らなければ `accept` で受け入れられる。
6. **数字の単位を、数字より小さい文字で描くか。**
   推奨: 小さく描く(数字 40px、単位 19px、同じ基準線)。単位まで 40px だと重く、数字が目立たない。単位は別の文字の箱にし、`y` を
   リポジトリの PowerPoint の見方(行の高さの 0.8)で下げる(D4 の 4)。HTML・PowerPoint・Claude のスライドで基準線の差は 1px 前後。
7. **PowerPoint で、1 つの項目の図形(見出し・説明・帯)をグループにするか。**
   推奨: グループにしない(今の段の文字と同じく 1 ブロック 1 図形)。グループにすると、項目を丸ごと動かしやすい反面、文字の直しに 1 回余計に
   クリックが要り、Claude のスライドへの書き出し(ADR 0122)の読み方にも手が入る。
8. **強調の帯を、下の `callouts` とどう見分けるか。**
   推奨: 帯の幅を文字の幅に合わせる(長い文で折り返すときだけ段の幅)。色の帯は依頼のとおり残し、段の幅いっぱいのセルでも、
   スライドの端から端までの `callouts` と形で見分けられる。ほかの案: 左の棒をやめて塗りだけにする、両方あるスライドに参考の指摘を出す。

## レビューで直したこと(1 巡目)

| 指摘 | 直したこと |
|---|---|
| M1 `deck-text-wall` が `list` の平文に当たる | D4 の 1・D6: D6 の規則は書いたままのデッキを読み、`deck-text-wall` は `list` の段に当てない。平文を読んでよい所・いけない所を書いた。テストを足した |
| M2 足す所の漏れ | D2(中身 3 つの排他の文、`areas` の文、スキーマの説明、`.ts` の図の代わり)、D5(`slideIssues`、段の種類 `'list'`、`cellPaths` の文の頭)、D4 の 2(`DeckColumnIn`、`contentBottom` で `chooseColumns` を直す)、D6(`DECK_RULE_IDS`、`workflow.md`)、D8 の表 |
| M3 `Run.size` の基準線を確かめられない | `Run` に大きさを足さず、単位を別の箱にし、今の基準線の式で `y` を決める(D4 の 4、決定 6) |
| M4 測る文字の漏れ | `deckTexts` は `columnList` を記録する `TextWidth` で動かして集める。登録の無い文字で throw するテストを足す(D4 の 3)。矢印の太さを書いた(D3) |
| m1 `oneOf` の枝の順と文 | D2 に枝の順と、`deckIssues` で先に調べる 2 つの誤りを書いた |
| m2 項目の場所が出ない | `ColumnPlace.noRoomItem`、`chooseColumns` が諦める前に言う(D4 の 2・D5) |
| m3 頭の `・` が 2 つになる | 文字列の項目と `sub` の頭の `・`/`- ` を取る(D1) |
| m4 新しい色 | `STYLE.list` に名前を付けて足すと書き、コントラストを書いた(D3) |
| m5 強調の帯の大きさと `callouts` との区別 | 19px 太字にした。依頼が「色の帯」なので塗りは残し、置き場所と大きさで見分けられることを書いた。`callouts` を数えない理由を書いた(D3・D6) |
| m6 `numbered` の決め方 | 行の項目だけに振り、他は飛ばす。番号の欄の幅。`list` の無い `numbered` は誤り(D1) |
| m7 `text-two-sentences` の文と場所 | D6 に書いた |
| m8 場所の書き方 | `deckFindings` が `cells[k].list[m]` を直接書く(D6) |
| m9 PNG の作り方 | U2 の前提にした(D4・段階) |
| n1〜n6 | 代替の文字(`slideText`)、「2 か所」にそろえた、種類の数え方をそろえた、漢数字を数字に数える(3 巡目の m2 で置き換え)、`withLists` が同じデッキを返す、`list(...)` の取り違えの注意(D8) |

## レビューで直したこと(2 巡目)

| 指摘 | 直したこと |
|---|---|
| M1 単位の箱の式にフォントの寸法が要る | (3 巡目の M1 で置き換え)単位の箱を数字の箱と同じ `y`・同じ `pitch` にし、大きさだけ 19 にした。基準線は仕組みとしてそろう(D4 の 4、決定 6、変異) |
| M2 `contentBottom` が今の式と違う | `text` の段は今の式のまま。`list` の段だけブロックの上端の最小から下端の最大で出す。空行のある `text` の 2 段で幅の選び方が変わらないテストを足した(D4 の 2、D7) |
| m1 記録の条件 | 途中で止めない、記録の幅、行より長い 1 語の抜け(今の `text` と同じ抜けで、この ADR では直さない)を書いた(D4 の 3) |
| m2 `noRoomItem` が届かない | `PlannedSlide.columns[j]` と `chooseColumns` の失敗に足し、どの候補の項目を言うかを書いた(D5) |
| m3 スキーマの誤りと 2 重に出る | 種類の誤りを出した項目のスキーマの誤りを落とす(D2) |
| m4 `{ref:…}` が解決されないまま数える | D6 の規則は準備した後のデッキの `list` を読む。書いたままのデッキは `deck-text-wall` の当て先を決めるだけ(D4 の 1・D6) |
| m5 段の幅いっぱいのセルで `callouts` と同じに見える | 帯の幅を文字に合わせる(D3)。オーナーの決定 8 に足した |
| m6 文字列の項目の番号と間 | 文字列の項目にも番号を振る。文字列どうしの間は今の 4px(D1・D3) |
| n1〜n7 | 描き手は変えなくてよい、漢数字は数えず数字で始まることを見る(3 巡目の m2 で置き換え)、`withLists` を `prepareDeck` の最後に、`figureRooms` は `s.grid` のときだけ、数字と単位の間 4px、流れの箱に枠の線、改行を書けないこと・`deck-file.ts:155` の注意 |

## レビューで直したこと(3 巡目)

| 指摘 | 直したこと |
|---|---|
| M1 同じ `pitch` では Claude のスライドで単位が浮く | 単位の箱はふつうの `pitch` にし、`y` をリポジトリの PowerPoint の見方(0.8)で下げる。3 つの描き手で 1px 前後(D4 の 4、決定 6、変異) |
| m1 1 行の帯が PowerPoint で折り返す | 1 行の帯の文字は `wrap: 'none'`(D3) |
| m2 `deck-list-stat-text` が「+15%」に当たる | 数字を含むかで見る(D6) |
| m3 Claude のスライドの道を比べない | 描き手のテストに足し、基準線の差 2px 以内を受け入れ条件にした |
| n1〜n5 | `list bar` などの名前、`text-two-sentences` の場所、`・` を取った後で数える、「背が伸びない」は `・` の行どうし、どの候補の項目を言うか |

## レビューで直したこと(4 巡目。Blocker・Major なし)

| 指摘 | 直したこと |
|---|---|
| m1 1 語の箱が PowerPoint で折り返す | 数字・単位・`when`・チップ・流れの箱の文字も `wrap: 'none'`(D3) |
| m2 2 行の帯が `wrap: 'none'` から漏れる | 条件を「帯を文字の幅に合わせたとき」にした(D3) |
| n1〜n10 | D8 の `withLists` の置き場所、`deck-list-stat-many` の文、測る文字のテストの段、`render_deck` の画像は U2 の前提、履歴の置き換えの注記、`write.ts` の行、基準線のテストの測り方と数字の検査の境目の例、見出しだけの行と時の項目の印、帯の右へのはみ出しを受け入れる、`text-two-sentences` の一覧の項目への文 |

## 実装で決めたこと(U1、PR #688)

ADR に書いていなかった細部と、書いたことから変えた所。

- 番号の欄の幅は「その一覧でいちばん幅のある番号(19px 太字)+ 10px」。`・` の欄は今の `text` と同じ `・` の幅。
- 入れ子の頭の `–` の箱は `–` の幅 + 4px。入れ子は親の最後の行の 2px 下から始め、入れ子どうしの間はあけない(16px の行の高さ 21px のまま)。
- PowerPoint の図形の名前(D4 の 5)に、`list bullet`(`・`)・`list number`(番号)・`list sub bullet`(入れ子の `–`)・`list sub`(入れ子の文字)を足した。番号の箱も 1 語の箱なので `wrap: 'none'`。
- 平文(D4 の 1)の入れ子は「  ・子」(2 字下げ)、強調の行は頭に `・` を付けない。
- `chooseColumns` の失敗(D5)は、どの候補でも入らない一覧の段の**最初の 1 つ**だけを `column` と `item` で返す(段が 2 つとも入らないときは、1 つ目を直すと次の実行で 2 つ目が出る)。
- D6 の字数は、空白を除いた字数で数える(「在庫の 3 つの数字」は 9 字)。日本語と数字の間の半角の空白で、目安を超えないようにするため。
- D6 の値の当てはめ: D9 の 3 つの例と `examples/` のデッキ 5 つ(`areas-deck`・`forest-deck`・`route-strip-deck`・`video-deck`・`lists-deck`)に当てた。どれにも当たらない(例の見出しは最長 9 字、説明 18 字、強調 22 字)。見出し 16 字は、3 段で 1:1:1 のいちばん狭い段(約 373px)に 19px の太字で 1 行に入る長さ、説明 50 字は 2 段の段(約 572px)に 16px で 2 行に収まる長さなので、ADR の値のまま始める。
- D5 の補い(実装のレビュー 1 巡目 M1): 行がすべて `auto` のセル(例 2 の `areas: ["main"]` の形)で文字が部屋を超えるとき、今は書き手の書いていない `slides[i].rows` に誤りが出る。超える分を吸える行のうち、いちばん背の高いセルが一覧である最後の行の高さを、その分だけ縮める。すると一覧が `slides[i].cells[k].list[m]` で入らない項目を言う。いちばん背の高いセルが `text` の行は今のまま(`rows` の誤り)。
- 文字列の項目が `・` か `- ` だけなら、`…list[k]: is only a bullet: write the row's text` の誤り(`・` だけの行を描かない)。
- D8 の「PowerPoint の golden に例のデッキを足す」はできない(`examples/out/pptx-golden.json` は `examples/*.ts` の図だけを扱い、デッキを扱わない)。代わりに、`test/deck-lists.test.ts` が例のデッキを誤り・警告・指摘なしに描くことと、`list` の無い段・セルの配置と .pptx の XML のハッシュ(main で記録した値)が変わらないことを確かめる。

## 実装で決めたこと(U2、PR #691)

- **MCP の `render_deck` の画像(D4・段階の前提)**: MCP のプラグインの公開版の `drawDeck` は、各スライドの `figure` だけを文書の図として SVG に描く。スライドの PNG は作らず、`figure` の無いスライド(段・セル・一覧だけのスライド)の図は描かない。`export_deck_pptx` は `renderDeckPptxEdge`(`lib/pptx-deck-edge-core.ts`)で、一覧は `lib/pptx/deck.ts` の図形になる。よって MCP で一覧を見る道は .pptx だけで、PowerPoint を別の描き手で画像にする所は無い。スキーマの `list` の説明と README に「`render_deck` はスライドの図だけを描くので、一覧は `export_deck_pptx` で見る」と書いた。MCP のビューアーでスライドそのものを描くのは、この ADR の外(プラグイン側の変更)。
- D3 の `STYLE.list` は、U1 から `LIST_STYLE`(`lib/deck-layout.ts`)という別の定数にした。`STYLE` は今のスライドの色と大きさで、一覧の細かい寸法(余白・半径・間)を混ぜないため。色の値は D3 のまま。
- 流れの箱の角の半径は 6px、チップの枠は高さの半分(丸い札)。流れの矢印は箱の 6px 右、折り返した行の間は 6px、チップの間は横・縦とも 8px。`head` と箱の間は 4px。
- 数字のタイルの幅は「段の幅を、その行のタイルの数(4 つまで)で分けたもの」。タイルの間は 16px。行の高さはその行でいちばん背の高いタイル。1 行のタイルの数は、続く数字のどれもが数字と単位をタイルに収められる数まで減らす(3 段のスライドの狭い段では 1 行に 1〜2 つ。実装のレビュー 1 巡目 m3)。
- 流れの箱は、最後の段階でなければ、後ろの矢印の幅も含めて段に入るかを見て折り返す(矢印が段の右からはみ出さない。同 M1)。箱は入るが矢印が入らない段階は、広すぎる 1 語と同じく入らない(D5)。時の項目は、日付・間・右の 1 字が段に入らなければ入らない(2 巡目 m1)。時の日付が広すぎるときは、その日付の項目を言う(同 m1)。
- `deckTexts` は、一覧の文字を 1 字ずつも記録する(狭いタイルや時の右の欄で、行より長い語が字ごとに切れても、測る文字が Worker・MCP の配置とずれない。同 m2)。
- 時の項目の右の見出しと説明は、行の見出しと説明と同じ大きさ(19px 太字・16px)。説明だけの時の項目は、説明を 19px の行の文字にする(文字列の行と同じ)。
- 1 語(数字・単位・`when`・流れ・チップの文字)が段の幅より広いと、`slides[i].columns[j].list[k]: the text does not fit the column…` にする(D5。段を狭める候補があれば、`chooseColumns` は別の候補を選ぶ)。
- 平文(D4 の 1): 数字は「120社 研修を担当」、時は「2011 見出し: 説明」、流れは「見出し: a → b → c」、チップは「見出し: A、B」。
- 基準線(D4 の 4)は、テストで Noto Sans JP(golden のフォント)の寸法から、SVG の置き方(行の高さを ascent と descent の比で分ける)と CSS の `line-height`(余白を上下に半分ずつ)の両方で、数字と単位の基準線の差が 2px 以内であることを確かめた。LibreOffice で .pptx を画像にしたもの(PowerPoint の字体を Noto Sans JP に読み替え)でも、単位は数字の基準線にそろう。
- D6 の値の当てはめ: D9 の例 1・3 を `examples/lists-deck.json` の 1 枚目と 3 枚目に足し、例のデッキ 5 つに当てた。数字 3 つ・時 3〜4 つ・流れ 3 段・チップ 3 つで、どれにも当たらない。ADR の値のまま。
