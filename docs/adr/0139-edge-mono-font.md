# ADR 0139: edge の道(Worker・MCP)に等幅のフォントを同梱する

- 状態: 決定(オーナー承認 2026-12-24: 4 巡目で Major 0 になったので、「3 回目のレビュー後に決定」の決定により推奨どおりで決定。「オーナーに決めてほしいこと」1〜9 はすべて推奨どおり)。このリポジトリの側(D4・D6・D7)は PR #708。MCP の側(D5)はまだ(#699 の後)
- 日付: 2026-12-23
- 基点: `origin/main`(b3bd0aea。ADR 0137 の PR #704・#705・#706 と ADR 0138 の PR #703 のマージの後)。MCP のサーバーは `cuzic/svg-diagram-mcp-plugin` の main(520ff3f)
- 関連: ADR 0137(`terminal`。D2 の合字を切ること、D7 の幅の試し)、ADR 0138(表のインラインのコード `em.code` と spec の表の `mono`)、
  ADR 0056 D2(`serve` の輪郭化。`outlineFontFromFiles`)、ADR 0094(MCP に core を入れ直す順番)
- レビュー: Opus 1 回目(`0139-opus-review-round1.md`。Blocker 0・Major 6)、2 回目(`0139-opus-review-round2.md`。Blocker 0・Major 2)、3 回目(`0139-opus-review-round3.md`。Blocker 0・Major 1)、4 回目(`0139-opus-review-round4.md`。Blocker 0・Major 0)。下の「レビューで直したこと」

## 背景

等幅の文字(ターミナル、表の `mono` と `{code}`、箱の `bodyMono`)は、Node の道では `FONT_STACKS.mono`(`lib/tokens.ts`:
JetBrains Mono → SF Mono → Menlo → Consolas → Liberation Mono → Courier New)のうち fontconfig が最初に見つけたフォントで測る。
CI では Liberation Mono(1 字 0.600 em)。日本語は sans(Noto Sans JP)に借りる(`lib/font-metrics.ts` の `fallbackFonts`)。

edge の道は、呼ぶ側が文字のエンジン(`TextEngine`)を渡す。core の入口は `svg-diagram/spec/edge`・`spec/selective/edge`・
`pptx/edge`・`pptx/selective/edge`・`pptx/deck/edge`・`pptx/deck/selective/edge` で、MCP では `render_diagram`・`render_deck`・
`export_pptx`・`export_deck_pptx` がこれを通る。MCP のエンジンは 2 つある: Worker の `src/engine.ts` と、ギャラリーを Node で描く `scripts/node-engine.ts`。
どちらも Noto Sans JP の 2 つの太さだけを開き、`TextEngine` が渡す family(`sans`・`mono`)を見ない。そのため等幅の文字も
Noto Sans JP の比例幅で測り、その字形で輪郭にする。

- 幅が違う: 14px の `acme --version` は、Node(Liberation Mono)で 117.62px、edge(Noto Sans JP)で 96.28px(18% 狭い)。
  ADR 0137 D7 の幅の試し(折れるコマンドを `fit: 'fill'` で避ける)の答えが、MCP と手元で食い違う。PowerPoint の書き出しも
  同じ幅で測るので、MCP の PowerPoint のターミナルは Node の `pptx` と折り返しが違う。
- 桁がそろわない: ターミナルの出力や表のコードの列は、桁で読むものなのにそろわない。
- 今は `test/spec-edge.test.ts` の「輪郭が Node と同じ絵になる」の試しから、ターミナルを外している(PR #705)。

オーナーの決定(2026-12-23): Worker に等幅のフォントを今入れる。

## 確かめたこと(数字)

- Cloudflare の Worker の大きさの上限(developers.cloudflare.com/workers/platform/limits、2026-12-23 に読んだ): 無料・有料とも
  圧縮前 64 MiB。圧縮後の上限は無い(gzip の値は参考)。メモリは 128 MB、起動は 1 秒。
- MCP の今の大きさ(`wrangler deploy --dry-run`、520ff3f): 14,070.93 KiB / gzip 9,030.92 KiB。
  Liberation Mono の 2 つの太さ(Debian のファイル)を足すと 14,684.19 KiB / gzip 9,380.51 KiB(+613 KiB で 0.9% の増え。足した後の全体は
  圧縮前の上限の 22%)。
- メモリと起動: 足すのはデータのモジュール 0.6 MiB と、`hb.Blob` が wasm のヒープに写す 0.6 MiB ほどで、128 MB に比べて小さい。
  エンジンは最初の要求で作る(MCP `src/engine.ts` の `textEngine()`)ので、起動の 1 秒にはかからない。
- Liberation Mono 2.1.5: Debian `fonts-liberation` 2.1.5 のファイルは Regular 319,624 B、Bold 308,068 B。上流の
  `liberation-fonts-ttf-2.1.5.tar.gz`(リリースの本文のリンク。添付のファイルは無い)の TTF は Regular 319,508 B、Bold 307,996 B で、
  バイト列(sha256)は違うが、測る値は同じ。upem 2048、結合の記号の外の字の送りが 1229(0.6001 em)、2,305 字(ラテン・ギリシャ・キリル・罫線・`…`・`→`・U+2212 を持つ。かな・漢字・`✓` は無い)。
  GSUB に `dlig` はあるが既定では効かず、`-liga -calt -dlig` で切れる。ライセンスは SIL OFL 1.1。予約フォント名は "Liberation"
  (Red Hat)と "Arimo"・"Tinos"・"Cousine"(Google)。
- 試し(リポジトリの外のスクリプト。等幅の列・日本語を混ぜた等幅のセル・`{code}` の入った表): family を見て、等幅に無い字を
  Noto Sans JP に借りるエンジンにすると、レイアウト(図の大きさ・行の高さ・セルの幅)は Node と同じになった。ラテンだけの等幅の行は
  輪郭が Node の絵と画素で一致した。違ったのは日本語を含む等幅の行だけで、Node の側の絵を描く resvg が、その行の生の文字を
  太い Noto Sans JP で描くため(Node のレイアウトは普通の太さで測っている。resvg の文字の借り方の癖)。今の Noto Sans JP だけの
  エンジンでは、同じ表で 1.339% の画素が違い、足すと 0.643%(全部が日本語の等幅の行)。

## 決定

- D1. **フォントは Liberation Mono 2.1.5 の Regular と Bold を、手を加えずに同梱する。** CI の Node の道が測るフォントそのもの
  なので、edge と Node の幅と字形が CI で一致する。スタックのほかのフォント(JetBrains Mono・Courier New 0.600 em、Menlo 0.602 em、
  SF Mono・Consolas)とも幅はほぼ同じ。斜体は入れない(等幅の斜体は描かない)。ファイルは上流(`liberationfonts/liberation-fonts`
  の 2.1.5 の `liberation-fonts-ttf-2.1.5.tar.gz`)から取り、sha256 を MCP の README と CI に書いて固定する(下の「決めてほしいこと」2)。
  取る所は `https://github.com/liberationfonts/liberation-fonts/files/7261482/liberation-fonts-ttf-2.1.5.tar.gz`(sha256 `7191c669bf38899f73a2094ed00f7b800553364f90e2637010a69c0e268f25d0`)。
  CI は tar.gz の sha256 を確かめてから 2 つの TTF を取り出し、MCP の README には中の TTF の sha256 を書く(Regular
  `f2b83c763e8afd21709333370bed4774337fae82267937e2b5aea7e2fbd922c1`、Bold `bd62a0672d0b9b6710b01df434c80ad54fa5f0835207eb7b17b7a761463067bb`)。
  CI の Node の道が fontconfig で読む Debian のファイルとはバイト列が違うが、Regular の 2,305 字の字形の輪郭は harfbuzzjs で比べてすべて同じだった。
- D2. **間引き(サブセット)はしない。** OFL では間引いたものは「改変版」で、予約フォント名を名乗れない(名前を変える手間と説明が
  要る)。大きさは上限に対して十分小さい。間引くと、Node が等幅で描く字(ギリシャ・キリル・罫線)が edge では Noto Sans JP に
  落ちて、幅が食い違う。
- D3. **測り方と輪郭の作り方は Node と同じにする。**
  - 幅: Node の `measureText` と同じく、最初のフォント(等幅)が持つ字の続きはまとめて形作りし、持たない字は 1 字ずつ、同じ太さの
    Noto Sans JP で測る(Noto Sans JP は字詰めを持つので、まとめると `ログイン。` が 5000 でなく 4940 になる。1 字ずつに合わせる)。
    どのフォントにも無い字は、今のエンジンと同じく最初のフォントの .notdef の送りで測る(Node の「全角 1 em・ほか 0.5 em」には
    しない。SVG では「描けない字」で止まるので見えず、sans の答えを今と変えないため。PPTX の生の文字の箱では、Node と幅が違いうる
    今の違いが残る)。
  - 輪郭: Node の `outlineFontFromFiles` と同じく、同じフォントの字の続きをまとめて形作りし、借りた字の id に何番目のフォントかを
    持たせ(`slot * 0x10000 + id`)、最初のフォントの upem に縮尺を合わせる。
  - 等幅の形作りは合字を切る(`-liga -calt -dlig`。ADR 0137 D2)。
  - 絵文字: Node は emoji → sans の順に借りる。edge は core の `emoji-edge.ts` が「エンジンが持たない字」を絵文字として扱い、
    エンジンは sans だけを借りる。両方が持つ字(`★` など)は edge では sans の字形で測る。今の sans の道と同じ違いで、新しくはない。
  - `covers` は、family が `mono` のときは等幅か sans に有れば真、`sans` のときは sans に有るときだけ真(Node は sans の文字に等幅を
    借りない。等幅を見ると、Noto Sans JP に無く Liberation Mono に有る字(`Ą` U+0104・`Č` U+010C など 1,708 字。U+2212 は
    CI の Noto Sans JP にも有るので例にならない)が sans で「有る」になり、輪郭で箱を黙って描く)。
    無い字は今と同じく「描けない字」の知らせになる。
  - 高さ: 等幅は Node と同じく、`measure` の `h` を ascent と descent をそれぞれ丸めて足し、`textBox` の ascent・descent も
    丸める(Liberation Mono では、和を 1 度丸める今の形だと 8〜72px のうち 21・25〜28・32・34・51・55〜58・62・64px で Node と 1px 違う。21px は `canvas.minText: 21`
    で本文に出る)。sans は今のエンジンの形(和を 1 度丸める。`textBox` は丸めない)のままにし、今もある 1px の違い(Noto Sans JP の
    8〜72px のうち 8・10・15・16・19・23・26・28・30・41px など 20 の大きさ)はこの ADR では変えない(下の「決めてほしいこと」7)。
- D4. **エンジンを作る所は core に 1 つ置く。** `svg-diagram/spec/edge` から `harfbuzzTextEngine(hb, fonts)` を出す。
  - 新しい純粋なモジュール `lib/text-engine-hb.ts`(`node:*` を読まない。`font-metrics.ts` を import しない)。
  - `hb` は呼ぶ側の harfbuzzjs のモジュール。使うのは `Blob`・`Face`(`upem`・`collectUnicodes`)・`Font`(`hExtents`・`glyphToPath`)・
    `Buffer`・`shape(font, buf, features?)`・`Feature.fromString` だけで、型はこの形の小さな interface として core に書く
    (harfbuzzjs の型に頼らない)。合字を切る `Feature` は、渡された `hb` から作る。
  - 合字を切る並び(`['-liga', '-calt', '-dlig']`)と全角の字の判定(`WIDE`)は `text-engine-hb.ts` に置き、`font-metrics.ts` が
    それを import する(写しを作らない。`text-engine-hb.ts` は純粋なので、`font-metrics.ts` から読んでよい)。
  - `fonts` は `{sans: {regular, bold}, mono?: {regular, bold}}` で、それぞれ `{data: ArrayBuffer, index?: number}`(`.ttc` の面の番号)。
  - `hb.Buffer` はエンジンごとに 1 つを使い回す(形作りは同期で、harfbuzzjs の Buffer は GC が解放しないことがある。MCP の今の形)。
  - `mono` が無ければ等幅も sans で測る(今のエンジンと同じ答え)。
  - 使う所: MCP の `src/engine.ts` と `scripts/node-engine.ts`、このリポジトリの `test/helpers/text-engine.ts`。3 か所に同じ形の
    エンジンを書くと D3 の借り方が食い違い、試しで気づけないため。
- D5. **MCP の変更**(`cuzic/svg-diagram-mcp-plugin` の別の PR):
  - `fonts/LiberationMono-Regular.ttf`・`fonts/LiberationMono-Bold.ttf`。`fonts/LICENSE` に Liberation の OFL の文と著作権の 2 行
    (Google の Arimo・Tinos・Cousine、Red Hat の Liberation)を足す。
  - `wrangler.jsonc` の `rules` の Data に `**/*.ttf`、`src/modules.d.ts` に `*.ttf` と、`Feature` と `shape` の 3 つ目の引数。
  - `src/engine.ts` と `scripts/node-engine.ts` を D4 の `harfbuzzTextEngine` に替える。ギャラリーを作り直す(等幅の文字が変わる)。
  - README の 2 か所: PowerPoint の説明の「Noto Sans JP で測る」(7 行目)に等幅を足し、ライセンスの行(「Fonts are Noto Sans JP
    under the SIL Open Font License」、47 行目)に Liberation Mono を足す。
  - D4 を含む core を入れ直す(vendor)。
- D6. **このリポジトリの試し**:
  - CI のテストの仕事で、Noto Sans JP と同じく Liberation Mono 2.1.5 を上流から sha256 で固定して取り、fontconfig の外に置いて
    `SVG_DIAGRAM_MONO_FONTS` で示す。`realEngine` と、比べる Node の道(`JA_FONTS` に `mono` を足す)はどちらもこのファイルを使う。
    この変数が無いマシンでは `resolveFontFile('mono')`(そのマシンで Node が測るフォント)を両方に使い、Liberation Mono の
    決まった数(14px の 14 字で 117.6px)を確かめる試しはその変数があるときだけ走る。
  - `spec-edge.test.ts` の画素の比べ: PR #705 の除き方は型(`type !== 'terminal'`)なので、そのままではラテンだけのターミナルを
    足しても比べから外れる。除くのをカタログの例そのもの(日本語の注釈の行を等幅で描く)だけに狭め、ラテンだけのターミナルの spec を
    1 つ足す。足したターミナルが比べに入ったこと(比べた spec の数)も確かめる。日本語を含む等幅の文字は、幅(`textBox` の `w`)と
    行の高さで Node と比べる。
  - `realEngine` を使う試し(今の main で 35 ファイル。PR #705 の `spec-terminal.test.ts` を含む)を流し直し、答えが変わる所を実装の PR に一覧で書く。特に PR #705 の幅の試し
    (「940・827 で 1 行、728 で折れる」)は比例幅で決めた数なので、等幅で数を決め直す。
- D7. **ADR 0137 を直す**: D9(JSON の spec)に「edge の道でも等幅で測って描く(ADR 0139)」の 1 行を足す。PR #705 の
  `spec-edge.test.ts` の「edge はターミナルを比例幅で描く」の注は、「カタログの例は日本語の注釈の行を等幅で描き、Node の側の resvg が
  その行を太い Noto Sans JP で描くので画素が合わない」に替える。
- D8. **順番**: (0) PR #705 のマージ(済み。#706 も) → (1) このリポジトリの PR(D4・D6・D7) → (2) MCP に core を入れ直す(下の「決めてほしいこと」5)
  → (3) MCP の PR(D5) → (4) デプロイはオーナーの確認の後。

## 検討したほかの案

| 案 | 良い所 | 悪い所 | 判断 |
| --- | --- | --- | --- |
| A. Liberation Mono(D1) | CI の Node と同じフォント。合字は既定で効かない。OFL | ラテン系だけ(日本語は借りる) | 採用 |
| B. JetBrains Mono | スタックの先頭。OFL。幅は 0.600 em で同じ | CI の Node は Liberation Mono で測るので、輪郭の絵が Node と合わない(試しで比べられない)。合字があり、形作りで必ず切る必要がある | 不採用 |
| C. DejaVu Sans Mono | 字が多い(`✓` もある) | 0.602 em で Liberation と幅が違う(80 字で 1.6px)。スタックに無い。ライセンスが OFL でない(Bitstream Vera) | 不採用 |
| D. BIZ UDGothic(PowerPoint の等幅) | 日本語も等幅で持つ | 1 つの太さで数 MB。Node の道はこれで測らない(PowerPoint の表示のフォントで、測るのは Liberation Mono) | 不採用 |
| E. Liberation Mono を間引く | 数十 KB になる | OFL の予約フォント名で名前を変える必要がある。間引いた字が Node と食い違う。上限には余裕がある | 不採用 |
| F. 入れない(今のまま) | 何もしない | 幅の試し(ADR 0137 D7)の答えが MCP と手元で違う。桁がそろわない | 不採用(オーナーの決定) |
| G. MCP のエンジンだけで family を見る(core に置かない) | core の公開の形が増えない | D3 の借り方を MCP の 2 か所と試しの道具の 3 か所に書き、食い違っても試しで気づけない | 不採用 |

## オーナーに決めてほしいこと(2026-12-24 決定: すべて推奨どおり)

1. **同梱するフォント** — 推奨: Liberation Mono 2.1.5(D1)。CI の Node が測るフォントそのもので、edge と Node の幅も絵も合う。
   JetBrains Mono は幅は同じだが、Node の絵と合わず、試しで確かめられない。
2. **フォントのファイルをどこから取るか** — 推奨: 上流の 2.1.5 の配布物から取り、sha256 で固定する(MCP と、このリポジトリの CI)。
   Debian の包みは上流とバイト列が違いうるし、CI の apt の版は勝手に上がる。
3. **間引くか** — 推奨: 間引かない(D2)。+613 KiB は今の大きさの 0.9% の増えで、足した後も圧縮前の上限 64 MiB の 22%。間引くと名前を変える必要があり、字も減る。
4. **太字(Bold)も入れるか** — 推奨: 入れる(+301 KiB)。表の等幅のセルが太字のとき(`bold` のセル。`lib/layout-table.ts` は等幅を
   700 でも測る)に、無いと Regular を太字の代わりに使い、Node と幅は同じでも形が変わる。Node の `serve` の輪郭化も等幅の 2 つの
   太さを要る(`outlineFontCheck`)ので、それに合わせる。
5. **MCP に core を入れ直す時期** — 推奨: ADR 0094 の予算(#699・#698)の後の入れ直しに乗せる。今それとは別に入れ直すと、
   予算の前の core で重い図の CPU 時間を測り直すことになる。早く等幅にしたいときは、このリポジトリの PR のマージの後に
   別に入れ直してもよい(そのときは、入れ直す core の重い図の CPU 時間を Workers のログで確かめる)。
6. **エンジンを core に置くか** — 推奨: 置く(D4。`svg-diagram/spec/edge` の `harfbuzzTextEngine`)。公開の形が 1 つ増えるが、
   MCP の 2 か所と試しの道具が同じコードを使い、edge と Node が同じかを試しで確かめられる。
7. **sans の高さの丸めを Node にそろえるか** — 推奨: この ADR ではそろえない(D3。等幅だけ Node の丸め方にする)。そろえると、
   等幅を使わない図でも MCP の行の高さが 10・15・16・19・23・26・28・30px などで 1px 変わり、話が広がる。
8. **ギャラリーを作り直してデプロイに含めるか** — 推奨: 含める(D5)。含めないと、ギャラリーの等幅の文字が Worker の描く図と違う。
9. **デプロイ** — 推奨: MCP の PR のマージの後、オーナーの確認を取ってから(いつもどおり)。

## 確かめ方(実装の PR で)

- `test/text-engine-hb.test.ts`(新): `harfbuzzTextEngine` が、`mono` で Liberation Mono の幅(14px の 14 字で 117.6px)、日本語を
  含む等幅の文字(`ログイン。` のような字詰めのある並び)で Node の `textBox` と同じ幅と高さ、`mono` が無いときに今のエンジンと
  同じ答え、合字を切ること(`--`・`->` が 2 つの字形)、借りた字の輪郭の縮尺、を返す。
- 決まりの試し: `test/pure-entries.test.ts`・`test/pure-exports.test.ts`・`test/core-purity.test.ts`(新しいモジュールが `node:*` を
  読まない)、`test/side-effects.test.ts`、`scripts/check-package-bundles.ts` の `./spec/edge` の項(`exclude` に `font-metrics` を足し、
  束に入らないことを確かめる)、`test/package.test.ts`(公開の形)。
- `covers`: sans の `Ą`(U+0104)は「無い」、mono の `Ą` は「有る」(CI の Noto Sans JP は U+2212 を持つので、U+2212 では
  区別できない。`test/helpers/text-engine.ts` の「Noto Sans JP に無い U+2212」の注も実装の PR で直す)。高さ: 等幅の 21px で、`measure` の `h` と
  `textBox` の `ascent`・`descent` が Node と同じ(D3 は両方を丸める。21px は 8〜72px で 1px 違う大きさの 1 つ。14px では違いが出ない)。
- `pptx/edge`: `{code}` と等幅の列の表、ターミナルを PowerPoint にして、生の文字の箱の幅が Node の `pptx` と同じ(輪郭にしないので
  画素の比べでは出ない)。
- `test/spec-edge.test.ts`: ラテンだけのターミナルを画素の比べに足す(D6)。
- 変異: 等幅に無い字をまとめて測る、借りずに最初のフォントの「無い字」の形で測る、合字を切らない、の 3 つで試しが落ちること。
- MCP: `wrangler deploy --dry-run` の大きさを PR に書く。MCP の試し(`test/worker.test.ts`)でターミナルの図を描く。

## レビューで直したこと(Opus 1 回目、docs/adr/0139-opus-review-round1.md)

| 指摘 | 直したこと |
| --- | --- |
| M1 幅の測り方が Node と違う(借りた字をまとめて形作り) | D3 に、借りた字は 1 字ずつ測ると書いた。試しに字詰めのある並びと変異を足した |
| M2 MCP のエンジンは 2 つ(`scripts/node-engine.ts`) | 背景・D4・D5 に足した。ギャラリーの作り直しを「決めてほしいこと」8 に |
| M3 `harfbuzzTextEngine` の形が足りない | D4 に、使う harfbuzzjs の形・`Feature` を渡された `hb` から作ること・面の番号・Buffer の使い回しを書いた |
| M4 試しが同梱するフォントを試さない | D6 に、CI で Liberation Mono を sha256 で固定して取り、`SVG_DIAGRAM_MONO_FONTS` で両方に使う形を書いた |
| M5 カタログの例は日本語の等幅の行で画素が合わない | カタログの例は外したまま、ラテンだけのターミナルを足す形にした |
| M6 `realEngine` を使う試しの答えが変わる | D6 に、流し直して一覧にすること、PR #705 の幅の数を決め直すことを書いた |
| m1 予約フォント名と著作権の行 | 確かめたこと・D5 に Arimo・Tinos・Cousine と 2 行の著作権を書いた |
| m2 絵文字を借りる順 | D3 に Node との違い(今の sans と同じ)を書いた |
| m3 高さの丸め | D3 に今の形を保つことを書き、「決めてほしいこと」7 に |
| m4 PPTX の道と README | 背景に入口と PowerPoint、D5 に README を書いた |
| m5 PR #705 のマージが先 | D8 の (0) に |
| m6 決まりの試し | 確かめ方に足した |
| m7 決めてほしいことの不足 | 2・7・8 を足した |
| n1〜n5 | 基点を 8c73e600 に、`dlig` の記述、SF Mono、メモリと起動の見積もり、「Chromium に近い」は数が無いので消した |

## レビューで直したこと(Opus 2 回目、docs/adr/0139-opus-review-round2.md)

| 指摘 | 直したこと |
| --- | --- |
| M1 等幅の高さが Node と 21px などで 1px 違う(1 回目の数字の誤り) | 等幅だけ ascent・descent を別に丸める形にした(D3)。sans は今のまま。21px の試しを足した |
| M2 PR #705 は型でターミナルを除くので、足すラテンのターミナルも比べから外れる | 除くのをカタログの例だけに狭め、比べた spec の数も確かめる(D6) |
| m1 Debian と上流のファイルの違い | 両方の大きさと、上流の取り方(tar.gz)を書いた |
| m2 `bundle-size.ts` は `spec/edge` を測らない | `check-package-bundles.ts` の `./spec/edge` に替えた |
| m3 合字の並びと `WIDE` の写し | `text-engine-hb.ts` に置き、`font-metrics.ts` が import する(D4) |
| m4 README の 2 か所と PPTX の試し | D5 に 7 行目と 47 行目、確かめ方に `pptx/edge` を足した |
| m5 `covers` が sans にも等幅を見ると読める | family ごとに書いた(D3)。試しを足した |
| m6 無い字の幅の決まりが sans の今の答えとぶつかる | 今のエンジンと同じ .notdef の送りにした(D3) |
| n1〜n3 | 送りの記述(結合の記号)、+613 KiB の割合、D7 の注の替える文 |

## レビューで直したこと(Opus 3 回目、docs/adr/0139-opus-review-round3.md)

| 指摘 | 直したこと |
| --- | --- |
| M1 CI の Noto Sans JP は U+2212 を持つ(`covers` の例と試しが成り立たない) | D3 の例と確かめ方を `Ą`(U+0104)に替えた。`test/helpers/text-engine.ts` の注を実装の PR で直す |
| m1 基点と D8 (0) が #705・#706 のマージの前のまま | 基点を b3bd0aea に、D8 (0) を「済み」にした |
| m2 `realEngine` を使う試しは 35 ファイル | D6 の数を直した |
| m3 1px 違う大きさの一覧が足りない | D3 と「決めてほしいこと」7 に 8〜72px で測った一覧を書いた |
| n1 | 背景の MCP の道具に `export_deck_pptx` を足した |

## レビューで直したこと(Opus 4 回目、docs/adr/0139-opus-review-round4.md)

| 指摘 | 直したこと |
| --- | --- |
| m1 取る所の URL と sha256 を付ける先が書かれていない(2 回目の m1 の残り) | D1 に tar.gz の URL と sha256、CI は tar.gz を、MCP の README は中の TTF を確かめると書いた |
| m2 等幅の `textBox` の丸めを確かめる試しが無い(`measure` の `h` だけ) | 確かめ方の高さの試しに、21px の `textBox` の `ascent`・`descent` を足した |
