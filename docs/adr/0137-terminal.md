# ADR 0137: コマンドの手順を、ターミナルの画面の形で描く(`terminal`)

- 状態: 実装済み(U1 = PR #704、U2 = PR #705、U3 = PR #706)。決定(オーナー承認 2026-12-23: 7 巡目で Major 0 になったら推奨どおりで決定、という決定による。「オーナーに決めてほしいこと」の 1〜13 はすべて推奨どおり)。Opus のレビューは 7 巡(`0137-opus-review-round1.md`〜`round7.md`)。7 巡目は 6 巡目の直しの確かめ(コードを動かして)と、全体の突き合わせ
- 日付: 2026-12-23
- 基点: `origin/main`(c1230974。ADR 0127 U1・U2 の実装の後)
- 関連: ADR 0003(部分強調。文字列の記法を採らなかった)、ADR 0031(純粋な core)、ADR 0055(PPTX のデッキ)、ADR 0056(serve と
  スライドの SVG の許可リスト・文字の輪郭化)、ADR 0060(デッキの図の `fit`)、ADR 0080(帯の定義と hook)、ADR 0085(デッキの図の
  文字の大きさ)、ADR 0095(資料の作法の検査。D2 `deck-same-form`・D9・D24 `text-placeholder`・D30 `deck-term-variant`)、
  ADR 0109(色の tone)、ADR 0114(表のセルのバッジ)、ADR 0124(デッキの動画。SVG の外の HTML の層)

## 背景

社内向けの研修のスライドを作っている利用者から、「コマンドラインの手順」を描く部品の依頼が来た。今は手順を表
(「すること | コマンド」「確かめること | コマンド | OK の目安」)で書いている。表では次のことができない。

- コマンドがコマンドに見えない。プロンプト(`PS>` や `$`)が無く、どの窓に打つのかが分からない。
- 受講者が自分の値に置き換える所(`acme config set user.name "Taro Yamada"` の名前の所)を示せない。
- 「こう出れば OK」を、出力の行そのものに印として付けられない。
- サイト(`site`)で見る受講者が、コマンドをコピーできない。スライドの SVG は文字を輪郭(path)にする(ADR 0056)ので、
  ページの上では文字を選べない。
- 表のスライドが続くと `deck-same-form`(ADR 0095 D2)が出る。
- コマンドの中の綴り(パッケージの ID・ドメイン・コマンド名)が、製品名の表記ゆれとして `term-variant` / `deck-term-variant` に
  数えられる(この ADR の範囲はターミナルの部品の中の文字。表のセルの側は Issue #693)。

この ADR の例は、すべて架空の CLI `acme`(架空のサービス AcmeCloud、架空のドメイン `acme.example.com`)で書く。

### 今の部品との差(調べた結果)

| 欲しいこと | 今できるか |
|---|---|
| 等幅の文字 | DSL の `table()` は列・セルに `mono` がある。JSON の spec の `table` には無い(`lib/spec-parts/table.ts` の `TABLE_CELL` は文字・数・バッジだけ。Issue #694)。箱の `bodyMono` は DSL だけ |
| プロンプト・窓の枠 | 無い |
| 置き換える所の印 | 無い(部分強調 ADR 0003 は太字と tone だけ) |
| 出力の OK の印 | 表の `mark: 'ok'`(○)はセルの頭に付くだけ |
| 行ごとの番号と右の注 | 無い |
| 単語の途中で切らない折り返し | `lib/wrap.ts` の `wrapAtoms` / `wrapStyledAtoms` は語の単位で折れる(`breakLong` の既定は長い語を字で切る)。引用符の中で折らない・続きの記号を付ける、は無い |
| HTML でのコピー | 無い。スライドの SVG は輪郭の文字。`<video>` を SVG の外に重ねた前例がある(ADR 0124 D4a の `#vids`) |
| 等幅のフォント | 同梱のフォントは無い。測るのは `FONT_STACKS.mono`(`lib/tokens.ts`: JetBrains Mono → SF Mono → Menlo → Consolas → Liberation Mono → Courier New)のうち、fontconfig で最初に見つかったもの。CI の Docker では Liberation Mono(`fonts-liberation`)。日本語は sans(Noto Sans JP)に借りる(`lib/font-metrics.ts` の `fallbackFonts`)。PPTX の等幅は `BIZ UDGothic`(`lib/pptx/slide-core.ts` の `DEFAULT_MONO_FONT`) |

## 決定(提案)

### D1: 書き方(DSL)

```ts
import {diagram, terminal, slot} from 'svg-diagram';

terminal({
  shell: 'powershell',              // 'powershell' | 'bash' | 'cmd'。プロンプト・続きの記号・注釈の記号・引用符の規則が決まる
  title: 'acme を入れる',            // 枠の題(省くと shell の名前: PowerShell / bash / コマンド プロンプト)
  lines: [
    {comment: '版を確かめる'},
    {cmd: 'acme --version', n: true, note: '入っているか'},
    {out: 'acme 2.1.0', ok: true},
    {cmd: ['acme config set user.name "', slot('Taro Yamada', '自分の名前'), '"'], n: true, note: '名前を設定'},
    {cmd: 'acme login --host acme.example.com --browser edge', n: true, note: 'ブラウザが開く'},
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

- `cmd` は文字列か、文字列と `slot(…)` の配列。`slot(text, hint?)` は「受講者が自分の値に置き換える所」(以下、置き換え所)。
  テーマの薄い色(`soft`)の地と強調の色(`accent`)の下線で描く(D4)。`hint` は読み上げ(`describe`)、PPTX の代替の文、コピーの後の知らせ(D6)
  に入る(図には描かない)。名前は `fill` にしない(`diagram({fill})`・`fit: 'fill'`・tone の `fill` と紛れる)。
  文字列の記法(`<<Taro Yamada>>` など)は使わない。DSL は ADR 0003(`lib/rich.ts`)と同じく型のある部品で書く。JSON の
  `{"slot": …}` は spec に新しく足す形(D9)。`slot()` が返すのも JSON と同じ `{slot, hint}` の形。帯も断片も、コマンド・出力・
  プロンプト・置き換え所の文字を `TEXT_KEYS`(`lib/term-rules.ts`。`text`・`label`・`body`・`items`・`rows` など)の名前の
  キーに入れない(入れると表記ゆれ・仮の文字の検査に読まれる。D8)。
- `n: true` は、上から順に ①②③… の番号(`n` のある `cmd` の行だけ数える)。`n: 3` で数を決めて書ける(途中から始める手順)。
  `true` と数を混ぜてよく、数を書いた行から続きを数える。番号は上から増えるだけ: 前の番号以下の数は誤り
  (`lines[5].n: 2 は前の ③ 以下: 番号は上から増やす`)。1〜20(`n: true` で数えて 21 になるときも、`n: 21` と同じ誤り)。
- `prompt`: `shell` の既定のプロンプト(`PS>`・`$`・`>`)を、図全体(`terminal({prompt})`)か行ごとに替える。20 字まで。
  例: `PS C:\work>`、`(.venv) $`。空の文字列はプロンプト無し。
- 使えない文字: `cmd`・`out`・`prompt`・`slot` の文字に、`[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]`(制御文字。改行 `\n` `\r` とタブ、
  双方向の制御文字、幅の無い文字、U+FEFF、タグの文字を含む)か、U+0020 以外の空白(`\p{Zs}`。ノーブレークスペースなど。
  見た目は空白でも、シェルは区切りとして読まない)があれば誤り
  (`lines[3].cmd: 見えない文字(U+202E)がある: 消す(描いた文字とコピーした文字が違ってしまう)`)。タブは空白に直さず
  誤りにする(幅が決まらない)。描いた文字とコピーされる文字を必ず同じにするため。
- 曲がった引用符(“ ” ‘ ’)は `cmd` で誤り(`“ は曲がった引用符: " に直す`)。PowerShell は引用符として読むが D3 の読み取りは
  読まず、bash・cmd はふつうの文字として読むので、どちらにしても打ち間違いの元になる。
- 絵文字: `cmd` と `prompt` では誤り(幅が 1 em で桁がずれ、打つ文字でもない)。`out` では、今の絵文字の描き方(`<tspan>` と
  絵文字のフォント)で描き、帯は自分の断片に字の無い検査(`missingGlyphs` と同じ判定)を当てる(配置の形が `text`・`lines` を
  持たないので、今の検査は自動では見ない。D7)。
- 上限: `cmd` は断片の合計で 300 字(DSL でも誤り。D9 と同じ)。
- 幅: 図の幅は、帯の幅いっぱい(既定)か `width`。デッキでの幅の決まり方は D7。

### D2: 形

```
┌─ acme を入れる ───────────────────────────────── PowerShell ─┐  ← 題の帯(border の色)。右に shell の名前
│      # 版を確かめる                            │               │  ← 注釈はコマンドと同じ桁(プロンプトの位置)から
│ ①   PS> acme --version                        │ 入っているか  │  ← 番号は左の溝、注は右の列
│ ✓       acme 2.1.0                            │               │  ← OK の印は左の溝。出力はコマンドの桁にそろう
│ ②   PS> acme config set user.name "Taro Yamada"│ 名前を設定   │  ← 置き換え所は薄い地と下線
│ ③   PS> acme login --host acme.example.com `  │ ブラウザが開く│  ← 長い行は続きの記号で折る(D3)
│             --browser edge                    │               │
│ ✓       Logged in as taro                     │               │
└───────────────────────────────────────────────────────────────┘
```

- 枠: 角の丸い矩形。中は `PALETTE.code`(`#f6f8fa`)、枠の線は `PALETTE.border`、題の帯は `border` の塗り。今の色の許可
  (`ALLOWED_COLORS`、`lint-svg.ts` の `off-token-color`)の中で描ける。暗い見た目は決めること 1。
- 桁: 左から「溝 | プロンプトの桁 | コマンドの桁 | 注の列」。プロンプトの桁の幅は、図の中でいちばん長いプロンプトに合わせ、
  コマンドはすべて同じ x から始まる。`out` はコマンドの桁から、`comment` はプロンプトの桁から始まる。
- 左の溝: 番号の板(`lib/badge.ts` の `badgeSvg`、丸)と OK の印が入る。番号も OK の印も無い図では溝を作らない。
- 右の列: `note` が 1 つでもあれば作る。幅はいちばん長い注に合わせ、図の幅の 35% までで折り返す。注は本文の文字(sans)。
  注は、その行の 1 行目の高さにそろえる。行の高さは「コマンド(か出力)の折った行の数」と「注の折った行の数」の多いほう
  (注が次の行の注に重ならない)。注と本文の間に細い縦の線。
- 測った位置に描く飾り(置き換え所の `soft` の地、注の列の縦の線、題の帯の下の線)は `<path>` で描く(`coordinate-grid` は
  `rect`・`circle`・`line` だけを数えるため)。枠と題の帯は 4px の格子に乗せた `<rect>`。
- コピーボタンの置き場所(D6)として、コマンドの桁の右端に、ボタン 1 つ分(24px)の空きをいつも取る(SVG・PPTX でも空く。
  ページだけで幅を変えると、絵とボタンの位置がずれるため)。
- 文字: 等幅(`font: 'mono'`)。大きさは `body`(14px)。行の高さは今の係数(`LINE_HEIGHT_EM`)。
- 空白: ターミナルの `<text>` には `xml:space="preserve"` を付ける(スライドの許可リストにあり、輪郭化も従う。`lib/svg-geom.ts`)。
  付けないと、出力の列をそろえる空白の並びや行の頭の字下げが 1 つに縮み、測った幅・コピーする文字・PPTX と違う絵になる。
  `build --html` の重ね(`lib/html-overlay.ts`)も、`xml:space="preserve"` の `<text>` では空白を縮めない(`.sd-t` は
  `white-space: pre` を持つ)。
- 番号の板は、行の高さ(19.6px)から位置が決まり 4px の格子に乗らないので、`class="terminal"` を付け、`lint-svg` の
  `coordinate-grid` の数から外す(`route-strip`・`geo-map` と同じ扱い)。`badgeSvg`(`lib/badge.ts`)に class を渡す引数を足し、
  除外の正規表現(`lint-svg.ts`)が `class` を最初の属性として読むので、最初に書く。OK の印は 1 本の `<path>` なので数えられず、
  除外は要らない。
- 合字(リガチャ)を使わない: 等幅のスタックの先頭の JetBrains Mono は `--`・`->`・`>=`・`!=`・`&&` などを 1 つの形にする。
  打つ文字と違う形になるので、**等幅の文字はすべて**(ターミナルに限らず、`bodyMono`・表の `mono` も)合字を切る。
  - SVG: 今の `<style>` の `.mono` の規則(`lib/emit-svg-core.ts`。`build --html` では等幅の文字は `.sd-m` になるので、
    `lib/html-document.ts` の `.sd-m` と `.sd-ov .mono` の両方)に
    `font-variant-ligatures: none` を足す。`font-variant-ligatures` は SVG の属性としては効かない(CSS の性質)ので、属性にはしない。
    `font-variant` の属性は輪郭化が再現できない扱い(`lib/svg-outline.ts` の `NOT_REPRODUCED`)でスライドが通らなくなるので使わない。
    スライドの SVG の許可リストは変えない(輪郭にしたスライドには `<text>` が残らない)。
  - 輪郭にするとき(`lib/svg-outline.ts` の `shapeIn`)と測るとき(`lib/font-metrics.ts` の `advance`)は、family が `mono` の run に
    `liga`・`calt`・`dlig` を切る feature を渡す(harfbuzzjs の `shape` の features の引数)。等幅のフォントでは幅は変わらない(合字も 1 字分ずつの幅を持つ)。
- 図の題(`diagram({title})`)とは別に、枠の題がある。枠の題は本文の文字(sans)で、色は `text`(`border` の地の上で
  `muted` は 3.92:1 と 4.5:1 に届かないため)。右の shell の名前も `text`。

### D3: 長いコマンドの折り返し

折ってよいのは「引用符の外の空白」だけ。語(空白で区切られた塊)の途中・引用符の中・置き換え所の中では折らない。
引用符は、断片(文字列と `slot`)をつないだ 1 本のコマンドの上で読む(D1 の例のように、引用符が `slot` をまたいでよい)。
`slot` は、どこにあっても 1 つの塊。

シェルごとの引用符の規則:

| shell | 引用符 | 引用符の中のエスケープ | 引用符の外のエスケープ | 続きの記号 |
|---|---|---|---|---|
| `powershell` | `"…"` と `'…'` | `"…"` の中: `` ` `` の次の 1 字、`""`。`'…'` の中: `''` | `` ` `` の次の 1 字 | `` ` `` |
| `bash` | `"…"` と `'…'` | `"…"` の中: `\` の次の 1 字。`'…'` の中: 無し | `\` の次の 1 字 | `\` |
| `cmd` | `"…"` だけ(`'` はふつうの文字) | `""` | `^` の次の 1 字 | `^` |

- 引用符の中の別の引用符はふつうの文字(`"it's done"` の `'` は引用符を開かない)。
- 閉じていない引用符は誤り: `lines[3].cmd: 引用符 " が閉じていない(12 字目): 閉じるか、引用符をエスケープする`。
  `cmd` の `don't` は、`'` がふつうの文字なので誤りにならない。
- 折った行の終わりに、シェルの続きの記号を付ける。記号は薄い色(`muted`)。記号の前に空白を 1 つ置き、**記号の後には何も置かない**
  (PowerShell の `` ` `` も bash の `\` も、行の最後の字でないと続きにならない)。続きの行は、コマンドの桁の始まりから字下げ 2 字
  (位置で決める。PPTX も D5 のとおり位置で決まる)。
- 行の幅: 図の中のコマンドの桁の幅(ボタンの空き 24px を除いた幅)を W、「空白 + 記号」の幅を s、字下げ 2 字の幅を i とする。1 行目は W − s、2 行目からは
  W − i − s まで詰める(最後の行も記号の分を空けたまま。計算が 1 通りで済み、損は 2 字分)。
- 折り方: `lib/terminal-wrap.ts` が、引用符の読み取りで決まった塊(語・引用符の中・置き換え所)を、上の幅まで前から詰める
  (自前の 15 行ほどのループ)。折る所は空白の並び 1 つで、並びの空白は全部消え、続きの行は次の空白でない字から始まる。`wrapStyledAtoms` は使わない(行ごとに幅を変えられず、禁則・語のつなぎ・最後の行の直しが入り、
  引用符の読み取りで決めた折れ目を動かすため)。
- コマンドの後ろの注釈は書けない: `shell` が `powershell` か `bash` で、引用符の外の語の頭に `#` があれば誤り
  (`lines[3].cmd: コマンドの中の注釈は comment の行か note に書く`)。注釈の中で折ると、注釈の中の続きの記号は続きにならず、
  残りが別のコマンドとして動くため。注釈には `comment` の行と `note` がある。cmd では `#` はふつうの文字。
- 引用符の読み取りが扱わない書き方(既知の限り): bash の `$'…'`、`$(…)` の中の入れ子の引用符、PowerShell の `--%` の後は、その所から後ろでは折らない
  (入りきらなければ 1 つの塊が入らない誤り)。
- cmd は、続きの行の最初の 1 字をそのまま読む(`^` の後の改行の次の字は、エスケープされた字になる)。だから cmd では、続きの行の
  頭に空白 1 つを行の文字として入れる(空白がエスケープされても区切りのまま。PPTX からコピーしたときも残る)。その分、cmd の続きの行は位置の字下げを 1 字にする(見た目は 3 シェルとも 2 字)。
- 1 つの塊が、続きの行の幅(W − i − s。2 つ目からの塊はどれもそこに来うる)より長いときは、レイアウトの誤り:
  `lines[3].cmd: 「--config-file=…」(52 字)が 1 行に入らない: width を広げるか、コマンドを短くする`。
  デッキの `fit: 'fill'` で幅を試すとき(ADR 0060)は、この誤りは「その幅では入らない」とだけ扱い、その幅の候補を捨てる
  (デッキの誤りにしない)。どの幅でも入らないときだけ誤りにする。
- `out` は空白で折り、空白が無ければどこで折ってもよい(打つ文字ではないので)。続きの記号は付けない。
- `comment` は本文と同じく折る(`wrapText`)。
- コピー(D6)と PPTX の代替の文には、折る前の 1 行を使う。

### D4: 置き換え所・OK の印

- 置き換え所: 文字は本文の色(`text`)、後ろにテーマの薄い色(`soft`)の地、下に `accent` の 1.5px の線。文字を `accent` の色に
  しないのは、amber のテーマの `accent` がターミナルの地の上で 4.40:1 と、14px の文字の 4.5:1 に届かないため(`text` は `soft` の
  上でどのテーマも届く)。線は `<path>`(`<line>` ではない。`lint-svg` の `coordinate-grid` は `<line>`
  の座標を数え、測った文字の幅から決まる下線の座標は 4px の格子に乗らないため)。灰色で刷っても線で分かる
  (`gray-tone-collision` に当たらない)。
- OK の印: 左の溝に、丸の中のチェック(1 本の線の path。同梱の icon と同じく、PowerPoint で自由形状にできる形)。色は色の tone の
  緑(`c2`、`#2d772f`。ADR 0109。`ALLOWED_COLORS` に入っていて、暗い見た目の対応もある。決めること 9)。読み上げには
  「期待する出力」と入れる。
- `ok: true` を `cmd` や `comment` に書くのは誤り(`ok は out の行にだけ書ける`)。

### D5: 出力ごとの見た目

| 出力 | 描き方 | 同じに見えるか |
|---|---|---|
| SVG(`build`) | `<text>` と `font-family` の等幅のスタック。合字なし(D2) | 文字の形は見る PC のフォント。幅は測ったフォント(CI では Liberation Mono、0.600 em)。Consolas(Windows)は細いのではみ出さない。Menlo は 0.602 em で、ほぼ同じ |
| スライドの SVG・`site`・`serve`・`site --png`・印刷 | 文字を輪郭にする(ADR 0056)。測ったフォントの形そのもの | 同じ |
| PPTX(`pptx`・`pptx-deck`) | 下の「PPTX の組み方」 | 形は BIZ UDGothic。英数字の幅は 0.5 em で、測った 0.6 em より細いので、行は右に余るだけで、はみ出さない |

PPTX の組み方:

- 枠・題の帯・溝の番号の板・OK の印・注の列の線は図形。
- プロンプトは、行ごとに別の文字の箱(プロンプトの桁の x)。**コマンドの文字の箱にプロンプトを入れない**(PowerPoint で選んで
  コピーしたとき `PS>` が入らないように)。
- 1 つの `cmd` は 1 つの文字の箱(コマンドの桁の x)で、折った行ごとに 1 段落。続きの記号は段落の最後の字で、後ろに空白を
  付けない(ターミナルの adapter は、左寄せの行の後ろに空白を足す `breakSpaces`(`lib/pptx/text.ts`)を使わない)。続きの行の字下げ 2 字は、段落の `marL`(測った
  2 字分の幅)で付ける。箱の `bodyPr` は `wrap="none"`(PowerPoint に折らせない)。`out` と `comment` も同じ。
- 置き換え所は、下線(`u="sng"`。線の色は `accent`)と、`soft` の地(run の `highlight`)の run。`lib/pptx/text.ts` の `runXml` に、下線(`u="sng"`)・下線の色
  (`a:uFill`)・地(`a:highlight`)を、DrawingML の順(`a:highlight` は塗りの後、`a:uFill` の前)で書く引数を足す。`a:highlight` を
  描かない古い PowerPoint では地が出ず下線だけになる(下線だけでも置き換え所と分かる)。
- 等幅の face: ターミナルは、設定の `font` があっても `DEFAULT_MONO_FONT`(BIZ UDGothic)を使う(決めること 11)。今の
  `fontsOf(font)` は `font` を等幅にも使うので、ターミナルの adapter だけ等幅の face を固定する。
- BIZ UDGothic は Windows 10(1809)以降にある。Mac の PowerPoint で無いときは代わりのフォントで描かれ、幅の広いフォントなら
  右にはみ出すことがある(`wrap="none"` なので折れはしない)。等幅のフォントは同梱しない(今の方針のまま)。
- 日本語(`"山田 太郎"` など)は、測るときも描くときも sans に借りる(今の `fallbackFonts` のまま)。

### D6: HTML でのコピー(`serve`・`site`)

スライドの SVG は輪郭の文字で、`<img>` として見せる(ADR 0056)。SVG の中に `<button>` や `<foreignObject>` は入れない
(許可リストを緩めない。ADR 0124 の却下した案と同じ理由)。動画(ADR 0124 D4a の `#vids`)と同じく、ページの HTML の層を重ねる。

コピーされる文字:

- 断片をつないだ 1 本のコマンド(折る前。プロンプト・続きの記号・番号は入らない)。末尾に改行を付けない(貼っただけで実行
  されないように)。
- 置き換え所は、見本の文字のまま入る。コピーした直後に、ボタンの横に「置き換える所があります: 自分の名前」(`hint`。無ければ
  「置き換える所があります: Taro Yamada」)を 4 秒出す(決めること 12)。

データの流れ:

- 帯の定義に hook `copyTargets(laidOut)` を足す(`lib/band-def.ts`)。返すのは `{text, slots, rect}[]`(`text` はコピーする文字、
  `slots` は置き換え所の `hint` か見本の一覧、`rect` はコマンドの 1 行目の右端のボタンの空き)。`terminal` だけが持つ
  (帯の種類の文字列で分岐しない。ADR 0080 D2b のラチェット)。
- `renderDeck`(`lib/present/render-deck.ts`)は、動画(`videoOnSlide`)と同じ計算で、スライドの 1280 × 720 に対する割合に直し、
  `RenderedSlide.copies` に入れる。
- 次の所で、`copies` をスライドの欄として運ぶ(今は欄を名前で選んで作り直すので、足さないと落ちる):
  `serve-diagram.ts` の `pageSlides`、`site-diagram.ts` と `lib/site.ts` の `slidesJson`、`lib/present/ui.ts` の `loadStatic`
  (動画と同じく型を直す: `text` は文字列で 300 字まで、`slots` は 60 字までの文字列 10 個まで、`x` `y` `w` `h` は 0〜1 の有限の数、1 枚 30 個まで。外れたものは捨てる)。
- `serve --publish`(Worker)には U3 では運ばない(決めること 13)。Worker は `SlideMeta` の欄が決まった列(`worker/src/
  presentation.ts`)で、足すには表の作り直しと Worker の側の入力の検査が要る。運ばないときは、公開したページにボタンが
  出ないだけで、送ることは止めない(動画と違い、無くても発表は成り立つ)。`serve --publish` は「コピーのボタンは公開のページには
  出ない」を 1 行出す。

ページ(`lib/present/ui.ts`):

- `#vids` の隣に層 `#copies` を置く。層には変形を掛けず、ボタンの `left`・`top` を、ズーム(`applyZoom`)のたびに、空きの
  位置とズームの倍率から計算し直す(ボタンの大きさはズームで変わらない)。各コマンドの 1 行目の右端の空き(D2)に、小さなボタン
  (`<button type="button" aria-label="コマンド ③ をコピー">`。番号が無ければ「コマンドをコピー」)を置く。
- 層は `createElement`・`textContent`・`setAttribute` だけで作る(`innerHTML` を使わない)。位置は `el.style` で付ける
  (CSSOM は `style-src 'self'` で許される)。コマンドの文字はボタンに入れず、押したときに配列から読む。
- 押すと `navigator.clipboard.writeText(text)`。できたら知らせを出す。知らせは、コピー用の別の live 領域(`#copylive`、
  `aria-live="polite"`)で読み上げる。今の `#live`(閲覧・発表者のどちらのページにもある)は、状態のメッセージのたびに書き換わる
  ので使わない。
- ボタンの大きさ: 空き(D2)は置き場所の目印で、ボタンの大きさは空きに合わせない。ボタンはいつも 24 × 24 CSS px 以上、
  `@media (pointer: coarse)`(タッチ)では 44 × 44 CSS px 以上で、空きの中心に置く(枠にかかってよい)。スマートフォンでは
  スライドが 0.3 倍ほどで描かれ、空きは 11px ほどになるため。ズームでは位置だけが動く(上)。
- ボタンの名前は短く(「コマンド ③ をコピー」)、`aria-describedby` で、見えない要素(`textContent` がコマンド)を指す。
  ふだんの薄い表示でも、ボタンの輪郭は背景と 3:1 以上の差を保つ(WCAG 1.4.11)。
- `loadStatic` は、`text` が D1 の使えない文字を含むものも捨てる(古い・手で直した `slides.json` への備え)。
- `navigator.clipboard` が無い(安全でない `http://`。例: 別の PC から `http://<LAN の IP>` で開いた)か失敗したら、コマンドを
  選んだ状態の `<textarea readonly>` をボタンの横に出し、`document.execCommand('copy')` を試す。それも駄目なら、そのまま
  Ctrl+C で写せる。Esc か外のクリックで閉じる。
- ボタンはふだん薄く、マウスが図の上にあるとき・焦点があるときにはっきり出す。タッチの端末では常にはっきり出す(決めること 5)。
- 操作の取り合い(動画と同じ守り): ボタンの上で始まったタッチはスワイプにもダブルタップにも数えない。ボタンの上のダブルクリック
  はズームしない。ズーム中もボタンの上の `mousedown` はパンにしない。コピーのボタン(`.closest('.copy')`)に焦点があるときの Enter・Space はコピー
  (めくらない)。ほかのボタンとキーは今のまま。代わりの `<textarea>` には、自分で Esc の listener を付ける(今のキーの処理は
  `TEXTAREA` を飛ばすため)。
- 1 枚のスライドのコピーの数が 30 を超えたら、`renderDeck` が警告する(警告はスライドの `said` に入れ、キャッシュから描いたときも出す。`loadStatic` は 30 で切るので、黙って消えないように)。
- 層は、スライドの URL と `copies` が変わったときだけ作り直す。次のスライド・一覧・印刷ページには出さない。
- 文字を選べる透明な文字を重ねる案は採らない(決めること 4)。
- CSP は変えない(クリップボードの書き込みは CSP の対象外。Chromium の Permissions-Policy の `clipboard-write` は既定で同じ
  origin を許し、今はどこも Permissions-Policy を送っていない)。

ほかの出力:

- PPTX は文字が本物の文字なので、PowerPoint の中で選んでコピーできる。プロンプトは別の箱(D5)なので入らない。折った行は
  続きの記号つきの複数行になるが、PowerShell・bash・cmd はそのまま貼れば 1 つのコマンドとして読む(決めること 2)。
- `build` の SVG は `<text>` なので、ブラウザで SVG を直接開けば選べる。

### D7: 検査と知らせ

| 規則 | 重さ | いつ | 文(例) |
|---|---|---|---|
| (誤り) | error | D1・D3 の形の誤り(種類が 0 か 2 つ以上、`ok` が `out` 以外、閉じていない引用符、使えない文字、番号が増えない、どの幅でも 1 つの塊が入らない) | 場所つき。「何が悪いか: どう直すか」 |
| `terminal-wrapped` | info | コマンドが続きの記号で折れた | 「③ のコマンドが 2 行に折れた。width を広げるか、短いオプションにする(折れたままでよければこのまま)」 |
| `terminal-long-command` | warn | コマンドが 3 行以上に折れた | 「③ のコマンドが 3 行に折れた。受講者が打ち間違えやすい。スクリプトにするか、手順を分ける」 |
| `terminal-too-many-lines` | warn | 枠の中の行(折った後)が 14 行を超えた(決めること 7) | 「ターミナルの行が 17 行ある。14 行までにする(手順を 2 つの図かスライドに分ける)」 |
| `terminal-slot-like` | info | `cmd` の文字列に置き換え所に見える文字(`<…>`、`YOUR_`、`xxx`、`○○`)があり、`slot` になっていない | 「`<your-name>` は置き換える所に見える。slot(…) で印を付ける」 |
| `terminal-slot-space` | info | 引用符の外の置き換え所の見本に空白がある(`--user ` + `slot('Taro Yamada')`) | 「置き換える所の見本に空白がある。引用符で囲む(空白を入れて写すと 2 つの引数になる)」 |
| `terminal-note-long` | info | `note` が 20 字を超えた | 「注は 20 字までの一言にする。説明はスライドの lead かノートへ」 |

ターミナルの中の文字に、今の汎用の文字の検査を当てない:

- 配置した帯は、文字を `{text, lines}` の組や `wrappedRuns` として持たない(行ごとに `{kind, chunks, y}` の形で持つ)。だから
  `text-mid-word-break`(`lib/text-rules.ts` の `midWordBreaksIn`)・`text-narrow-wrap`・文字の量の上限(`lib/budget.ts`)は、
  ターミナルの中を見ない。`out` を空白の無い所で折るのは D3 で許した振る舞いで、行の多さは `terminal-too-many-lines` が見る。
- テスト: 空白の無い長い `out` で、この 3 つが出ない。

文字の大きさ:

- 文字の大きさの検査(ADR 0085・ADR 0056 D2 の 9pt)は今のまま当たる。
- デッキでの幅: ターミナルは帯の幅いっぱいに描く(ほかの帯と同じ。自分だけの幅は持たない)。デッキの既定の `fit: 'fill'` では、
  幅の試し(ADR 0060)が狭い幅で描いて大きく広げる候補を探し、上限は 1.5 倍(`fit: 'width'` では試さず、上限 1.25 倍)。
- `fit: 'fill'` の幅の試しでは、幅 940 で折れないコマンドが折れる幅は選ばない。`terminal-wrapped` は info で、今の幅の
  試しが比べる flags(`deck-render-figure.ts` の `ruleIds([...verdict.warnings, ...verdict.problems])`。warn と誤りだけ)に入らない。
  そこで、折れたコマンドごとの flag の id を finding に持たせ、flags を作る所でそれを足す:
  - id は `terminal-wrapped@<帯の番号>:<行の番号>`(角括弧を含まない。`ruleIds` は最初の `[a-z0-9-]` の角括弧の中を読むので、
    角括弧を含む id は潰れる。角括弧の無い文字列はそのまま返る: 6 巡目・7 巡目のレビューで `ruleIds` を動かして確かめた)。帯の番号は、
    配置した図(`LaidOutDiagram`)の `laidOut` のうち、ターミナルだけを前から数えた順(0 から)。`group` の中や、`row` の中の
    `group` の中の帯も、配置では `laidOut` に平らに並ぶ(`lib/layout-group-row.ts` が `ctx.laidOut` に積む)ので、これで全部を数える。
    行の番号は `lines` の番号。帯の並びは幅で変わらないので、どの幅でも同じになる。
  - `terminal-wrapped` は、帯の定義の `verify.diagramFindings`(図 1 つにつき 1 回呼ばれ、配置した図全体を受け取る。`lib/core.ts` は
    同じ関数を 1 回にまとめる)で出す。`layoutFindings(laid, ctx)` と `findings(data, ctx)` は帯 1 つだけを受け取り、図の中の何番目かを
    知らないため。ほかの D7 の規則は `layoutFindings` でもよい。
  - `FindingData`(`lib/types/verdicts.ts`)に `flag?: string`(幅の試しが比べる id)を足す。`terminal-wrapped` の finding は
    `data: {band: <帯の名前か 'terminal'>, measured: <折った行の数>, threshold: 1, flag: <上の id>}` を持つ(`band` は今のとおり
    帯の名前で、番号は入れない)。
  - 図の道: `lib/deck-layout.ts` に `fillFlags(verdict)` を 1 つ置く。中身は `ruleIds([...warnings, ...problems])` の**後ろに**、
    `verdict.findings` の `data.flag` を足したもの(`ruleIds` には通さない)。`lib/deck-render-figure.ts` の 5 か所(`sized` :18、
    幅の試し :79、`fillWidthNote` の :142・:146、列の図 :167)を、これに替える。
  - Worker の PPTX デッキの道: `planFindings`(`lib/spec-edge-core.ts`)は `fillFlags` に替えない。今の戻り値(`[rule] message` の
    文字列)の後ろに、`findings` の `data.flag` を、角括弧の無い文字列のまま足す(info の `cause-line-scale-dropped` を足している
    前例と同じ所)。`FigurePlan.findings` を読むのは `pptx-deck-edge-core.ts` の `ruleIds(p.findings)` の 5 か所(:77・:88・:90・:103・
    :143)だけで、`ruleIds` は角括弧の無い文字列をそのまま返すので、`pptx-deck-edge-core.ts` は変えない(この道には verdict が
    届かないので、そこで id を作ることはできない)。`FigurePlan.findings` は `svg-diagram/pptx/edge` の公開の型で、説明は
    「`[rule-id] …`(デッキの `fill` が比べるもの)」なので、説明に「角括弧の無い flag の id も入る」を足す。
  - flags は文字列が含まれるかで比べるので、940 で ① が折れていても、狭い幅で ③ も折れれば新しい flag になり、その幅は選ばれない。
    flag は finding の `data` から読むので、規則の名前でも帯の種類でも分岐しない。ほかの図の flags は変わらない(`flag` を持つ
    finding が無い)。文字を大きくする代わりにコマンドを折ることはしない。
- 目安(skill の説明に書く): 幅 940 で 14px の等幅(Liberation Mono で 1 字 8.4px)なら、1 行に入るのは注の列が無いときおよそ
  95 字、注の列があるときおよそ 65 字。スライドで 1.25〜1.5 倍に広がると、17.5〜21px になる。

### D8: ほかの検査とのかかわり

- **`term-variant` / `term-avoid`(図。`lib/term-rules.ts`)**: `cmd`・`out`・`prompt`・`shell` の文字は読まない。
  `comment`・`note`・`title` は読む(地の文)。帯は、コマンド・出力・プロンプトを `TEXT_KEYS` に無いキー(`chunks` など)で持ち、
  `note`・`title` は今のキーで持つ。`comment` は `TEXT_KEYS` に `'comment'` を足して読む(今 `comment` のキーを持つ帯は無いので、
  ほかの図は変わらない)。置き換え所の文字もコマンドの一部なので読まない。
- **`deck-term-variant`・`text-two-sentences`(デッキ。`lib/deck-rules.ts` の `specTexts`)**: `specTexts` は `NOT_TEXT` 以外の
  全部のキーを読む。`shell: "powershell"` を読むと、別のスライドの「PowerShell」と `deck-term-variant` になる(レビューで確かめた)。
  `deck-rules.ts` に、部品の種類ごとの「読まないキー」の表を、`ITEM_LISTS`・`CHARTS` と同じく文字列の鍵の表で置く:
  `const PART_NOT_TEXT = {terminal: new Set(['cmd', 'out', 'prompt', 'shell'])}`。`walk` は、その種類の部品の**中のどの深さでも**
  そのキーを飛ばす(`parts[0].lines[3].cmd` も。集合を再帰の引数で下へ渡す)。`cmd` の中の `slot` と `hint` も、`cmd` ごと
  飛ぶので読まない(`hint` は受講者が入れる値の説明で、デッキの言葉ではない)。`comment`・`note`・`title` は読む。部品の定義(`PartDef`)は見ない(`deck-rules.ts` から部品の登録を読むと、部品だけの入口の束が大きくなるため)。
- **`text-placeholder`(ADR 0095 D24。実装済み)**: `cmd` を読まないので、置き換え所の見本(`Taro Yamada`)は仮の文字として
  言われない。`note`・`title`・`comment` は読むので、注釈に書いた `○○` は言われる(正しい振る舞い)。
- **`deck-same-form`(ADR 0095 D2)**: 表で書いた手順のスライドが続いて出ていたもの(依頼の 3 つ目)は、手順を `terminal` に
  替えれば表の形の数が減る。ただし、手順のスライドが全部 `terminal` になれば、今度は `terminal` が 6 割を超えうる。
  そこで「ターミナルのスライド」を、見せ方を数える本文のスライドから外す(分子からも分母からも。決めること 6)。
  ターミナルのスライド = 置き場所(`figure`・列・セル)のどれもが、部品 `terminal` 1 つだけの図であるスライド。
  `terminal | terminal` の 2 列はターミナルのスライド。1 つの図にターミナルを 2 つ入れたもの(`terminal+terminal`)は、
  1 つの図に 1 つの枠を描く使い方ではないので、今のとおり数える。`terminal` と表の 2 列、`terminal` と文だけの列(見せ方 `text`)は、
  今のとおり数える。一覧の列・セル(ADR 0127 の `list`)は図を持たないので、今の `deckFindings` では文の列と同じ `text` と数える
  (6 巡目のレビューで、`terminal | list` の 6 枚のデッキに `deck-same-form` が「terminal | text」として出ることを確かめた)。
  この ADR でも `terminal | list` は文の列と同じく数える(ターミナルのスライドにしない)。手順の横に「確かめること」の一覧を置く
  スライドが 6 割を超えて続けば出るので、比べるための繰り返しなら accept で理由を書く(決めること 6)。
  外す・数える判定は、`ITEM_LISTS`・`CHARTS` と同じく、部品の種類の名前の文字列の表(図の `kinds` が `['terminal']` だけか)で
  書く。`specTexts` の `PART_NOT_TEXT` も表を引く形にし、`.type === 'terminal'` は書かない(`deck-rules.ts` は
  `test/band-type-literals.test.ts` のラチェットで上限 1 を `comic` が使っている。ADR 0080 D2b)。
  `SAME_FORM_MIN`(6 枚)と 6 割は、外した後の枚数で見る。外すことで、今は出ない所で出ることがある(表 6 枚 + ターミナル 5 枚は
  今 6/11 = 55% で出ないが、外すと 6/6 で出る)。表 6 枚が同じ見せ方なのは事実なので、これは正しい知らせとする。
  表 5 枚 + ターミナル 5 枚は、外すと 5 枚で `SAME_FORM_MIN` に届かず、出ない(今も出ない)。
- **`gray-tone-collision`**: 置き換え所は下線があるので当たらない。OK の印は形(チェック)で分かる。

### D9: JSON の spec(deck.json・MCP)

```json
{"version": 1, "title": "acme を入れる",
 "parts": [{"type": "terminal", "shell": "powershell", "title": "acme を入れる",
   "lines": [
     {"comment": "版を確かめる"},
     {"cmd": "acme --version", "n": true, "note": "入っているか"},
     {"out": "acme 2.1.0", "ok": true},
     {"cmd": ["acme config set user.name \"", {"slot": "Taro Yamada", "hint": "自分の名前"}, "\""], "n": true, "note": "名前を設定"}
   ]}]}
```

- 上限: `lines` 30、`cmd` 300 字(断片の合計)、`out` 200 字、`comment` 80 字、`note` 40 字、`title` 40 字、`prompt` 20 字、
  `slot` 60 字、`hint` 30 字。`n` は 1〜20 か `true`。
- `{"slot": …}` は spec に新しく足す形(今の spec に、文の断片の配列は無い)。
- `lib/spec-parts/terminal.ts` と、部品だけを読む入口(`lib/spec-parts/selective/terminal.ts`、キー `'terminal'`)。`pnpm schema`。
- デッキでは、今の図と同じく `figure`・列・セルに置く。
- edge の道でも等幅で測って描く(ADR 0139。MCP は ADR 0139 D5 の後。core の `harfbuzzTextEngine` が Liberation Mono で測り、日本語は Noto Sans JP に借りる)。

### D10: 足す所

| 所 | 中身 | 段 |
|---|---|---|
| `lib/bands/terminal.ts`(新)、`lib/dsl/terminal.ts`(新)、`lib/dsl.ts` の export、`lib/types/index.ts`(帯の型の和)、`lib/full-definitions.ts` | 帯の定義(配置・SVG・`describe`・`copyTargets`・規則)、`terminal()`・`slot()` | U1 |
| `lib/terminal-wrap.ts`(新、純粋) | D3 の引用符の読み取りと、自前の折り返しのループ | U1 |
| `lib/band-def.ts` | `copyTargets?` の hook | U1 |
| `lib/font-metrics.ts`・`lib/svg-outline.ts`・`lib/emit-svg-core.ts`・`lib/html-document.ts` | 等幅の合字を切る(D2) | U1 |
| `lint-svg.ts`・`lib/badge.ts`(`badgeSvg` の class) | `coordinate-grid` の除外に `terminal` の class(D2) | U1 |
| `lib/html-overlay.ts` | `xml:space="preserve"` の `<text>` の空白を縮めない(D2) | U1 |
| テストのファイル名 | `test/terminal-band*.test.ts`・`test/terminal-wrap.test.ts`(今の `lib/terminal.ts`・`test/terminal.test.ts` は `show` の端末の問い合わせで別物。上書きしない) | U1 |
| `lib/pptx/bands.ts` の表と adapter(新)、`lib/pptx/text.ts`(`runXml` の下線・下線の色・地)、`lib/pptx/slide-core.ts`(`DEFAULT_MONO_FONT` を export) | D5 の PPTX | U1 |
| `lib/rule-ids.ts`・`lib/rules.ts`(規則の説明と範囲)・`lib/term-rules.ts`(`TEXT_KEYS` の `comment`) | D7・D8 | U1 |
| `test/fixtures/rule-locations.ts`・`dsl-exports.json`・`public-exports.json` | 新しい規則と export | U1 |
| `lib/spec-parts/terminal.ts`(新)、`lib/spec-parts/rN.ts`(登録)、`lib/spec-parts/selective/terminal.ts`(新)、`lib/spec-cli-parts.ts`、`lib/schema-files.ts`、`package.json`(部品だけの入口の export)、`scripts/check-package-bundles.ts`、`docs/tree-shaking-checklist.md` | D9 | U2 |
| `lib/deck-rules.ts`(`PART_NOT_TEXT`、`deck-same-form` の扱い) | D8 | U2 |
| `lib/types/verdicts.ts`(`FindingData.flag`)・`lib/deck-layout.ts`(`fillFlags`)・`lib/deck-render-figure.ts`(flags の 5 か所)・`lib/spec-edge-core.ts`(`planFindings` に `data.flag` を足す)・`lib/pptx-edge-core.ts`(`FigurePlan.findings` の説明)。`lib/pptx-deck-edge-core.ts` は変えない | D7 の幅の試し | U2 |
| `lib/verify-core.ts` | `day` で書く図(medium が slide)でも、`terminal-` の規則を通す一覧に足す | U1 |
| `lib/present/render-deck.ts`・`lib/present/ui.ts`(層・`loadStatic`・`#copylive`)・`serve-diagram.ts`・`site-diagram.ts`・`lib/site.ts`・`lib/present/publish.ts`(運ばない知らせ) | D6 | U3 |
| `README.md`・`skills/svg-diagram/references/`・`examples/terminal.ts`・`examples/terminal-deck.json` | 使い方と例(例は架空の `acme`) | U1〜U3 |

## 段階(各段で出荷できる)

- **U1**: DSL の `terminal()`・`slot()`、配置、SVG、PPTX、D7 の規則、図の側の `term-variant` の除外、合字の切り。例
  `examples/terminal.ts`(SVG と PPTX の golden を足す)。合字の切りで、等幅の文字を使う既存の図の golden は `<style>` の
  文字が変わる(絵は Docker の Liberation Mono では変わらない)。どの図が変わるかは実装の PR に一覧で書く。
- **U2**: spec の部品、スキーマ、部品だけの入口、`specTexts` の除外、`deck-same-form` の扱い、デッキの例。U1 が要る。
- **U3**: HTML のコピーの層(D6)。U2 が要る(デッキで描けないと試せない)。

## テストの計画

- 引用符と折り返し(`lib/terminal-wrap.ts`): 空白でだけ折る・引用符の中で折らない(`"a b"` が 1 塊)・`slot` の中で折らない・
  引用符が `slot` をまたぐ(D1 の例)・`"it's"`・bash の `\"`・PowerShell の `` `" `` と `""` と `''`・cmd の `don't`(誤りに
  ならない)と `""`・閉じていない引用符が誤り・続きの記号の幅を取る(付けてちょうど入る / 1 字はみ出す の境目)・1 塊が長すぎる
  と誤り・cmd の続きの行の頭に空白がある・`out` は空白が無くても折れる・シェルごとの記号。
- 使えない文字: 改行・タブ・C0・C1・双方向の制御文字・幅の無い文字・タグの文字・ノーブレークスペースが、それぞれ場所つきの
  誤りになる。曲がった引用符が `cmd` で誤り。絵文字が `cmd`・`prompt` で誤り、`out` では字の無い検査に当たる。DSL でも 300 字を
  超える `cmd` が誤り。
- 表記ゆれ: `slot('AcmeCloud')` と `note` の `acmecloud` がある図で、`term-variant` が出ない。
- 折り返しの幅: 1 行目 W − s、2 行目から W − i − s の境目(ちょうど入る / 1 字はみ出す)。記号の後ろに何も無い。折った所の
  空白の並びが消える。bash・PowerShell のコマンドの後ろの `#` 注釈が誤り、cmd の `#` は誤りでない。`$(`・`$'`・`--%` の後で折れない。
- 空白: 列をそろえた `out` と頭の字下げのある `out` が、SVG・輪郭にした SVG・`build --html` で x の位置を保つ。
- 幅の試し: 563 で折れて 940 で折れないターミナルは、`fit: 'fill'` で 563 に描かれない(スライド全体の図・列の図・Worker の
  PPTX デッキの 3 つで)。940 で ① が折れていても、563 で ③ も折れるなら 563 は選ばれない(これも 3 つの道で)。`planFindings` の
  戻り値に `terminal-wrapped@0:3` がそのまま入り、`ruleIds` を通しても残る。ほかの図の flags は変わらない。`group` の中の 2 つ目の
  ターミナルの折れが `terminal-wrapped@1:<行>` になり、幅を変えても番号が変わらない。
- 色: `theme: 'amber'` で置き換え所の文字が 4.5:1 以上。`.sd-m` に `font-variant-ligatures: none`。ボタンの位置がズームで
  計算し直され、大きさが変わらない。
- 番号: `n: true` だけを数え、`n: 3` から続く。減る番号は誤り。
- 配置: 溝と注の列は、要るときだけできる。注は行の 1 行目にそろい、2 行の注で行が高くなる。コマンドはプロンプトの長さが違っても
  同じ x から始まる。ボタンの空きがある。
- SVG: 置き換え所の下線と `soft` の地、注の列の線が `<path>`、OK の印が 1 本の path、色が `ALLOWED_COLORS` の中、`.mono` の規則に
  `font-variant-ligatures: none` がある、`lint-svg --strict` を通る(置き換え所 3 つの 4 行の図と、番号 10 行 + OK 6 行の図で
  `coordinate-grid` も)。
- 輪郭: 合字を持つ等幅のフォントで `--` が 2 つのグリフになる(テスト用に置けるフォントが無ければ、shape に渡す feature の
  一覧を確かめる)。
- PPTX: どの段落もプロンプトで始まらない、折ったコマンドの最後でない段落はどれも続きの記号で終わる(後ろに空白が無い)、行が段落で `wrap="none"`、続きの行の `marL`、置き換え所の run が `u="sng"`、等幅の
  face が設定の `font` にかかわらず `DEFAULT_MONO_FONT`。`pnpm validate:pptx`。
- 規則: D7 の各規則の当たる・当たらない。空白の無い長い `out` で `text-mid-word-break`・`text-narrow-wrap`・文字の量の上限が
  出ない。`term-variant` が `cmd` の綴り(`AcmeCloud` と `acmecloud`)を数えない。`comment` の綴りは数える。
- デッキ: `specTexts` が `cmd`・`out`・`prompt`・`shell` を返さない。`shell: "powershell"` と別のスライドの「PowerShell」で
  `deck-term-variant` が出ない。`specTexts` が `parts[0].lines[1].cmd`・`…lines[2].out`・`…lines[3].prompt`・`…cmd[1].slot` を
  返さず、`…lines[0].comment`・`…lines[1].note` を返す。ターミナルのスライドが 6 枚あっても `deck-same-form` が出ない。
  表 6 枚 + ターミナル 5 枚で出る。表 5 枚 + ターミナル 5 枚で出ない。ターミナルと文だけの列のスライドは数える。
  `terminal | list`(ADR 0127 の一覧の列)が 6 枚で、「terminal | text」として出る。
- コピー: `renderDeck` の `copies` の割合が、スライド全体・列・`fill` のスライドで、ボタンの空きの矩形と一致する。`pageSlides`・
  `slidesJson`・`loadStatic` が `copies` を運ぶ(`loadStatic` は型の外れたものを捨てる)。ページのスクリプトの振る舞い(層の作り
  直しの条件、`innerHTML` を使わない、Enter・Space がめくらない、ボタンの上のタッチ・ダブルクリック・`mousedown` の扱い、
  `navigator.clipboard` が無いときの `<textarea>` と `execCommand` と Esc、置き換え所の知らせ、ボタンの最小の大きさ
  (24px と `pointer: coarse` の 44px)、`aria-describedby`、`#copylive`)を文字列で確かめる。1 枚に 31 個のコピーで警告。
  手で: 手元の `serve`(localhost)と、置いた `site`(https)で、コピーして PowerShell に貼れること。
- 変異: 引用符の判定を外すと、引用符の中で折れるテストが落ちる。`PART_NOT_TEXT` から `shell` を外すと `deck-term-variant` の
  テストが落ちる。PPTX でプロンプトをコマンドの箱に入れると、プロンプトのテストが落ちる。

## 検討した案

| 案 | 良い所 | 悪い所 | 判定 |
|---|---|---|---|
| A. 今の表(「すること \| コマンド」) | 今すぐ使える。PPTX で表として直せる | プロンプト・置き換え所・OK の印が無い。spec では等幅にもできない。HTML でコピーできない。`deck-same-form` に当たる。コマンドが表記ゆれに数えられる | 表のセルの改善(等幅・インラインのコード・全幅の注の行)は Issue #693〜#695 で進める。手順そのものには使わない |
| B. 箱(`box`)に `bodyMono` で書く(コードの塊) | 部品を足さない | 行の種類・番号・注・OK の印・置き換え所が無い。折り返しで語を切る。spec に無い | 不採用 |
| C. 本物のターミナルの画面写真(`image()`) | 本物そっくり | 文字を直せない(版が上がるたびに撮り直し)。スライドで文字が小さい。コピーできない。ユーザー名・パス・トークンが写りやすい(ADR 0129 の塗りつぶしが要る)。灰色の印刷で読みにくい | 実際の画面の確認(エラーの画面など)には今の `image()` を使う。手順には使わない |
| D. 段の欄(ADR 0127 の `list` と同じく、列・セルの `figure`・`text`・`list` と並ぶ `terminal`) | デッキでは書く量が少し減る。図の部品にしなくてよい | `.ts` の図・文書の図で使えない。MCP の `render_deck` は図だけを描き、一覧は描かない(spec の `list` の説明)ので、段の欄では MCP で見られない。幅の試し(D7)・PPTX の adapter(D5)・コピーの矩形(D6)を、図の道とは別にデッキの配置で作り直すことになる(ADR 0127 が一覧に `deck-lists.ts` と配置の測りを足したのと同じ量) | 不採用 |
| E. **部品 `terminal`(この ADR)** | 図とデッキの両方。spec・PPTX・コピーまで 1 つの形 | 部品が 1 つ増える | 採用 |

文字列の記法(`$ acme --version` の行を Markdown のコードの塊として読む、置き換え所を `<<…>>` で書く)は、ADR 0003 と ADR 0127 の
理由(既存の文字列が変わる・エスケープが要る・型で検査できない)で採らない。

## オーナーに決めてほしいこと(2026-12-23 決定: すべて推奨どおり)

1. **枠の見た目の既定を、明るい色(薄い灰色の地に黒い文字)にするか、暗い色(黒い地に白い文字)にするか。**
   推奨: 明るい色。灰色で刷っても、明るい部屋の投影でも読める。今の色の決まり(`ALLOWED_COLORS`)の中で描ける。本物の
   PowerShell に似せた暗い見た目は、要るなら後から `look: 'dark'` として足す(暗い地で薄い色の出力が読める色の組を、そのとき決める)。
2. **長いコマンドを折った行の終わりに、シェルの本物の続きの記号(PowerShell の `` ` ``、bash の `\`、cmd の `^`)を付けるか、見た目だけの印(↩)にするか。**
   推奨: 本物の記号。見たとおりに打っても、PowerPoint から複数行で貼っても、1 つのコマンドとして動く(PowerPoint ではプロンプトを
   別の箱にするので、コピーに入らない)。↩ だと、見たとおりに打つと 2 つのコマンドになる。HTML のコピーボタンは、どちらでも
   折る前の 1 行を渡す。
3. **置き換え所の書き方を、断片の配列(`["… user.name \"", {"slot": "Taro Yamada"}, "\""]`)にするか、置き換える文字の一覧(`"slots": ["Taro Yamada"]`)にするか。**
   推奨: 断片の配列。同じ文字がコマンドに 2 回出ても、どちらかを曖昧にしない。DSL は ADR 0003(部分強調)と同じ書き方。JSON では
   新しい形だが、一覧だとどの出現に印を付けるかが分からない。名前は `slot`(`fill` は `diagram({fill})` などと紛れる)。
4. **HTML でコマンドを写す手段を、コピーボタンだけにするか、マウスで選べる透明な文字も重ねるか。**
   推奨: コピーボタンだけ。スライドの文字は輪郭(絵)なので、重ねた透明な文字と位置がずれ、選んだ所が変に見える。ボタンなら
   1 回で正確に写せる。クリップボードが使えないページでは、選んだ状態の文字の欄を出す。
5. **コピーボタンを、投影する閲覧ページにも出すか。**
   推奨: 出す。ただし、ふだんは薄く、マウスが図の上にあるときと焦点があるときだけはっきり出す。受講者が同じページを手元で
   開いて写すことが多い。発表者ページの今のスライドにも出す。次のスライド・一覧・印刷には出さない。
6. **`deck-same-form`(同じ見せ方のスライドが 6 割を超えると出る知らせ)で、ターミナルのスライドを数えるか。**
   推奨: 数えない(分子からも分母からも外す)。手順のスライドを同じ形で並べるのは、次の手順を同じ所に探せるようにするためで、
   この規則が防ぎたい「別の話が同じに見える」とは違う。数えると、手順の多いデッキで毎回 accept の理由を書くことになる。
   外すと、ターミナル以外のスライドだけで割合を見る。例えば表 6 枚 + ターミナル 5 枚のデッキは、今は出ないが、外すと
   「表 6 枚が同じ見せ方」と出る(それは正しい知らせ)。ターミナル以外が 6 枚に届かなければ出ない。
   ターミナルの横に一覧(ADR 0127 の `list`)か文の列を置いたスライドは、ターミナルのスライドにせず、今のとおり数える
   (一覧の列は見せ方 `text`)。そうしたスライドが 6 割を超えて続けば出る。案 2 として、`terminal | text`(一覧を含む)も
   外す案がある。推奨は変えない: 文の列の中身はスライドごとに違う話で、同じ形が続くことを知らせる意味があるため。
7. **1 つの枠に入れてよい行数の目安。**
   推奨: 折った後で 14 行を超えたら警告(`terminal-too-many-lines`)。スライドでは文字が 17.5〜21px に広がり、見出しとリードの
   下に、21px でも 14 行ほどは入る。止めはしない(文書の図ならもっと長くてもよい)。
8. **表記ゆれの検査(`term-variant`・`deck-term-variant`・用語集の `term-avoid`)から、コマンド・出力・プロンプト・シェルの名前の文字を外すか。**
   推奨: 外す。コマンドの綴り(`acmecloud`)・パッケージの ID・ドメインは、製品名(`AcmeCloud`)と違っていて正しい。`shell` の
   値 `powershell` を読むと、スライドの「PowerShell」と揺れと言われてしまう。注釈(`comment`)・右の注(`note`)・枠の題は地の文
   なので見る。
9. **OK の印の色。**
   推奨: 色の tone の緑(`c2`。ADR 0109 で足した 6 色の 1 つで、色の検査と暗い見た目の対応がもうある)。「OK = 緑」は
   受講者に通じやすい。案 2 はテーマの強調の色(`accent`)で、図の色数が増えないが、青や茶のテーマでは「OK」に見えにくい。
   どちらでも印はチェックの形なので、色だけに頼らない。
10. **プロンプトを自由な文字に替えられるようにするか(`PS C:\work>`、`(.venv) $` など)。**
    推奨: 替えられるようにする(20 字まで)。研修では「この窓で打つ」をプロンプトで見せたいことがある。シェルの種類
    (`shell`)は、続きの記号・注釈の記号・引用符の規則を決めるので、プロンプトを替えても残す。
11. **PowerPoint で、ターミナルの文字のフォントを、設定の `font` にかかわらず等幅(BIZ UDGothic)にするか。**
    推奨: する。今は設定に `font`(例: Meiryo)を書くと、等幅の文字もそのフォントになる。ターミナルは等幅でないと桁がそろわず、
    行がはみ出すことがあるので、ターミナルだけは BIZ UDGothic に固定する(Windows 10 以降にあり、日本語も等幅)。ほかの図の
    等幅の文字は今のまま。
12. **コピーボタンで、置き換え所の見本(`Taro Yamada`)をどう写すか。**
    推奨: 見本のまま写し、写した直後に「置き換える所があります: 自分の名前」と知らせる。見本を消して写す案は、貼った後に
    どこを直すかが見えず、引用符だけが残って打ち間違えやすい。見本のまま黙って写す案は、受講者がそのまま実行して見本の値が
    設定される恐れがある。
13. **公開(`serve --publish`)したページに、コピーボタンを出すか。**
    推奨: この ADR の段階(U3)では出さず、必要になったら別の段で足す。公開の Worker は、スライドごとに決まった欄だけを保存して
    いるので、足すには保存の表の作り直しと、Worker の側の入力の検査が要る。手元の `serve` と `site`(置いたサイト)では出る。
    公開しても送ることは止めず、「公開のページにはコピーのボタンが出ない」と 1 行知らせる。受講者に配るなら `site` を使う。

## 範囲外(別の Issue)

依頼にあった表とスライドの改善は、この ADR では扱わず、それぞれ Issue にした:

- #693 表記ゆれの検査が、表のセルのコマンド・ドメイン・パッケージの ID の綴りを製品名のゆれに数える
- #694 表のセルの文の一部を等幅(インラインのコード)にしたい。spec の表は `mono` も持たない
- #695 表に、全部の列にまたがる注の行を入れたい
- #696 スライドの強調の枠(`callouts`)で、ラベルと本文の間に区切りが無い

## レビューで直したこと(1 巡目)

`0137-opus-review-round1.md`(Blocker 1・Major 6・Minor 8・nit 7)。

| 指摘 | 直したこと |
|---|---|
| B1 `copies` が公開・手元のページに届かない | D6 に運ぶ所(`pageSlides`・`slidesJson`・`loadStatic`)と型の検査を足した。`--publish` は U3 では運ばず、決めること 13 にした。D10 に所を足した |
| M1 `PartDef.notText` は作れない・`shell` が漏れる | `deck-rules.ts` に部品の種類ごとの表 `PART_NOT_TEXT` を置く形にし、`shell` を足した。決めること 8 も直した |
| M2 シェルごとの引用符の規則が無い | D3 に表(引用符・エスケープ・続きの記号)を足した。断片をつないで読むこと、cmd の `'` はふつうの文字 |
| M3 PPTX の組み方 | D5 に「PPTX の組み方」(プロンプトは別の箱、1 コマンド 1 箱、`marL`、`runXml` の下線、等幅の face の固定)を足した。決めること 11 を直した |
| M4 コピーの中身 | D6 に「コピーされる文字」(末尾の改行なし、置き換え所の知らせ)、D1 に使えない文字を足した。決めること 12 を足した |
| M5 汎用の文字の検査が当たる | D7 に、配置の形が `{text, lines}` を持たず 3 つの検査が当たらないことと、そのテストを足した |
| M6 合字 | D2 に合字を切ること(SVG の属性と shape の feature)、D10・テストに足した |
| m1 `comment` が `TEXT_KEYS` に無い | `TEXT_KEYS` に `'comment'` を足す |
| m2 D24 は実装済み | D8 を直した |
| m3 足す所の不足 | D10 に足した |
| m4 下線の `<line>` と `coordinate-grid` | 下線を `<path>` にした |
| m5 倍率の数字 | D7 を直した(既定 1.25、`fill` 1.5、望む幅、`fill` の幅の試しでの誤りの扱い) |
| m6 ページの細部 | D6 に、操作の取り合い・live 領域・短い `aria-label`・`innerHTML` を使わないことを足した |
| m7 分母 | D8 に、分子と分母の両方から外すこと、ターミナルのスライドの定義を足した |
| m8 注の高さとボタンの置き場所 | D2 に、行の高さの決め方と、ボタンの空きを足した |
| n1〜n7 | 例をそろえた、Menlo と 1809 の注、`fill` を `slot` に改名、cmd の続きの行、番号は増えるだけ、`execCommand` の代わり、`breakLong: false` と JSON の新しい形の注 |

## レビューで直したこと(2 巡目)

`0137-opus-review-round2.md`(Blocker 0・Major 5・Minor 9・nit 7)。

| 指摘 | 直したこと |
|---|---|
| M1 `hang` は字下げではない・行ごとの幅 | D3 に行ごとの幅(1 行目 W − s、2 行目から W − i − s)と、自前の折り返しのループを書いた。`wrapStyledAtoms` は使わない |
| M2 `PART_NOT_TEXT` は `lines[j]` の下に届かない | 部品の中のどの深さでも飛ばす形にし、`hint` を読まないことと、テストの場所を足した |
| M3 合字の属性はブラウザで効かない | `.mono` の CSS の規則に足す形にし、等幅の文字すべてに広げた。許可リストの文を消した |
| M4 `deck-same-form` の例が食い違う | 例を表 6 枚 + ターミナル 5 枚にし、5 + 5 が出ないテストも足した。決めること 6 を直した |
| M5 ボタンがスマートフォンで小さい | ボタンの最小の大きさ(24px、タッチ 44px)を D6 に足した |
| m1 `slot()` の形 | `{slot, hint}` の形と、`TEXT_KEYS` の名前を使わないことを D1 に書いた |
| m2 絵文字と字の無い検査 | D1 に絵文字の扱いを足した |
| m3 番号の板と OK の丸の `coordinate-grid` | `class="terminal"` で除外する(D2・D10) |
| m4 使えない文字の不足 | `\p{Cc}\p{Cf}\p{Zl}\p{Zp}` と U+0020 以外の空白、曲がった引用符、`loadStatic` の同じ検査 |
| m5 続きの記号の後ろの空白 | 記号の後に何も置かない、`breakSpaces` を使わない(D3・D5)、PPTX のテスト |
| m6 既定の `fit` | 既定 1.5 倍に直し、`fill` の幅の試しで折れる幅を選ばないことを足した |
| m7 `#live` はもうある | コピー用の `#copylive` を別に置く |
| m8 文だけの列 | ターミナルと文だけの列のスライドは数える(D8)、テストを足した |
| m9 上限が道ごとに違う | DSL でも 300 字の誤り、1 枚 30 個を超えたら警告 |
| n1〜n7 | テストのファイル名、`#` と `$(` などの限り、cmd の字下げ、`DEFAULT_MONO_FONT` の export、キーの扱い、`aria-describedby` と 3:1。n6(PowerPoint の自動の引用符の置き換え)は skill の説明の 1 行として実装の PR で足す |

## レビューで直したこと(3 巡目)

`0137-opus-review-round3.md`(Blocker 0・Major 3・Minor 6・nit 7)。

| 指摘 | 直したこと |
|---|---|
| M1 後ろの `#` 注釈の中で折れる | bash・PowerShell では、コマンドの後ろの注釈を誤りにした(`comment` の行か `note` に書く)。cmd の `#` はふつうの文字 |
| M2 空白の並びが縮む | `<text>` に `xml:space="preserve"`、`html-overlay.ts` で縮めない、折った所の空白の並びを消す(D2・D3)、テスト |
| M3 info は幅の試しの flags に届かない | `FILL_INFO_RULES` と `deck-render-figure.ts` の flags の足し方を D7 に書き、D10 に足した |
| m1 HTML の等幅は `.sd-m` | D2 に `.sd-m` を足した |
| m2 `badgeSvg` に class が無い | `lib/badge.ts` に class の引数(最初の属性)を足す。OK の印は path なので除外は要らない |
| m3 ズームの扱いの食い違い | 層に変形を掛けず、ボタンの位置をズームのたびに計算し直す形に直した |
| m4 「望む幅」 | 取り消した。帯の幅いっぱいに描き、`fill` の幅の試しに任せる |
| m5 amber の強調の色が 4.5:1 に届かない | 置き換え所の文字は本文の色、`soft` の地と `accent` の下線にした |
| m6 W とボタンの空き | W はボタンの空きを除いた幅 |
| n1〜n7 | cmd の続きの行の規則を 1 つに、21 番目の番号、`terminal+terminal` は数える、features の書き方、`slots` の型、警告を `said` に、空白のある見本の知らせ `terminal-slot-space` |

## レビューで直したこと(4 巡目)

`0137-opus-review-round4.md`(Blocker 0・Major 2・Minor 4・nit 6)。

| 指摘 | 直したこと |
|---|---|
| M1 flags を作る所が 1 か所しか書いていない | `fillFlags` を 1 つ置き、`deck-render-figure.ts` の 5 か所と Worker の `planFindings` をすべて替える(D7・D10) |
| M2 id で比べると 2 つ目の折れが見えない | 折れたコマンドごとの flag `terminal-wrapped@<場所>` にした。テストを足した |
| m1 `a:highlight` と `a:uFill` | D5 に、書く要素と順と、古い PowerPoint での見え方を書いた |
| m2 地と線の要素 | 測った位置の飾りは `<path>`、枠と題の帯は格子に乗せた `<rect>`(D2) |
| m3 題の帯の文字の色 | `text` にした |
| m4 `day` の図で規則が働かない | `verify-core.ts` の一覧に `terminal-` の規則を足す(D10) |
| n(テストの計画の cmd の行など) | テストの計画の cmd の行を直した |

## レビューで直したこと(5 巡目)

`0137-opus-review-round5.md`(Blocker 0・Major 1・Minor 0・nit 4)。当時は 5 巡で打ち切る予定だったが、5 巡目の直しを確かめるため
6 巡目・7 巡目を回した。

| 指摘 | 直したこと |
|---|---|
| M1 折れたコマンドごとの id が Worker の道で `ruleIds` に潰れる | id を角括弧の無い `terminal-wrapped@<帯の番号>:<行の番号>` にし、`ruleIds` の後ろに足す形にした。Worker の道(`pptx-deck-edge-core.ts`)の足し方と、finding の `data` を書いた。テストを 3 つの道で |
| nit | 「いちばん広い幅」を「幅 940」に、D10 の `runXml` の行、テストの計画の `<path>`。4 巡目の nit 2〜6(細かい文の言い回し)は実装の PR で直す |

## レビューで直したこと(6 巡目)

`0137-opus-review-round6.md`(Blocker 0・Major 1・Minor 3・nit 3)。

| 指摘 | 直したこと |
|---|---|
| M1 Worker の道の id の足し方が食い違い、書いたとおりには作れない | `planFindings` は替えず、戻り値に `data.flag` を足す形に 1 つにした。`pptx-deck-edge-core.ts` は変えない(verdict が届かない)。`FigurePlan.findings` の説明を直す(D7・D10) |
| m1 `data: {band, line}` が `FindingData` に合わない | `FindingData.flag` を足し、`band` は今のとおり帯の名前、`measured`・`threshold` の中身を書いた(D7・D10) |
| m2 検討した案 D が ADR 0127 の実装と違う | 一覧は列・セルの欄なので、案 D を「段の欄」に書き直し、却下の理由を直した |
| m3 一覧の列が `deck-same-form` でどう数えられるか | 一覧の列は `text` と数え、`terminal \| list` はターミナルのスライドにしない、と D8・決めること 6・テストに書いた。推奨は変えない |
| n1〜n3 | 帯の番号の数え方(`walkDefinedBands`)、`.type ===` を書かないこと(ラチェット)、状態と基点の行 |

## レビューで直したこと(7 巡目)

`0137-opus-review-round7.md`(Blocker 0・Major 0・Minor 2・nit 3)。6 巡目の直し(`planFindings` に `data.flag` を足す、`FindingData.flag`、
案 D、`terminal | list`)は、コードを動かして正しいと確かめた。推奨(決めること 1〜13)は変えない。

| 指摘 | 直したこと |
|---|---|
| m1 帯の番号(`walkDefinedBands` の順)を、規則を出す hook(`findings`・`layoutFindings`)が知る手段が無い | `terminal-wrapped` を `verify.diagramFindings` で出し、帯の番号を「配置した図の `laidOut` の中のターミナルだけの順」にした(D7)。テストを足した |
| m2 5 巡目の節の「6 巡目は回していない」が古い | 直した。状態の行も 7 巡に |
