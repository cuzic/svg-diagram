# ADR 0137: コマンドの手順を、ターミナルの画面の形で描く(`terminal`)

- 状態: 提案
- 日付: 2026-12-23
- 基点: `origin/main`(7ab3baf3)
- 関連: ADR 0003(部分強調。文字列の記法を採らなかった)、ADR 0031(純粋な core)、ADR 0055(PPTX のデッキ)、ADR 0056(serve と
  スライドの SVG の許可リスト・文字の輪郭化)、ADR 0080(帯の定義と hook)、ADR 0085(デッキの図の文字の大きさ)、ADR 0095(資料の
  作法の検査。D2 `deck-same-form`・D9・D24・D30 `deck-term-variant`)、ADR 0114(表のセルのバッジ)、ADR 0124(デッキの動画。SVG の
  外の HTML の層)、ADR 0136(番号の板)

## 背景

社内向けの研修のスライドを作っている利用者から、「コマンドラインの手順」を描く部品の依頼が来た。今は手順を表
(「すること | コマンド」「確かめること | コマンド | OK の目安」)で書いている。表では次のことができない。

- コマンドがコマンドに見えない。プロンプト(`PS>` や `$`)が無く、どの窓に打つのかが分からない。
- 受講者が自分の値に置き換える所(`git config --global user.name "Taro Yamada"` の名前の所)を示せない。
- 「こう出れば OK」を、出力の行そのものに印として付けられない。
- サイト(`site`)で見る受講者が、コマンドをコピーできない。スライドの SVG は文字を輪郭(path)にする(ADR 0056)ので、
  ページの上では文字を選べない。
- 表のスライドが続くと `deck-same-form`(ADR 0095 D2)が出る。
- コマンドの中の綴り(パッケージの ID・ドメイン・コマンド名)が、製品名の表記ゆれとして `term-variant` / `deck-term-variant` に
  数えられる(この ADR の範囲はターミナルの部品の中の文字。表のセルの側は別の Issue で扱う)。

この ADR の例は、すべて架空の CLI `acme`(架空のサービス AcmeCloud、架空のドメイン `acme.example.com`)で書く。

### 今の部品との差(調べた結果)

| 欲しいこと | 今できるか |
|---|---|
| 等幅の文字 | DSL の `table()` は列・セルに `mono` がある。JSON の spec の `table` には無い(`lib/spec-parts/table.ts` の `TABLE_CELL` は文字・数・バッジだけ)。箱の `bodyMono` は DSL だけ |
| プロンプト・窓の枠 | 無い |
| 置き換える所の印 | 無い(部分強調 ADR 0003 は太字と tone だけ) |
| 出力の OK の印 | 表の `mark: 'ok'`(○)はセルの頭に付くだけ |
| 行ごとの番号と右の注 | 無い |
| 単語の途中で切らない折り返し | `lib/wrap.ts` の `wrapAtoms` は語の単位で折れるが、引用符の中で折らない・続きの記号を付ける、は無い |
| HTML でのコピー | 無い。スライドの SVG は輪郭の文字。`<video>` を SVG の外に重ねた前例がある(ADR 0124 D4a の `#vids`) |
| 等幅のフォント | 同梱のフォントは無い。測るのは `FONT_STACKS.mono`(`lib/tokens.ts`: JetBrains Mono → SF Mono → Menlo → Consolas → Liberation Mono → Courier New)のうち、fontconfig で最初に見つかったもの。CI の Docker では Liberation Mono(`fonts-liberation`)。日本語は sans(Noto Sans JP)に借りる(`lib/font-metrics.ts` の `fallbackFonts`)。PPTX の等幅は `BIZ UDGothic`(`lib/pptx/slide-core.ts` の `DEFAULT_MONO_FONT`) |

## 決定(提案)

### D1: 書き方(DSL)

```ts
import {diagram, terminal, fill} from 'svg-diagram';

terminal({
  shell: 'powershell',              // 'powershell' | 'bash' | 'cmd'。プロンプトと続きの記号と枠の題が決まる
  title: 'acme を入れる',            // 枠の題(省くと shell の名前: PowerShell / bash / コマンド プロンプト)
  lines: [
    {comment: '版を確かめる'},
    {cmd: 'acme --version', n: true, note: '入っているか'},
    {out: 'acme 2.1.0', ok: true},
    {cmd: ['acme config set user.name "', fill('Taro Yamada', '自分の名前'), '"'], n: true, note: '名前を設定'},
    {cmd: 'acme login --host acme.example.com', n: true, note: 'ブラウザが開く'},
    {out: 'Logged in as taro', ok: true},
  ],
});
```

行は 3 種類。1 行に書けるのは `cmd`・`out`・`comment` のどれか 1 つ(2 つ以上・0 は誤り)。

| 種類 | 描き方 | ほかに書けること |
|---|---|---|
| `cmd` | プロンプト(薄い色)+ コマンド(本文の色) | `n`(番号)、`note`(右の注)、`prompt`(この行だけのプロンプト) |
| `out` | 出力。薄い色(`muted`)。プロンプトは無い | `ok: true`(OK の印)、`note` |
| `comment` | シェルの注釈の記号(PowerShell・bash は `#`、cmd は `REM`)+ 文。薄い色 | 無い |

- `cmd` は文字列か、文字列と `fill(…)` の配列。`fill(text, hint?)` は「受講者が自分の値に置き換える所」。下線と、図の
  テーマの強調の色(`accent`)で描く(D4)。`hint` は読み上げと PPTX の代替の文に入る(描かない)。
  文字列の記法(`<<Taro Yamada>>` など)は使わない。ADR 0003 と同じく、型のある部品で書く(既存の文字列を壊さず、エスケープが要らない)。
- `n: true` は、上から順に ①②③… の番号(`n: true` の行だけ数える)。`n: 3` で数を決めて書ける(途中から始める手順)。
  同じ図の中で、`true` と数を混ぜてよい(数を書いた行から、続きを数える)。
- `prompt`: `shell` の既定のプロンプト(`PS>`・`$`・`>`)を、図全体(`terminal({prompt})`)か行ごとに替える。20 字まで。
  例: `PS C:\work>`、`(.venv) $`。空の文字列はプロンプト無し。
- `width`: 図の幅(既定は帯の幅いっぱい)。

### D2: 形

```
┌─ acme を入れる ───────────────────────────── PowerShell ─┐  ← 題の帯(border の色)。右に shell の名前
│ # 版を確かめる                                            │
│ ①  PS> acme --version                     │ 入っているか │  ← 番号は左の溝、注は右の列
│ ✓      acme 2.1.0                         │              │  ← OK の印は左の溝(出力は muted)
│ ②  PS> acme config set user.name "Taro Yamada"  │ 名前を設定 │
│ ③  PS> acme login --host acme.example.com `│ ブラウザが開く│  ← 長い行は続きの記号で折る(D3)
│          --browser edge                    │              │
│ ✓      Logged in as taro                   │              │
└───────────────────────────────────────────────────────────┘
```

- 枠: 角の丸い矩形。中は `PALETTE.code`(`#f6f8fa`)、枠の線は `PALETTE.border`、題の帯は `border` の塗り。今の色の許可
  (`ALLOWED_COLORS`、`lint-svg.ts` の `off-token-color`)の中で描ける。暗い見た目は決めること 1。
- 左の溝: 番号の板(`lib/badge.ts` の `badgeSvg`、丸)と OK の印が入る。番号も OK の印も無い図では溝を作らない。
- 右の列: `note` が 1 つでもあれば作る。幅はいちばん長い注に合わせ、図の幅の 35% までで折り返す。注は本文の文字(等幅ではない)。
  注は、その行の 1 行目の高さにそろえる。注と本文の間に細い縦の線。
- 文字: 等幅(`font: 'mono'`)。大きさは `body`(14px)。行の高さは今の行と同じ係数。
- 図の題(`diagram({title})`)とは別に、枠の題がある。枠の題は本文の文字(sans)。

### D3: 長いコマンドの折り返し

- 折ってよいのは空白の所だけ。語(空白で区切られた塊)の途中では折らない。
- 引用符(`"…"`・`'…'`)の中と、`fill` の中では折らない(PowerShell では `"…"` の中の `` ` `` と改行が文字列の改行になり、
  コマンドの意味が変わる。bash の `'…'` の中の `\` は続きにならない)。引用符が閉じていないコマンドは誤り(場所つき)。
- 折った行の終わりに、シェルの続きの記号を付ける: PowerShell `` ` ``、bash `\`、cmd `^`。記号は薄い色(`muted`)。
  記号の前に空白を 1 つ置く。続きの行は、コマンドの始まりにそろえて字下げする(プロンプトは繰り返さない)。
  記号の幅を先に取ってから折る(記号ではみ出さない)。
- 1 つの語が、続きの記号を足した 1 行の幅より長いときは、レイアウトの誤り:
  `lines[3].cmd: 「--config-file=…」(52 字)が 1 行に入らない: width を広げるか、コマンドを短くする`。
- `out` は空白で折り、空白が無ければどこで折ってもよい(打つ文字ではないので)。続きの記号は付けない。
- `comment` は本文と同じく折る(`wrapText`)。
- コピー(D6)と PPTX の代替の文には、折る前の 1 行を使う。

### D4: 置き換える所・OK の印

- `fill`: 文字は `accent` の色、下に 1.5px の線(`text-decoration` ではなく `<line>`。resvg と輪郭化で同じに描くため)。
  灰色で刷っても、線で分かる(`gray-tone-collision` に当たらない)。
- OK の印: 左の溝に、丸の中のチェック(1 本の線の path。同梱の icon と同じく、PowerPoint で自由形状にできる形)。色は
  色の tone の緑(`c2`、`#2d772f`。ADR 0109。`ALLOWED_COLORS` に入っていて、暗い見た目の対応もある)(決めること 9)。読み上げには「期待する出力」と入れる。
- `ok: true` を `cmd` や `comment` に書くのは誤り(`ok は out の行にだけ書ける`)。

### D5: 出力ごとの見た目

| 出力 | 描き方 | 同じに見えるか |
|---|---|---|
| SVG(`build`) | `<text>` と `font-family` の等幅のスタック | 文字の形は見る PC のフォント。幅は測ったフォント(CI では Liberation Mono)。Consolas(Windows)は Liberation Mono より細いので、はみ出さない |
| スライドの SVG・`site`・`serve`・`site --png`・印刷 | 文字を輪郭にする(ADR 0056)。測ったフォントの形そのもの | 同じ |
| PPTX(`pptx`・`pptx-deck`) | 枠・題の帯・溝・注の列は図形。行は 1 行(折った後の 1 行)ごとの段落で、文字の箱は `wrap="none"`(PowerPoint に折らせない)。等幅は `DEFAULT_MONO_FONT` の BIZ UDGothic、`fill` は下線(`u="sng"`)と色の run | 形は BIZ UDGothic。英数字の幅は 0.5 em で、測った Liberation Mono(0.6 em)より細いので、行は右に余るだけで、はみ出さない。注の列の位置は図形で決まるのでずれない |

- 等幅のフォントを同梱はしない(今の方針のまま)。BIZ UDGothic は Windows 10 以降に入っている。Mac の PowerPoint で無いときは
  PowerPoint が代わりのフォントで描く(幅が広い代わりのフォントでも `wrap="none"` なので折れず、右にはみ出すことがある)。
  これは今の表の `mono` のセルと同じ扱い。
- 日本語(`"山田 太郎"` など)は、測るときも描くときも sans に借りる(今の `fallbackFonts` のまま)。

### D6: HTML でのコピー(`serve`・`site`)

スライドの SVG は輪郭の文字で、`<img>` として見せる(ADR 0056)。SVG の中に `<button>` や `<foreignObject>` は入れない
(許可リストを緩めない。ADR 0124 の却下した案と同じ理由)。動画(ADR 0124 D4a の `#vids`)と同じく、ページの HTML の層を重ねる。

- 帯の定義に hook `copyTargets(laidOut)` を足す(`lib/band-def.ts`)。返すのは `{text, rect}[]`(`text` は折る前のコマンド、
  `rect` はコマンドの 1 行目の矩形)。`terminal` だけが持つ(帯の種類の文字列で分岐しない。ADR 0080 D2b のラチェット)。
- `renderDeck` は、動画の位置(ADR 0124 D4)と同じ計算で、スライドの 1280 × 720 に対する割合に直し、`RenderedSlide.copies`
  に入れる。`slides.json` と `serve` の `deck` メッセージの各スライドに `copies: [{text, x, y, w, h}]` を足す(無いときは書かない)。
- ページ(`lib/present/ui.ts`): `#vids` の隣に層 `#copies` を置き、ズームでは同じ変形を掛ける。各コマンドの 1 行目の右端に
  小さなボタン(`<button type="button" aria-label="コピー: acme --version">`)を置く。
  - 押すと `navigator.clipboard.writeText(text)`。できたらボタンに「コピーしました」を 1.5 秒出す(`aria-live`)。
  - `navigator.clipboard` が無い(`http://` の別の PC から開いた・`file://`)か失敗したら、コマンドを選んだ状態の
    `<textarea readonly>` を、ボタンの横に出す(Ctrl+C でコピーできる)。Esc か外のクリックで閉じる。
  - ボタンはマウスが図の上にあるとき・焦点があるとき・タッチの端末では常に見える。投影の邪魔にならないよう、ふだんは薄く描く
    (決めること 5)。
  - キー: ボタンに焦点があるときの Enter・Space はコピー(スライドをめくらない)。ほかのキーは今のまま(PageDown・矢印でめくる)。
  - 層は、スライドの URL と `copies` が変わったときだけ作り直す(動画と同じ)。次のスライド・一覧・印刷ページには出さない。
- 文字を選べる透明な文字を重ねる案は採らない(決めること 4)。輪郭の文字とブラウザのフォントの文字の位置が合わず、選んだ所が
  ずれて見える。
- CSP は変えない(クリップボードの書き込みは CSP の対象外。Permissions-Policy の `clipboard-write` は同じ origin の最上位の
  ページなら既定で許される)。`serve --publish`(Worker)も `slides.json` と同じ形を配るので、そのまま動く。
- PPTX は文字が本物の文字なので、PowerPoint の中で選んでコピーできる。折った行は続きの記号つきの複数行になるが、PowerShell・
  bash・cmd はそのまま貼れば 1 つのコマンドとして読む(続きの記号を本物にする理由。決めること 2)。
- `build` の SVG は `<text>` なので、ブラウザで SVG を直接開けば選べる。

### D7: 検査と知らせ

| 規則 | 重さ | いつ | 文(例) |
|---|---|---|---|
| (誤り) | error | D1・D3 の形の誤り(種類が 0 か 2 つ以上、`ok` が `out` 以外、閉じていない引用符、1 語が 1 行に入らない) | 場所つき。「何が悪いか: どう直すか」 |
| `terminal-wrapped` | info | コマンドが続きの記号で折れた | 「③ のコマンドが 2 行に折れた。width を広げるか、短いオプションにする(折れたままでよければこのまま)」 |
| `terminal-long-command` | warn | コマンドが 3 行以上に折れた | 「③ のコマンドが 3 行に折れた。受講者が打ち間違えやすい。スクリプトにするか、手順を分ける」 |
| `terminal-too-many-lines` | warn | 枠の中の行(折った後)が 14 行を超えた(決めること 7) | 「ターミナルの行が 17 行ある。14 行までにする(手順を 2 つの図かスライドに分ける)」 |
| `terminal-fill-like` | info | `cmd` の文字列に置き換える所に見える文字(`<…>`、`YOUR_`、`xxx`、`○○`)があり、`fill` になっていない | 「`<your-name>` は置き換える所に見える。fill(…) で印を付ける」 |
| `terminal-note-long` | info | `note` が 20 字を超えた | 「注は 20 字までの一言にする。説明はスライドの lead かノートへ」 |

- 文字の大きさの検査(ADR 0085・ADR 0056 D2 の 9pt)は今のまま当たる。デッキの図は 940px ほどで描いて最大 1.5 倍に広げるので、
  14px の等幅で 1 行に入るのは、注の列が無いときおよそ 100 字(Liberation Mono で 1 字 8.4px)、注の列があるとき 70 字ほど。
  スライドで 1.2 倍(約 17px)以上に読めるのは、およそ 80 字・55 字まで。skill の説明にこの目安を書く。

### D8: ほかの検査とのかかわり

- **`term-variant` / `term-avoid`(図)**: `cmd`・`out`・`prompt` の文字は読まない。`comment`・`note`・`title` は読む(地の文)。
  帯は `cmd` を `TEXT_KEYS`(`lib/term-rules.ts`)に無いキー(`cmdText`・`outText`)で持ち、`comment` と `note` は今のキーで持つ。
  `fill` の文字もコマンドの一部なので読まない。
- **`deck-term-variant`・`text-two-sentences`(デッキ。`lib/deck-rules.ts` の `specTexts`)**: `specTexts` は `NOT_TEXT` 以外の
  全部のキーを読むので、`terminal` の部品の `cmd`・`out`・`prompt` を読まないようにする(漫画の部品を外すのと同じ所で、部品の
  種類ではなく、spec の部品の定義に「読まないキー」を持たせる: `PartDef.notText?: string[]`)。
- **ADR 0095 D24(仮の文字の警告。Issue #575、未実装)**: `fill` の中の文字(`Taro Yamada`)は仮の文字として扱わない。
  実装するときに `cmd` を読まないので当たらないが、この ADR に書いておく。
- **`deck-same-form`(ADR 0095 D2)**: 表で書いた手順のスライドが続いて出ていたもの(依頼の 3 つ目)は、手順を `terminal` に
  替えれば表の形の数が減る。ただし、手順のスライドが全部 `terminal` になれば、今度は `terminal` が 6 割を超えうる。
  `terminal` だけの図のスライドは、見せ方の数に入れない(決めること 6)。手順を同じ形で並べるのは、読み手が次の手順を
  同じ所に探せるためで、この規則が防ぎたい「別の論点が同じに見える」ではないため。
- **`gray-tone-collision`**: `fill` は下線があるので当たらない。OK の印は形(チェック)で分かる。

### D9: JSON の spec(deck.json・MCP)

```json
{"version": 1, "title": "acme を入れる",
 "parts": [{"type": "terminal", "shell": "powershell",
   "lines": [
     {"comment": "版を確かめる"},
     {"cmd": "acme --version", "n": true, "note": "入っているか"},
     {"out": "acme 2.1.0", "ok": true},
     {"cmd": ["acme config set user.name \"", {"fill": "Taro Yamada", "hint": "自分の名前"}, "\""], "n": true, "note": "名前を設定"}
   ]}]}
```

- 上限: `lines` 30、`cmd` 300 字(断片の合計)、`out` 200 字、`comment` 80 字、`note` 40 字、`title` 40 字、`prompt` 20 字。
- `lib/spec-parts/terminal.ts` と、部品だけを読む入口(`lib/spec-parts/selective/terminal.ts`、キー `'terminal'`)。`pnpm schema`。
- デッキでは、今の図と同じく `figure`・列・セルに置く。

### D10: 足す所

| 所 | 中身 | 段 |
|---|---|---|
| `lib/bands/terminal.ts`(新)、`lib/dsl/terminal.ts`(新)、`lib/dsl.ts` の export | 帯の定義(配置・SVG・`copyTargets`・規則)、`terminal()`・`fill()` | U1 |
| `lib/terminal-wrap.ts`(新、純粋) | D3 の折り返し(引用符・`fill` を 1 つの塊にし、続きの記号の幅を先に取る)。`wrapAtoms` を使う | U1 |
| `lib/band-def.ts` | `copyTargets?` の hook | U1 |
| `lib/pptx/bands.ts` の表と adapter(新) | D5 の PPTX | U1 |
| `lib/rule-ids.ts`・規則の説明(`check --explain`) | D7 | U1 |
| `lib/spec-parts/terminal.ts`(新)、`lib/spec-kit.ts` の `PartDef.notText`、`lib/deck-rules.ts`、`lib/spec-cli-parts.ts` | D8・D9 | U2 |
| `lib/present/render-deck.ts`・`lib/present/ui.ts`・`lib/site.ts` | D6 | U3 |
| `README.md`・`skills/svg-diagram/references/`・`examples/terminal.ts`・`examples/terminal-deck.json` | 使い方と例(例は架空の `acme`) | U1〜U3 |

## 段階(各段で出荷できる)

- **U1**: DSL の `terminal()`・`fill()`、配置、SVG、PPTX、D7 の規則、図の側の `term-variant` の除外。例 `examples/terminal.ts`
  (SVG と PPTX の golden を足す。既存の golden は変わらない)。
- **U2**: spec の部品、スキーマ、部品だけの入口、`specTexts` の除外、`deck-same-form` の扱い、デッキの例。U1 が要る。
- **U3**: HTML のコピーの層(D6)。U2 が要る(デッキで描けないと試せない)。

## テストの計画

- 折り返し(`lib/terminal-wrap.ts`): 空白でだけ折る・引用符の中で折らない(`"a b"` が 1 塊)・`fill` の中で折らない・続きの
  記号の幅を取る(記号を付けてちょうど入る / 1 字はみ出す の境目)・1 語が長すぎると誤り・閉じていない引用符が誤り・
  `out` は空白が無くても折れる・シェルごとの記号(`` ` `` `\` `^`)。
- 配置: 溝と注の列は、要るときだけできる。注は行の 1 行目にそろう。番号は `n: true` だけを数え、`n: 3` から続く。
- SVG: `fill` の下線が `<line>`、OK の印が 1 本の path、色が `ALLOWED_COLORS` の中、`lint-svg --strict` を通る。
- PPTX: 行が段落で `wrap="none"`、`fill` の run が `u="sng"`、等幅の face が `DEFAULT_MONO_FONT`。`pnpm validate:pptx`。
- 規則: D7 の各規則の当たる・当たらない。`term-variant` が `cmd` の綴り(`AcmeCloud` と `acmecloud`)を数えない。
  `comment` の綴りは数える。
- デッキ: `specTexts` が `cmd`・`out` を返さない。`terminal` だけのスライドが 6 枚あっても `deck-same-form` が出ない。
- コピー: `renderDeck` の `copies` の割合が、スライド全体・列・`fill` のスライドで、コマンドの矩形と一致する。ページのスクリプトの
  振る舞い(層の作り直しの条件、Enter・Space がめくらない、`navigator.clipboard` が無いときの `<textarea>`)を文字列で確かめる。
  手で: 手元の `serve`(localhost)と、置いた `site`(https)で、コピーして PowerShell に貼れること。
- 変異: 引用符の判定を外すと、引用符の中で折れるテストが落ちる。`notText` を外すと `deck-term-variant` のテストが落ちる。

## 検討した案

| 案 | 良い所 | 悪い所 | 判定 |
|---|---|---|---|
| A. 今の表(「すること \| コマンド」) | 今すぐ使える。PPTX で表として直せる | プロンプト・置き換える所・OK の印が無い。spec では等幅にもできない。HTML でコピーできない。`deck-same-form` に当たる。コマンドが表記ゆれに数えられる | 表のセルの改善(等幅・インラインのコード・全幅の注の行)は別の Issue で進める。手順そのものには使わない |
| B. 箱(`box`)に `bodyMono` で書く(コードの塊) | 部品を足さない | 行の種類・番号・注・OK の印・置き換える所が無い。折り返しで語を切る。spec に無い | 不採用 |
| C. 本物のターミナルの画面写真(`image()`) | 本物そっくり | 文字を直せない(版が上がるたびに撮り直し)。スライドで文字が小さい。コピーできない。ユーザー名・パス・トークンが写りやすい(ADR 0129 の塗りつぶしが要る)。灰色の印刷で読みにくい | 実際の画面の確認(エラーの画面など)には今の `image()` を使う。手順には使わない |
| D. スライドの欄(ADR 0127 の `list` のような `slides[i].terminal`) | デッキでは書く量が少し減る | `.ts` の図・文書の図で使えない。列・セル・`figure` の 3 か所に分岐が要る(ADR 0124 の却下と同じ) | 不採用 |
| E. **部品 `terminal`(この ADR)** | 図とデッキの両方。spec・PPTX・コピーまで 1 つの形 | 部品が 1 つ増える | 採用 |

文字列の記法(`$ acme --version` の行を Markdown のコードの塊として読む、置き換える所を `<<…>>` で書く)は、ADR 0003 と ADR 0127 の
理由(既存の文字列が変わる・エスケープが要る・型で検査できない)で採らない。

## オーナーに決めてほしいこと

1. **枠の見た目の既定を、明るい色(薄い灰色の地に黒い文字)にするか、暗い色(黒い地に白い文字)にするか。**
   推奨: 明るい色。灰色で刷っても、明るい部屋の投影でも読める。今の色の決まり(`ALLOWED_COLORS`)の中で描ける。本物の
   PowerShell に似せた暗い見た目は、要るなら後から `look: 'dark'` として足す(暗い地で薄い色の出力が読める色の組を、そのとき決める)。
2. **長いコマンドを折った行の終わりに、シェルの本物の続きの記号(PowerShell の `` ` ``、bash の `\`)を付けるか、見た目だけの印(↩)にするか。**
   推奨: 本物の記号。見たとおりに打っても、PowerPoint から複数行で貼っても、1 つのコマンドとして動く。↩ だと、見たとおりに
   打つと 2 つのコマンドになる。HTML のコピーボタンは、どちらでも折る前の 1 行を渡す。
3. **置き換える所の書き方を、断片の配列(`["… user.name \"", {"fill": "Taro Yamada"}, "\""]`)にするか、置き換える文字の一覧(`"fill": ["Taro Yamada"]`)にするか。**
   推奨: 断片の配列。同じ文字がコマンドに 2 回出ても、どちらかを曖昧にしない。ADR 0003(部分強調)と同じ書き方。一覧のほうが
   短く書けるが、どの出現に印を付けるかが分からない。
4. **HTML でコマンドを写す手段を、コピーボタンだけにするか、マウスで選べる透明な文字も重ねるか。**
   推奨: コピーボタンだけ。スライドの文字は輪郭(絵)なので、重ねた透明な文字と位置がずれ、選んだ所が変に見える。ボタンなら
   1 回で正確に写せる。クリップボードが使えないページ(`file://` など)では、選んだ状態の文字の欄を出す。
5. **コピーボタンを、投影する閲覧ページにも出すか。**
   推奨: 出す。ただし、ふだんは薄く、マウスが図の上にあるときと焦点があるときだけはっきり出す。受講者が同じページを手元で
   開いて写すことが多い。発表者ページの今のスライドにも出す。次のスライド・一覧・印刷には出さない。
6. **`deck-same-form`(同じ見せ方のスライドが 6 割を超えると出る知らせ)で、ターミナルだけのスライドを数えるか。**
   推奨: 数えない。手順のスライドを同じ形で並べるのは、次の手順を同じ所に探せるようにするためで、この規則が防ぎたい
   「別の話が同じに見える」とは違う。数えると、手順の多いデッキで毎回 accept の理由を書くことになる。
7. **1 つの枠に入れてよい行数の目安。**
   推奨: 折った後で 14 行を超えたら警告(`terminal-too-many-lines`)。スライドで 17px ほどの文字にすると、見出しとリードの下に
   入るのが 14 行ほど。止めはしない(文書の図ならもっと長くてもよい)。
8. **表記ゆれの検査(`term-variant`・`deck-term-variant`・用語集の `term-avoid`)から、コマンドと出力の文字を外すか。**
   推奨: 外す。コマンドの綴り(`acmecloud`)・パッケージの ID・ドメインは、製品名(`AcmeCloud`)と違っていて正しい。注釈
   (`comment`)・右の注(`note`)・枠の題は地の文なので、今のとおり見る。
9. **OK の印の色。**
   推奨: 色の tone の緑(`c2`。ADR 0109 で足した 6 色の 1 つで、色の検査と暗い見た目の対応がもうある)。「OK = 緑」は
   受講者に通じやすい。案 2 はテーマの強調の色(`accent`)で、図の色数が増えないが、青や茶のテーマでは「OK」に見えにくい。
   どちらでも印はチェックの形なので、色だけに頼らない。
10. **プロンプトを自由な文字に替えられるようにするか(`PS C:\work>`、`(.venv) $` など)。**
    推奨: 替えられるようにする(20 字まで)。研修では「この窓で打つ」をプロンプトで見せたいことがある。シェルの種類
    (`shell`)は、続きの記号と注釈の記号を決めるので、プロンプトを替えても残す。
11. **PowerPoint の等幅のフォント。**
    推奨: 今の `BIZ UDGothic` のまま(Windows 10 以降にある。日本語も等幅で、表の `mono` のセルと同じ)。設定の `font` を
    書いた利用者は、今と同じくそのフォントになる。

## 範囲外(別の Issue)

依頼にあった表とスライドの改善は、この ADR では扱わず、それぞれ Issue にする:
表記ゆれの検査が表のセルの URL・ドメイン・パッケージの ID を数える件、表のセルの中のインラインのコード、表の全幅の注の行、
スライドの強調の枠(`callouts`)でラベルと本文の間に区切りが無い件。
